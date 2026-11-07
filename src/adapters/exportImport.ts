/**
 * Export / import flows (design §9, REQ-9.1–REQ-9.3, REQ-2.4).
 *
 * This adapter ties together the pure serialiser (`src/diary/serialize.ts`),
 * the hash-chain verifier, the ZIP library (`fflate`, pinned 0.8.2), and the
 * storage adapter. All side effects (ZIP (de)compression, blob reads/writes)
 * live here so the serialiser stays pure and property-testable.
 *
 * ### Export (REQ-9.1, REQ-2.4)
 *  1. Verify the hash chain. On failure, abort and return the tampered/broken
 *     entry list — no files are produced.
 *  2. Serialise the project to JSON.
 *  3. Collect every referenced photo blob and ZIP them, named by `photoId`.
 *
 * ### Import (REQ-9.2, REQ-9.3)
 *  1. Parse the JSON into a `Project` (throws on malformed input).
 *  2. Verify the hash chain; return the result so the caller can ask the user
 *     whether to proceed on a broken chain (REQ-9.2 AC2). Parsing never throws
 *     on a *broken-but-well-formed* chain — only on unreadable JSON.
 *  3. Load the project and extract photo blobs from the ZIP into storage.
 */
import { unzipSync, zipSync } from "fflate";
import type { Storage } from "./interfaces";
import { parseImport, serializeForExport } from "@/diary/serialize";
import { verifyChain } from "@/diary/verifyChain";
import type { Sha256 } from "@/diary/hash";
import { webCryptoSha256 } from "@/diary/hash";
import type { ChainVerification, Project } from "@/domain/types";

/** A failed export: the chain did not verify, so nothing was written. */
export interface ExportFailure {
  ok: false;
  verification: ChainVerification;
}

/** A successful export: the JSON string and the photos ZIP bytes. */
export interface ExportSuccess {
  ok: true;
  /** The export JSON (project metadata, diary with hashes, photo metas, …). */
  json: string;
  /** The photos ZIP, named by `photoId` (extension inferred from fileName). */
  photosZip: Uint8Array;
}

export type ExportResult = ExportSuccess | ExportFailure;

/** How a photo blob is read during export. */
export interface PhotoBlobSource {
  getPhotoBlob(photoId: string): Promise<Blob | null>;
}

/**
 * Infer a file extension for a photo's ZIP entry from its original file name.
 * Falls back to `.jpg`. The extension is cosmetic — import matches by the
 * `photoId` stem, so any extension round-trips.
 *
 * The extension is sanitised to a leading dot plus alphanumerics only: a
 * `fileName` may contain arbitrary characters (including `/` or extra dots),
 * which must never leak into the entry name, or the `photoId` stem could not be
 * recovered on import. Anything unexpected falls back to `.jpg`.
 */
function zipEntryName(photoId: string, fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  const raw = dot >= 0 ? fileName.slice(dot + 1) : "";
  const ext = /^[A-Za-z0-9]+$/.test(raw) ? `.${raw}` : ".jpg";
  return `${photoId}${ext}`;
}

/** Extract the `photoId` stem from a ZIP entry name (strip directory + ext). */
function photoIdFromEntry(entryName: string): string {
  const base = entryName.slice(entryName.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(0, dot) : base;
}

/**
 * Export a project to a JSON string plus a photos ZIP (REQ-9.1).
 *
 * Runs hash-chain verification first; on failure the export is aborted and the
 * verification result is returned so the caller can show the broken/tampered
 * entries (REQ-2.4, REQ-9.1 AC3).
 *
 * @param exportedAt injectable timestamp (defaults to now) — pinned in tests.
 */
export async function exportProject(
  project: Project,
  blobs: PhotoBlobSource,
  hashFn: Sha256 = webCryptoSha256,
  exportedAt?: string,
): Promise<ExportResult> {
  const verification = await verifyChain(project.entries, hashFn);
  if (!verification.ok) {
    return { ok: false, verification };
  }

  const json = serializeForExport(project, exportedAt);

  // Collect photo blobs. A missing blob is skipped (metadata still exports);
  // this keeps export resilient if a blob was lost, and import tolerates it.
  const files: Record<string, Uint8Array> = {};
  for (const photo of project.photos) {
    const blob = await blobs.getPhotoBlob(photo.photoId);
    if (!blob) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    files[zipEntryName(photo.photoId, photo.fileName)] = bytes;
  }

  // Store photos uncompressed (level 0): JPEGs are already compressed, so
  // re-deflating wastes CPU for no size gain and keeps the ZIP deterministic.
  const photosZip = zipSync(files, { level: 0 });

  return { ok: true, json, photosZip };
}

/** The outcome of parsing + verifying an import, before committing to storage. */
export interface ImportParsed {
  project: Project;
  verification: ChainVerification;
}

/**
 * Parse and verify an import without touching storage (REQ-9.2 AC1–AC2).
 *
 * Throws `ImportParseError` on unreadable JSON. On a well-formed but broken
 * chain it returns `verification.ok === false` so the caller can ask the user
 * whether to proceed or abort.
 */
export async function parseAndVerifyImport(
  json: string,
  hashFn: Sha256 = webCryptoSha256,
): Promise<ImportParsed> {
  const project = parseImport(json);
  const verification = await verifyChain(project.entries, hashFn);
  return { project, verification };
}

/**
 * Commit an already-parsed import to storage: save the project record and
 * extract every photo blob from the ZIP, keyed by `photoId` (REQ-9.2 AC3).
 *
 * Only blobs whose `photoId` matches a photo in the project metadata are
 * stored; stray ZIP entries are ignored.
 */
export async function loadImportIntoStorage(
  project: Project,
  photosZip: Uint8Array,
  storage: Storage,
): Promise<void> {
  await storage.saveProject(project);

  // An empty ZIP (no photos, or a deliberately empty byte array) is valid: the
  // project may have no photo blobs. `unzipSync` throws "invalid zip data" on a
  // zero-length buffer, so skip extraction entirely in that case.
  if (photosZip.length === 0) return;

  const knownPhotoIds = new Set(project.photos.map((p) => p.photoId));
  const entries = unzipSync(photosZip);
  for (const [entryName, bytes] of Object.entries(entries)) {
    const photoId = photoIdFromEntry(entryName);
    if (!knownPhotoIds.has(photoId)) continue;
    // Create a copy backed by a fresh ArrayBuffer so the Blob does not retain
    // a view into fflate's larger output buffer.
    const copy = bytes.slice();
    await storage.putPhotoBlob(photoId, new Blob([copy]));
  }
}

/**
 * Full import flow: parse, verify, and — if the chain is ok OR the caller
 * forces it — load into storage. Returns the verification so the UI can warn.
 *
 * @param force when `true`, load even if the chain is broken (user chose to
 *              proceed per REQ-9.2 AC2). When `false` (default), a broken chain
 *              returns without writing anything.
 */
export async function importProject(
  json: string,
  photosZip: Uint8Array,
  storage: Storage,
  options: { force?: boolean; hashFn?: Sha256 } = {},
): Promise<ImportParsed & { committed: boolean }> {
  const hashFn = options.hashFn ?? webCryptoSha256;
  const { project, verification } = await parseAndVerifyImport(json, hashFn);

  if (!verification.ok && !options.force) {
    return { project, verification, committed: false };
  }

  await loadImportIntoStorage(project, photosZip, storage);
  return { project, verification, committed: true };
}

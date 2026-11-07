/**
 * Project export / import serialisation (design §9, REQ-9.1–REQ-9.3).
 *
 * These are pure functions over the project data — no IndexedDB, no ZIP, no
 * network. They produce and parse the single JSON document that carries the
 * full project: metadata, plan sheets + areas, the full diary with hashes,
 * photo metadata (IDs, EXIF, plan-area links — never the blobs), the
 * checklist, the engine config, and the last ghost-hunt findings.
 *
 * The ZIP side (photo blobs) lives in `src/adapters/exportImport.ts`; the
 * hash-chain verification that must run before export / after import is also
 * wired there so these functions stay side-effect-free and easy to
 * property-test (P6).
 *
 * ## Round-trip guarantee (REQ-9.3)
 *
 * `parseImport(serializeForExport(p))` reproduces `p` field-for-field,
 * including every diary entry's `hash` and `previousHash`. Re-exporting an
 * imported project yields a byte-identical JSON (excluding the export
 * timestamp), because:
 *  - the payload is the `Project` itself (no lossy reshaping), and
 *  - keys are emitted in a deterministic, sorted order.
 */
import stableStringify from "fast-json-stable-stringify";
import type { Project } from "@/domain/types";

/** Current export-format version. Bumped only on a breaking schema change. */
export const EXPORT_FORMAT_VERSION = 1;

/**
 * The on-disk shape of an exported project JSON.
 *
 * `exportedAt` is informational only and is explicitly excluded from the
 * byte-identical re-export guarantee (REQ-9.3 AC2).
 */
export interface ExportDocument {
  formatVersion: number;
  exportedAt: string;
  project: Project;
}

/**
 * Serialise a project to the export JSON string.
 *
 * The payload is the project verbatim; keys are emitted in a deterministic
 * sorted order so that re-exporting an imported project is byte-identical
 * (apart from `exportedAt`). `exportedAt` defaults to "now" but is injectable
 * so tests can pin it.
 *
 * NOTE: this function does **not** verify the hash chain. The export *flow*
 * (`exportProject` in the adapter) runs verification first and aborts on
 * failure (REQ-2.4, REQ-9.1 AC3).
 */
export function serializeForExport(
  project: Project,
  exportedAt: string = new Date().toISOString(),
): string {
  const doc: ExportDocument = {
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt,
    project,
  };
  // stableStringify sorts keys recursively and omits `undefined`, so the
  // output is deterministic across runs and independent of insertion order.
  return stableStringify(doc);
}

/** Thrown when an import JSON cannot be read as a valid project document. */
export class ImportParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportParseError";
  }
}

/**
 * Parse an export JSON string back into a `Project`.
 *
 * Validates the envelope shape and the presence of the required top-level
 * project fields. Throws `ImportParseError` with a human-readable reason on
 * malformed input (REQ-9.2 AC1; the UI surfaces the message). Does **not**
 * verify the hash chain — that is the import *flow*'s responsibility so the
 * user can be asked whether to proceed on a broken chain (REQ-9.2 AC2).
 */
export function parseImport(json: string): Project {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    throw new ImportParseError(`Could not read project file: ${String(err)}`);
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new ImportParseError(
      "Could not read project file: expected a JSON object.",
    );
  }

  const doc = parsed as Partial<ExportDocument>;
  if (typeof doc.formatVersion !== "number") {
    throw new ImportParseError(
      "Could not read project file: missing format version.",
    );
  }
  if (doc.formatVersion !== EXPORT_FORMAT_VERSION) {
    throw new ImportParseError(
      `Unsupported export format version ${doc.formatVersion} (expected ${EXPORT_FORMAT_VERSION}).`,
    );
  }

  const project = doc.project;
  if (typeof project !== "object" || project === null) {
    throw new ImportParseError(
      "Could not read project file: missing project data.",
    );
  }

  assertProjectShape(project as unknown as Record<string, unknown>);
  return project as Project;
}

/**
 * Minimal structural validation of a parsed project. We check the required
 * top-level fields are present and of the right broad kind; deeper validation
 * is the engine's / chain verifier's job.
 */
function assertProjectShape(p: Record<string, unknown>): void {
  const missing = (field: string): never => {
    throw new ImportParseError(
      `Could not read project file: missing or invalid "${field}".`,
    );
  };

  if (typeof p.meta !== "object" || p.meta === null) missing("meta");
  const meta = p.meta as Record<string, unknown>;
  if (typeof meta.projectId !== "string") missing("meta.projectId");

  if (!Array.isArray(p.planSheets)) missing("planSheets");
  if (!Array.isArray(p.entries)) missing("entries");
  if (!Array.isArray(p.photos)) missing("photos");
  if (!Array.isArray(p.checks)) missing("checks");
  if (!Array.isArray(p.findings)) missing("findings");
}

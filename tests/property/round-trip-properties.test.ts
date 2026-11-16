import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { buildEntry } from "@/diary/entryBuilder";
import { fakeSha256 } from "@/diary/hash";
import { verifyChain } from "@/diary/verifyChain";
import {
  EXPORT_FORMAT_VERSION,
  ImportParseError,
  parseImport,
  serializeForExport,
} from "@/diary/serialize";
import {
  exportProject,
  importProject,
  parseAndVerifyImport,
} from "@/adapters/exportImport";
import type { Storage } from "@/adapters/interfaces";
import type {
  Check,
  DiaryEntry,
  EntryInput,
  PhotoMeta,
  Project,
} from "@/domain/types";

/**
 * P6 — Round-trip export/import preserves data (design §8, REQ-9.3).
 *
 *   exported   = serializeForExport(project)
 *   reimported = parseImport(exported)
 *   reimported.entries === project.entries  (hashes included)
 *   reimported.photos  === project.photos
 *   reimported.checks  === project.checks
 *   verifyChain(reimported.entries).ok === true
 *
 * We build a *valid* chain with the real builder (fakeSha256 for speed) so the
 * hashes are genuine, then round-trip the whole project through the JSON
 * serialiser and the ZIP export/import adapter.
 */

// ── In-memory fakes for the adapter side ─────────────────

/** Minimal in-memory Storage fake (project record + photo blob map). */
class InMemoryStorage implements Storage {
  private projectRecord: Project | null = null;
  private readonly blobs = new Map<string, Blob>();

  loadProject(): Promise<Project | null> {
    return Promise.resolve(this.projectRecord);
  }
  saveProject(project: Project): Promise<void> {
    this.projectRecord = project;
    return Promise.resolve();
  }
  getPhotoBlob(photoId: string): Promise<Blob | null> {
    return Promise.resolve(this.blobs.get(photoId) ?? null);
  }
  putPhotoBlob(photoId: string, blob: Blob): Promise<void> {
    this.blobs.set(photoId, blob);
    return Promise.resolve();
  }
  getAllPhotoIds(): Promise<string[]> {
    return Promise.resolve([...this.blobs.keys()]);
  }
  deletePhotoBlob(photoId: string): Promise<void> {
    this.blobs.delete(photoId);
    return Promise.resolve();
  }
}

// ── Generators ───────────────────────────────────────────

const fcEntryInput: fc.Arbitrary<EntryInput> = fc.record({
  date: fc.string({ minLength: 1, maxLength: 20 }),
  author: fc.constantFrom("owner" as const, "contractor" as const),
  personnel: fc.string({ maxLength: 50 }),
  workPerformed: fc.string({ maxLength: 200 }),
  deliveries: fc.string({ maxLength: 200 }),
  problems: fc.string({ maxLength: 200 }),
  note: fc.string({ maxLength: 200 }),
  areaIds: fc.array(fc.string({ minLength: 1, maxLength: 10 }), { maxLength: 5 }),
  photoIds: fc.array(fc.string({ minLength: 1, maxLength: 10 }), { maxLength: 5 }),
});

const fcPhoto: fc.Arbitrary<PhotoMeta> = fc
  .record({
    fileName: fc.string({ minLength: 1, maxLength: 20 }),
    capturedAt: fc.option(
      fc.date({ min: new Date("2025-01-01"), max: new Date("2025-12-31") }).map((d) =>
        d.toISOString(),
      ),
      { nil: undefined },
    ),
    capturedAtSource: fc.constantFrom("exif" as const, "import" as const),
    gps: fc.option(
      fc.record({
        lat: fc.float({ min: 47, max: 49, noNaN: true }),
        lng: fc.float({ min: 15, max: 17, noNaN: true }),
      }),
      { nil: undefined },
    ),
    areaIds: fc.array(fc.string({ minLength: 1, maxLength: 10 }), { maxLength: 3 }),
    width: fc.integer({ min: 100, max: 4000 }),
    height: fc.integer({ min: 100, max: 4000 }),
  })
  .map((p) => ({
    ...p,
    // photoId assigned deterministically below
    photoId: "placeholder",
    importedAt: "2025-01-01T00:00:00.000Z",
  }));

const fcCheck: fc.Arbitrary<Check> = fc
  .record({
    description: fc.string({ minLength: 1, maxLength: 50 }),
    planAreaId: fc.string({ minLength: 1, maxLength: 10 }),
    coveringWork: fc.string({ minLength: 1, maxLength: 30 }),
    reference: fc.option(
      fc.record({
        document: fc.string({ minLength: 1, maxLength: 20 }),
        edition: fc.string({ minLength: 1, maxLength: 10 }),
        issuer: fc.string({ minLength: 1, maxLength: 20 }),
        reviewedAt: fc.string({ minLength: 1, maxLength: 10 }),
        url: fc.option(fc.string({ maxLength: 50 }), { nil: undefined }),
      }),
      { nil: undefined },
    ),
  })
  .map((c) => ({ ...c, checkId: "placeholder" }));

/** Build a valid Project: real hash chain + unique IDs for photos/checks. */
async function buildProject(
  inputs: EntryInput[],
  photoSpecs: PhotoMeta[],
  checkSpecs: Check[],
): Promise<Project> {
  const entries: DiaryEntry[] = [];
  let prev: DiaryEntry | null = null;
  for (const input of inputs) {
    const entry = await buildEntry(input, prev, fakeSha256);
    entries.push(entry);
    prev = entry;
  }

  const photos: PhotoMeta[] = photoSpecs.map((p, i) => ({
    ...p,
    photoId: `photo-${i}`,
  }));

  const checks: Check[] = checkSpecs.map((c, i) => ({
    ...c,
    checkId: `check-${i}`,
  }));

  return {
    meta: {
      projectId: "round-trip-test",
      name: "Round-trip Test Project",
      location: { lat: 48.305, lng: 16.343, label: "Klosterneuburg" },
      isDemo: false,
      createdAt: "2025-01-01T00:00:00.000Z",
    },
    planSheets: [
      {
        sheetId: "sheet-0",
        sheetNumber: "A.01",
        title: "Plan",
        pdfFileName: "plan.pdf",
        areas: [
          {
            areaId: "area-0",
            label: "Room",
            polygon: [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
            ],
            fillColour: "#3b82f640",
          },
        ],
      },
    ],
    entries,
    photos,
    checks,
    findings: [],
  };
}

/** A deterministic fake blob source keyed by photoId. */
function blobSourceFor(photos: PhotoMeta[]) {
  const map = new Map<string, Blob>();
  for (const p of photos) {
    map.set(p.photoId, new Blob([new Uint8Array([1, 2, 3, p.width & 0xff])]));
  }
  return {
    getPhotoBlob: (photoId: string) => Promise.resolve(map.get(photoId) ?? null),
    map,
  };
}

describe("P6 — round-trip export/import preserves data", () => {
  it(
    "serialize → parse preserves entries (with hashes), photos, checks; chain stays valid",
    { timeout: 60000 },
    async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fcEntryInput, { minLength: 1, maxLength: 20 }),
          fc.array(fcPhoto, { maxLength: 10 }),
          fc.array(fcCheck, { maxLength: 5 }),
          async (inputs, photoSpecs, checkSpecs) => {
            const project = await buildProject(inputs, photoSpecs, checkSpecs);

            const exported = serializeForExport(project, "2025-06-01T00:00:00.000Z");
            const reimported = parseImport(exported);

            // Data preserved field-for-field, hashes included.
            expect(reimported.entries).toEqual(project.entries);
            expect(reimported.photos).toEqual(project.photos);
            expect(reimported.checks).toEqual(project.checks);
            expect(reimported.planSheets).toEqual(project.planSheets);
            expect(reimported.meta).toEqual(project.meta);

            // Re-imported chain verifies.
            const v = await verifyChain(reimported.entries, fakeSha256);
            expect(v.ok).toBe(true);

            // Re-export is byte-identical (same pinned timestamp).
            const reExported = serializeForExport(
              reimported,
              "2025-06-01T00:00:00.000Z",
            );
            expect(reExported).toBe(exported);
            return true;
          },
        ),
        { numRuns: 1000 },
      );
    },
  );

  it(
    "full ZIP export → import round-trips project data and photo blobs",
    { timeout: 60000 },
    async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fcEntryInput, { minLength: 1, maxLength: 8 }),
          fc.array(fcPhoto, { minLength: 1, maxLength: 6 }),
          fc.array(fcCheck, { maxLength: 3 }),
          async (inputs, photoSpecs, checkSpecs) => {
            const project = await buildProject(inputs, photoSpecs, checkSpecs);
            const blobs = blobSourceFor(project.photos);

            const result = await exportProject(
              project,
              blobs,
              fakeSha256,
              "2025-06-01T00:00:00.000Z",
            );
            if (!result.ok) return false;

            const storage = new InMemoryStorage();
            const { committed, verification } = await importProject(
              result.json,
              result.photosZip,
              storage,
              { hashFn: fakeSha256 },
            );
            expect(committed).toBe(true);
            expect(verification.ok).toBe(true);

            const loaded = await storage.loadProject();
            expect(loaded).toEqual(project);

            // Every photo blob is restored byte-for-byte.
            for (const photo of project.photos) {
              const original = blobs.map.get(photo.photoId)!;
              const restored = await storage.getPhotoBlob(photo.photoId);
              expect(restored).not.toBeNull();
              const a = new Uint8Array(await original.arrayBuffer());
              const b = new Uint8Array(await restored!.arrayBuffer());
              expect([...b]).toEqual([...a]);
            }
            return true;
          },
        ),
        { numRuns: 200 },
      );
    },
  );
});

// ── Unit coverage of the serialiser and flows (REQ-9.1, REQ-9.2, REQ-2.4) ──

describe("serializeForExport / parseImport (unit)", () => {
  it("round-trips a hand-built project", async () => {
    const project = await buildProject(
      [
        {
          date: "2025-09-01",
          author: "owner",
          personnel: "Max",
          workPerformed: "Demolition",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: ["area-0"],
          photoIds: [],
        },
      ],
      [],
      [],
    );
    const json = serializeForExport(project, "2025-06-01T00:00:00.000Z");
    const back = parseImport(json);
    expect(back).toEqual(project);
  });

  it("embeds the current format version", async () => {
    const project = await buildProject(
      [
        {
          date: "2025-09-01",
          author: "owner",
          personnel: "",
          workPerformed: "",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: [],
          photoIds: [],
        },
      ],
      [],
      [],
    );
    const doc = JSON.parse(serializeForExport(project));
    expect(doc.formatVersion).toBe(EXPORT_FORMAT_VERSION);
  });

  it("throws ImportParseError on unreadable JSON", () => {
    expect(() => parseImport("{ not json")).toThrow(ImportParseError);
  });

  it("throws ImportParseError on a wrong format version", () => {
    const bad = JSON.stringify({ formatVersion: 999, project: {} });
    expect(() => parseImport(bad)).toThrow(/Unsupported export format/);
  });

  it("throws ImportParseError when required fields are missing", () => {
    const bad = JSON.stringify({
      formatVersion: EXPORT_FORMAT_VERSION,
      project: { meta: { projectId: "x" } },
    });
    expect(() => parseImport(bad)).toThrow(ImportParseError);
  });
});

describe("export flow aborts on a broken chain (REQ-2.4)", () => {
  it("returns ok:false with the verification result and no files", async () => {
    const project = await buildProject(
      [
        {
          date: "2025-09-01",
          author: "owner",
          personnel: "",
          workPerformed: "work",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: [],
          photoIds: [],
        },
      ],
      [],
      [],
    );
    // Tamper: change a content field without recomputing the hash.
    const tampered: Project = {
      ...project,
      entries: project.entries.map((e, i) =>
        i === 0 ? { ...e, workPerformed: "changed" } : e,
      ),
    };
    const blobs = { getPhotoBlob: () => Promise.resolve(null) };
    const result = await exportProject(tampered, blobs, fakeSha256);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.verification.ok).toBe(false);
      expect(result.verification.tamperedEntries.length).toBeGreaterThan(0);
    }
  });
});

describe("import flow on a broken chain (REQ-9.2 AC2)", () => {
  it("does not commit unless forced, and reports the broken chain", async () => {
    const project = await buildProject(
      [
        {
          date: "2025-09-01",
          author: "owner",
          personnel: "",
          workPerformed: "work",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: [],
          photoIds: [],
        },
      ],
      [],
      [],
    );
    const tampered: Project = {
      ...project,
      entries: project.entries.map((e, i) =>
        i === 0 ? { ...e, workPerformed: "changed" } : e,
      ),
    };
    const json = serializeForExport(tampered, "2025-06-01T00:00:00.000Z");

    // Verify-only: reports broken chain.
    const parsed = await parseAndVerifyImport(json, fakeSha256);
    expect(parsed.verification.ok).toBe(false);

    const storage = new InMemoryStorage();
    const notForced = await importProject(json, new Uint8Array(), storage, {
      hashFn: fakeSha256,
    });
    expect(notForced.committed).toBe(false);
    expect(await storage.loadProject()).toBeNull();

    // Forced: commits despite the broken chain.
    const forced = await importProject(json, new Uint8Array(), storage, {
      hashFn: fakeSha256,
      force: true,
    });
    expect(forced.committed).toBe(true);
    expect(await storage.loadProject()).not.toBeNull();
  });
});


describe("ifMissed and advice survive export/import (REQ-P6.1 AC4)", () => {
  const ifMissed = {
    now: "Ask the plumber for the signed pressure-test record.",
    later: "A leak under finished tiles means opening the floor.",
  };

  async function projectWithAdvice(): Promise<Project> {
    const base = await buildProject(
      [
        {
          date: "2025-09-01",
          author: "owner",
          personnel: "",
          workPerformed: "Screed poured",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: ["area-0"],
          photoIds: [],
        },
      ],
      [],
      [
        {
          checkId: "placeholder",
          description: "Pressure test",
          planAreaId: "area-0",
          coveringWork: "Screed pour",
          ifMissed,
        },
      ],
    );
    return {
      ...base,
      findings: [
        {
          findingId: "missing-evidence-before-coverup:check-0:area-0",
          ruleId: "missing-evidence-before-coverup",
          type: "missing-evidence-before-coverup",
          severity: "covered",
          title: "t",
          description: "d",
          sources: [{ kind: "check", checkId: "check-0" }],
          whatToDoNow: "generic now",
          whyCheaperNow: "generic why",
          advice: { ...ifMissed },
        },
      ],
    };
  }

  it("keeps Check.ifMissed and Finding.advice through JSON export/import", async () => {
    const project = await projectWithAdvice();
    const back = parseImport(serializeForExport(project, "2025-06-01T00:00:00.000Z"));
    expect(back.checks[0]!.ifMissed).toEqual(ifMissed);
    expect(back.findings[0]!.advice).toEqual(ifMissed);
    expect(back).toEqual(project);
  });

  it("keeps them through the ZIP export/import flow", async () => {
    const project = await projectWithAdvice();
    const result = await exportProject(
      project,
      { getPhotoBlob: () => Promise.resolve(null) },
      fakeSha256,
      "2025-06-01T00:00:00.000Z",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const storage = new InMemoryStorage();
    await importProject(result.json, result.photosZip, storage, { hashFn: fakeSha256 });
    const loaded = await storage.loadProject();
    expect(loaded!.checks[0]!.ifMissed).toEqual(ifMissed);
    expect(loaded!.findings[0]!.advice).toEqual(ifMissed);
  });
});

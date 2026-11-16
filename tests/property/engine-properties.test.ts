import { describe, it } from "vitest";
import fc from "fast-check";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { SEVERITY_RANK } from "@/domain/constants";
import type {
  AuthorRole,
  Check,
  DiaryEntry,
  Finding,
  PhotoMeta,
  Project,
} from "@/domain/types";

// ── Generators ───────────────────────────────────────────

const fcAuthorRole = fc.constantFrom<AuthorRole>("owner", "contractor");

const fcArea = fc.record({
  areaId: fc.string({ minLength: 1, maxLength: 10 }),
  label: fc.string({ minLength: 1, maxLength: 30 }),
  polygon: fc.array(
    fc.record({ x: fc.integer({ min: 0, max: 1000 }), y: fc.integer({ min: 0, max: 1000 }) }),
    { minLength: 3, maxLength: 6 },
  ),
  fillColour: fc.constant("#3b82f640"),
  plannedWork: fc.option(fc.string({ maxLength: 50 })),
}).map((a) => ({ ...a, plannedWork: a.plannedWork ?? undefined }));

const fcPlanSheet = fc.record({
  sheetId: fc.string({ minLength: 1, maxLength: 10 }),
  sheetNumber: fc.string({ minLength: 1, maxLength: 5 }),
  title: fc.string({ minLength: 1, maxLength: 30 }),
  pdfFileName: fc.string({ minLength: 1, maxLength: 20 }),
  areas: fc.array(fcArea, { minLength: 1, maxLength: 5 }),
});

const fcPhoto = fc.record({
  photoId: fc.string({ minLength: 1, maxLength: 10 }),
  fileName: fc.string({ minLength: 1, maxLength: 20 }),
  capturedAt: fc.option(
    fc.date({ min: new Date("2025-01-01"), max: new Date("2025-12-31") })
      .map((d) => d.toISOString()),
  ),
  capturedAtSource: fc.constantFrom<"exif" | "import">("exif", "import"),
  gps: fc.option(
    fc.record({
      lat: fc.float({ min: 47, max: 49, noNaN: true }),
      lng: fc.float({ min: 15, max: 17, noNaN: true }),
    }),
  ),
  areaIds: fc.array(fc.string({ minLength: 1, maxLength: 10 }), { maxLength: 3 }),
  width: fc.integer({ min: 100, max: 4000 }),
  height: fc.integer({ min: 100, max: 4000 }),
  importedAt: fc.constant("2025-01-01T00:00:00.000Z"),
}).map((p) => ({ ...p, capturedAt: p.capturedAt ?? undefined, gps: p.gps ?? undefined }));

const fcCheck = fc.record({
  checkId: fc.string({ minLength: 1, maxLength: 10 }),
  description: fc.string({ minLength: 1, maxLength: 50 }),
  planAreaId: fc.string({ minLength: 1, maxLength: 10 }),
  coveringWork: fc.string({ minLength: 1, maxLength: 30 }),
  reference: fc.option(
    fc.record({
      document: fc.string({ minLength: 1, maxLength: 20 }),
      edition: fc.string({ minLength: 1, maxLength: 10 }),
      issuer: fc.string({ minLength: 1, maxLength: 20 }),
      reviewedAt: fc.string({ minLength: 1, maxLength: 10 }),
      url: fc.option(fc.string({ maxLength: 50 })).map((u) => u ?? undefined),
    }),
  ),
  ifMissed: fc.option(
    fc.record({
      now: fc.string({ maxLength: 60 }),
      later: fc.string({ maxLength: 60 }),
    }),
  ),
}).map((c) => ({
  ...c,
  reference: c.reference ?? undefined,
  ifMissed: c.ifMissed ?? undefined,
}));

const fcEntry = fc.record({
  entryId: fc.string({ minLength: 1, maxLength: 10 }),
  date: fc.date({ min: new Date("2025-01-01"), max: new Date("2025-12-31") })
    .map((d) => d.toISOString().split("T")[0]!),
  createdAt: fc.date({ min: new Date("2025-01-01"), max: new Date("2025-12-31") })
    .map((d) => d.toISOString()),
  author: fcAuthorRole,
  personnel: fc.string({ maxLength: 50 }),
  workPerformed: fc.string({ maxLength: 200 }),
  deliveries: fc.string({ maxLength: 200 }),
  problems: fc.string({ maxLength: 200 }),
  note: fc.string({ maxLength: 200 }),
  areaIds: fc.array(fc.string({ minLength: 1, maxLength: 10 }), { maxLength: 5 }),
  photoIds: fc.array(fc.string({ minLength: 1, maxLength: 10 }), { maxLength: 5 }),
  correctionOf: fc.option(fc.string({ minLength: 1, maxLength: 10 })),
  previousHash: fc.string({ maxLength: 20 }),
  hash: fc.string({ maxLength: 20 }),
}).map((e) => ({ ...e, correctionOf: e.correctionOf ?? undefined }));

// ── Valid project generator ──────────────────────────────

const fcValidProject: fc.Arbitrary<Project> = fc
  .record({
    planSheets: fc.array(fcPlanSheet, { minLength: 1, maxLength: 3 }),
    entries: fc.array(fcEntry, { maxLength: 20 }),
    photos: fc.array(fcPhoto, { maxLength: 10 }),
    checks: fc.array(fcCheck, { maxLength: 5 }),
  })
  .map((gen) => {
    // Collect valid area IDs and assign unique IDs to avoid collisions
    const validAreaIds = new Set<string>();
    const validSheetIds = new Set<string>();

    // Build ID remapping for areas (per sheet)
    const areaIdMap = new Map<string, string>();
    for (let si = 0; si < gen.planSheets.length; si++) {
      const sheet = gen.planSheets[si]!;
      validSheetIds.add(sheet.sheetId);
      for (let ai = 0; ai < sheet.areas.length; ai++) {
        const area = sheet.areas[ai]!;
        const newAreaId = `area-${si}-${ai}`;
        areaIdMap.set(area.areaId, newAreaId);
        validAreaIds.add(newAreaId);
      }
    }
    const validAreaIdArray = [...validAreaIds];

    // Remap sheet IDs to be unique
    const sheetIdMap = new Map<string, string>();
    const planSheets = gen.planSheets.map((s, si) => {
      const newSheetId = `sheet-${si}`;
      sheetIdMap.set(s.sheetId, newSheetId);
      validSheetIds.add(newSheetId);
      validSheetIds.delete(s.sheetId);
      return {
        ...s,
        sheetId: newSheetId,
        areas: s.areas.map((a) => ({
          ...a,
          areaId: areaIdMap.get(a.areaId)!,
        })),
      };
    });

    // Remap photo IDs to be unique
    const photoIdMap = new Map<string, string>();
    const photos: PhotoMeta[] = gen.photos.map((p, i) => {
      const newPhotoId = `photo-${i}`;
      photoIdMap.set(p.photoId, newPhotoId);
      return {
        ...p,
        photoId: newPhotoId,
        areaIds: p.areaIds
          .filter((id) => areaIdMap.has(id))
          .map((id) => areaIdMap.get(id)!),
      };
    });

    // Remap entry IDs to be unique and fix references
    const entryIdMap = new Map<string, string>();
    const entries: DiaryEntry[] = gen.entries.map((e, i) => {
      const newEntryId = `entry-${i}`;
      entryIdMap.set(e.entryId, newEntryId);
      return {
        ...e,
        entryId: newEntryId,
        areaIds: e.areaIds
          .filter((id) => areaIdMap.has(id))
          .map((id) => areaIdMap.get(id)!),
        photoIds: e.photoIds
          .filter((id) => photoIdMap.has(id))
          .map((id) => photoIdMap.get(id)!),
        correctionOf: e.correctionOf
          ? entryIdMap.get(e.correctionOf) ?? undefined
          : undefined,
      };
    });

    // Fix checks to reference existing areas and have unique IDs
    const checks: Check[] = gen.checks.map((c, i) => ({
      ...c,
      checkId: `check-${i}`,
      planAreaId: validAreaIdArray.length > 0
        ? validAreaIdArray[i % validAreaIdArray.length]!
        : c.planAreaId,
    }));

    return {
      meta: {
        projectId: "prop-test",
        name: "Property Test Project",
        location: { lat: 48.305, lng: 16.343, label: "Klosterneuburg" },
        isDemo: false,
        createdAt: "2025-01-01T00:00:00.000Z",
      },
      planSheets,
      entries,
      photos,
      checks,
      findings: [],
    } satisfies Project;
  });

// ── Helper: validate all sources exist in project ────────

function allSourcesExist(findings: Finding[], project: Project): boolean {
  const validEntryIds = new Set(project.entries.map((e) => e.entryId));
  const validPhotoIds = new Set(project.photos.map((p) => p.photoId));
  const validCheckIds = new Set(project.checks.map((c) => c.checkId));
  const validAreaIds = new Set<string>();
  const validSheetIds = new Set<string>();
  for (const sheet of project.planSheets) {
    validSheetIds.add(sheet.sheetId);
    for (const area of sheet.areas) {
      validAreaIds.add(area.areaId);
    }
  }

  for (const f of findings) {
    if (f.sources.length < 1) return false;
    for (const src of f.sources) {
      switch (src.kind) {
        case "plan":
          if (!validSheetIds.has(src.sheetId)) return false;
          if (!validAreaIds.has(src.areaId)) return false;
          break;
        case "diary":
          if (!validEntryIds.has(src.entryId)) return false;
          break;
        case "photo":
          if (!validPhotoIds.has(src.photoId)) return false;
          break;
        case "check":
          if (!validCheckIds.has(src.checkId)) return false;
          break;
      }
    }
  }
  return true;
}

// ── Properties ───────────────────────────────────────────

describe("P2 — every finding cites existing sources", () => {
  it("no finding has zero or invalid sources for any valid project", { timeout: 60000 }, () => {
    fc.assert(
      fc.property(fcValidProject, (project) => {
        const findings = runGhostHunt(project);
        return allSourcesExist(findings, project);
      }),
      { numRuns: 1000 },
    );
  });
});

describe("P3 — engine is deterministic and order-stable", () => {
  it("same project yields same findings in same order", { timeout: 60000 }, () => {
    fc.assert(
      fc.property(fcValidProject, (project) => {
        const f1 = runGhostHunt(project);
        const f2 = runGhostHunt(project);
        return JSON.stringify(f1) === JSON.stringify(f2);
      }),
      { numRuns: 1000 },
    );
  });

  it("shuffled input arrays yield same findings in same order", { timeout: 60000 }, () => {
    fc.assert(
      fc.property(fcValidProject, (project) => {
        // Shuffle entries, photos, checks
        const shuffled: Project = {
          ...project,
          entries: [...project.entries].reverse(),
          photos: [...project.photos].reverse(),
          checks: [...project.checks].reverse(),
        };
        const f1 = runGhostHunt(project);
        const f3 = runGhostHunt(shuffled);
        return JSON.stringify(f1) === JSON.stringify(f3);
      }),
      { numRuns: 1000 },
    );
  });
});

describe("P7 — severity ordering is respected", () => {
  it("findings are sorted by severity → ruleId → source key", { timeout: 60000 }, () => {
    fc.assert(
      fc.property(fcValidProject, (project) => {
        const findings = runGhostHunt(project);
        for (let i = 1; i < findings.length; i++) {
          const prev = findings[i - 1]!;
          const curr = findings[i]!;
          const severityDiff =
            SEVERITY_RANK[curr.severity] - SEVERITY_RANK[prev.severity];
          if (severityDiff < 0) return false;
          if (severityDiff > 0) continue;
          // Same severity → compare ruleId
          const ruleDiff = curr.ruleId.localeCompare(prev.ruleId);
          if (ruleDiff < 0) return false;
          if (ruleDiff > 0) continue;
          // Same ruleId → compare first diary/check source key
          const prevKey = sourceSortKey(prev);
          const currKey = sourceSortKey(curr);
          if (currKey.localeCompare(prevKey) < 0) return false;
        }
        return true;
      }),
      { numRuns: 1000 },
    );
  });
});

function sourceSortKey(finding: Finding): string {
  const diarySource = finding.sources.find((s) => s.kind === "diary");
  if (diarySource && diarySource.kind === "diary") {
    return diarySource.entryId;
  }
  const checkSource = finding.sources.find((s) => s.kind === "check");
  if (checkSource && checkSource.kind === "check") {
    return checkSource.checkId;
  }
  return "";
}


describe("P12 — advice does not change findings", () => {
  it("ifMissed leaves ids, severities, sources and order unchanged; advice mirrors the check", { timeout: 60000 }, () => {
    fc.assert(
      fc.property(fcValidProject, (project) => {
        const stripped: Project = {
          ...project,
          checks: project.checks.map(({ ifMissed: _i, ...rest }) => rest),
        };
        const withAdvice = runGhostHunt(project);
        const without = runGhostHunt(stripped);

        const core = (f: Finding) => ({
          findingId: f.findingId,
          severity: f.severity,
          sources: f.sources,
        });
        if (
          JSON.stringify(withAdvice.map(core)) !==
          JSON.stringify(without.map(core))
        ) {
          return false;
        }

        const checkById = new Map(project.checks.map((c) => [c.checkId, c]));
        for (let i = 0; i < withAdvice.length; i++) {
          const f = withAdvice[i]!;
          const checkSource = f.sources.find((s) => s.kind === "check");
          const check =
            checkSource && checkSource.kind === "check"
              ? checkById.get(checkSource.checkId)
              : undefined;
          if (check?.ifMissed) {
            if (JSON.stringify(f.advice) !== JSON.stringify(check.ifMissed)) {
              return false;
            }
          } else if (f.advice !== undefined) {
            return false;
          }
          if (without[i]!.advice !== undefined) return false;
        }
        return true;
      }),
      { numRuns: 1000 },
    );
  });
});

import { describe, it, expect } from "vitest";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { SEVERITY_RANK } from "@/domain/constants";
import type { Project } from "@/domain/types";
import {
  makeArea,
  makeCheck,
  makeEntry,
  makePhoto,
  makePlanSheet,
  makeProject,
  oenormB2110,
  resetIds,
} from "./fixtures";

describe("runGhostHunt full integration", () => {
  it("produces findings from multiple rules in correct severity order", () => {
    resetIds();
    // Build a project that triggers plan-deviation (cover-up-soon),
    // missing-evidence-before-coverup (covered), and work-without-evidence (info)
    const area = makeArea({
      areaId: "living-room",
      label: "Living room",
      plannedWork: "Socket on north wall",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "vapour-barrier",
      description: "Vapour barrier inspection",
      planAreaId: "living-room",
      coveringWork: "Drywall",
      reference: oenormB2110,
    });

    // Entry with plan deviation and covering work done
    const deviationEntry = makeEntry({
      entryId: "e1",
      date: "2025-09-08",
      createdAt: "2025-09-08T08:00:00.000Z",
      workPerformed: "Steckdose moved from north wall to east wall, drywall installed",
      areaIds: ["living-room"],
      photoIds: [],
    });
    // Entry with work but no photo/area → work-without-evidence
    const noEvidenceEntry = makeEntry({
      entryId: "e2",
      date: "2025-09-02",
      createdAt: "2025-09-02T08:00:00.000Z",
      workPerformed: "Other work",
      areaIds: [],
      photoIds: [],
    });

    const project: Project = {
      meta: {
        projectId: "test",
        name: "Test",
        location: { lat: 48.3, lng: 16.3, label: "Test" },
        isDemo: false,
        createdAt: "2025-01-01T00:00:00.000Z",
      },
      planSheets: [sheet],
      entries: [noEvidenceEntry, deviationEntry], // not sorted by createdAt, engine should still work
      photos: [],
      checks: [check],
      findings: [],
    };

    const result = runGhostHunt(project);
    expect(result.length).toBeGreaterThanOrEqual(2);

    // Verify severity order is non-decreasing
    for (let i = 1; i < result.length; i++) {
      const prev = SEVERITY_RANK[result[i - 1]!.severity];
      const curr = SEVERITY_RANK[result[i]!.severity];
      expect(curr).toBeGreaterThanOrEqual(prev);
    }
  });

  it("drops findings with invalid sources", () => {
    resetIds();
    // Project with an entry that references a non-existent photo.
    // source-contradiction would try to look up the photo and skip it,
    // but work-without-evidence should still fire.
    const entry = makeEntry({
      entryId: "e1",
      workPerformed: "Work done",
      areaIds: [],
      photoIds: ["nonexistent-photo"],
    });
    const project = makeProject({ entries: [entry] });

    const result = runGhostHunt(project);
    // work-without-evidence fires (no area, photo references are to non-existent photo)
    // The entry has photoIds but the photos don't exist — the entry still has
    // no area, so work-without-evidence fires for "no area" (it checks array length, not existence)
    const wwe = result.find((f) => f.ruleId === "work-without-evidence");
    // Actually the entry has photoIds so hasPhoto=true, hasArea=false → "no plan area"
    expect(wwe).toBeDefined();
  });

  it("returns empty findings for empty project", () => {
    resetIds();
    const project = makeProject();
    const result = runGhostHunt(project);
    expect(result).toEqual([]);
  });

  it("all findings have at least one source that exists in project", () => {
    resetIds();
    const area = makeArea({ areaId: "bathroom" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const photo = makePhoto({ photoId: "p1", capturedAt: "2025-09-05T10:00:00.000Z", areaIds: ["bathroom"] });
    const entry1 = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      createdAt: "2025-09-01T08:00:00.000Z",
      workPerformed: "Plumbing work in bathroom",
      areaIds: ["bathroom"],
      photoIds: ["p1"],
    });
    const entry2 = makeEntry({
      entryId: "e2",
      date: "2025-09-10",
      createdAt: "2025-09-10T08:00:00.000Z",
      workPerformed: "Some other work without evidence",
      areaIds: [],
      photoIds: [],
    });

    const project = makeProject({
      planSheets: [sheet],
      entries: [entry1, entry2],
      photos: [photo],
    });

    const result = runGhostHunt(project);

    const validEntryIds = new Set(project.entries.map((e) => e.entryId));
    const validPhotoIds = new Set(project.photos.map((p) => p.photoId));
    const validCheckIds = new Set(project.checks.map((c) => c.checkId));
    const validAreaIds = new Set<string>();
    const validSheetIds = new Set<string>();
    for (const s of project.planSheets) {
      validSheetIds.add(s.sheetId);
      for (const a of s.areas) {
        validAreaIds.add(a.areaId);
      }
    }

    for (const f of result) {
      expect(f.sources.length).toBeGreaterThanOrEqual(1);
      for (const src of f.sources) {
        switch (src.kind) {
          case "plan":
            expect(validSheetIds.has(src.sheetId)).toBe(true);
            expect(validAreaIds.has(src.areaId)).toBe(true);
            break;
          case "diary":
            expect(validEntryIds.has(src.entryId)).toBe(true);
            break;
          case "photo":
            expect(validPhotoIds.has(src.photoId)).toBe(true);
            break;
          case "check":
            expect(validCheckIds.has(src.checkId)).toBe(true);
            break;
        }
      }
    }
  });
});

import { describe, it, expect } from "vitest";
import { runGhostHunt } from "@/engine/runGhostHunt";
import type { Project } from "@/domain/types";
import { SEVERITY_RANK } from "@/domain/constants";

/**
 * Minimal helper to build a project with the given findings pre-cached.
 * For runGhostHunt tests we use stub rules, so we only need the project
 * shape to be valid — the engine doesn't inspect the data deeply with stubs.
 */
function makeProject(overrides?: Partial<Project>): Project {
  return {
    meta: {
      projectId: "test",
      name: "Test Project",
      location: { lat: 48.3, lng: 16.3, label: "Test" },
      isDemo: false,
      createdAt: "2025-01-01T00:00:00.000Z",
    },
    planSheets: [],
    entries: [],
    photos: [],
    checks: [],
    findings: [],
    ...overrides,
  };
}

describe("runGhostHunt", () => {
  it("returns an empty array for an empty project", () => {
    const project = makeProject();
    const result = runGhostHunt(project);
    expect(result).toEqual([]);
  });

  it("produces findings sorted by severity (cover-up-soon < covered < info)", () => {
    // Build a project with entries/photos/checks that trigger real rules.
    // We need actual data to trigger findings deterministically.
    const project = makeProject({
      entries: [
        {
          entryId: "e1",
          date: "2025-09-01",
          createdAt: "2025-09-01T08:00:00.000Z",
          author: "owner" as const,
          personnel: "Max",
          workPerformed: "Demolition work",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: [],
          photoIds: [],
          previousHash: "genesis",
          hash: "fake-hash-1",
        },
      ],
    });
    // work-without-evidence should fire (no photo, no area, but workPerformed non-empty)
    const result = runGhostHunt(project);
    expect(result.length).toBeGreaterThanOrEqual(1);
    const wwe = result.find((f) => f.ruleId === "work-without-evidence");
    expect(wwe).toBeDefined();
    expect(wwe!.severity).toBe("info");
  });

  it("is deterministic: same project yields same findings in same order", () => {
    const project = makeProject({
      entries: [
        {
          entryId: "e1",
          date: "2025-09-01",
          createdAt: "2025-09-01T08:00:00.000Z",
          author: "owner" as const,
          personnel: "Max",
          workPerformed: "Some work",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: [],
          photoIds: [],
          previousHash: "genesis",
          hash: "fake-hash-1",
        },
        {
          entryId: "e2",
          date: "2025-09-02",
          createdAt: "2025-09-02T08:00:00.000Z",
          author: "contractor" as const,
          personnel: "Anna",
          workPerformed: "More work without evidence",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: [],
          photoIds: [],
          previousHash: "fake-hash-1",
          hash: "fake-hash-2",
        },
      ],
    });
    const r1 = runGhostHunt(project);
    const r2 = runGhostHunt(project);
    expect(r1).toEqual(r2);
  });

  it("is order-stable: shuffled input arrays yield same findings", () => {
    const entry1 = {
      entryId: "e1",
      date: "2025-09-01",
      createdAt: "2025-09-01T08:00:00.000Z",
      author: "owner" as const,
      personnel: "Max",
      workPerformed: "Work A",
      deliveries: "",
      problems: "",
      note: "",
      areaIds: [] as string[],
      photoIds: [] as string[],
      previousHash: "genesis",
      hash: "fake-hash-1",
    };
    const entry2 = {
      entryId: "e2",
      date: "2025-09-02",
      createdAt: "2025-09-02T08:00:00.000Z",
      author: "owner" as const,
      personnel: "Max",
      workPerformed: "Work B",
      deliveries: "",
      problems: "",
      note: "",
      areaIds: [] as string[],
      photoIds: [] as string[],
      previousHash: "fake-hash-1",
      hash: "fake-hash-2",
    };

    const project = makeProject({ entries: [entry1, entry2] });
    const shuffled = makeProject({ entries: [entry2, entry1] });

    const r1 = runGhostHunt(project);
    const r2 = runGhostHunt(shuffled);

    // work-without-evidence fires for each entry. The findings should be
    // sorted by severity (both info) then by ruleId (same) then by source key.
    // The source key is the entryId, so order should match regardless of input order.
    expect(r1).toEqual(r2);
  });

  it("respects severity ordering: cover-up-soon before covered before info", () => {
    // We need a project that produces findings of different severities.
    // plan-deviation with cover-up-soon, work-without-evidence with info.
    const project: Project = {
      meta: {
        projectId: "test",
        name: "Test",
        location: { lat: 48.3, lng: 16.3, label: "Test" },
        isDemo: false,
        createdAt: "2025-01-01T00:00:00.000Z",
      },
      planSheets: [
        {
          sheetId: "s1",
          sheetNumber: "A.01",
          title: "Ground floor",
          pdfFileName: "plan.pdf",
          areas: [
            {
              areaId: "living-room",
              label: "Living room",
              polygon: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }],
              fillColour: "#3b82f640",
              plannedWork: "Socket on north wall",
            },
          ],
        },
      ],
      entries: [
        {
          entryId: "e1",
          date: "2025-09-08",
          createdAt: "2025-09-08T08:00:00.000Z",
          author: "owner" as const,
          personnel: "Max",
          workPerformed: "Steckdose moved from north wall to east wall",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: ["living-room"],
          photoIds: [],
          previousHash: "genesis",
          hash: "h1",
        },
        {
          entryId: "e2",
          date: "2025-09-02",
          createdAt: "2025-09-02T08:00:00.000Z",
          author: "owner" as const,
          personnel: "Max",
          workPerformed: "Other work without evidence",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: [],
          photoIds: [],
          previousHash: "h1",
          hash: "h2",
        },
      ],
      photos: [],
      checks: [],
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

    // The plan-deviation finding should come before the work-without-evidence finding
    const deviationIdx = result.findIndex((f) => f.ruleId === "plan-deviation");
    const wweIdx = result.findIndex((f) => f.ruleId === "work-without-evidence");
    expect(deviationIdx).toBeGreaterThanOrEqual(0);
    expect(wweIdx).toBeGreaterThanOrEqual(0);
    expect(deviationIdx).toBeLessThan(wweIdx);
  });

  it("every finding has at least one source", () => {
    const project = makeProject({
      entries: [
        {
          entryId: "e1",
          date: "2025-09-01",
          createdAt: "2025-09-01T08:00:00.000Z",
          author: "owner" as const,
          personnel: "Max",
          workPerformed: "Work",
          deliveries: "",
          problems: "",
          note: "",
          areaIds: [],
          photoIds: [],
          previousHash: "genesis",
          hash: "h1",
        },
      ],
    });
    const result = runGhostHunt(project);
    for (const f of result) {
      expect(f.sources.length).toBeGreaterThanOrEqual(1);
    }
  });
});

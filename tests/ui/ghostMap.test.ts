import { describe, it, expect, beforeAll } from "vitest";
import fc from "fast-check";
import {
  affectedAreaId,
  ghostsByArea,
  markerAnchor,
  markerLabel,
  summarize,
  summaryLine,
} from "@/ui/ghosts/ghostMap";
import { affectedAreaLabel } from "@/ui/ghosts/findingView";
import { SEVERITY_RANK } from "@/domain/constants";
import { buildDemoProject } from "@/demo/demoData";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { webCryptoSha256 } from "@/diary/hash";
import type {
  DiaryEntry,
  Finding,
  Project,
  Severity,
  SourceRef,
} from "@/domain/types";

// ── Small fixture project ────────────────────────────────

function entry(entryId: string, areaIds: string[]): DiaryEntry {
  return {
    entryId,
    date: "2025-09-08",
    createdAt: "2025-09-08T08:00:00.000Z",
    author: "owner",
    personnel: "",
    workPerformed: "work",
    deliveries: "",
    problems: "",
    note: "",
    areaIds,
    photoIds: [],
    previousHash: "genesis",
    hash: `h-${entryId}`,
  };
}

function fixture(): Project {
  const sq = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 50 },
    { x: 0, y: 50 },
  ];
  const area = (areaId: string, label: string) => ({
    areaId,
    label,
    polygon: sq,
    fillColour: "#111",
  });
  return {
    meta: {
      projectId: "p",
      name: "T",
      location: { lat: 48, lng: 16, label: "x" },
      isDemo: false,
      createdAt: "2025-09-01T00:00:00.000Z",
    },
    planSheets: [
      {
        sheetId: "s1",
        sheetNumber: "A.01",
        title: "One",
        pdfFileName: "a.pdf",
        areas: [area("a1", "Living"), area("a2", "Bath"), area("a3", "Kitchen")],
      },
      {
        sheetId: "s2",
        sheetNumber: "A.02",
        title: "Two",
        pdfFileName: "b.pdf",
        areas: [area("a4", "Sockets"), area("a5", "Outlets")],
      },
    ],
    entries: [
      entry("e1", ["a1"]),
      entry("e2", ["a3", "a1"]),
      entry("e3", []),
      entry("e4", ["gone"]),
    ],
    photos: [],
    checks: [
      {
        checkId: "c1",
        description: "Check one",
        planAreaId: "a2",
        coveringWork: "Screed",
      },
      {
        checkId: "c2",
        description: "Check two",
        planAreaId: "gone",
        coveringWork: "Drywall",
      },
    ],
    findings: [],
  };
}

function finding(
  id: string,
  severity: Severity,
  sources: SourceRef[],
): Finding {
  return {
    findingId: id,
    ruleId: "r",
    type: "t",
    severity,
    title: id,
    description: id,
    sources,
    whatToDoNow: "x",
    whyCheaperNow: "y",
  };
}

const plan = (sheetId: string, areaId: string): SourceRef => ({ kind: "plan", sheetId, areaId });
const check = (checkId: string): SourceRef => ({ kind: "check", checkId });
const diary = (entryId: string): SourceRef => ({ kind: "diary", entryId });
const photo = (photoId: string): SourceRef => ({ kind: "photo", photoId });

// ── affectedAreaId ───────────────────────────────────────

describe("affectedAreaId (REQ-P8.1 AC4)", () => {
  const p = fixture();

  it("prefers a plan source", () => {
    const f = finding("f", "info", [diary("e1"), check("c1"), plan("s2", "a4")]);
    expect(affectedAreaId(p, f)).toBe("a4");
  });

  it("falls back to the area of a check source", () => {
    const f = finding("f", "info", [diary("e1"), check("c1")]);
    expect(affectedAreaId(p, f)).toBe("a2");
  });

  it("falls back to the first area of a diary entry", () => {
    const f = finding("f", "info", [diary("e2")]);
    expect(affectedAreaId(p, f)).toBe("a3");
  });

  it("skips sources whose area does not exist", () => {
    expect(affectedAreaId(p, finding("f", "info", [check("c2"), diary("e1")]))).toBe("a1");
  });

  it("is null when no area can be derived", () => {
    expect(affectedAreaId(p, finding("f", "info", [diary("e3")]))).toBeNull();
    expect(affectedAreaId(p, finding("f", "info", [diary("e4")]))).toBeNull();
    expect(affectedAreaId(p, finding("f", "info", [photo("x")]))).toBeNull();
  });

  it("agrees with affectedAreaLabel", () => {
    const sources: SourceRef[][] = [
      [plan("s1", "a1")],
      [check("c1")],
      [diary("e2")],
      [diary("e3")],
      [check("c2"), diary("e1")],
      [photo("x")],
    ];
    for (const s of sources) {
      const f = finding("f", "info", s);
      const id = affectedAreaId(p, f);
      const label = affectedAreaLabel(p, f);
      const expected =
        id === null
          ? null
          : p.planSheets.flatMap((sh) => sh.areas).find((a) => a.areaId === id)?.label;
      expect(label).toBe(expected);
    }
  });
});

// ── ghostsByArea ─────────────────────────────────────────

describe("ghostsByArea", () => {
  it("groups findings per area with count, worst severity and ids", () => {
    const p = fixture();
    const fs = [
      finding("f1", "info", [plan("s1", "a1")]),
      finding("f2", "covered", [diary("e1")]),
      finding("f3", "cover-up-soon", [check("c1")]),
      finding("f4", "info", [diary("e3")]),
    ];
    const { byArea, unassigned } = ghostsByArea(p, fs);
    expect(byArea).toEqual([
      { areaId: "a1", sheetId: "s1", count: 2, worst: "covered", findingIds: ["f1", "f2"] },
      { areaId: "a2", sheetId: "s1", count: 1, worst: "cover-up-soon", findingIds: ["f3"] },
    ]);
    expect(unassigned.map((f) => f.findingId)).toEqual(["f4"]);
  });

  it("orders areas by sheet, then by area order in the project", () => {
    const p = fixture();
    const fs = [
      finding("f1", "info", [plan("s2", "a5")]),
      finding("f2", "info", [plan("s2", "a4")]),
      finding("f3", "info", [plan("s1", "a3")]),
      finding("f4", "info", [plan("s1", "a1")]),
    ];
    expect(ghostsByArea(p, fs).byArea.map((g) => g.areaId)).toEqual(["a1", "a3", "a4", "a5"]);
  });

  it("returns nothing for no findings", () => {
    expect(ghostsByArea(fixture(), [])).toEqual({ byArea: [], unassigned: [] });
  });
});

// ── summary ──────────────────────────────────────────────

describe("summarize and summaryLine (REQ-P8.3)", () => {
  it("counts per severity", () => {
    const fs = [
      finding("1", "covered", [diary("e1")]),
      finding("2", "covered", [diary("e1")]),
      finding("3", "info", [diary("e1")]),
      finding("4", "cover-up-soon", [diary("e1")]),
    ];
    expect(summarize(fs)).toEqual({ total: 4, covered: 2, coverUpSoon: 1, info: 1 });
  });

  it("writes the sentence of the requirement", () => {
    expect(summaryLine({ total: 4, covered: 2, coverUpSoon: 0, info: 2 })).toBe(
      "4 ghosts: 2 already covered, 0 about to be covered, 2 to clarify.",
    );
  });

  it("uses the singular for one ghost", () => {
    expect(summaryLine({ total: 1, covered: 0, coverUpSoon: 1, info: 0 })).toBe(
      "1 ghost: 0 already covered, 1 about to be covered, 0 to clarify.",
    );
  });

  it("says so when there are no findings", () => {
    expect(summaryLine({ total: 0, covered: 0, coverUpSoon: 0, info: 0 })).toBe(
      "No ghosts found. That is not proof there are none: only the recorded checks were compared.",
    );
  });
});

// ── marker text and position ─────────────────────────────

describe("markerLabel", () => {
  it("names count, area and worst severity in words", () => {
    expect(markerLabel("Bathroom", 2, "covered")).toBe("2 ghosts in Bathroom, worst: covered");
    expect(markerLabel("Kitchen", 1, "info")).toBe("1 ghost in Kitchen, worst: info");
    expect(markerLabel("Living room", 3, "cover-up-soon")).toBe(
      "3 ghosts in Living room, worst: cover-up soon",
    );
  });
});

describe("markerAnchor", () => {
  const rect = [
    { x: 100, y: 200 },
    { x: 300, y: 200 },
    { x: 300, y: 400 },
    { x: 100, y: 400 },
  ];

  it("sits 14 points inside the top-right corner, as a share of the page", () => {
    const a = markerAnchor(rect, 800, 600);
    expect(a.xPct).toBeCloseTo(((300 - 14) / 800) * 100, 6);
    expect(a.yPct).toBeCloseTo(((200 + 14) / 600) * 100, 6);
  });

  it("stays inside a box smaller than the inset", () => {
    const tiny = [
      { x: 10, y: 10 },
      { x: 20, y: 10 },
      { x: 20, y: 18 },
      { x: 10, y: 18 },
    ];
    const a = markerAnchor(tiny, 100, 100);
    expect(a.xPct).toBeGreaterThanOrEqual(10);
    expect(a.xPct).toBeLessThanOrEqual(20);
    expect(a.yPct).toBeGreaterThanOrEqual(10);
    expect(a.yPct).toBeLessThanOrEqual(18);
  });
});

// ── Properties P13 and P14 ───────────────────────────────

const possibleSources: SourceRef[] = [
  plan("s1", "a1"),
  plan("s1", "a2"),
  plan("s2", "a4"),
  plan("s2", "a5"),
  check("c1"),
  check("c2"),
  diary("e1"),
  diary("e2"),
  diary("e3"),
  diary("e4"),
  photo("ph1"),
];

const fcSeverity = fc.constantFrom<Severity>("cover-up-soon", "covered", "info");

const fcFindings: fc.Arbitrary<Finding[]> = fc
  .array(
    fc.record({
      severity: fcSeverity,
      sources: fc.uniqueArray(fc.constantFrom(...possibleSources), {
        minLength: 1,
        maxLength: 3,
        selector: (s) => JSON.stringify(s),
      }),
    }),
    { maxLength: 25 },
  )
  .map((rows) => rows.map((r, i) => finding(`f${i}`, r.severity, r.sources)));

describe("P13 — ghost map conserves findings (REQ-P8.1)", () => {
  const p = fixture();

  it("every finding is counted exactly once", () => {
    fc.assert(
      fc.property(fcFindings, (fs) => {
        const { byArea, unassigned } = ghostsByArea(p, fs);
        const counted = byArea.reduce((n, g) => n + g.count, 0);
        expect(counted + unassigned.length).toBe(fs.length);
        const ids = [...byArea.flatMap((g) => g.findingIds), ...unassigned.map((f) => f.findingId)];
        expect(new Set(ids).size).toBe(fs.length);
        for (const g of byArea) expect(g.findingIds).toHaveLength(g.count);
      }),
      { numRuns: 1000 },
    );
  });

  it("worst is the most urgent severity of the area's findings", () => {
    fc.assert(
      fc.property(fcFindings, (fs) => {
        const byId = new Map(fs.map((f) => [f.findingId, f]));
        for (const g of ghostsByArea(p, fs).byArea) {
          const ranks = g.findingIds.map((id) => SEVERITY_RANK[byId.get(id)!.severity]);
          expect(SEVERITY_RANK[g.worst]).toBe(Math.min(...ranks));
        }
      }),
      { numRuns: 1000 },
    );
  });

  it("does not depend on the order of the input findings", () => {
    const normalise = (fs: Finding[]) => {
      const r = ghostsByArea(p, fs);
      return {
        byArea: r.byArea.map((g) => ({ ...g, findingIds: [...g.findingIds].sort() })),
        unassigned: r.unassigned.map((f) => f.findingId).sort(),
      };
    };
    fc.assert(
      fc.property(
        fcFindings.chain((fs) =>
          fc.tuple(
            fc.constant(fs),
            fc.shuffledSubarray(fs, { minLength: fs.length, maxLength: fs.length }),
          ),
        ),
        ([fs, shuffled]) => {
          expect(normalise(shuffled)).toEqual(normalise(fs));
        },
      ),
      { numRuns: 1000 },
    );
  });
});

describe("P14 — summary adds up (REQ-P8.3)", () => {
  it("total equals the three parts and the number of findings", () => {
    fc.assert(
      fc.property(fcFindings, (fs) => {
        const s = summarize(fs);
        expect(s.total).toBe(fs.length);
        expect(s.total).toBe(s.covered + s.coverUpSoon + s.info);
      }),
      { numRuns: 1000 },
    );
  });
});

// ── Demo project ─────────────────────────────────────────

describe("demo project ghost map (REQ-P5.4, design §7.5)", () => {
  let project: Project;
  let findings: Finding[];

  beforeAll(async () => {
    project = await buildDemoProject(webCryptoSha256);
    findings = runGhostHunt(project);
  });

  it("puts A in the living room, B in the sockets, C in the bathroom, D in the kitchen", () => {
    const { byArea, unassigned } = ghostsByArea(project, findings);
    expect(unassigned).toEqual([]);
    const m = new Map(byArea.map((g) => [g.areaId, g]));
    expect([...m.keys()].sort()).toEqual([
      "area-bathroom",
      "area-kitchen",
      "area-living",
      "area-living-sockets",
    ]);
    expect(m.get("area-living")?.findingIds).toEqual([
      "missing-evidence-before-coverup:check-vapour-barrier:area-living",
    ]);
    expect(m.get("area-living-sockets")?.findingIds).toEqual([
      "plan-deviation:area-living-sockets:demo-entry-06",
    ]);
    expect(m.get("area-bathroom")?.findingIds).toEqual([
      "missing-evidence-before-coverup:check-pipework-pressure:area-bathroom",
    ]);
    expect(m.get("area-kitchen")?.findingIds).toEqual([
      "source-contradiction:date:demo-entry-11:demo-photo-06",
    ]);
    expect(m.get("area-living")?.worst).toBe("covered");
    expect(m.get("area-living-sockets")?.worst).toBe("info");
    expect(m.get("area-kitchen")?.worst).toBe("info");
  });

  it("lists the areas in project order", () => {
    const order = project.planSheets.flatMap((s) => s.areas.map((a) => a.areaId));
    const ids = ghostsByArea(project, findings).byArea.map((g) => g.areaId);
    const positions = ids.map((id) => order.indexOf(id));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("summarises as in the brief", () => {
    expect(summaryLine(summarize(findings))).toBe(
      "4 ghosts: 2 already covered, 0 about to be covered, 2 to clarify.",
    );
  });
});

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  DIMENSION,
  DOORS,
  INNER_FACE,
  OPENINGS,
  OUTLINE,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  PT_PER_M,
  SHEETS,
  SOCKETS,
  WALLS,
  WINDOWS,
  areaRect,
  areasClearOfWalls,
  areasDisjoint,
  areasInsideOutline,
  dimensionLabel,
  doorGeometry,
  openingsInsideOutline,
  planSheetsForJson,
  socketsOnWall,
  swingBox,
  validateOpenings,
} from "../../scripts/demo-layout.mjs";
import type { LayoutArea, Opening, Wall } from "../../scripts/demo-layout.mjs";

const sheet = (number: string) => {
  const found = SHEETS.find((s) => s.sheetNumber === number);
  if (!found) throw new Error(`no sheet ${number}`);
  return found;
};

describe("demo layout: real data passes every invariant (REQ-P4.4)", () => {
  it("every opening lies in its wall and none overlap", () => {
    expect(validateOpenings(WALLS, OPENINGS).offenders).toEqual([]);
  });

  it("every door swing and window is inside the building outline", () => {
    expect(openingsInsideOutline(OPENINGS, OUTLINE).offenders).toEqual([]);
  });

  it.each(SHEETS.map((s) => s.sheetNumber))(
    "sheet %s: areas inside the inner face of the outer walls",
    (n) => {
      expect(areasInsideOutline(sheet(n).areas, INNER_FACE).offenders).toEqual([]);
    },
  );

  it.each(SHEETS.map((s) => s.sheetNumber))(
    "sheet %s: areas do not overlap each other",
    (n) => {
      expect(areasDisjoint(sheet(n).areas).offenders).toEqual([]);
    },
  );

  it.each(SHEETS.map((s) => s.sheetNumber))(
    "sheet %s: areas do not overlap a wall",
    (n) => {
      expect(areasClearOfWalls(sheet(n).areas, WALLS).offenders).toEqual([]);
    },
  );

  it("sockets sit on the edge they name", () => {
    expect(socketsOnWall(SOCKETS, sheet("A.02").areas).offenders).toEqual([]);
  });
});

describe("demo layout: content", () => {
  it("has the five rooms on A.01 including a Bedroom (REQ-P5.2 AC1)", () => {
    const a01 = sheet("A.01");
    expect(a01.areas.map((a) => a.areaId)).toEqual([
      "area-living",
      "area-bedroom",
      "area-bathroom",
      "area-kitchen",
      "area-hallway",
    ]);
    expect(a01.areas.find((a) => a.areaId === "area-bedroom")?.label).toBe(
      "Ground floor — Bedroom",
    );
  });

  it("has Sockets and Outlets areas on A.02 with a planned position", () => {
    const a02 = sheet("A.02");
    expect(a02.areas.map((a) => a.areaId)).toEqual([
      "area-living-sockets",
      "area-bathroom-outlets",
    ]);
    expect(a02.areas.map((a) => a.plannedWork)).toEqual([
      "Socket on north wall",
      "Outlets on east wall",
    ]);
  });

  it("gives every area a short label", () => {
    expect(SHEETS.flatMap((s) => s.areas.map((a) => a.shortLabel))).toEqual([
      "Living room",
      "Bedroom",
      "Bathroom",
      "Kitchen",
      "Hallway",
      "Sockets",
      "Outlets",
    ]);
  });

  it("keeps sheet ids, numbers and files", () => {
    expect(SHEETS.map((s) => [s.sheetId, s.sheetNumber, s.pdfFileName])).toEqual([
      ["sheet-ground", "A.01", "demo/plan-ground-floor.pdf"],
      ["sheet-electrical", "A.02", "demo/plan-electrical.pdf"],
    ]);
  });

  it("A.02 sockets follow the plannedWork text (north wall / east wall)", () => {
    const a02 = sheet("A.02");
    for (const s of SOCKETS) {
      const area = a02.areas.find((a) => a.areaId === s.areaId);
      expect(area?.plannedWork, s.id).toContain(s.edge);
    }
    const living = SOCKETS.filter((s) => s.areaId === "area-living-sockets");
    expect(living.map((s) => s.edge)).toEqual(["north"]);
  });

  it("uses a page of A4 landscape at 1:50", () => {
    expect([PAGE_WIDTH, PAGE_HEIGHT]).toEqual([842, 595]);
    expect(PT_PER_M).toBeCloseTo(56.693, 3);
  });

  it("computes the dimension text from the geometry", () => {
    expect(DIMENSION.label).toBe(dimensionLabel(DIMENSION.from, DIMENSION.to));
    expect(DIMENSION.label).toBe("12.70 m");
    expect(dimensionLabel(0, PT_PER_M * 3)).toBe("3.00 m");
  });

  it("has five doors and seven windows", () => {
    expect(DOORS.map((d) => d.id)).toEqual([
      "d-entrance",
      "d-living",
      "d-bedroom",
      "d-bathroom",
      "d-kitchen",
    ]);
    expect(WINDOWS).toHaveLength(7);
  });

  it("derives door geometry: hinge, end and leaf tip form a quarter turn", () => {
    for (const d of DOORS) {
      const g = doorGeometry(d);
      const a = { x: g.end.x - g.hinge.x, y: g.end.y - g.hinge.y };
      const b = { x: g.tip.x - g.hinge.x, y: g.tip.y - g.hinge.y };
      expect(a.x * b.x + a.y * b.y, d.id).toBeCloseTo(0, 6);
      expect(Math.hypot(a.x, a.y), d.id).toBeCloseTo(g.radius, 6);
      expect(Math.hypot(b.x, b.y), d.id).toBeCloseTo(g.radius, 6);
    }
  });

  it("swing box of the entrance door lies in the hallway side (above y=438)", () => {
    const entrance = DOORS.find((d) => d.id === "d-entrance");
    expect(entrance).toBeDefined();
    const box = swingBox(entrance as Opening);
    expect(box.maxY).toBe(438);
    expect(box.minY).toBe(398);
  });
});

describe("planSheetsForJson", () => {
  it("derives rectangular polygons and keeps short labels and planned work", () => {
    const sheets = planSheetsForJson();
    expect(sheets).toHaveLength(2);
    for (const s of sheets) {
      const src = sheet(s.sheetNumber);
      expect(s.areas).toHaveLength(src.areas.length);
      s.areas.forEach((a, i) => {
        const def = src.areas[i] as LayoutArea;
        const r = areaRect(def);
        expect(a.polygon).toEqual([
          { x: r.x, y: r.y },
          { x: r.x + r.w, y: r.y },
          { x: r.x + r.w, y: r.y + r.h },
          { x: r.x, y: r.y + r.h },
        ]);
        expect(a.shortLabel).toBe(def.shortLabel);
        expect(a.plannedWork).toBe(def.plannedWork);
      });
    }
  });
});

describe("validators name the offending element (REQ-P4.4 AC4)", () => {
  const area = (areaId: string, rectDef: [number, number, number, number]): LayoutArea => ({
    areaId,
    label: areaId,
    shortLabel: areaId,
    fillColour: "#000000",
    rectDef,
  });

  it("areasInsideOutline", () => {
    const r = areasInsideOutline(
      [area("in", [100, 100, 50, 50]), area("out", [60, 100, 50, 50])],
      INNER_FACE,
    );
    expect(r.ok).toBe(false);
    expect(r.offenders).toEqual(["out"]);
  });

  it("areasDisjoint", () => {
    const r = areasDisjoint([
      area("a", [100, 100, 50, 50]),
      area("b", [140, 100, 50, 50]),
      area("c", [150, 100, 10, 10]),
    ]);
    expect(r.ok).toBe(false);
    expect(r.offenders.join(" ")).toContain("a");
    expect(r.offenders.join(" ")).toContain("b");
  });

  it("areas that only touch are disjoint", () => {
    expect(
      areasDisjoint([area("a", [100, 100, 50, 50]), area("b", [150, 100, 50, 50])]).ok,
    ).toBe(true);
  });

  it("areasClearOfWalls", () => {
    // x=340 wall is 5 pt thick: 337.5 .. 342.5
    const r = areasClearOfWalls([area("bad", [300, 100, 50, 50])], WALLS);
    expect(r.ok).toBe(false);
    expect(r.offenders[0]).toContain("bad");
  });

  it("openingsInsideOutline flags a door that swings out of the building", () => {
    const door: Opening = {
      id: "d-out",
      kind: "door",
      wall: "h",
      at: 438,
      from: 580,
      to: 620,
      hinge: "from",
      swing: "down",
    };
    const r = openingsInsideOutline([door], OUTLINE);
    expect(r.ok).toBe(false);
    expect(r.offenders).toEqual(["d-out"]);
  });

  it("socketsOnWall flags a socket off its edge", () => {
    const a02 = sheet("A.02").areas;
    const r = socketsOnWall(
      [{ id: "s-bad", areaId: "area-living-sockets", edge: "north", x: 150, y: 120 }],
      a02,
    );
    expect(r.ok).toBe(false);
    expect(r.offenders).toEqual(["s-bad"]);
  });

  it("validateOpenings flags an opening outside the wall span and one with no wall", () => {
    const wall: Wall = { id: "w", orient: "h", at: 10, from: 0, to: 100, thickness: 10 };
    const mk = (id: string, at: number, from: number, to: number): Opening => ({
      id,
      kind: "window",
      wall: "h",
      at,
      from,
      to,
    });
    const r = validateOpenings([wall], [mk("ok", 10, 10, 20), mk("long", 10, 90, 110), mk("lost", 99, 10, 20)]);
    expect(r.ok).toBe(false);
    expect(r.offenders).toEqual(expect.arrayContaining(["long", "lost"]));
    expect(r.offenders).not.toContain("ok");
  });
});

// ── P11 ─────────────────────────────────────────────────────────────────────
describe("P11: validateOpenings is sound", () => {
  const orient = fc.constantFrom<"h" | "v">("h", "v");
  const wallArb: fc.Arbitrary<Wall> = fc
    .record({
      orient,
      at: fc.integer({ min: 0, max: 3 }),
      from: fc.integer({ min: 0, max: 10 }),
      len: fc.integer({ min: 1, max: 20 }),
    })
    .map(({ orient: o, at, from, len }, ) => ({
      id: `w-${o}${at}-${from}`,
      orient: o,
      at,
      from,
      to: from + len,
      thickness: 5,
    }));
  const openingArb: fc.Arbitrary<Opening> = fc
    .record({
      id: fc.uuid(),
      wall: orient,
      at: fc.integer({ min: 0, max: 3 }),
      from: fc.integer({ min: 0, max: 25 }),
      len: fc.integer({ min: 1, max: 8 }),
    })
    .map(({ id, wall, at, from, len }) => ({
      id,
      kind: "window" as const,
      wall,
      at,
      from,
      to: from + len,
    }));

  /** Independent oracle: brute force, no shared code with the module. */
  function oracle(walls: Wall[], openings: Opening[]): boolean {
    for (const o of openings) {
      const inside = walls.some(
        (w) => w.orient === o.wall && w.at === o.at && w.from <= o.from && o.to <= w.to,
      );
      if (!inside) return false;
    }
    for (let i = 0; i < openings.length; i++) {
      for (let j = i + 1; j < openings.length; j++) {
        const a = openings[i] as Opening;
        const b = openings[j] as Opening;
        if (a.wall === b.wall && a.at === b.at && a.from < b.to && b.from < a.to) {
          return false;
        }
      }
    }
    return true;
  }

  it("ok iff every opening is inside a wall and none overlap", () => {
    fc.assert(
      fc.property(
        fc.array(wallArb, { maxLength: 6 }),
        fc.array(openingArb, { maxLength: 6 }),
        (walls, openings) => {
          const r = validateOpenings(walls, openings);
          expect(r.ok).toBe(oracle(walls, openings));
          expect(r.ok).toBe(r.offenders.length === 0);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("accepts openings generated inside their walls without overlap", () => {
    fc.assert(
      fc.property(wallArb, fc.integer({ min: 1, max: 4 }), (wall, n) => {
        const span = wall.to - wall.from;
        const step = Math.max(1, Math.floor(span / n));
        const openings: Opening[] = [];
        for (let i = 0; i < n; i++) {
          const from = wall.from + i * step;
          const to = Math.min(from + Math.max(1, step - 0), wall.to);
          if (from >= to || to > wall.to) continue;
          openings.push({ id: `o${i}`, kind: "window", wall: wall.orient, at: wall.at, from, to });
        }
        expect(validateOpenings([wall], openings).ok).toBe(true);
      }),
      { numRuns: 1000 },
    );
  });
});

/**
 * Shared demo layout (single source of truth for the plan geometry).
 *
 * `plan-draw.mjs` draws the PDFs from this data, `generate-project.mjs` writes
 * the area polygons into project.json from it, and `src/demo/demoData.ts`
 * mirrors it by hand (guarded by a drift test).
 *
 * Coordinates are PDF page points on an A4-landscape page (842 x 595), top-left
 * origin, y grows downward. That is also how the UI overlays SVG on the page.
 * The drawer flips y for pdf-lib.
 *
 * Scale 1:50: 1 pt = 0.3528 mm on paper = 17.64 mm in the building, so one
 * metre is 56.693 pt.
 *
 * The flat: outer wall centre lines run x 60..780, y 70..438 (12.70 m x 6.49 m).
 * North is up. The living room is the west third. Bedroom, bathroom and kitchen
 * sit along the north wall, the hallway runs along the south wall.
 */

export const PAGE_WIDTH = 842;
export const PAGE_HEIGHT = 595;
export const PT_PER_M = 56.693;

const OUTER_T = 10;
const INNER_T = 5;

/** Outer wall centre lines. */
export const OUTLINE = { minX: 60, minY: 70, maxX: 780, maxY: 438 };

/** Inner face of the outer walls: the area where rooms may sit. */
export const INNER_FACE = {
  minX: OUTLINE.minX + OUTER_T / 2,
  minY: OUTLINE.minY + OUTER_T / 2,
  maxX: OUTLINE.maxX - OUTER_T / 2,
  maxY: OUTLINE.maxY - OUTER_T / 2,
};

/** "h": runs along x at y = at. "v": runs along y at x = at. */
export const WALLS = [
  { id: "w-north", orient: "h", at: 70, from: 60, to: 780, thickness: OUTER_T },
  { id: "w-south", orient: "h", at: 438, from: 60, to: 780, thickness: OUTER_T },
  { id: "w-west", orient: "v", at: 60, from: 70, to: 438, thickness: OUTER_T },
  { id: "w-east", orient: "v", at: 780, from: 70, to: 438, thickness: OUTER_T },
  { id: "w-living-split", orient: "v", at: 340, from: 70, to: 438, thickness: INNER_T },
  { id: "w-bedroom-bathroom", orient: "v", at: 530, from: 70, to: 280, thickness: INNER_T },
  { id: "w-bathroom-kitchen", orient: "v", at: 650, from: 70, to: 280, thickness: INNER_T },
  { id: "w-hallway-north", orient: "h", at: 280, from: 340, to: 780, thickness: INNER_T },
];

/** Doors are 40 pt wide (0.70 m). `swing` is the side the leaf opens towards. */
export const DOORS = [
  { id: "d-entrance", kind: "door", wall: "h", at: 438, from: 580, to: 620, hinge: "from", swing: "up" },
  { id: "d-living", kind: "door", wall: "v", at: 340, from: 340, to: 380, hinge: "from", swing: "left" },
  { id: "d-bedroom", kind: "door", wall: "h", at: 280, from: 360, to: 400, hinge: "to", swing: "up" },
  { id: "d-bathroom", kind: "door", wall: "h", at: 280, from: 560, to: 600, hinge: "from", swing: "up" },
  { id: "d-kitchen", kind: "door", wall: "h", at: 280, from: 700, to: 740, hinge: "to", swing: "up" },
];

export const WINDOWS = [
  { id: "win-living-north", kind: "window", wall: "h", at: 70, from: 120, to: 220 },
  { id: "win-living-west", kind: "window", wall: "v", at: 60, from: 180, to: 260 },
  { id: "win-living-south", kind: "window", wall: "h", at: 438, from: 120, to: 220 },
  { id: "win-bedroom-north", kind: "window", wall: "h", at: 70, from: 380, to: 480 },
  { id: "win-bathroom-north", kind: "window", wall: "h", at: 70, from: 565, to: 615 },
  { id: "win-kitchen-north", kind: "window", wall: "h", at: 70, from: 690, to: 750 },
  { id: "win-kitchen-east", kind: "window", wall: "v", at: 780, from: 130, to: 190 },
];

export const OPENINGS = [...DOORS, ...WINDOWS];

/**
 * Planned sockets on sheet A.02. The point lies on the named edge of the area
 * (which sits 1 pt off the inner wall face).
 */
export const SOCKETS = [
  { id: "s-living-north", areaId: "area-living-sockets", edge: "north", x: 150, y: 76 },
  { id: "s-bath-east-1", areaId: "area-bathroom-outlets", edge: "east", x: 644, y: 130 },
  { id: "s-bath-east-2", areaId: "area-bathroom-outlets", edge: "east", x: 644, y: 190 },
];

export const SOCKET_LEGEND = "Socket / Steckdose";

/** Text of a length in pt as metres with two decimals. */
export function dimensionLabel(from, to) {
  return `${((to - from) / PT_PER_M).toFixed(2)} m`;
}

export const DIMENSION = {
  y: 462,
  from: OUTLINE.minX,
  to: OUTLINE.maxX,
  label: dimensionLabel(OUTLINE.minX, OUTLINE.maxX),
};

export const NORTH_ARROW = { cx: 795, cy: 45, r: 14 };

export const TITLE_BLOCK = {
  notice: "DEMO — sample plan, not a real site",
  projectName: "Demo — Klosterneuburg Apartment Renovation",
  scale: "Scale 1:50",
  date: "Date 2025-08-25",
  strip: { x1: 20, x2: 822, y1: 500, y2: 575 },
  /** x positions of the cell borders, left to right. */
  cellEdges: [20, 360, 590, 690, 822],
};

// ── Areas ───────────────────────────────────────────────────────────────────

/** Build a rectangular polygon (top-left origin) from x/y/width/height. */
function rect(x, y, w, h) {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

/**
 * The two plan sheets with their areas. `rectDef` is [x, y, w, h]; the JSON
 * polygon is derived from it. `shortLabel` is what the overlay draws. The PDF
 * never carries a room name. `plannedWork` feeds the plan-deviation rule.
 */
export const SHEETS = [
  {
    sheetId: "sheet-ground",
    sheetNumber: "A.01",
    title: "Ground floor plan",
    pdfFileName: "demo/plan-ground-floor.pdf",
    drawing: "plan",
    areas: [
      {
        areaId: "area-living",
        label: "Ground floor — Living room",
        shortLabel: "Living room",
        fillColour: "#3b82f640",
        rectDef: [66, 76, 268, 356],
      },
      {
        areaId: "area-bedroom",
        label: "Ground floor — Bedroom",
        shortLabel: "Bedroom",
        fillColour: "#8b5cf640",
        rectDef: [346, 76, 178, 198],
      },
      {
        areaId: "area-bathroom",
        label: "Ground floor — Bathroom",
        shortLabel: "Bathroom",
        fillColour: "#22c55e40",
        rectDef: [536, 76, 108, 198],
      },
      {
        areaId: "area-kitchen",
        label: "Ground floor — Kitchen",
        shortLabel: "Kitchen",
        fillColour: "#f59e0b40",
        rectDef: [656, 76, 118, 198],
      },
      {
        areaId: "area-hallway",
        label: "Ground floor — Hallway",
        shortLabel: "Hallway",
        fillColour: "#a855f740",
        rectDef: [346, 286, 428, 146],
      },
    ],
  },
  {
    sheetId: "sheet-electrical",
    sheetNumber: "A.02",
    title: "Electrical plan",
    pdfFileName: "demo/plan-electrical.pdf",
    drawing: "electrical",
    areas: [
      {
        areaId: "area-living-sockets",
        label: "Living room — sockets",
        shortLabel: "Sockets",
        fillColour: "#ef444440",
        rectDef: [66, 76, 268, 356],
        plannedWork: "Socket on north wall",
      },
      {
        areaId: "area-bathroom-outlets",
        label: "Bathroom — outlets",
        shortLabel: "Outlets",
        fillColour: "#06b6d440",
        rectDef: [536, 76, 108, 198],
        plannedWork: "Outlets on east wall",
      },
    ],
  },
];

// ── Geometry helpers ────────────────────────────────────────────────────────

/** Rectangle of an area: { x, y, w, h }. */
export function areaRect(area) {
  const [x, y, w, h] = area.rectDef;
  return { x, y, w, h };
}

/** Rectangle covered by a wall, extended by half its thickness at both ends. */
export function wallRect(wall) {
  const half = wall.thickness / 2;
  const lo = Math.min(wall.from, wall.to) - half;
  const len = Math.abs(wall.to - wall.from) + wall.thickness;
  return wall.orient === "h"
    ? { x: lo, y: wall.at - half, w: len, h: wall.thickness }
    : { x: wall.at - half, y: lo, w: wall.thickness, h: len };
}

/** Bounding box of an opening; for a door, including its swing quarter-disc. */
export function swingBox(opening) {
  const lo = Math.min(opening.from, opening.to);
  const hi = Math.max(opening.from, opening.to);
  if (opening.kind !== "door") {
    return opening.wall === "h"
      ? { minX: lo, maxX: hi, minY: opening.at, maxY: opening.at }
      : { minX: opening.at, maxX: opening.at, minY: lo, maxY: hi };
  }
  const len = hi - lo;
  if (opening.wall === "h") {
    const up = opening.swing === "up";
    return {
      minX: lo,
      maxX: hi,
      minY: up ? opening.at - len : opening.at,
      maxY: up ? opening.at : opening.at + len,
    };
  }
  const left = opening.swing === "left";
  return {
    minX: left ? opening.at - len : opening.at,
    maxX: left ? opening.at : opening.at + len,
    minY: lo,
    maxY: hi,
  };
}

/**
 * Points a door drawing needs: the hinge, the free end of the opening, the tip
 * of the open leaf (perpendicular to the wall) and the leaf length.
 * The swing arc is the quarter circle from `end` to `tip` around `hinge`.
 */
export function doorGeometry(door) {
  const lo = Math.min(door.from, door.to);
  const hi = Math.max(door.from, door.to);
  const radius = hi - lo;
  const hingeAt = door.hinge === "to" ? hi : lo;
  const endAt = door.hinge === "to" ? lo : hi;
  const dir = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  }[door.swing];
  const at = (t) => (door.wall === "h" ? { x: t, y: door.at } : { x: door.at, y: t });
  const hinge = at(hingeAt);
  return {
    hinge,
    end: at(endAt),
    tip: { x: hinge.x + dir.x * radius, y: hinge.y + dir.y * radius },
    radius,
  };
}

// ── Validators ──────────────────────────────────────────────────────────────
// Each returns { ok, offenders }, where offenders names the elements at fault.

function result(offenders) {
  return { ok: offenders.length === 0, offenders };
}

function overlaps1d(a1, a2, b1, b2) {
  return a1 < b2 && b1 < a2;
}

function rectsOverlap(a, b) {
  return overlaps1d(a.x, a.x + a.w, b.x, b.x + b.w) && overlaps1d(a.y, a.y + a.h, b.y, b.y + b.h);
}

/** Every opening lies inside a wall with its orientation and position, and no two on one wall overlap. */
export function validateOpenings(walls, openings) {
  const offenders = [];
  const add = (id) => {
    if (!offenders.includes(id)) offenders.push(id);
  };
  for (const o of openings) {
    const lo = Math.min(o.from, o.to);
    const hi = Math.max(o.from, o.to);
    const inside = walls.some(
      (w) => w.orient === o.wall && w.at === o.at && Math.min(w.from, w.to) <= lo && hi <= Math.max(w.from, w.to),
    );
    if (!inside) add(o.id);
  }
  for (let i = 0; i < openings.length; i++) {
    for (let j = i + 1; j < openings.length; j++) {
      const a = openings[i];
      const b = openings[j];
      if (
        a.wall === b.wall &&
        a.at === b.at &&
        overlaps1d(Math.min(a.from, a.to), Math.max(a.from, a.to), Math.min(b.from, b.to), Math.max(b.from, b.to))
      ) {
        add(b.id);
      }
    }
  }
  return result(offenders);
}

/** Every door swing and window lies inside the outline box (edges allowed). */
export function openingsInsideOutline(openings, outline) {
  return result(
    openings
      .filter((o) => {
        const b = swingBox(o);
        return b.minX < outline.minX || b.maxX > outline.maxX || b.minY < outline.minY || b.maxY > outline.maxY;
      })
      .map((o) => o.id),
  );
}

/** Every area lies inside the box (the inner face of the outer walls). */
export function areasInsideOutline(areas, face) {
  return result(
    areas
      .filter((a) => {
        const r = areaRect(a);
        return r.x < face.minX || r.y < face.minY || r.x + r.w > face.maxX || r.y + r.h > face.maxY;
      })
      .map((a) => a.areaId),
  );
}

/** No two areas of the list overlap (touching edges are fine). Call per sheet. */
export function areasDisjoint(areas) {
  const offenders = [];
  for (let i = 0; i < areas.length; i++) {
    for (let j = i + 1; j < areas.length; j++) {
      if (rectsOverlap(areaRect(areas[i]), areaRect(areas[j]))) {
        offenders.push(`${areas[i].areaId}/${areas[j].areaId}`);
      }
    }
  }
  return result(offenders);
}

/** No area overlaps a wall. Offenders read "<areaId> x <wallId>". */
export function areasClearOfWalls(areas, walls) {
  const offenders = [];
  for (const a of areas) {
    for (const w of walls) {
      if (rectsOverlap(areaRect(a), wallRect(w))) offenders.push(`${a.areaId} x ${w.id}`);
    }
  }
  return result(offenders);
}

/** Every socket lies on the named edge of its area. */
export function socketsOnWall(sockets, areas) {
  const offenders = [];
  for (const s of sockets) {
    const area = areas.find((a) => a.areaId === s.areaId);
    if (!area) {
      offenders.push(s.id);
      continue;
    }
    const r = areaRect(area);
    const withinX = s.x >= r.x && s.x <= r.x + r.w;
    const withinY = s.y >= r.y && s.y <= r.y + r.h;
    const on =
      (s.edge === "north" && s.y === r.y && withinX) ||
      (s.edge === "south" && s.y === r.y + r.h && withinX) ||
      (s.edge === "west" && s.x === r.x && withinY) ||
      (s.edge === "east" && s.x === r.x + r.w && withinY);
    if (!on) offenders.push(s.id);
  }
  return result(offenders);
}

/** Produce the JSON-ready plan sheets (polygon derived from rectDef). */
export function planSheetsForJson() {
  return SHEETS.map((sheet) => ({
    sheetId: sheet.sheetId,
    sheetNumber: sheet.sheetNumber,
    title: sheet.title,
    pdfFileName: sheet.pdfFileName,
    areas: sheet.areas.map((a) => {
      const r = areaRect(a);
      const area = {
        areaId: a.areaId,
        label: a.label,
        shortLabel: a.shortLabel,
        polygon: rect(r.x, r.y, r.w, r.h),
        fillColour: a.fillColour,
      };
      if (a.plannedWork) area.plannedWork = a.plannedWork;
      return area;
    }),
  }));
}

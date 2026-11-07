/**
 * Shared demo layout (single source of truth for the plan geometry).
 *
 * Both `generate-plans.mjs` (which draws the PDFs) and `generate-project.mjs`
 * (which writes project.json) import this so the area polygons in the JSON line
 * up exactly with the rectangles drawn on the PDF pages.
 *
 * Coordinates are in PDF page points on an A4-landscape page (842 × 595).
 * Polygons are axis-aligned rectangles given as four `{ x, y }` corners in
 * top-left-origin space (y grows downward), matching how the UI overlays SVG on
 * the rendered page. The PDF generator flips y to pdf-lib's bottom-left origin.
 */

export const PAGE_WIDTH = 842;
export const PAGE_HEIGHT = 595;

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
 * The two plan sheets with their areas. `rectDef` carries the x/y/w/h used by
 * the PDF drawer; `polygon` is the derived four-corner polygon stored in JSON.
 * `plannedWork` (optional) feeds the plan-deviation rule.
 */
export const SHEETS = [
  {
    sheetId: "sheet-ground",
    sheetNumber: "A.01",
    title: "Ground floor plan",
    pdfFileName: "demo/plan-ground-floor.pdf",
    areas: [
      {
        areaId: "area-living",
        label: "Ground floor — Living room",
        fillColour: "#3b82f640",
        rectDef: [70, 90, 320, 240],
      },
      {
        areaId: "area-bathroom",
        label: "Ground floor — Bathroom",
        fillColour: "#22c55e40",
        rectDef: [410, 90, 180, 150],
      },
      {
        areaId: "area-kitchen",
        label: "Ground floor — Kitchen",
        fillColour: "#f59e0b40",
        rectDef: [610, 90, 180, 150],
      },
      {
        areaId: "area-hallway",
        label: "Ground floor — Hallway",
        fillColour: "#a855f740",
        rectDef: [410, 260, 380, 70],
      },
    ],
  },
  {
    sheetId: "sheet-electrical",
    sheetNumber: "A.02",
    title: "Electrical plan",
    pdfFileName: "demo/plan-electrical.pdf",
    areas: [
      {
        areaId: "area-living-sockets",
        label: "Living room — sockets",
        fillColour: "#ef444440",
        rectDef: [70, 90, 320, 240],
        // Baseline the plan-deviation rule compares the diary against.
        plannedWork: "Socket on north wall",
      },
      {
        areaId: "area-bathroom-outlets",
        label: "Bathroom — outlets",
        fillColour: "#06b6d440",
        rectDef: [410, 90, 180, 150],
        plannedWork: "Outlets on east wall",
      },
    ],
  },
];

/** Produce the JSON-ready plan sheets (polygon derived from rectDef). */
export function planSheetsForJson() {
  return SHEETS.map((sheet) => ({
    sheetId: sheet.sheetId,
    sheetNumber: sheet.sheetNumber,
    title: sheet.title,
    pdfFileName: sheet.pdfFileName,
    areas: sheet.areas.map((a) => {
      const area = {
        areaId: a.areaId,
        label: a.label,
        polygon: rect(...a.rectDef),
        fillColour: a.fillColour,
      };
      if (a.plannedWork) area.plannedWork = a.plannedWork;
      return area;
    }),
  }));
}

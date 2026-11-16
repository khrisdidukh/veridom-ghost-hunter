/**
 * Draws one demo plan sheet as a PDF (design §6) with pdf-lib.
 *
 *   const { bytes, texts } = await buildSheetPdf(sheet);
 *
 * Everything comes from `demo-layout.mjs`: walls, openings, sockets, dimension
 * and title block. Room rectangles are never drawn and no room name is ever
 * written; the app draws one label per area on top of the page (REQ-P3.2).
 * `texts` lists every string written to the page, so a test can check that only
 * the allowed texts are there.
 *
 * Layout coordinates are top-left origin; `Y()` flips them for pdf-lib.
 * Sheets with `drawing: "plan"` draw walls in ink with door leaves, swing arcs
 * and window marks. Sheets with `drawing: "electrical"` draw the same walls in
 * grey, leave the openings as plain gaps, and add the sockets and a legend.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  DIMENSION,
  DOORS,
  NORTH_ARROW,
  OPENINGS,
  OUTLINE,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  SOCKETS,
  SOCKET_LEGEND,
  TITLE_BLOCK,
  WALLS,
  doorGeometry,
  wallRect,
} from "./demo-layout.mjs";

const INK = rgb(0x1b / 255, 0x24 / 255, 0x33 / 255);
const GREY = rgb(0x8a / 255, 0x94 / 255, 0xa3 / 255);
const PAPER = rgb(1, 1, 1);

const Y = (y) => PAGE_HEIGHT - y;

const INWARD = {
  north: { x: 0, y: 1 },
  south: { x: 0, y: -1 },
  east: { x: -1, y: 0 },
  west: { x: 1, y: 0 },
};

export async function buildSheetPdf(sheet) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${sheet.sheetNumber} ${sheet.title}`);
  doc.setProducer("Veridom Ghost Hunter demo generator");
  // Fixed dates keep the output stable between runs.
  const fixed = new Date("2025-08-25T00:00:00Z");
  doc.setCreationDate(fixed);
  doc.setModificationDate(fixed);

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const texts = [];

  const electrical = sheet.drawing === "electrical";
  const wallColour = electrical ? GREY : INK;

  // ── primitives (top-left coordinates) ────────────────────────────────────
  const fillRect = (r, color) =>
    page.drawRectangle({ x: r.x, y: Y(r.y + r.h), width: r.w, height: r.h, color, borderWidth: 0 });
  const line = (a, b, thickness, color) =>
    page.drawLine({ start: { x: a.x, y: Y(a.y) }, end: { x: b.x, y: Y(b.y) }, thickness, color });
  const strokeRect = (x1, y1, x2, y2, thickness, color) => {
    line({ x: x1, y: y1 }, { x: x2, y: y1 }, thickness, color);
    line({ x: x2, y: y1 }, { x: x2, y: y2 }, thickness, color);
    line({ x: x2, y: y2 }, { x: x1, y: y2 }, thickness, color);
    line({ x: x1, y: y2 }, { x: x1, y: y1 }, thickness, color);
  };
  /** The one place text is drawn. `x` is the left edge, `baseline` is top-left y. */
  const drawText = (str, x, baseline, size, f = font, color = INK) => {
    texts.push(str);
    page.drawText(str, { x, y: Y(baseline), size, font: f, color });
  };
  const drawTextCentred = (str, cx, baseline, size, f = font, color = INK) =>
    drawText(str, cx - f.widthOfTextAtSize(str, size) / 2, baseline, size, f, color);

  // ── paper and frame ─────────────────────────────────────────────────────
  fillRect({ x: 0, y: 0, w: PAGE_WIDTH, h: PAGE_HEIGHT }, PAPER);
  strokeRect(20, 20, PAGE_WIDTH - 20, 575, 1, INK);

  // ── walls, then gaps for the openings ───────────────────────────────────
  for (const wall of WALLS) fillRect(wallRect(wall), wallColour);

  for (const o of OPENINGS) {
    const wall = WALLS.find(
      (w) => w.orient === o.wall && w.at === o.at && w.from <= o.from && o.to <= w.to,
    );
    if (!wall) throw new Error(`opening ${o.id} is not inside a wall`);
    const half = wall.thickness / 2;
    const lo = Math.min(o.from, o.to);
    const len = Math.abs(o.to - o.from);
    fillRect(
      o.wall === "h"
        ? { x: lo, y: o.at - half, w: len, h: wall.thickness }
        : { x: o.at - half, y: lo, w: wall.thickness, h: len },
      PAPER,
    );
    if (electrical) continue;

    if (o.kind === "window") {
      // Three thin parallel lines along the wall: both faces and the centre.
      for (const off of [-half, 0, half]) {
        line(
          o.wall === "h" ? { x: lo, y: o.at + off } : { x: o.at + off, y: lo },
          o.wall === "h" ? { x: lo + len, y: o.at + off } : { x: o.at + off, y: lo + len },
          0.6,
          INK,
        );
      }
    }
  }

  if (!electrical) {
    // Door leaf and a quarter-circle swing arc, as a polyline around the hinge.
    for (const door of DOORS) {
      const g = doorGeometry(door);
      line(g.hinge, g.tip, 1.2, INK);
      const a = { x: g.end.x - g.hinge.x, y: g.end.y - g.hinge.y };
      const b = { x: g.tip.x - g.hinge.x, y: g.tip.y - g.hinge.y };
      const steps = 16;
      let prev = g.end;
      for (let i = 1; i <= steps; i++) {
        const t = (i / steps) * (Math.PI / 2);
        const p = {
          x: g.hinge.x + Math.cos(t) * a.x + Math.sin(t) * b.x,
          y: g.hinge.y + Math.cos(t) * a.y + Math.sin(t) * b.y,
        };
        line(prev, p, 0.6, INK);
        prev = p;
      }
    }
  }

  // ── north arrow (both sheets: the plan says "north wall") ───────────────
  const { cx, cy, r } = NORTH_ARROW;
  page.drawCircle({ x: cx, y: Y(cy), size: r, borderColor: INK, borderWidth: 1 });
  page.drawSvgPath(
    `M ${cx} ${cy - 11} L ${cx + 5} ${cy + 9} L ${cx} ${cy + 5} L ${cx - 5} ${cy + 9} Z`,
    { x: 0, y: PAGE_HEIGHT, color: INK },
  );
  drawTextCentred("N", cx, cy - r - 2, 8, bold);

  if (!electrical) {
    // ── dimension line with 45° end ticks and extension lines ─────────────
    const { y, from, to, label } = DIMENSION;
    line({ x: from, y: OUTLINE.maxY + 8 }, { x: from, y: y + 6 }, 0.6, INK);
    line({ x: to, y: OUTLINE.maxY + 8 }, { x: to, y: y + 6 }, 0.6, INK);
    line({ x: from, y }, { x: to, y }, 0.8, INK);
    for (const x of [from, to]) line({ x: x - 3.5, y: y + 3.5 }, { x: x + 3.5, y: y - 3.5 }, 1, INK);
    drawTextCentred(label, (from + to) / 2, y - 4, 9);
  } else {
    // ── sockets and legend ────────────────────────────────────────────────
    for (const s of SOCKETS) {
      const d = INWARD[s.edge];
      line({ x: s.x, y: s.y }, { x: s.x + d.x * 9.5, y: s.y + d.y * 9.5 }, 0.9, INK);
      page.drawCircle({
        x: s.x,
        y: Y(s.y),
        size: 3.5,
        color: PAPER,
        borderColor: INK,
        borderWidth: 0.9,
      });
    }
    line({ x: 66, y: 483 }, { x: 75.5, y: 483 }, 0.9, INK);
    page.drawCircle({ x: 66, y: Y(483), size: 3.5, color: PAPER, borderColor: INK, borderWidth: 0.9 });
    drawText(SOCKET_LEGEND, 82, 486, 9);
  }

  // ── title block ─────────────────────────────────────────────────────────
  const { strip, cellEdges } = TITLE_BLOCK;
  strokeRect(strip.x1, strip.y1, strip.x2, strip.y2, 1, INK);
  for (const x of cellEdges.slice(1, -1)) {
    line({ x, y: strip.y1 }, { x, y: strip.y2 }, 0.8, INK);
  }
  const [c1, c2, c3, c4] = cellEdges;
  drawText(TITLE_BLOCK.notice, c1 + 8, 521, 9, bold);
  drawText(TITLE_BLOCK.projectName, c1 + 8, 540, 9);
  drawText(sheet.title, c2 + 10, 543, 18, bold);
  drawText(sheet.sheetNumber, c3 + 14, 548, 24, bold);
  drawText(TITLE_BLOCK.scale, c4 + 10, 525, 10);
  drawText(TITLE_BLOCK.date, c4 + 10, 548, 10);

  const bytes = await doc.save();
  return { bytes, texts };
}

/**
 * Pure geometry + cross-reference helpers for the Plan screen (T6.2).
 *
 * Kept free of React / DOM so they can be unit-tested in the node test
 * environment and reused by the SVG overlay.
 */
import type { DiaryEntry, PhotoMeta, Point } from "@/domain/types";

/** Serialise a polygon into the `points` attribute of an SVG `<polygon>`. */
export function polygonToSvgPoints(polygon: Point[]): string {
  return polygon.map((p) => `${p.x},${p.y}`).join(" ");
}

/**
 * The centroid (vertex average) of a polygon, used to anchor its label.
 * Returns the origin for an empty polygon so callers never divide by zero.
 */
export function polygonCentroid(polygon: Point[]): Point {
  if (polygon.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of polygon) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / polygon.length, y: sy / polygon.length };
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Axis-aligned bounding box. A zero box at the origin for no vertices. */
export function bboxOf(polygon: Point[]): BBox {
  if (polygon.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/** Where an area's label is drawn: the centre of its bounding box. */
export function labelAnchor(polygon: Point[]): Point {
  const b = bboxOf(polygon);
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}

/** The text drawn on the overlay: `shortLabel` when set, else `label`. */
export function areaLabelText(area: {
  label: string;
  shortLabel?: string;
}): string {
  const short = area.shortLabel?.trim();
  return short ? short : area.label;
}

const LABEL_MIN_PX = 7;
const LABEL_MAX_PX = 12;
/** Average glyph width as a fraction of the font size. */
const GLYPH_WIDTH_EM = 0.56;
/** Share of the area width a label may use. */
const LABEL_FILL = 0.9;

/**
 * Font size for an area label, in page units. On screen the size is kept
 * between 7 and 12 px and, where that range allows, the text fits inside
 * 90 % of the area's width. `scale` is screen pixels per page unit.
 */
export function labelFontSize(
  bboxWidth: number,
  text: string,
  scale: number,
): number {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const chars = Math.max(text.length, 1);
  const fitting = (LABEL_FILL * Math.max(bboxWidth, 0) * s) / (GLYPH_WIDTH_EM * chars);
  const px = Math.min(LABEL_MAX_PX, Math.max(LABEL_MIN_PX, fitting));
  return px / s;
}

export interface AreaLinks {
  entries: DiaryEntry[];
  photos: PhotoMeta[];
}

/**
 * Collect the diary entries and photos that reference `areaId` (REQ-4.2 AC2).
 * Preserves input order so the UI is deterministic.
 */
export function linkedToArea(
  areaId: string,
  entries: DiaryEntry[],
  photos: PhotoMeta[],
): AreaLinks {
  return {
    entries: entries.filter((e) => e.areaIds.includes(areaId)),
    photos: photos.filter((p) => p.areaIds.includes(areaId)),
  };
}

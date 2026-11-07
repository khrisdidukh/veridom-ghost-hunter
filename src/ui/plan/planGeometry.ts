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

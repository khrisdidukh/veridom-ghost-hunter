/**
 * Pure helpers for photo metadata and display (T7.1, T7.2).
 *
 * `buildPhotoMeta` turns an import (file + extracted EXIF) into a `PhotoMeta`.
 * The display formatters render the capture date (Europe/Vienna) and GPS in
 * decimal degrees. All pure so they can be unit-tested without the DOM.
 */
import type { ExifResult } from "@/adapters/interfaces";
import type { PhotoMeta } from "@/domain/types";

export interface BuildPhotoMetaInput {
  photoId: string;
  fileName: string;
  exif: ExifResult;
  width: number;
  height: number;
  importedAt: string;
}

/**
 * Build a `PhotoMeta` from an import.
 *
 * - When EXIF carries a capture date, use it and mark `capturedAtSource:
 *   "exif"`.
 * - Otherwise fall back to the import timestamp and mark
 *   `capturedAtSource: "import"` (REQ-3.2 AC4).
 * - GPS is carried through only when present.
 * - `areaIds` starts empty; the owner assigns areas afterwards (T7.3).
 */
export function buildPhotoMeta(input: BuildPhotoMetaInput): PhotoMeta {
  const { photoId, fileName, exif, width, height, importedAt } = input;
  const hasExifDate = typeof exif.capturedAt === "string";
  const meta: PhotoMeta = {
    photoId,
    fileName,
    capturedAt: hasExifDate ? exif.capturedAt : importedAt,
    capturedAtSource: hasExifDate ? "exif" : "import",
    areaIds: [],
    width,
    height,
    importedAt,
  };
  if (exif.gps) meta.gps = { lat: exif.gps.lat, lng: exif.gps.lng };
  return meta;
}

const VIENNA_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Vienna",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Format a photo's capture date for display, in Europe/Vienna time
 * (REQ-3.2 AC1). When the date came from the import timestamp rather than
 * EXIF, append the "import date, not capture date" note (REQ-3.2 AC4).
 */
export function formatCaptureDate(
  photo: Pick<PhotoMeta, "capturedAt" | "capturedAtSource">,
): string {
  if (!photo.capturedAt) return "no date";
  const d = new Date(photo.capturedAt);
  if (Number.isNaN(d.getTime())) return "no date";
  // en-CA gives "YYYY-MM-DD, HH:MM"; normalise the comma to a space.
  const formatted = VIENNA_FORMAT.format(d).replace(", ", " ");
  return photo.capturedAtSource === "import"
    ? `${formatted} (import date, not capture date)`
    : formatted;
}

/** Format GPS coordinates in decimal degrees (REQ-3.2 AC2). */
export function formatGps(
  gps: { lat: number; lng: number } | undefined,
): string {
  if (!gps) return "no GPS";
  return `${gps.lat.toFixed(5)}°, ${gps.lng.toFixed(5)}°`;
}

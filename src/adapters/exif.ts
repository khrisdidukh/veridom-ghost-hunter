/**
 * EXIF adapter (design §6.2).
 *
 * Extracts `DateTimeOriginal` (capture date) and GPS latitude/longitude from
 * an image blob using `exifr`. The raw parse function is injectable so tests
 * can supply fixture data without a real image or network.
 *
 * - `capturedAt` is normalised to ISO 8601, or `undefined` if absent — the
 *   caller then sets `capturedAtSource: "import"` (REQ-3.2 AC4).
 * - `gps` is returned only when both latitude and longitude are present.
 * - Any parser error is swallowed and an empty result is returned; EXIF
 *   failure must never prevent photo import (design §7.2).
 */
import type { ExifAdapter, ExifResult } from "./interfaces";

/** Shape of the fields we read from an exifr parse result. */
interface RawExif {
  DateTimeOriginal?: Date | string;
  latitude?: number;
  longitude?: number;
}

/** A function that parses EXIF from an image blob (e.g. `exifr.parse`). */
export type ExifParse = (blob: Blob) => Promise<RawExif | null | undefined>;

function toIso(value: Date | string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  }
  // String form: trust it if it parses as a date, re-normalise to ISO.
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

/**
 * Create an EXIF adapter backed by the given parse function.
 * Production code calls this with `exifr.parse`; tests pass a fake.
 */
export function createExifAdapter(parse: ExifParse): ExifAdapter {
  return {
    async extract(blob: Blob): Promise<ExifResult> {
      let raw: RawExif | null | undefined;
      try {
        raw = await parse(blob);
      } catch {
        // Corrupt or unreadable EXIF — import the photo without metadata.
        return {};
      }
      if (!raw) return {};

      const result: ExifResult = {};
      const capturedAt = toIso(raw.DateTimeOriginal);
      if (capturedAt !== undefined) result.capturedAt = capturedAt;
      if (typeof raw.latitude === "number" && typeof raw.longitude === "number") {
        result.gps = { lat: raw.latitude, lng: raw.longitude };
      }
      return result;
    },
  };
}

/**
 * Production EXIF adapter using `exifr`.
 *
 * `exifr` is imported lazily so test environments (which inject a fake parser
 * via `createExifAdapter`) never load the library.
 */
export const exifAdapter: ExifAdapter = createExifAdapter(async (blob) => {
  const exifr = await import("exifr");
  return exifr.parse(blob, {
    pick: ["DateTimeOriginal", "latitude", "longitude"],
  }) as Promise<RawExif | null>;
});

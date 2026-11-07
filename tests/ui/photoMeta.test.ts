import { describe, it, expect } from "vitest";
import {
  buildPhotoMeta,
  formatCaptureDate,
  formatGps,
} from "@/ui/photos/photoMeta";
import type { ExifResult } from "@/adapters/interfaces";

describe("buildPhotoMeta", () => {
  const importedAt = "2025-10-01T10:00:00.000Z";

  it("uses the EXIF capture date when present and marks source 'exif'", () => {
    const exif: ExifResult = {
      capturedAt: "2025-09-15T12:00:00.000Z",
      gps: { lat: 48.3, lng: 16.3 },
    };
    const meta = buildPhotoMeta({
      photoId: "p1",
      fileName: "x.jpg",
      exif,
      width: 1200,
      height: 800,
      importedAt,
    });
    expect(meta).toEqual({
      photoId: "p1",
      fileName: "x.jpg",
      capturedAt: "2025-09-15T12:00:00.000Z",
      capturedAtSource: "exif",
      gps: { lat: 48.3, lng: 16.3 },
      areaIds: [],
      width: 1200,
      height: 800,
      importedAt,
    });
  });

  it("falls back to the import timestamp and marks source 'import' when no EXIF date", () => {
    const meta = buildPhotoMeta({
      photoId: "p2",
      fileName: "y.jpg",
      exif: {},
      width: 640,
      height: 480,
      importedAt,
    });
    expect(meta.capturedAt).toBe(importedAt);
    expect(meta.capturedAtSource).toBe("import");
    expect(meta.gps).toBeUndefined();
    expect(meta.areaIds).toEqual([]);
  });
});

describe("formatCaptureDate", () => {
  it("formats an EXIF capture date for Europe/Vienna without the import note", () => {
    const text = formatCaptureDate({
      capturedAt: "2025-09-15T12:00:00.000Z",
      capturedAtSource: "exif",
    });
    // 12:00 UTC is 14:00 in Vienna (CEST, UTC+2) in September.
    expect(text).toContain("2025-09-15");
    expect(text).not.toContain("import date");
  });

  it("labels an import-sourced date as not a capture date", () => {
    const text = formatCaptureDate({
      capturedAt: "2025-09-15T12:00:00.000Z",
      capturedAtSource: "import",
    });
    expect(text).toContain("import date, not capture date");
  });

  it("handles a missing date", () => {
    expect(formatCaptureDate({ capturedAtSource: "import" })).toBe(
      "no date",
    );
  });
});

describe("formatGps", () => {
  it("formats coordinates in decimal degrees", () => {
    expect(formatGps({ lat: 48.30512, lng: 16.3432 })).toBe(
      "48.30512°, 16.34320°",
    );
  });

  it("returns a placeholder when no GPS is present", () => {
    expect(formatGps(undefined)).toBe("no GPS");
  });
});

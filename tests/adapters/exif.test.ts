import { describe, it, expect } from "vitest";
import { createExifAdapter } from "@/adapters/exif";

function blob(): Blob {
  return new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });
}

describe("ExifAdapter", () => {
  it("extracts capture date (as ISO 8601) and GPS from EXIF", async () => {
    const parse = async () => ({
      DateTimeOriginal: new Date("2025-09-15T10:30:00.000Z"),
      latitude: 48.305,
      longitude: 16.343,
    });
    const adapter = createExifAdapter(parse);
    const result = await adapter.extract(blob());
    expect(result.capturedAt).toBe("2025-09-15T10:30:00.000Z");
    expect(result.gps).toEqual({ lat: 48.305, lng: 16.343 });
  });

  it("returns undefined capturedAt when EXIF has no date", async () => {
    const parse = async () => ({ latitude: 48.305, longitude: 16.343 });
    const adapter = createExifAdapter(parse);
    const result = await adapter.extract(blob());
    expect(result.capturedAt).toBeUndefined();
    expect(result.gps).toEqual({ lat: 48.305, lng: 16.343 });
  });

  it("returns undefined gps when EXIF has no coordinates", async () => {
    const parse = async () => ({
      DateTimeOriginal: new Date("2025-09-15T10:30:00.000Z"),
    });
    const adapter = createExifAdapter(parse);
    const result = await adapter.extract(blob());
    expect(result.capturedAt).toBe("2025-09-15T10:30:00.000Z");
    expect(result.gps).toBeUndefined();
  });

  it("returns an empty result when there is no EXIF at all", async () => {
    const parse = async () => null;
    const adapter = createExifAdapter(parse);
    const result = await adapter.extract(blob());
    expect(result.capturedAt).toBeUndefined();
    expect(result.gps).toBeUndefined();
  });

  it("accepts a date already given as an ISO string", async () => {
    const parse = async () => ({ DateTimeOriginal: "2025-09-15T10:30:00.000Z" });
    const adapter = createExifAdapter(parse);
    const result = await adapter.extract(blob());
    expect(result.capturedAt).toBe("2025-09-15T10:30:00.000Z");
  });

  it("ignores a partial GPS pair (only latitude present)", async () => {
    const parse = async () => ({ latitude: 48.305 });
    const adapter = createExifAdapter(parse);
    const result = await adapter.extract(blob());
    expect(result.gps).toBeUndefined();
  });

  it("does not throw when the parser rejects; returns empty result", async () => {
    const parse = async () => {
      throw new Error("corrupt image");
    };
    const adapter = createExifAdapter(parse);
    const result = await adapter.extract(blob());
    expect(result).toEqual({});
  });
});

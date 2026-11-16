import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  polygonToSvgPoints,
  polygonCentroid,
  linkedToArea,
  bboxOf,
  labelAnchor,
  areaLabelText,
  labelFontSize,
} from "@/ui/plan/planGeometry";
import type { Area, DiaryEntry, PhotoMeta, Point } from "@/domain/types";

describe("bboxOf", () => {
  it("returns the min and max of the vertices", () => {
    const poly: Point[] = [
      { x: 10, y: 5 },
      { x: 40, y: 8 },
      { x: 25, y: 60 },
    ];
    expect(bboxOf(poly)).toEqual({ minX: 10, minY: 5, maxX: 40, maxY: 60 });
  });

  it("returns a zero box for an empty polygon", () => {
    expect(bboxOf([])).toEqual({ minX: 0, minY: 0, maxX: 0, maxY: 0 });
  });
});

describe("labelAnchor (REQ-P3.1 AC5)", () => {
  it("is the centre of the bounding box, not the vertex average", () => {
    // L-shape: vertex average is (5, 5.83…), bbox centre is (5, 5).
    const poly: Point[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(labelAnchor(poly)).toEqual({ x: 5, y: 5 });
  });

  it("returns the origin for an empty polygon", () => {
    expect(labelAnchor([])).toEqual({ x: 0, y: 0 });
  });
});

describe("areaLabelText (REQ-P3.1 AC2)", () => {
  const base: Area = {
    areaId: "a",
    label: "Ground floor — Bathroom",
    polygon: [],
    fillColour: "#000",
  };

  it("prefers shortLabel", () => {
    expect(areaLabelText({ ...base, shortLabel: "Bathroom" })).toBe("Bathroom");
  });

  it("falls back to label when shortLabel is missing or blank", () => {
    expect(areaLabelText(base)).toBe("Ground floor — Bathroom");
    expect(areaLabelText({ ...base, shortLabel: "  " })).toBe(
      "Ground floor — Bathroom",
    );
  });
});

describe("labelFontSize (REQ-P3.1 AC4)", () => {
  it("returns page units: size on screen divided by the scale", () => {
    // 108 pt wide area, "Bathroom" (8 chars), scale 1: 0.9*108/(0.56*8)=21.7 → 12 px.
    expect(labelFontSize(108, "Bathroom", 1)).toBeCloseTo(12, 9);
    expect(labelFontSize(108, "Bathroom", 2)).toBeCloseTo(6, 9);
  });

  it("never goes below 7 screen pixels", () => {
    expect(labelFontSize(10, "Ground floor — Bathroom", 1)).toBeCloseTo(7, 9);
  });

  it("P10: stays in [7, 12] px and fits the width when the range allows", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 1000, noNaN: true }),
        fc.string({ minLength: 1, maxLength: 40 }),
        fc.double({ min: 0.1, max: 8, noNaN: true }),
        (width, text, scale) => {
          const px = labelFontSize(width, text, scale) * scale;
          expect(px).toBeGreaterThanOrEqual(7 - 1e-9);
          expect(px).toBeLessThanOrEqual(12 + 1e-9);
          const unclamped = (0.9 * width * scale) / (0.56 * text.length);
          if (unclamped >= 7) {
            expect(0.56 * px * text.length).toBeLessThanOrEqual(
              0.9 * width * scale + 1e-6,
            );
          }
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("handles empty text and a zero scale without NaN", () => {
    expect(Number.isFinite(labelFontSize(100, "", 1))).toBe(true);
    expect(Number.isFinite(labelFontSize(100, "x", 0))).toBe(true);
  });
});

describe("polygonToSvgPoints", () => {
  it("joins points as 'x,y x,y …' for an SVG points attribute", () => {
    const poly: Point[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 20 },
    ];
    expect(polygonToSvgPoints(poly)).toBe("0,0 10,0 10,20");
  });

  it("returns an empty string for an empty polygon", () => {
    expect(polygonToSvgPoints([])).toBe("");
  });
});

describe("polygonCentroid", () => {
  it("computes the average of the vertices", () => {
    const poly: Point[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(polygonCentroid(poly)).toEqual({ x: 5, y: 5 });
  });

  it("returns the origin for an empty polygon", () => {
    expect(polygonCentroid([])).toEqual({ x: 0, y: 0 });
  });
});

describe("linkedToArea", () => {
  const entries: DiaryEntry[] = [
    {
      entryId: "e1",
      date: "2025-09-01",
      createdAt: "2025-09-01T08:00:00.000Z",
      author: "owner",
      personnel: "",
      workPerformed: "work",
      deliveries: "",
      problems: "",
      note: "",
      areaIds: ["a1"],
      photoIds: [],
      previousHash: "genesis",
      hash: "h1",
    },
    {
      entryId: "e2",
      date: "2025-09-02",
      createdAt: "2025-09-02T08:00:00.000Z",
      author: "owner",
      personnel: "",
      workPerformed: "other",
      deliveries: "",
      problems: "",
      note: "",
      areaIds: ["a2"],
      photoIds: [],
      previousHash: "h1",
      hash: "h2",
    },
  ];

  const photos: PhotoMeta[] = [
    {
      photoId: "p1",
      fileName: "a.jpg",
      capturedAtSource: "exif",
      areaIds: ["a1"],
      width: 100,
      height: 100,
      importedAt: "2025-09-01T09:00:00.000Z",
    },
    {
      photoId: "p2",
      fileName: "b.jpg",
      capturedAtSource: "import",
      areaIds: ["a9"],
      width: 100,
      height: 100,
      importedAt: "2025-09-01T09:00:00.000Z",
    },
  ];

  it("returns entries and photos that reference the area", () => {
    const result = linkedToArea("a1", entries, photos);
    expect(result.entries.map((e) => e.entryId)).toEqual(["e1"]);
    expect(result.photos.map((p) => p.photoId)).toEqual(["p1"]);
  });

  it("returns empty lists for an area with no links", () => {
    const result = linkedToArea("zzz", entries, photos);
    expect(result.entries).toEqual([]);
    expect(result.photos).toEqual([]);
  });
});

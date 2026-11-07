import { describe, it, expect } from "vitest";
import {
  polygonToSvgPoints,
  polygonCentroid,
  linkedToArea,
} from "@/ui/plan/planGeometry";
import type { DiaryEntry, PhotoMeta, Point } from "@/domain/types";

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

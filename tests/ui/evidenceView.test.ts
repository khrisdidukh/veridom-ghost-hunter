import { describe, it, expect } from "vitest";
import { areaCoverage, unassignedPhotos } from "@/ui/evidence/evidenceView";
import type { DiaryEntry, PhotoMeta, Project } from "@/domain/types";

function entry(id: string, date: string, areaIds: string[]): DiaryEntry {
  return {
    entryId: id,
    date,
    createdAt: `${date}T08:00:00.000Z`,
    author: "owner",
    personnel: "",
    workPerformed: "work",
    deliveries: "",
    problems: "",
    note: "",
    areaIds,
    photoIds: [],
    previousHash: "genesis",
    hash: id,
  };
}

function photo(id: string, fileName: string, areaIds: string[]): PhotoMeta {
  return {
    photoId: id,
    fileName,
    capturedAtSource: "import",
    areaIds,
    width: 10,
    height: 10,
    importedAt: "2025-09-01T00:00:00.000Z",
  };
}

function project(entries: DiaryEntry[], photos: PhotoMeta[]): Project {
  return {
    meta: {
      projectId: "p",
      name: "Test",
      location: { lat: 48.3, lng: 16.3, label: "Klosterneuburg" },
      isDemo: false,
      createdAt: "2025-09-01T00:00:00.000Z",
    },
    planSheets: [
      {
        sheetId: "s1",
        sheetNumber: "A.01",
        title: "Ground floor",
        pdfFileName: "plan.pdf",
        areas: [
          { areaId: "a1", label: "Living room", polygon: [], fillColour: "#111" },
          { areaId: "a2", label: "Bathroom", polygon: [], fillColour: "#222" },
        ],
      },
    ],
    entries,
    photos,
    checks: [],
    findings: [],
  };
}

describe("areaCoverage", () => {
  it("lists every area in declaration order, even with no links", () => {
    const cov = areaCoverage(project([], []));
    expect(cov.map((c) => c.areaId)).toEqual(["a1", "a2"]);
    expect(cov[0]!.entries).toEqual([]);
    expect(cov[0]!.photos).toEqual([]);
  });

  it("links entries and photos to their areas, sorted deterministically", () => {
    const entries = [
      entry("e2", "2025-09-10", ["a1"]),
      entry("e1", "2025-09-08", ["a1", "a2"]),
    ];
    const photos = [
      photo("p2", "b.jpg", ["a1"]),
      photo("p1", "a.jpg", ["a1"]),
    ];
    const cov = areaCoverage(project(entries, photos));
    const living = cov.find((c) => c.areaId === "a1")!;
    expect(living.entries.map((e) => e.entryId)).toEqual(["e1", "e2"]);
    expect(living.photos.map((p) => p.photoId)).toEqual(["p1", "p2"]);
    const bath = cov.find((c) => c.areaId === "a2")!;
    expect(bath.entries.map((e) => e.entryId)).toEqual(["e1"]);
    expect(bath.photos).toEqual([]);
  });
});

describe("unassignedPhotos", () => {
  it("returns photos with no area, sorted by file name", () => {
    const photos = [
      photo("p2", "z.jpg", []),
      photo("p1", "a.jpg", []),
      photo("p3", "linked.jpg", ["a1"]),
    ];
    expect(unassignedPhotos(project([], photos)).map((p) => p.photoId)).toEqual([
      "p1",
      "p2",
    ]);
  });
});

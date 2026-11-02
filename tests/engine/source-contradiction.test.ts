import { describe, it, expect } from "vitest";
import { sourceContradictionRule } from "@/engine/rules/source-contradiction";
import {
  makeEntry,
  makePhoto,
  makeProject,
  resetIds,
} from "./fixtures";

describe("source-contradiction rule", () => {
  it("produces a finding when EXIF date differs from diary date by more than threshold", () => {
    resetIds();
    const photo = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-04T10:00:00.000Z", // 3 days off
      capturedAtSource: "exif",
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["p1"],
    });
    const project = makeProject({ entries: [entry], photos: [photo] });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(1);
    const f = findings[0]!;
    expect(f.ruleId).toBe("source-contradiction");
    expect(f.severity).toBe("info");
    expect(f.sources).toContainEqual({ kind: "diary", entryId: "e1" });
    expect(f.sources).toContainEqual({ kind: "photo", photoId: "p1" });
    expect(f.description).toContain("date");
  });

  it("produces no finding when EXIF date is within threshold", () => {
    resetIds();
    const photo = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-01T14:00:00.000Z", // same day
      capturedAtSource: "exif",
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["p1"],
    });
    const project = makeProject({ entries: [entry], photos: [photo] });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("produces no date finding when photo has no EXIF date (import source)", () => {
    resetIds();
    const photo = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-04T10:00:00.000Z",
      capturedAtSource: "import",
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["p1"],
    });
    const project = makeProject({ entries: [entry], photos: [photo] });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("produces no finding when photo has no capturedAt", () => {
    resetIds();
    const photo = makePhoto({
      photoId: "p1",
      capturedAt: undefined,
      capturedAtSource: "import",
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["p1"],
    });
    const project = makeProject({ entries: [entry], photos: [photo] });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("produces a finding when GPS distance exceeds radius", () => {
    resetIds();
    const photo = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-01T10:00:00.000Z", // same day — no date finding
      capturedAtSource: "exif",
      gps: { lat: 48.5, lng: 16.8 }, // ~40km away from project location
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["p1"],
    });
    const project = makeProject({
      entries: [entry],
      photos: [photo],
      meta: {
        projectId: "test",
        name: "Test",
        location: { lat: 48.305, lng: 16.343, label: "Klosterneuburg" },
        isDemo: false,
        createdAt: "2025-01-01T00:00:00.000Z",
      },
    });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(1);
    const f = findings[0]!;
    expect(f.description).toContain("location");
  });

  it("produces no GPS finding when photo has no GPS", () => {
    resetIds();
    const photo = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-01T10:00:00.000Z",
      capturedAtSource: "exif",
      gps: undefined,
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["p1"],
    });
    const project = makeProject({ entries: [entry], photos: [photo] });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("checks photo against each diary entry it is linked to", () => {
    resetIds();
    const photo = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-05T10:00:00.000Z", // 4 days off from both
      capturedAtSource: "exif",
    });
    const entry1 = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["p1"],
    });
    const entry2 = makeEntry({
      entryId: "e2",
      date: "2025-09-02",
      photoIds: ["p1"],
    });
    const project = makeProject({ entries: [entry1, entry2], photos: [photo] });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(2);
  });

  it("uses configurable threshold and radius from project engineConfig", () => {
    resetIds();
    const photo = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-03T10:00:00.000Z", // 2 days off
      capturedAtSource: "exif",
      gps: undefined,
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["p1"],
    });
    // Default threshold is 1 day, so 2 days → finding
    const project = makeProject({ entries: [entry], photos: [photo] });
    const findingsDefault = sourceContradictionRule.run(project);
    expect(findingsDefault).toHaveLength(1);

    // With threshold of 5 days, 2 days → no finding
    const projectWide = makeProject({
      entries: [entry],
      photos: [photo],
      engineConfig: { dateThresholdDays: 5, gpsRadiusM: 500 },
    });
    const findingsWide = sourceContradictionRule.run(projectWide);
    expect(findingsWide).toHaveLength(0);
  });

  it("produces no finding when entry has no photos", () => {
    resetIds();
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: [],
    });
    const project = makeProject({ entries: [entry], photos: [] });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("skips photo references that don't exist in project", () => {
    resetIds();
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      photoIds: ["nonexistent"],
    });
    const project = makeProject({ entries: [entry], photos: [] });

    const findings = sourceContradictionRule.run(project);
    expect(findings).toHaveLength(0);
  });
});

import { describe, it, expect } from "vitest";
import { workWithoutEvidenceRule } from "@/engine/rules/work-without-evidence";
import { makeEntry, makeProject } from "./fixtures";

describe("work-without-evidence rule", () => {
  it("produces a finding when work has no photo and no area", () => {
    const entry = makeEntry({
      workPerformed: "Demolition work",
      areaIds: [],
      photoIds: [],
    });
    const project = makeProject({ entries: [entry] });

    const findings = workWithoutEvidenceRule.run(project);
    expect(findings).toHaveLength(1);
    const f = findings[0]!;
    expect(f.ruleId).toBe("work-without-evidence");
    expect(f.severity).toBe("info");
    expect(f.sources).toContainEqual({ kind: "diary", entryId: entry.entryId });
  });

  it("produces no finding when work has an area but no photo (D1)", () => {
    const entry = makeEntry({
      workPerformed: "Plumbing work",
      areaIds: ["area-1"],
      photoIds: [],
    });
    const project = makeProject({ entries: [entry] });

    expect(workWithoutEvidenceRule.run(project)).toHaveLength(0);
  });

  it("produces a finding when work has photo but no area", () => {
    const entry = makeEntry({
      workPerformed: "Electrical work",
      areaIds: [],
      photoIds: ["photo-1"],
    });
    const project = makeProject({ entries: [entry] });

    const findings = workWithoutEvidenceRule.run(project);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.severity).toBe("info");
  });

  it("produces no finding when work has both photo and area", () => {
    const entry = makeEntry({
      workPerformed: "Tiling work",
      areaIds: ["area-1"],
      photoIds: ["photo-1"],
    });
    const project = makeProject({ entries: [entry] });

    const findings = workWithoutEvidenceRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("skips entries with empty workPerformed", () => {
    const entry = makeEntry({
      workPerformed: "",
      areaIds: [],
      photoIds: [],
    });
    const project = makeProject({ entries: [entry] });

    const findings = workWithoutEvidenceRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("evaluates correction entries on their own merits", () => {
    const original = makeEntry({
      entryId: "e1",
      workPerformed: "Plumbing work",
      areaIds: ["area-1"],
      photoIds: [],
    });
    const correction = makeEntry({
      entryId: "e2",
      correctionOf: "e1",
      workPerformed: "Plumbing work (corrected)",
      areaIds: ["area-1"],
      photoIds: ["photo-1"],
    });
    const project = makeProject({ entries: [original, correction] });

    const findings = workWithoutEvidenceRule.run(project);
    // The correction adds a photo, so no finding for it.
    // The original is superseded — no finding for it either.
    expect(findings).toHaveLength(0);
  });

  it("finds a finding for a correction that still lacks a plan area", () => {
    const original = makeEntry({
      entryId: "e1",
      workPerformed: "Plumbing work",
      areaIds: ["area-1"],
      photoIds: [],
    });
    const correction = makeEntry({
      entryId: "e2",
      correctionOf: "e1",
      workPerformed: "Plumbing work (corrected)",
      areaIds: [],
      photoIds: [],
    });
    const project = makeProject({ entries: [original, correction] });

    const findings = workWithoutEvidenceRule.run(project);
    // Correction has no area and no photo → finding for the correction.
    // Original is superseded → no finding for the original.
    expect(findings).toHaveLength(1);
    expect(findings[0]!.sources).toContainEqual({
      kind: "diary",
      entryId: "e2",
    });
  });

  it("reports the no-photo-and-no-area and photo-but-no-area wording", () => {
    const both = makeEntry({ entryId: "e1", areaIds: [], photoIds: [] });
    const photoOnly = makeEntry({ entryId: "e2", areaIds: [], photoIds: ["p1"] });
    const findings = workWithoutEvidenceRule.run(
      makeProject({ entries: [both, photoOnly] }),
    );
    expect(findings.map((f) => f.title)).toEqual([
      "Work recorded with no photo and no plan area",
      "Work recorded with no plan area",
    ]);
  });
});

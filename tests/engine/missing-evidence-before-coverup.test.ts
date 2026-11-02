import { describe, it, expect } from "vitest";
import { missingEvidenceBeforeCoverupRule } from "@/engine/rules/missing-evidence-before-coverup";
import {
  makeArea,
  makeCheck,
  makeEntry,
  makePhoto,
  makePlanSheet,
  makeProject,
  oenormB2110,
  din4108_2,
  resetIds,
} from "./fixtures";

describe("missing-evidence-before-coverup rule", () => {
  it("produces a finding when covering work is done but no evidence of the check", () => {
    resetIds();
    const area = makeArea({ areaId: "bathroom", label: "Bathroom" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "pressure-test",
      description: "Pipework pressure test",
      planAreaId: "bathroom",
      coveringWork: "Screed pour",
      reference: oenormB2110,
    });
    const coveringEntry = makeEntry({
      entryId: "e1",
      date: "2025-09-15",
      workPerformed: "Screed pour (Estrich) completed in bathroom",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [coveringEntry],
      checks: [check],
    });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    expect(findings).toHaveLength(1);
    const f = findings[0]!;
    expect(f.ruleId).toBe("missing-evidence-before-coverup");
    expect(f.severity).toBe("covered");
    expect(f.sources).toContainEqual({ kind: "check", checkId: "pressure-test" });
    expect(f.sources).toContainEqual({
      kind: "plan",
      sheetId: "s1",
      areaId: "bathroom",
    });
    expect(f.sources).toContainEqual({ kind: "diary", entryId: "e1" });
  });

  it("produces no finding when evidence exists before covering work (diary)", () => {
    resetIds();
    const area = makeArea({ areaId: "bathroom", label: "Bathroom" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "pressure-test",
      description: "Pipework pressure test",
      planAreaId: "bathroom",
      coveringWork: "Screed pour",
    });
    const evidenceEntry = makeEntry({
      entryId: "e1",
      date: "2025-09-10",
      createdAt: "2025-09-10T08:00:00.000Z",
      workPerformed: "Pressure test of pipework done",
      note: "Pipework pressure test passed",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const coveringEntry = makeEntry({
      entryId: "e2",
      date: "2025-09-15",
      createdAt: "2025-09-15T08:00:00.000Z",
      workPerformed: "Screed pour (Estrich) completed in bathroom",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [evidenceEntry, coveringEntry],
      checks: [check],
    });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("produces no finding when evidence exists before covering work (photo)", () => {
    resetIds();
    const area = makeArea({ areaId: "bathroom", label: "Bathroom" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "pressure-test",
      description: "Pipework pressure test",
      planAreaId: "bathroom",
      coveringWork: "Screed pour",
    });
    const evidencePhoto = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-10T10:00:00.000Z",
      areaIds: ["bathroom"],
    });
    const coveringEntry = makeEntry({
      entryId: "e1",
      date: "2025-09-15",
      workPerformed: "Screed pour (Estrich) completed in bathroom",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [coveringEntry],
      photos: [evidencePhoto],
      checks: [check],
    });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("produces a finding when photo is dated after the covering work", () => {
    resetIds();
    const area = makeArea({ areaId: "bathroom", label: "Bathroom" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "pressure-test",
      description: "Pipework pressure test",
      planAreaId: "bathroom",
      coveringWork: "Screed pour",
    });
    const latePhoto = makePhoto({
      photoId: "p1",
      capturedAt: "2025-09-20T10:00:00.000Z", // after covering
      areaIds: ["bathroom"],
    });
    const coveringEntry = makeEntry({
      entryId: "e1",
      date: "2025-09-15",
      workPerformed: "Screed pour (Estrich) completed in bathroom",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [coveringEntry],
      photos: [latePhoto],
      checks: [check],
    });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.severity).toBe("covered");
  });

  it("produces cover-up-soon when covering work is scheduled but not done", () => {
    resetIds();
    const area = makeArea({ areaId: "bathroom", label: "Bathroom" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "pressure-test",
      description: "Pipework pressure test",
      planAreaId: "bathroom",
      coveringWork: "Screed pour",
    });
    const scheduledEntry = makeEntry({
      entryId: "e1",
      date: "2025-09-10",
      workPerformed: "Screed pour scheduled for next week (Estrich geplant)",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [scheduledEntry],
      checks: [check],
    });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.severity).toBe("cover-up-soon");
  });

  it("produces no finding when covering work is not yet mentioned", () => {
    resetIds();
    const area = makeArea({ areaId: "bathroom", label: "Bathroom" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "pressure-test",
      description: "Pipework pressure test",
      planAreaId: "bathroom",
      coveringWork: "Screed pour",
    });
    const unrelatedEntry = makeEntry({
      entryId: "e1",
      date: "2025-09-01",
      workPerformed: "Demolition of tiles",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [unrelatedEntry],
      checks: [check],
    });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("uses earliest covering entry when multiple exist", () => {
    resetIds();
    const area = makeArea({ areaId: "bathroom", label: "Bathroom" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "pressure-test",
      description: "Pipework pressure test",
      planAreaId: "bathroom",
      coveringWork: "Screed pour",
    });
    const earlyCovering = makeEntry({
      entryId: "e1",
      date: "2025-09-10",
      createdAt: "2025-09-10T08:00:00.000Z",
      workPerformed: "Screed pour started (Estrich)",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const lateCovering = makeEntry({
      entryId: "e2",
      date: "2025-09-15",
      createdAt: "2025-09-15T08:00:00.000Z",
      workPerformed: "Screed pour completed (Estrich fertig)",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [earlyCovering, lateCovering],
      checks: [check],
    });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    // The earliest covering entry is e1 — both are "done" markers,
    // so severity should be covered
    expect(findings).toHaveLength(1);
    expect(findings[0]!.severity).toBe("covered");
  });

  it("skips check referencing a non-existent area", () => {
    resetIds();
    const check = makeCheck({
      checkId: "pressure-test",
      description: "Pipework pressure test",
      planAreaId: "nonexistent",
      coveringWork: "Screed pour",
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-15",
      workPerformed: "Screed pour in bathroom",
      areaIds: ["nonexistent"],
      photoIds: [],
    });
    const project = makeProject({ entries: [entry], checks: [check] });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("evidence matched by check description keyword in diary note", () => {
    resetIds();
    const area = makeArea({ areaId: "living-room", label: "Living room" });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "vapour-barrier",
      description: "Vapour barrier inspection",
      planAreaId: "living-room",
      coveringWork: "Drywall",
      reference: din4108_2,
    });
    const evidenceEntry = makeEntry({
      entryId: "e1",
      date: "2025-09-05",
      createdAt: "2025-09-05T08:00:00.000Z",
      workPerformed: "General work",
      note: "Vapour barrier inspected and installed correctly",
      areaIds: ["living-room"],
      photoIds: [],
    });
    const coveringEntry = makeEntry({
      entryId: "e2",
      date: "2025-09-12",
      createdAt: "2025-09-12T08:00:00.000Z",
      workPerformed: "Drywall (Gipskarton) installed in living room",
      areaIds: ["living-room"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [evidenceEntry, coveringEntry],
      checks: [check],
    });

    const findings = missingEvidenceBeforeCoverupRule.run(project);
    expect(findings).toHaveLength(0);
  });
});

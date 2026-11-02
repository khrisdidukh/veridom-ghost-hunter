import { describe, it, expect } from "vitest";
import { planDeviationRule } from "@/engine/rules/plan-deviation";
import {
  makeArea,
  makeEntry,
  makePlanSheet,
  makeProject,
  makeCheck,
  resetIds,
} from "./fixtures";

describe("plan-deviation rule", () => {
  it("detects deviation when diary says 'moved' vs plan", () => {
    resetIds();
    const area = makeArea({
      areaId: "living-sockets",
      label: "Living room sockets",
      plannedWork: "Socket on north wall",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-08",
      workPerformed: "Steckdose moved from north wall to east wall per owner request",
      areaIds: ["living-sockets"],
      photoIds: [],
    });
    const project = makeProject({ planSheets: [sheet], entries: [entry] });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(1);
    const f = findings[0]!;
    expect(f.ruleId).toBe("plan-deviation");
    expect(f.sources).toContainEqual({
      kind: "plan",
      sheetId: "s1",
      areaId: "living-sockets",
    });
    expect(f.sources).toContainEqual({ kind: "diary", entryId: "e1" });
  });

  it("produces no finding when diary matches plan (no deviation marker)", () => {
    resetIds();
    const area = makeArea({
      areaId: "living-sockets",
      label: "Living room sockets",
      plannedWork: "Socket on north wall",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-08",
      workPerformed: "Socket installed on north wall as planned",
      areaIds: ["living-sockets"],
      photoIds: [],
    });
    const project = makeProject({ planSheets: [sheet], entries: [entry] });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("skips areas without plannedWork", () => {
    resetIds();
    const area = makeArea({
      areaId: "bathroom",
      label: "Bathroom",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const entry = makeEntry({
      entryId: "e1",
      workPerformed: "Tiles moved from west to east wall",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({ planSheets: [sheet], entries: [entry] });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("produces no finding when no diary entry mentions the area", () => {
    resetIds();
    const area = makeArea({
      areaId: "living-room",
      label: "Living room",
      plannedWork: "Socket on north wall",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const entry = makeEntry({
      entryId: "e1",
      workPerformed: "Demolition in hallway",
      areaIds: ["hallway"],
      photoIds: [],
    });
    const project = makeProject({ planSheets: [sheet], entries: [entry] });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(0);
  });

  it("severity is cover-up-soon when covering work is scheduled but not done", () => {
    resetIds();
    const area = makeArea({
      areaId: "living-room",
      label: "Living room",
      plannedWork: "Socket on north wall",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "c1",
      planAreaId: "living-room",
      coveringWork: "Drywall",
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-08",
      workPerformed: "Steckdose moved from north wall to east wall",
      areaIds: ["living-room"],
      photoIds: [],
    });
    const coveringEntry = makeEntry({
      entryId: "e2",
      date: "2025-09-10",
      createdAt: "2025-09-10T08:00:00.000Z",
      workPerformed: "Drywall scheduled for next week",
      areaIds: ["living-room"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [entry, coveringEntry],
      checks: [check],
    });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.severity).toBe("cover-up-soon");
  });

  it("severity is covered when covering work is done", () => {
    resetIds();
    const area = makeArea({
      areaId: "living-room",
      label: "Living room",
      plannedWork: "Socket on north wall",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const check = makeCheck({
      checkId: "c1",
      planAreaId: "living-room",
      coveringWork: "Drywall",
    });
    const entry = makeEntry({
      entryId: "e1",
      date: "2025-09-08",
      workPerformed: "Steckdose moved from north wall to east wall",
      areaIds: ["living-room"],
      photoIds: [],
    });
    const coveringEntry = makeEntry({
      entryId: "e2",
      date: "2025-09-12",
      createdAt: "2025-09-12T08:00:00.000Z",
      workPerformed: "Drywall installed and completed (Gipskarton fertig)",
      areaIds: ["living-room"],
      photoIds: [],
    });
    const project = makeProject({
      planSheets: [sheet],
      entries: [entry, coveringEntry],
      checks: [check],
    });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.severity).toBe("covered");
  });

  it("correction supersedes original — cites correction entry", () => {
    resetIds();
    const area = makeArea({
      areaId: "living-room",
      label: "Living room",
      plannedWork: "Socket on north wall",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const original = makeEntry({
      entryId: "e1",
      date: "2025-09-08",
      createdAt: "2025-09-08T08:00:00.000Z",
      workPerformed: "Socket installed as planned",
      areaIds: ["living-room"],
      photoIds: [],
    });
    const correction = makeEntry({
      entryId: "e2",
      date: "2025-09-09",
      createdAt: "2025-09-09T08:00:00.000Z",
      correctionOf: "e1",
      workPerformed: "Socket moved from north wall to east wall",
      areaIds: ["living-room"],
      photoIds: [],
    });
    const project = makeProject({ planSheets: [sheet], entries: [original, correction] });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(1);
    // The finding should cite the correction entry, not the original
    expect(findings[0]!.sources).toContainEqual({ kind: "diary", entryId: "e2" });
    expect(findings[0]!.sources).not.toContainEqual({
      kind: "diary",
      entryId: "e1",
    });
  });

  it("detects German deviation marker 'statt' (instead of)", () => {
    resetIds();
    const area = makeArea({
      areaId: "kitchen",
      label: "Kitchen",
      plannedWork: "Window on south wall",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const entry = makeEntry({
      entryId: "e1",
      workPerformed: "Fenster statt Südwand an Ostwand eingebaut",
      areaIds: ["kitchen"],
      photoIds: [],
    });
    const project = makeProject({ planSheets: [sheet], entries: [entry] });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(1);
  });

  it("detects deviation marker 'changed'", () => {
    resetIds();
    const area = makeArea({
      areaId: "bathroom",
      label: "Bathroom",
      plannedWork: "Bathtub on west side",
    });
    const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
    const entry = makeEntry({
      entryId: "e1",
      workPerformed: "Bathtub position changed from west to east side",
      areaIds: ["bathroom"],
      photoIds: [],
    });
    const project = makeProject({ planSheets: [sheet], entries: [entry] });

    const findings = planDeviationRule.run(project);
    expect(findings).toHaveLength(1);
  });
});

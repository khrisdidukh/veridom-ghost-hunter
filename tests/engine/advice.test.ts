import { describe, it, expect } from "vitest";
import { missingEvidenceBeforeCoverupRule } from "@/engine/rules/missing-evidence-before-coverup";
import { runGhostHunt } from "@/engine/runGhostHunt";
import type { Advice, Project } from "@/domain/types";
import {
  makeArea,
  makeCheck,
  makeEntry,
  makePlanSheet,
  makeProject,
  resetIds,
} from "./fixtures";

const advice: Advice = {
  now: "Ask the plumber for the signed record.",
  later: "A leak under finished tiles means opening the floor.",
};

/** A project where the check has no evidence and the covering work is done. */
function projectWith(ifMissed: Advice | undefined): Project {
  resetIds();
  const area = makeArea({ areaId: "bath" });
  const sheet = makePlanSheet({ sheetId: "s1", areas: [area] });
  const check = makeCheck({
    checkId: "c1",
    planAreaId: "bath",
    description: "Pressure test",
    coveringWork: "Screed pour",
    ...(ifMissed ? { ifMissed } : {}),
  });
  const covering = makeEntry({
    entryId: "e1",
    workPerformed: "Screed poured over the pipes",
    areaIds: ["bath"],
    photoIds: [],
  });
  return makeProject({ planSheets: [sheet], checks: [check], entries: [covering] });
}

describe("finding.advice (REQ-P6.1)", () => {
  it("copies the check's ifMissed into the finding", () => {
    const [f] = missingEvidenceBeforeCoverupRule.run(projectWith(advice));
    expect(f).toBeDefined();
    expect(f!.advice).toEqual(advice);
  });

  it("copies rather than shares the object", () => {
    const project = projectWith(advice);
    const [f] = missingEvidenceBeforeCoverupRule.run(project);
    expect(f!.advice).not.toBe(project.checks[0]!.ifMissed);
  });

  it("leaves advice undefined when the check has no ifMissed", () => {
    const [f] = missingEvidenceBeforeCoverupRule.run(projectWith(undefined));
    expect(f).toBeDefined();
    expect(f!.advice).toBeUndefined();
    expect("advice" in f!).toBe(false);
  });

  it("keeps the generic texts filled when advice is present (D3, REQ-P6.3 AC2)", () => {
    const withAdvice = missingEvidenceBeforeCoverupRule.run(projectWith(advice))[0]!;
    const without = missingEvidenceBeforeCoverupRule.run(projectWith(undefined))[0]!;
    expect(withAdvice.whatToDoNow).toBe(without.whatToDoNow);
    expect(withAdvice.whyCheaperNow).toBe(without.whyCheaperNow);
    expect(withAdvice.whatToDoNow.length).toBeGreaterThan(0);
  });

  it("does not change ids, severity, sources or order", () => {
    const a = runGhostHunt(projectWith(advice));
    const b = runGhostHunt(projectWith(undefined));
    const strip = (fs: typeof a) =>
      fs.map(({ advice: _a, ...rest }) => rest);
    expect(strip(a)).toEqual(strip(b));
  });
});

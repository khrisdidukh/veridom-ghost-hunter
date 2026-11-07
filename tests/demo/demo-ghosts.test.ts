import { describe, it, expect, beforeAll } from "vitest";
import { buildDemoProject } from "@/demo/demoData";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { verifyChain } from "@/diary/verifyChain";
import { webCryptoSha256 } from "@/diary/hash";
import type { Finding, Project } from "@/domain/types";

/**
 * T11.4 — the bundled demo project must yield EXACTLY the four planted ghosts
 * (design §9.4, §9.6, REQ-10.1 AC3), with no accidental noise, and its hash
 * chain must verify.
 *
 * The project is built in-memory from the authoritative data in
 * `src/demo/demoData.ts` (the same data the static `public/demo/project.json`
 * mirrors), so this test does not depend on the demo-asset scripts having run.
 *
 * Ghosts:
 *   A — missing vapour-barrier evidence before drywall (missing-evidence, living)
 *   B — socket moved vs plan                            (plan-deviation, sockets)
 *   C — screed poured with no pressure-test evidence    (missing-evidence, bath)
 *   D — kitchen window photo date contradicts the diary (source-contradiction)
 *
 * If this test fails, adjust the demo data in src/demo/demoData.ts (and mirror
 * the change in scripts/generate-project.mjs) until exactly these four appear.
 */

let project: Project;
let findings: Finding[];

beforeAll(async () => {
  project = await buildDemoProject(webCryptoSha256);
  findings = runGhostHunt(project);
});

describe("Demo project — exactly four planted ghosts", () => {
  it("has a valid hash chain", async () => {
    const v = await verifyChain(project.entries, webCryptoSha256);
    expect(v.tamperedEntries).toEqual([]);
    expect(v.brokenLinks).toEqual([]);
    expect(v.ok).toBe(true);
  });

  it("is flagged as demo data with ~20 diary days", () => {
    expect(project.meta.isDemo).toBe(true);
    expect(project.entries.length).toBeGreaterThanOrEqual(19);
    expect(project.entries.length).toBeLessThanOrEqual(21);
  });

  it("has a checklist of ≥6 checks with ≥2 norm refs and ≥1 owner-defined", () => {
    expect(project.checks.length).toBeGreaterThanOrEqual(6);
    const withRef = project.checks.filter((c) => c.reference);
    const ownerDefined = project.checks.filter((c) => !c.reference);
    expect(withRef.length).toBeGreaterThanOrEqual(2);
    expect(ownerDefined.length).toBeGreaterThanOrEqual(1);
  });

  it("produces exactly four findings", () => {
    expect(findings).toHaveLength(4);
  });

  it("every finding cites at least one existing source", () => {
    const entryIds = new Set(project.entries.map((e) => e.entryId));
    const photoIds = new Set(project.photos.map((p) => p.photoId));
    const checkIds = new Set(project.checks.map((c) => c.checkId));
    const areaIds = new Set<string>();
    const sheetIds = new Set<string>();
    for (const sheet of project.planSheets) {
      sheetIds.add(sheet.sheetId);
      for (const a of sheet.areas) areaIds.add(a.areaId);
    }
    for (const f of findings) {
      expect(f.sources.length).toBeGreaterThanOrEqual(1);
      for (const s of f.sources) {
        switch (s.kind) {
          case "diary":
            expect(entryIds.has(s.entryId)).toBe(true);
            break;
          case "photo":
            expect(photoIds.has(s.photoId)).toBe(true);
            break;
          case "check":
            expect(checkIds.has(s.checkId)).toBe(true);
            break;
          case "plan":
            expect(sheetIds.has(s.sheetId)).toBe(true);
            expect(areaIds.has(s.areaId)).toBe(true);
            break;
        }
      }
    }
  });

  it("Ghost A — missing vapour-barrier evidence before drywall (living room)", () => {
    const a = findings.find(
      (f) =>
        f.ruleId === "missing-evidence-before-coverup" &&
        f.sources.some(
          (s) => s.kind === "check" && s.checkId === "check-vapour-barrier",
        ),
    );
    expect(a).toBeDefined();
    expect(
      a!.sources.some((s) => s.kind === "plan" && s.areaId === "area-living"),
    ).toBe(true);
  });

  it("Ghost B — socket moved vs plan (living room sockets)", () => {
    const b = findings.find((f) => f.ruleId === "plan-deviation");
    expect(b).toBeDefined();
    expect(
      b!.sources.some(
        (s) => s.kind === "plan" && s.areaId === "area-living-sockets",
      ),
    ).toBe(true);
    expect(b!.sources.some((s) => s.kind === "diary")).toBe(true);
  });

  it("Ghost C — screed poured with no pressure-test evidence (bathroom)", () => {
    const c = findings.find(
      (f) =>
        f.ruleId === "missing-evidence-before-coverup" &&
        f.sources.some(
          (s) => s.kind === "check" && s.checkId === "check-pipework-pressure",
        ),
    );
    expect(c).toBeDefined();
    expect(
      c!.sources.some((s) => s.kind === "plan" && s.areaId === "area-bathroom"),
    ).toBe(true);
  });

  it("Ghost D — kitchen window photo date contradicts the diary", () => {
    const d = findings.find((f) => f.ruleId === "source-contradiction");
    expect(d).toBeDefined();
    expect(d!.type).toBe("source-contradiction");
    expect(d!.sources.some((s) => s.kind === "photo")).toBe(true);
    expect(d!.sources.some((s) => s.kind === "diary")).toBe(true);
  });

  it("produces no work-without-evidence noise and exactly the intended counts", () => {
    const count = (ruleId: string) =>
      findings.filter((f) => f.ruleId === ruleId).length;
    expect(count("work-without-evidence")).toBe(0);
    expect(count("missing-evidence-before-coverup")).toBe(2);
    expect(count("plan-deviation")).toBe(1);
    expect(count("source-contradiction")).toBe(1);
  });
});

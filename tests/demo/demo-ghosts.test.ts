import { describe, it, expect, beforeAll } from "vitest";
import { buildDemoProject } from "@/demo/demoData";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { verifyChain } from "@/diary/verifyChain";
import { webCryptoSha256 } from "@/diary/hash";
import type { Finding, Project, SourceRef } from "@/domain/types";

/**
 * Demo ghosts (REQ-P5.4, design §7.5; first spec T11.4, REQ-10.1 AC3).
 *
 * The bundled demo project must yield EXACTLY four findings, with the ids,
 * severities and sources of design §7.5, and its hash chain must verify.
 *
 * The project is built in-memory from `src/demo/demoData.ts` (the same data
 * `public/demo/project.json` mirrors), so this test does not depend on the demo
 * asset scripts having run.
 *
 *   A — missing vapour-barrier evidence before drywall (living room, covered)
 *   B — socket moved vs plan                            (sockets, info)
 *   C — screed poured with no pressure-test evidence    (bathroom, covered)
 *   D — kitchen window photo date contradicts the diary (info)
 *
 * If this fails, fix the demo data (and mirror it in scripts/generate-project.mjs),
 * not the expectations.
 */

let project: Project;
let findings: Finding[];

beforeAll(async () => {
  project = await buildDemoProject(webCryptoSha256);
  findings = runGhostHunt(project);
});

const byId = (id: string) => findings.find((f) => f.findingId === id);

describe("Demo project facts", () => {
  it("has a valid hash chain", async () => {
    const v = await verifyChain(project.entries, webCryptoSha256);
    expect(v.tamperedEntries).toEqual([]);
    expect(v.brokenLinks).toEqual([]);
    expect(v.ok).toBe(true);
  });

  it("is demo data with 20 diary days, 17 photos and 8 checks", () => {
    expect(project.meta.isDemo).toBe(true);
    expect(project.entries).toHaveLength(20);
    expect(project.photos).toHaveLength(17);
    expect(project.checks).toHaveLength(8);
  });

  it("has seven areas on two sheets, including a bedroom", () => {
    expect(project.planSheets.map((s) => s.sheetNumber)).toEqual(["A.01", "A.02"]);
    const areaIds = project.planSheets.flatMap((s) => s.areas.map((a) => a.areaId));
    expect(areaIds).toHaveLength(7);
    expect(areaIds).toContain("area-bedroom");
  });

  it("has ≥2 checks with norm refs, ≥1 owner-defined, and every check has ifMissed", () => {
    expect(project.checks.filter((c) => c.reference).length).toBeGreaterThanOrEqual(2);
    expect(project.checks.filter((c) => !c.reference).length).toBeGreaterThanOrEqual(1);
    for (const c of project.checks) {
      expect(c.ifMissed?.now.trim().length ?? 0).toBeGreaterThan(0);
      expect(c.ifMissed?.later.trim().length ?? 0).toBeGreaterThan(0);
    }
  });
});

describe("Demo project — exactly four planted ghosts", () => {
  it("produces exactly the four findings of design §7.5", () => {
    expect(findings.map((f) => f.findingId).sort()).toEqual(
      [
        "missing-evidence-before-coverup:check-pipework-pressure:area-bathroom",
        "missing-evidence-before-coverup:check-vapour-barrier:area-living",
        "plan-deviation:area-living-sockets:demo-entry-06",
        "source-contradiction:date:demo-entry-11:demo-photo-06",
      ].sort(),
    );
  });

  it("orders them covered, covered, info, info", () => {
    expect(findings.map((f) => f.severity)).toEqual(["covered", "covered", "info", "info"]);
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

  it("Ghost A — vapour barrier missing before drywall in the living room (covered)", () => {
    const a = byId("missing-evidence-before-coverup:check-vapour-barrier:area-living");
    expect(a?.severity).toBe("covered");
    expect(a?.sources).toEqual<SourceRef[]>([
      { kind: "check", checkId: "check-vapour-barrier" },
      { kind: "plan", sheetId: "sheet-ground", areaId: "area-living" },
      { kind: "diary", entryId: "demo-entry-13" },
    ]);
  });

  it("Ghost B — socket moved vs plan (info)", () => {
    const b = byId("plan-deviation:area-living-sockets:demo-entry-06");
    expect(b?.severity).toBe("info");
    expect(b?.sources).toEqual<SourceRef[]>([
      { kind: "plan", sheetId: "sheet-electrical", areaId: "area-living-sockets" },
      { kind: "diary", entryId: "demo-entry-06" },
    ]);
  });

  it("Ghost C — screed over pipes with no pressure-test evidence (covered)", () => {
    const c = byId("missing-evidence-before-coverup:check-pipework-pressure:area-bathroom");
    expect(c?.severity).toBe("covered");
    expect(c?.sources).toEqual<SourceRef[]>([
      { kind: "check", checkId: "check-pipework-pressure" },
      { kind: "plan", sheetId: "sheet-ground", areaId: "area-bathroom" },
      { kind: "diary", entryId: "demo-entry-14" },
    ]);
  });

  it("Ghost D — kitchen window photo dated three days before the entry (info)", () => {
    const d = byId("source-contradiction:date:demo-entry-11:demo-photo-06");
    expect(d?.severity).toBe("info");
    expect(d?.sources).toEqual<SourceRef[]>([
      { kind: "diary", entryId: "demo-entry-11" },
      { kind: "photo", photoId: "demo-photo-06" },
    ]);
  });

  it("ghosts A and C carry the author-written advice of their checks", () => {
    const a = byId("missing-evidence-before-coverup:check-vapour-barrier:area-living");
    const c = byId("missing-evidence-before-coverup:check-pipework-pressure:area-bathroom");
    const adviceOf = (id: string) => project.checks.find((k) => k.checkId === id)?.ifMissed;
    expect(a?.advice).toEqual(adviceOf("check-vapour-barrier"));
    expect(c?.advice).toEqual(adviceOf("check-pipework-pressure"));
    expect(c?.advice?.now).toMatch(/signed pressure-test record/);
  });

  it("has no work-without-evidence noise", () => {
    expect(findings.filter((f) => f.ruleId === "work-without-evidence")).toHaveLength(0);
  });
});

describe("Demo project — bedroom is the satisfied contrast (REQ-P5.2)", () => {
  it("has a bedroom vapour-barrier check that produces no finding", () => {
    const check = project.checks.find((c) => c.checkId === "check-vapour-barrier-bedroom");
    expect(check?.planAreaId).toBe("area-bedroom");
    expect(findings.some((f) => f.sources.some((s) => s.kind === "check" && s.checkId === check?.checkId))).toBe(false);
  });

  it("records the vapour barrier with two photos before the bedroom drywall", () => {
    const barrier = project.entries.find(
      (e) => e.areaIds.includes("area-bedroom") && /vapour/i.test(e.workPerformed),
    );
    const drywall = project.entries.find(
      (e) => e.areaIds.includes("area-bedroom") && /drywall/i.test(e.workPerformed),
    );
    expect(barrier).toBeDefined();
    expect(drywall).toBeDefined();
    expect(barrier!.photoIds).toHaveLength(2);
    expect(barrier!.date < drywall!.date).toBe(true);
  });
});

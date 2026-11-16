import { describe, it, expect, beforeAll } from "vitest";
import fc from "fast-check";
import { buildReport, reportPhotoKeys } from "@/report/buildReport";
import type { ReportModel } from "@/report/buildReport";
import { buildDemoProject } from "@/demo/demoData";
import { DEMO_CREDITS } from "@/demo/credits";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { verifyChain } from "@/diary/verifyChain";
import { webCryptoSha256 } from "@/diary/hash";
import type {
  ChainVerification,
  Finding,
  NormReference,
  Project,
  Severity,
} from "@/domain/types";
import {
  makeArea,
  makeCheck,
  makeEntry,
  makePhoto,
  makePlanSheet,
  makeProject,
  oenormB2110,
} from "../engine/fixtures";

const NOW = "2026-11-16T20:00:00.000Z";
const OK: ChainVerification = { ok: true, tamperedEntries: [], brokenLinks: [] };

let demo: Project;
let demoFindings: Finding[];
let demoVerification: ChainVerification;
let demoReport: ReportModel;

beforeAll(async () => {
  demo = await buildDemoProject(webCryptoSha256);
  demoFindings = runGhostHunt(demo);
  demoVerification = await verifyChain(demo.entries, webCryptoSha256);
  demoReport = buildReport({
    project: demo,
    findings: demoFindings,
    verification: demoVerification,
    now: NOW,
  });
});

describe("buildReport on the demo project (REQ-P10.1)", () => {
  it("starts with project facts, counts, period and chain status", () => {
    expect(demoReport.projectName).toBe(demo.meta.name);
    expect(demoReport.isDemo).toBe(true);
    expect(demoReport.generatedAt).toBe(NOW);
    expect(demoReport.counts).toEqual({
      entries: 20,
      corrections: 0,
      photos: 17,
      findings: 4,
    });
    expect(demoReport.period).toEqual({ from: "2025-09-01", to: "2025-10-20" });
    expect(demoReport.chain.ok).toBe(true);
    expect(demoReport.chain.label).toMatch(/intact/i);
  });

  it("gives the full hash and id of the last entry", () => {
    const last = demo.entries[demo.entries.length - 1]!;
    expect(demoReport.chain.lastEntryId).toBe(last.entryId);
    expect(demoReport.chain.lastHash).toBe(last.hash);
    expect(demoReport.chain.lastHash).toHaveLength(64);
  });

  it("has one diary row per entry, in chain order, all sealed", () => {
    expect(demoReport.diary).toHaveLength(20);
    expect(demoReport.diary.map((r) => r.entryId)).toEqual(
      demo.entries.map((e) => e.entryId),
    );
    expect(demoReport.diary.every((r) => r.mark === "sealed")).toBe(true);
  });

  it("shortens each row's hash to first 8 and last 6 characters", () => {
    const row = demoReport.diary[0]!;
    const entry = demo.entries[0]!;
    expect(row.shortHash).toBe(`${entry.hash.slice(0, 8)}…${entry.hash.slice(-6)}`);
  });

  it("lists photos of an entry with file name and capture date", () => {
    const row = demoReport.diary.find((r) => r.entryId === "demo-entry-04")!;
    expect(row.photos.map((p) => p.photoId)).toEqual(["demo-photo-01"]);
    expect(row.photos[0]!.fileName.length).toBeGreaterThan(0);
    expect(row.photos[0]!.captured).toContain("2025-09-10");
    expect(row.areas.length).toBe(1);
  });

  it("has a weather line for entries with weather and a fallback for others", () => {
    for (const row of demoReport.diary) {
      expect(row.weather.length).toBeGreaterThan(0);
    }
  });

  it("lists the four findings with sources (id and label) and advice", () => {
    expect(demoReport.findings.map((f) => f.findingId)).toEqual(
      demoFindings.map((f) => f.findingId),
    );
    expect(demoReport.findings).toHaveLength(4);
    for (const f of demoReport.findings) {
      expect(f.sources.length).toBeGreaterThanOrEqual(1);
      for (const s of f.sources) {
        expect(s.id.length).toBeGreaterThan(0);
        expect(s.label.length).toBeGreaterThan(0);
      }
      expect(f.advice).toHaveLength(2);
    }
  });

  it("uses the author-written advice for findings that have it (REQ-P6.2)", () => {
    const withAdvice = demoFindings.filter((f) => f.advice);
    expect(withAdvice.length).toBeGreaterThanOrEqual(2);
    for (const f of withAdvice) {
      const rf = demoReport.findings.find((x) => x.findingId === f.findingId)!;
      expect(rf.advice).toEqual([
        { heading: "What to do now", text: f.advice!.now },
        { heading: "What it takes later", text: f.advice!.later },
      ]);
    }
  });

  it("names norm references by document, edition, issuer and review date only (AC5)", () => {
    expect(demoReport.checks).toHaveLength(8);
    const withRef = demoReport.checks.filter((c) => c.reference);
    expect(withRef.length).toBeGreaterThanOrEqual(2);
    for (const c of withRef) {
      const keys = Object.keys(c.reference!).sort();
      expect(
        keys.every((k) =>
          ["document", "edition", "issuer", "reviewedAt", "url"].includes(k),
        ),
      ).toBe(true);
      expect(c.reference!.document.length).toBeGreaterThan(0);
    }
    expect(demoReport.checks.some((c) => c.reference === null)).toBe(true);
  });

  it("states that it is not an expert opinion (AC6)", () => {
    expect(demoReport.notes.join(" ")).toMatch(/not an expert opinion/i);
  });

  it("ends with credits for all 17 source photos (REQ-P10.4)", () => {
    expect(demoReport.credits).toHaveLength(DEMO_CREDITS.length);
    expect(demoReport.credits).toHaveLength(17);
    for (const c of demoReport.credits ?? []) {
      expect(c.author.length).toBeGreaterThan(0);
      expect(c.licence.length).toBeGreaterThan(0);
    }
    expect(demoReport.creditsNote).toMatch(/Wikimedia Commons/);
  });
});

describe("buildReport with a failing chain (AC4)", () => {
  it("shows the verification passed in, with the affected ids and broken marks", () => {
    const bad: ChainVerification = {
      ok: false,
      tamperedEntries: ["demo-entry-03"],
      brokenLinks: [{ entryId: "demo-entry-04", expected: "a", actual: "b" }],
    };
    const r = buildReport({
      project: demo,
      findings: demoFindings,
      verification: bad,
      now: NOW,
    });
    expect(r.chain.ok).toBe(false);
    expect(r.chain.tamperedEntries).toEqual(["demo-entry-03"]);
    expect(r.chain.brokenLinks).toEqual(["demo-entry-04"]);
    expect(r.chain.label).toMatch(/tampered/i);
    const marks = new Map(r.diary.map((x) => [x.entryId, x.mark]));
    expect(marks.get("demo-entry-03")).toBe("broken");
    expect(marks.get("demo-entry-04")).toBe("broken");
    expect(marks.get("demo-entry-05")).toBe("sealed");
  });
});

describe("buildReport on other projects", () => {
  it("has no credits for a non-demo project", () => {
    const r = buildReport({
      project: makeProject(),
      findings: [],
      verification: OK,
      now: NOW,
    });
    expect(r.isDemo).toBe(false);
    expect(r.credits).toBeNull();
    expect(r.creditsNote).toBeNull();
  });

  it("handles an empty project", () => {
    const r = buildReport({
      project: makeProject(),
      findings: [],
      verification: OK,
      now: NOW,
    });
    expect(r.period).toEqual({ from: null, to: null });
    expect(r.chain.lastHash).toBeNull();
    expect(r.chain.lastEntryId).toBeNull();
    expect(r.diary).toEqual([]);
    expect(r.counts).toEqual({ entries: 0, corrections: 0, photos: 0, findings: 0 });
  });

  it("counts corrections and links them to the original", () => {
    const original = makeEntry({ entryId: "e-1", hash: "h1" });
    const correction = makeEntry({
      entryId: "e-2",
      correctionOf: "e-1",
      previousHash: "h1",
      hash: "h2",
    });
    const r = buildReport({
      project: makeProject({ entries: [original, correction] }),
      findings: [],
      verification: OK,
      now: NOW,
    });
    expect(r.counts.corrections).toBe(1);
    expect(r.diary[1]!.correctionOf).toBe("e-1");
    expect(r.diary[0]!.correctionOf).toBeUndefined();
  });

  it("keeps an unknown area or photo id visible instead of dropping it", () => {
    const e = makeEntry({ areaIds: ["ghost-area"], photoIds: ["ghost-photo"] });
    const r = buildReport({
      project: makeProject({ entries: [e] }),
      findings: [],
      verification: OK,
      now: NOW,
    });
    expect(r.diary[0]!.areas).toEqual(["ghost-area"]);
    expect(r.diary[0]!.photos.map((p) => p.photoId)).toEqual(["ghost-photo"]);
  });

  it("resolves area labels and photo details from the project", () => {
    const area = makeArea({ areaId: "a-1", label: "Ground floor — Bathroom" });
    const sheet = makePlanSheet({ areas: [area] });
    const photo = makePhoto({ photoId: "p-1", fileName: "pipe.jpg" });
    const e = makeEntry({ areaIds: ["a-1"], photoIds: ["p-1"] });
    const r = buildReport({
      project: makeProject({ planSheets: [sheet], photos: [photo], entries: [e] }),
      findings: [],
      verification: OK,
      now: NOW,
    });
    expect(r.diary[0]!.areas).toEqual(["Ground floor — Bathroom"]);
    expect(r.diary[0]!.photos[0]!.fileName).toBe("pipe.jpg");
  });
});

describe("reportPhotoKeys", () => {
  it("returns one distinct key per photo reference of a row", () => {
    const keys = reportPhotoKeys(demoReport);
    expect(keys).toHaveLength(17);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

// ── P17 — Report is complete and deterministic (REQ-P10.1) ────

const SEVERITIES: Severity[] = ["cover-up-soon", "covered", "info"];
const SENTINEL = "NORM-VALUE-SENTINEL-0.15-W/mK";

const fcIso = fc
  .integer({ min: 1735689600000, max: 1767225600000 })
  .map((ms) => new Date(ms).toISOString());

const fcProjectInput = fc
  .record({
    entries: fc.array(
      fc.record({
        date: fcIso.map((s) => s.slice(0, 10)),
        personnel: fc.string({ maxLength: 20 }),
        work: fc.string({ maxLength: 40 }),
        deliveries: fc.string({ maxLength: 20 }),
        problems: fc.string({ maxLength: 20 }),
        areaIdx: fc.array(fc.nat(4), { maxLength: 3 }),
        photoIdx: fc.array(fc.nat(4), { maxLength: 3 }),
        hash: fc.string({ minLength: 1, maxLength: 70 }),
        isCorrection: fc.boolean(),
      }),
      { maxLength: 15 },
    ),
    photoDates: fc.array(fcIso, { minLength: 4, maxLength: 4 }),
    findings: fc.array(
      fc.record({
        severity: fc.constantFrom(...SEVERITIES),
        title: fc.string({ maxLength: 30 }),
        description: fc.string({ maxLength: 60 }),
        entryIdx: fc.nat(14),
        withAdvice: fc.boolean(),
      }),
      { maxLength: 8 },
    ),
    tampered: fc.array(fc.nat(14), { maxLength: 3 }),
    isDemo: fc.boolean(),
  })
  .map((g) => {
    const area = makeArea({ areaId: "a0", label: "Area 0" });
    const sheet = makePlanSheet({ sheetId: "s0", areas: [area] });
    const photos = g.photoDates.map((d, i) =>
      makePhoto({ photoId: `ph${i}`, fileName: `f${i}.jpg`, capturedAt: d }),
    );
    const entries = g.entries.map((e, i) =>
      makeEntry({
        entryId: `e${i}`,
        date: e.date,
        personnel: e.personnel,
        workPerformed: e.work,
        deliveries: e.deliveries,
        problems: e.problems,
        areaIds: e.areaIdx.map((n) => (n < 1 ? "a0" : `unknown-${n}`)),
        photoIds: e.photoIdx.map((n) => `ph${n}`),
        hash: e.hash,
        ...(e.isCorrection && i > 0 ? { correctionOf: `e${i - 1}` } : {}),
      }),
    );
    const rogue = { ...oenormB2110, value: SENTINEL } as unknown as NormReference;
    const project = makeProject({
      planSheets: [sheet],
      photos,
      entries,
      checks: [
        makeCheck({ checkId: "c0", planAreaId: "a0", reference: rogue }),
        makeCheck({ checkId: "c1", planAreaId: "a0" }),
      ],
    });
    project.meta.isDemo = g.isDemo;
    const findings: Finding[] = g.findings.map((f, i) => ({
      findingId: `rule:f${i}`,
      ruleId: "rule",
      type: "t",
      severity: f.severity,
      title: f.title,
      description: f.description,
      sources: [
        entries.length > 0
          ? { kind: "diary", entryId: `e${f.entryIdx % entries.length}` }
          : { kind: "check", checkId: "c0" },
      ],
      whatToDoNow: "now",
      whyCheaperNow: "cheaper",
      ...(f.withAdvice ? { advice: { now: "A-now", later: "A-later" } } : {}),
    }));
    const verification: ChainVerification =
      g.tampered.length === 0 || entries.length === 0
        ? OK
        : {
            ok: false,
            tamperedEntries: [
              ...new Set(g.tampered.map((n) => `e${n % entries.length}`)),
            ],
            brokenLinks: [],
          };
    return { project, findings, verification };
  });

describe("P17 — report is complete and deterministic", () => {
  it("is deterministic, complete, and quotes no norm value", () => {
    fc.assert(
      fc.property(fcProjectInput, ({ project, findings, verification }) => {
        const a = buildReport({ project, findings, verification, now: NOW });
        const b = buildReport({ project, findings, verification, now: NOW });
        expect(a).toEqual(b);

        expect(a.diary).toHaveLength(project.entries.length);
        expect(a.diary.map((r) => r.entryId)).toEqual(
          project.entries.map((e) => e.entryId),
        );

        const ids = a.findings.map((f) => f.findingId);
        expect(ids).toEqual(findings.map((f) => f.findingId));
        expect(new Set(ids).size).toBe(ids.length);
        expect(a.counts.findings).toBe(findings.length);

        const last = project.entries[project.entries.length - 1];
        expect(a.chain.lastHash).toBe(last ? last.hash : null);
        expect(a.chain.ok).toBe(verification.ok);

        // Only the reference fields of a check may reach the report.
        expect(JSON.stringify(a)).not.toContain(SENTINEL);
        expect(a.checks.find((c) => c.checkId === "c0")?.reference?.document).toBe(
          oenormB2110.document,
        );
        expect(a.credits === null).toBe(!project.meta.isDemo);
      }),
      { numRuns: 1000 },
    );
  });
});

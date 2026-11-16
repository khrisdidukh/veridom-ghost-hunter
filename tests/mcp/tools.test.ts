import { describe, it, expect, beforeAll } from "vitest";
import fc from "fast-check";
import { buildDemoProject } from "@/demo/demoData";
import { fakeSha256, webCryptoSha256 } from "@/diary/hash";
import { runGhostHunt } from "@/engine/runGhostHunt";
import type { Project, SourceRef, Weather } from "@/domain/types";
import { TOOLS, callTool, getTool, type ToolCallResult, type ToolDeps } from "../../mcp/tools";

/**
 * MCP tools (REQ-P13.3, P13.4, design §14.5, property P23).
 *
 * Every tool runs on the demo project through `callTool`, the same entry point
 * the protocol handler uses. No network: the weather fetcher is a stub.
 */

let demo: Project;

beforeAll(async () => {
  demo = await buildDemoProject(webCryptoSha256);
});

const WEATHER: Weather = {
  temperatureMin: 4,
  temperatureMax: 11,
  temperatureAvg: 7,
  precipitation: 0.2,
  windSpeed: 14,
  source: "open-meteo",
};

interface Harness {
  deps: ToolDeps;
  logs: string[];
  weatherCalls: [string, number, number][];
}

function harness(
  project: Project | (() => Promise<Project>),
  opts: { weather?: Weather | null | "throw"; hash?: ToolDeps["hash"] } = {},
): Harness {
  const logs: string[] = [];
  const weatherCalls: [string, number, number][] = [];
  const weather = opts.weather === undefined ? WEATHER : opts.weather;
  const deps: ToolDeps = {
    getProject: typeof project === "function" ? project : () => Promise.resolve(project),
    hash: opts.hash ?? webCryptoSha256,
    fetchWeather: (date, lat, lng) => {
      weatherCalls.push([date, lat, lng]);
      if (weather === "throw") return Promise.reject(new Error("network down"));
      return Promise.resolve(weather);
    },
    log: (m) => logs.push(m),
  };
  return { deps, logs, weatherCalls };
}

async function call(h: Harness, name: string, args?: unknown): Promise<ToolCallResult> {
  const tool = getTool(name);
  if (!tool) throw new Error(`no tool ${name}`);
  return callTool(tool, args, h.deps);
}

function payload(r: ToolCallResult): any {
  expect(r.isError, r.content[0]?.text).toBe(false);
  return r.structuredContent;
}

describe("tool registry", () => {
  it("offers exactly the six tools", () => {
    expect(TOOLS.map((t) => t.name).sort()).toEqual([
      "get_diary_entry",
      "get_weather_history",
      "list_checks",
      "project_summary",
      "run_ghost_hunt",
      "verify_chain",
    ]);
  });

  it("every tool is read-only, strict about arguments and has a description", () => {
    for (const t of TOOLS) {
      expect(t.description.length, t.name).toBeGreaterThan(20);
      expect(t.inputSchema.type, t.name).toBe("object");
      expect(t.inputSchema.additionalProperties, t.name).toBe(false);
      expect(t.annotations.readOnlyHint, t.name).toBe(true);
      expect(t.annotations.openWorldHint === true, t.name).toBe(t.name === "get_weather_history");
    }
  });

  it("publishes no top-level oneOf, anyOf or allOf in any inputSchema (model APIs reject them)", async () => {
    const { handleMessage } = await import("../../mcp/protocol");
    const res = await handleMessage(harness(demo).deps, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    });
    const tools = (res?.result as { tools: { name: string; inputSchema: object }[] }).tools;
    expect(tools).toHaveLength(6);
    for (const t of tools) {
      for (const key of ["oneOf", "anyOf", "allOf"]) {
        expect(Object.prototype.hasOwnProperty.call(t.inputSchema, key), `${t.name}.${key}`).toBe(false);
      }
    }
  });

  it("get_diary_entry publishes both properties as optional and says exactly one is required", () => {
    const t = getTool("get_diary_entry")!;
    expect(Object.keys(t.inputSchema.properties ?? {}).sort()).toEqual(["date", "entryId"]);
    expect(t.inputSchema.required).toBeUndefined();
    expect(t.description).toMatch(/exactly one/i);
  });

  it("getTool returns undefined for an unknown name", () => {
    expect(getTool("write_file")).toBeUndefined();
  });
});

describe("callTool result shape", () => {
  it("wraps a payload as pretty-printed text plus structuredContent", async () => {
    const r = await call(harness(demo), "project_summary");
    expect(r.isError).toBe(false);
    expect(r.content).toHaveLength(1);
    expect(r.content[0]!.type).toBe("text");
    expect(r.content[0]!.text).toBe(JSON.stringify(r.structuredContent, null, 2));
  });

  it("reports invalid arguments as a tool error that names the problem", async () => {
    const r = await call(harness(demo), "project_summary", { colour: "red" });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain("colour");
  });

  it("reports an unreadable project as a tool error with the reason", async () => {
    const h = harness(() => Promise.reject(new Error("Project file x.json: not valid JSON")));
    const r = await call(h, "verify_chain");
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain("not valid JSON");
  });

  it("turns an unexpected throw into an error result, logs it, and keeps going", async () => {
    const h = harness(demo, { hash: { hash: () => Promise.reject(new Error("boom")) } });
    const r = await call(h, "verify_chain");
    expect(r.isError).toBe(true);
    expect(h.logs.join(" ")).toContain("boom");
    const ok = await call(h, "list_checks");
    expect(ok.isError).toBe(false);
  });
});

describe("project_summary", () => {
  it("counts the demo: 20 entries, 17 photos, 8 checks, 2 sheets, 7 areas", async () => {
    const p = payload(await call(harness(demo), "project_summary"));
    expect(p.name).toBe(demo.meta.name);
    expect(p.isDemo).toBe(true);
    expect(p.counts).toEqual({
      entries: 20,
      corrections: 0,
      photos: 17,
      planSheets: 2,
      areas: 7,
      checks: 8,
    });
    expect(p.dateRange).toEqual({ first: "2025-09-01", last: "2025-10-20" });
    expect(p.chain).toEqual({ ok: true, tamperedEntries: [], brokenLinks: 0 });
    expect(p.lastEntryId).toBe(demo.entries[19]!.entryId);
    expect(p.lastHash).toBe(demo.entries[19]!.hash);
  });

  it("handles a project with no entries", async () => {
    const empty: Project = { ...demo, entries: [], photos: [], findings: [] };
    const p = payload(await call(harness(empty), "project_summary"));
    expect(p.dateRange).toBeNull();
    expect(p.lastEntryId).toBeNull();
    expect(p.lastHash).toBeNull();
    expect(p.chain.ok).toBe(true);
  });

  it("counts corrections", async () => {
    const p = payload(await call(harness(withCorrectionOf06(demo)), "project_summary"));
    expect(p.counts.corrections).toBe(1);
    expect(p.counts.entries).toBe(21);
  });
});

describe("verify_chain", () => {
  it("passes on the demo", async () => {
    const p = payload(await call(harness(demo), "verify_chain"));
    expect(p).toEqual({
      ok: true,
      tamperedEntries: [],
      brokenLinks: [],
      entriesChecked: 20,
      lastHash: demo.entries[19]!.hash,
    });
  });

  it("names a tampered entry", async () => {
    const tampered = tamper(demo, 3);
    const p = payload(await call(harness(tampered), "verify_chain"));
    expect(p.ok).toBe(false);
    expect(p.tamperedEntries).toEqual([demo.entries[3]!.entryId]);
    const s = payload(await call(harness(tampered), "project_summary"));
    expect(s.chain.ok).toBe(false);
  });

  it("passes on an empty diary", async () => {
    const p = payload(
      await call(harness({ ...demo, entries: [], findings: [] }), "verify_chain"),
    );
    expect(p.ok).toBe(true);
    expect(p.entriesChecked).toBe(0);
    expect(p.lastHash).toBeNull();
  });
});

describe("run_ghost_hunt", () => {
  const IDS = [
    "missing-evidence-before-coverup:check-pipework-pressure:area-bathroom",
    "missing-evidence-before-coverup:check-vapour-barrier:area-living",
    "plan-deviation:area-living-sockets:demo-entry-06",
    "source-contradiction:date:demo-entry-11:demo-photo-06",
  ];

  it("returns the four demo findings with advice and labelled source ids", async () => {
    const p = payload(await call(harness(demo), "run_ghost_hunt"));
    expect(p.total).toBe(4);
    expect(p.bySeverity).toEqual({ "cover-up-soon": 0, covered: 2, info: 2 });
    expect(p.findings.map((f: any) => f.findingId).sort()).toEqual(IDS);

    for (const f of p.findings) {
      expect(f.sources.length).toBeGreaterThanOrEqual(1);
      for (const s of f.sources) {
        expect(typeof s.label).toBe("string");
        expect(s.label.length).toBeGreaterThan(0);
        const id = s.entryId ?? s.photoId ?? s.checkId ?? s.sheetId;
        expect(typeof id).toBe("string");
      }
    }

    const ghostA = p.findings.find((f: any) => f.findingId === IDS[1]);
    expect(ghostA.advice.now).toMatch(/vapour barrier/i);
    expect(ghostA.advice.later.length).toBeGreaterThan(10);
    expect(ghostA.sources.map((s: any) => s.kind).sort()).toEqual(["check", "diary", "plan"]);
    expect(ghostA.sources.find((s: any) => s.kind === "check").checkId).toBe("check-vapour-barrier");
    expect(ghostA.sources.find((s: any) => s.kind === "plan")).toMatchObject({
      sheetId: "sheet-ground",
      areaId: "area-living",
    });
    expect(ghostA.sources.find((s: any) => s.kind === "diary").entryId).toBe("demo-entry-13");

    const ghostD = p.findings.find((f: any) => f.findingId === IDS[3]);
    expect(ghostD.advice).toBeUndefined();
    expect(ghostD.sources).toEqual([
      expect.objectContaining({ kind: "diary", entryId: "demo-entry-11" }),
      expect.objectContaining({ kind: "photo", photoId: "demo-photo-06" }),
    ]);
  });

  it("keeps the engine order and the generic texts", async () => {
    const p = payload(await call(harness(demo), "run_ghost_hunt"));
    const engine = runGhostHunt(demo);
    expect(p.findings.map((f: any) => f.findingId)).toEqual(engine.map((f) => f.findingId));
    expect(p.findings[0].whatToDoNow).toBe(engine[0]!.whatToDoNow);
    expect(p.findings[0].whyCheaperNow).toBe(engine[0]!.whyCheaperNow);
  });

  it("filters by severity", async () => {
    const p = payload(await call(harness(demo), "run_ghost_hunt", { severity: "covered" }));
    expect(p.total).toBe(2);
    expect(p.findings.every((f: any) => f.severity === "covered")).toBe(true);
    const none = payload(await call(harness(demo), "run_ghost_hunt", { severity: "cover-up-soon" }));
    expect(none.total).toBe(0);
    expect(none.findings).toEqual([]);
  });

  it("filters by area, using the same area a finding is shown under", async () => {
    const living = payload(await call(harness(demo), "run_ghost_hunt", { areaId: "area-living" }));
    expect(living.findings.map((f: any) => f.findingId)).toEqual([IDS[1]]);
    const kitchen = payload(await call(harness(demo), "run_ghost_hunt", { areaId: "area-kitchen" }));
    expect(kitchen.findings.map((f: any) => f.findingId)).toEqual([IDS[3]]);
  });

  it("says so when the area does not exist", async () => {
    const r = await call(harness(demo), "run_ghost_hunt", { areaId: "area-attic" });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain("area-attic");
    expect(r.content[0]!.text.toLowerCase()).toContain("no evidence");
  });

  it("rejects an unknown severity", async () => {
    const r = await call(harness(demo), "run_ghost_hunt", { severity: "urgent" });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain("severity");
  });
});

describe("get_diary_entry", () => {
  it("returns one entry by id with its chain mark", async () => {
    const p = payload(await call(harness(demo), "get_diary_entry", { entryId: "demo-entry-06" }));
    expect(p.entries).toHaveLength(1);
    const e = p.entries[0];
    expect(e.entryId).toBe("demo-entry-06");
    expect(e.workPerformed).toMatch(/moved/);
    expect(e.hash).toBe(demo.entries[6]!.hash);
    expect(e.chain).toBe("sealed");
    expect(e.supersededBy).toBeNull();
  });

  it("returns the entries of one date", async () => {
    const p = payload(await call(harness(demo), "get_diary_entry", { date: "2025-09-26" }));
    expect(p.entries.map((e: any) => e.entryId)).toEqual(["demo-entry-13"]);
  });

  it("says 'no evidence' for an unknown id or a date without entries", async () => {
    const byId = await call(harness(demo), "get_diary_entry", { entryId: "nope" });
    expect(byId.isError).toBe(true);
    expect(byId.content[0]!.text).toContain("nope");
    expect(byId.content[0]!.text.toLowerCase()).toContain("no evidence");

    const byDate = await call(harness(demo), "get_diary_entry", { date: "2025-09-02" });
    expect(byDate.isError).toBe(true);
    expect(byDate.content[0]!.text).toContain("2025-09-02");
    expect(byDate.content[0]!.text.toLowerCase()).toContain("no evidence");
  });

  it("requires exactly one of entryId and date and a well-formed date", async () => {
    const h = harness(demo);
    expect((await call(h, "get_diary_entry", {})).isError).toBe(true);
    expect((await call(h, "get_diary_entry")).isError).toBe(true);
    expect(
      (await call(h, "get_diary_entry", { entryId: "demo-entry-06", date: "2025-09-15" })).isError,
    ).toBe(true);
    const bad = await call(h, "get_diary_entry", { date: "15.09.2025" });
    expect(bad.isError).toBe(true);
    expect(bad.content[0]!.text).toContain("date");
  });

  it("names the rule in the error when neither or both are given", async () => {
    const h = harness(demo);
    for (const args of [{}, { entryId: "demo-entry-06", date: "2025-09-15" }]) {
      const r = await call(h, "get_diary_entry", args);
      expect(r.isError).toBe(true);
      expect(r.content[0]!.text).toContain("provide exactly one of: entryId or date");
    }
  });

  it("marks an entry as superseded by its correction", async () => {
    const project = withCorrectionOf06(demo);
    const p = payload(await call(harness(project), "get_diary_entry", { entryId: "demo-entry-06" }));
    expect(p.entries[0].supersededBy).toBe("demo-correction-06");
    const c = payload(await call(harness(project), "get_diary_entry", { entryId: "demo-correction-06" }));
    expect(c.entries[0].correctionOf).toBe("demo-entry-06");
    expect(c.entries[0].supersededBy).toBeNull();
  });

  it("marks a tampered entry as broken and its neighbour as sealed", async () => {
    const tampered = tamper(demo, 3);
    const p = payload(
      await call(harness(tampered), "get_diary_entry", { entryId: demo.entries[3]!.entryId }),
    );
    expect(p.entries[0].chain).toBe("broken");
    const before = payload(
      await call(harness(tampered), "get_diary_entry", { entryId: demo.entries[2]!.entryId }),
    );
    expect(before.entries[0].chain).toBe("sealed");
  });
});

describe("list_checks", () => {
  it("lists the 8 demo checks with references (no values) and advice", async () => {
    const p = payload(await call(harness(demo), "list_checks"));
    expect(p.checks).toHaveLength(8);

    const allowed = new Set(["document", "edition", "issuer", "reviewedAt", "url"]);
    let withRef = 0;
    let ownerDefined = 0;
    for (const c of p.checks) {
      expect(c.ownerDefined).toBe(c.reference === null);
      if (c.reference) {
        withRef++;
        for (const k of Object.keys(c.reference)) expect(allowed.has(k), k).toBe(true);
        expect(c.reference.document.length).toBeGreaterThan(0);
        expect(c.reference.edition.length).toBeGreaterThan(0);
        expect(c.reference.issuer.length).toBeGreaterThan(0);
        expect(c.reference.reviewedAt.length).toBeGreaterThan(0);
      } else {
        ownerDefined++;
      }
      expect(c.ifMissed.now.length).toBeGreaterThan(0);
      expect(c.ifMissed.later.length).toBeGreaterThan(0);
      expect(c.areaLabel.length).toBeGreaterThan(0);
    }
    expect(withRef).toBeGreaterThanOrEqual(2);
    expect(ownerDefined).toBeGreaterThanOrEqual(1);
  });

  it("filters by area", async () => {
    const p = payload(await call(harness(demo), "list_checks", { areaId: "area-bedroom" }));
    expect(p.checks).toHaveLength(1);
    expect(p.checks[0].planAreaId).toBe("area-bedroom");
    expect(p.checks[0].areaLabel).toBe("Ground floor — Bedroom");
  });

  it("says 'no evidence' for an area that does not exist", async () => {
    const r = await call(harness(demo), "list_checks", { areaId: "area-attic" });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text.toLowerCase()).toContain("no evidence");
  });

  it("returns null advice for a check without ifMissed", async () => {
    const [first, ...rest] = demo.checks;
    const { ifMissed: _i, ...bare } = first!;
    const project: Project = { ...demo, checks: [bare, ...rest] };
    const p = payload(await call(harness(project), "list_checks"));
    expect(p.checks[0].ifMissed).toBeNull();
  });
});

describe("get_weather_history", () => {
  it("defaults to the project location", async () => {
    const h = harness(demo);
    const p = payload(await call(h, "get_weather_history", { date: "2025-09-24" }));
    expect(h.weatherCalls).toEqual([["2025-09-24", demo.meta.location.lat, demo.meta.location.lng]]);
    expect(p).toEqual({
      date: "2025-09-24",
      latitude: demo.meta.location.lat,
      longitude: demo.meta.location.lng,
      weather: WEATHER,
      source: "open-meteo",
    });
  });

  it("uses given coordinates", async () => {
    const h = harness(demo);
    const p = payload(
      await call(h, "get_weather_history", { date: "2025-09-24", latitude: 47.07, longitude: 15.44 }),
    );
    expect(h.weatherCalls).toEqual([["2025-09-24", 47.07, 15.44]]);
    expect(p.latitude).toBe(47.07);
  });

  it("says 'weather unavailable' when the fetch gives nothing", async () => {
    const r = await call(harness(demo, { weather: null }), "get_weather_history", { date: "2025-09-24" });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain("weather unavailable");
  });

  it("survives a throwing fetcher", async () => {
    const h = harness(demo, { weather: "throw" });
    const r = await call(h, "get_weather_history", { date: "2025-09-24" });
    expect(r.isError).toBe(true);
    expect(h.logs.join(" ")).toContain("network down");
  });

  it("rejects bad input without calling the network", async () => {
    const h = harness(demo);
    for (const args of [
      {},
      { date: "24.09.2025" },
      { date: "2025-02-30" },
      { date: "2025-09-24", latitude: 95, longitude: 10 },
      { date: "2025-09-24", latitude: 48 },
      { date: "2025-09-24", longitude: 16 },
      { date: "2025-09-24", extra: 1 },
    ]) {
      const r = await call(h, "get_weather_history", args);
      expect(r.isError, JSON.stringify(args)).toBe(true);
    }
    expect(h.weatherCalls).toEqual([]);
  });
});

// ── P23 ───────────────────────────────────────────────────

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** A random sub-project of the demo: keeps array order, may drop ifMissed, may leave dangling ids. */
function fcSubProject(base: Project): fc.Arbitrary<Project> {
  const subset = <T,>(items: T[]) =>
    fc
      .array(fc.boolean(), { minLength: items.length, maxLength: items.length })
      .map((keep) => items.filter((_, i) => keep[i]));
  return fc
    .record({
      entries: subset(base.entries),
      photos: subset(base.photos),
      checks: subset(base.checks),
      stripAdvice: fc.boolean(),
    })
    .map(({ entries, photos, checks, stripAdvice }) => ({
      ...base,
      entries,
      photos,
      checks: stripAdvice
        ? checks.map((c) => {
            const { ifMissed: _i, ...rest } = c;
            return rest;
          })
        : checks,
      findings: [],
    }));
}

function sourceRefOf(s: any): SourceRef {
  switch (s.kind) {
    case "plan":
      return { kind: "plan", sheetId: s.sheetId, areaId: s.areaId };
    case "diary":
      return { kind: "diary", entryId: s.entryId };
    case "photo":
      return { kind: "photo", photoId: s.photoId };
    default:
      return { kind: "check", checkId: s.checkId };
  }
}

describe("P23 — tools are read-only and consistent", () => {
  it("never throw on a frozen project, return serialisable payloads, and match the engine", async () => {
    const areaIds = demo.planSheets.flatMap((s) => s.areas.map((a) => a.areaId));
    const anyArea = fc.oneof(fc.constantFrom(...areaIds), fc.string({ maxLength: 8 }));
    const entryIds = demo.entries.map((e) => e.entryId);

    type Call = [string, unknown];
    const fcCall: fc.Arbitrary<Call> = fc.oneof(
      fc.constant<Call>(["project_summary", {}]),
      fc.constant<Call>(["verify_chain", {}]),
      fc.constant<Call>(["run_ghost_hunt", {}]),
      fc
        .record(
          { severity: fc.constantFrom("cover-up-soon", "covered", "info"), areaId: anyArea },
          { requiredKeys: [] },
        )
        .map((a): Call => ["run_ghost_hunt", a]),
      fc.record({ areaId: anyArea }, { requiredKeys: [] }).map((a): Call => ["list_checks", a]),
      fc
        .oneof(
          fc.record({
            entryId: fc.oneof(fc.constantFrom(...entryIds), fc.string({ maxLength: 8 })),
          }),
          fc.record({
            date: fc.constantFrom("2025-09-01", "2025-09-26", "2025-10-20", "2026-01-01"),
          }),
        )
        .map((a): Call => ["get_diary_entry", a]),
      fc
        .record(
          {
            date: fc.constantFrom("2025-09-24", "2025-10-01"),
            latitude: fc.double({ min: -90, max: 90, noNaN: true }),
            longitude: fc.double({ min: -180, max: 180, noNaN: true }),
          },
          { requiredKeys: ["date"] },
        )
        .filter((a) => "latitude" in a === "longitude" in a)
        .map((a): Call => ["get_weather_history", a]),
    );

    await fc.assert(
      fc.asyncProperty(fcSubProject(demo), fcCall, async (sub, [name, args]) => {
        const frozen = deepFreeze(structuredClone(sub));
        const h = harness(frozen, { hash: fakeSha256 });
        const result = await call(h, name, args);

        // never throws (we got here), text matches structured content, no swallowed error
        expect(result.content).toHaveLength(1);
        if (!result.isError) {
          expect(JSON.parse(result.content[0]!.text)).toEqual(result.structuredContent);
        }
        expect(h.logs).toEqual([]);

        if (name === "run_ghost_hunt" && !result.isError) {
          const out = (result.structuredContent as any).findings as any[];
          if (Object.keys(args as object).length === 0) {
            // compare with the engine on the unfrozen original: a rule that
            // mutated its input would throw on the frozen copy and differ here
            const engine = runGhostHunt(sub);
            expect(out.map((f) => f.findingId)).toEqual(engine.map((f) => f.findingId));
            expect(out.map((f) => f.sources.map(sourceRefOf))).toEqual(
              engine.map((f) => f.sources),
            );
          }
          const entrySet = new Set(frozen.entries.map((e) => e.entryId));
          const photoSet = new Set(frozen.photos.map((p) => p.photoId));
          const checkSet = new Set(frozen.checks.map((c) => c.checkId));
          const sheetSet = new Set(frozen.planSheets.map((s) => s.sheetId));
          const areaSet = new Set(frozen.planSheets.flatMap((s) => s.areas.map((a) => a.areaId)));
          for (const f of out) {
            expect(f.sources.length).toBeGreaterThanOrEqual(1);
            for (const s of f.sources) {
              if (s.kind === "diary") expect(entrySet.has(s.entryId)).toBe(true);
              if (s.kind === "photo") expect(photoSet.has(s.photoId)).toBe(true);
              if (s.kind === "check") expect(checkSet.has(s.checkId)).toBe(true);
              if (s.kind === "plan") {
                expect(sheetSet.has(s.sheetId)).toBe(true);
                expect(areaSet.has(s.areaId)).toBe(true);
              }
            }
          }
        }
      }),
      { numRuns: 300 },
    );
  });
});

// ── helpers ───────────────────────────────────────────────

function tamper(project: Project, index: number): Project {
  const entries = project.entries.map((e, i) =>
    i === index ? { ...e, workPerformed: e.workPerformed + " (edited later)" } : e,
  );
  return { ...project, entries };
}

function withCorrectionOf06(project: Project): Project {
  const original = project.entries[6]!;
  const last = project.entries[project.entries.length - 1]!;
  const correction = {
    ...original,
    entryId: "demo-correction-06",
    createdAt: "2025-10-21T17:00:00.000Z",
    correctionOf: original.entryId,
    previousHash: last.hash,
    hash: "not-recomputed",
  };
  return { ...project, entries: [...project.entries, correction] };
}

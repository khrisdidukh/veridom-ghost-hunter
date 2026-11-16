import { describe, it, expect, beforeAll } from "vitest";
import fc from "fast-check";
import { buildDemoProject } from "@/demo/demoData";
import { webCryptoSha256 } from "@/diary/hash";
import type { Project, Weather } from "@/domain/types";
import { createHandler, handleMessage } from "../../mcp/protocol";
import { TOOLS, type ToolDeps } from "../../mcp/tools";
import { SERVER_NAME, SUPPORTED_PROTOCOL_VERSIONS, LATEST_PROTOCOL_VERSION } from "../../mcp/version";

/**
 * MCP protocol handler (REQ-P13.2, P13.5, P13.6, design §14.3, properties P20, P21).
 *
 * The handler is a pure function over one line and injected dependencies.
 * No stdio and no network: the weather fetcher is a stub.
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

function makeDeps(overrides: Partial<ToolDeps> = {}): { deps: ToolDeps; logs: string[] } {
  const logs: string[] = [];
  const deps: ToolDeps = {
    getProject: () => Promise.resolve(demo),
    hash: webCryptoSha256,
    fetchWeather: () => Promise.resolve(WEATHER),
    log: (m) => logs.push(m),
    ...overrides,
  };
  return { deps, logs };
}

/** Send one JSON-RPC message through the line handler and parse the reply. */
async function send(deps: ToolDeps, message: unknown): Promise<any> {
  const out = await createHandler(deps)(typeof message === "string" ? message : JSON.stringify(message));
  return out === null ? null : JSON.parse(out);
}

const req = (id: unknown, method: string, params?: unknown) => ({
  jsonrpc: "2.0",
  id,
  method,
  ...(params !== undefined ? { params } : {}),
});

describe("initialize", () => {
  it("answers with version, capabilities, serverInfo and instructions", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {} }));
    expect(res.jsonrpc).toBe("2.0");
    expect(res.id).toBe(1);
    expect(res.error).toBeUndefined();
    expect(res.result.protocolVersion).toBe("2025-06-18");
    expect(res.result.capabilities).toEqual({ tools: { listChanged: false } });
    expect(res.result.serverInfo.name).toBe(SERVER_NAME);
    expect(SERVER_NAME).toBe("veridom-evidence");
    expect(typeof res.result.serverInfo.version).toBe("string");
    expect(res.result.serverInfo.version.length).toBeGreaterThan(0);
    expect(typeof res.result.instructions).toBe("string");
    expect(res.result.instructions).toMatch(/verify_chain/);
  });

  it("supports exactly the three documented protocol versions and echoes them", async () => {
    expect([...SUPPORTED_PROTOCOL_VERSIONS]).toEqual(["2025-06-18", "2025-03-26", "2024-11-05"]);
    const { deps } = makeDeps();
    for (const v of SUPPORTED_PROTOCOL_VERSIONS) {
      const res = await send(deps, req("a", "initialize", { protocolVersion: v }));
      expect(res.result.protocolVersion).toBe(v);
    }
  });

  it("answers with the latest version when the client asks for another one", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(2, "initialize", { protocolVersion: "1999-01-01" }));
    expect(res.result.protocolVersion).toBe(LATEST_PROTOCOL_VERSION);
    expect(LATEST_PROTOCOL_VERSION).toBe("2025-06-18");
  });

  it.each([
    ["no params", undefined],
    ["params not an object", "x"],
    ["params an array", []],
    ["protocolVersion missing", {}],
    ["protocolVersion not a string", { protocolVersion: 20250618 }],
  ])("rejects %s with -32602", async (_name, params) => {
    const { deps } = makeDeps();
    const res = await send(deps, req(3, "initialize", params));
    expect(res.error.code).toBe(-32602);
    expect(res.id).toBe(3);
    expect(res.result).toBeUndefined();
  });
});

describe("ping, notifications, lenient order", () => {
  it("answers ping with an empty result", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(7, "ping"));
    expect(res).toEqual({ jsonrpc: "2.0", id: 7, result: {} });
  });

  it("sends no response to notifications", async () => {
    const { deps } = makeDeps();
    expect(await send(deps, { jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    expect(await send(deps, { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1 } })).toBeNull();
    expect(await send(deps, { jsonrpc: "2.0", method: "something/unknown" })).toBeNull();
  });

  it("serves tools/list before initialize", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(1, "tools/list"));
    expect(res.result.tools).toHaveLength(6);
  });
});

describe("tools/list", () => {
  it("lists the six read-only tools with schemas", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(4, "tools/list"));
    const tools = res.result.tools as any[];
    expect(res.result.nextCursor).toBeUndefined();
    expect(tools.map((t) => t.name).sort()).toEqual(TOOLS.map((t) => t.name).sort());
    expect(tools).toHaveLength(6);
    for (const t of tools) {
      expect(typeof t.description).toBe("string");
      expect(t.description.length).toBeGreaterThan(10);
      expect(t.inputSchema.type).toBe("object");
      expect(t.inputSchema.additionalProperties).toBe(false);
      expect(t.annotations.readOnlyHint).toBe(true);
    }
    const open = tools.filter((t) => t.annotations.openWorldHint === true).map((t) => t.name);
    expect(open).toEqual(["get_weather_history"]);
  });
});

describe("tools/call", () => {
  it("wraps a successful result: one text item, structuredContent, isError false", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(5, "tools/call", { name: "project_summary", arguments: {} }));
    expect(res.error).toBeUndefined();
    const r = res.result;
    expect(r.isError).toBe(false);
    expect(r.content).toHaveLength(1);
    expect(r.content[0].type).toBe("text");
    expect(JSON.parse(r.content[0].text)).toEqual(r.structuredContent);
    expect(r.structuredContent.counts.entries).toBe(20);
  });

  it("accepts a call without arguments for tools that take none", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(5, "tools/call", { name: "verify_chain" }));
    expect(res.result.isError).toBe(false);
    expect(res.result.structuredContent.ok).toBe(true);
  });

  it("returns the ghost hunt with ids", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(6, "tools/call", { name: "run_ghost_hunt", arguments: {} }));
    expect(res.result.structuredContent.total).toBe(4);
  });

  it("returns isError for a missing entry, not a protocol error", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(8, "tools/call", { name: "get_diary_entry", arguments: { entryId: "nope" } }));
    expect(res.error).toBeUndefined();
    expect(res.result.isError).toBe(true);
    expect(res.result.content[0].text).toMatch(/no evidence/i);
  });

  it("returns isError naming the problem for invalid arguments (REQ-P13.5 AC5)", async () => {
    const { deps } = makeDeps();
    const unknownArg = await send(deps, req(9, "tools/call", { name: "verify_chain", arguments: { x: 1 } }));
    expect(unknownArg.result.isError).toBe(true);
    expect(unknownArg.result.content[0].text).toMatch(/unknown argument "x"/);

    const wrongType = await send(deps, req(10, "tools/call", { name: "run_ghost_hunt", arguments: { severity: 3 } }));
    expect(wrongType.result.isError).toBe(true);
    expect(wrongType.result.content[0].text).toMatch(/severity/);

    const badDate = await send(deps, req(11, "tools/call", { name: "get_weather_history", arguments: { date: "16.11.2026" } }));
    expect(badDate.result.isError).toBe(true);
    expect(badDate.result.content[0].text).toMatch(/date/);

    const notObject = await send(deps, req(12, "tools/call", { name: "verify_chain", arguments: "x" }));
    expect(notObject.result.isError).toBe(true);
  });

  it("uses the network stub only for get_weather_history", async () => {
    const calls: string[] = [];
    const { deps } = makeDeps({
      fetchWeather: (d) => {
        calls.push(d);
        return Promise.resolve(WEATHER);
      },
    });
    await send(deps, req(1, "tools/call", { name: "project_summary" }));
    await send(deps, req(2, "tools/call", { name: "run_ghost_hunt" }));
    expect(calls).toEqual([]);
    const res = await send(deps, req(3, "tools/call", { name: "get_weather_history", arguments: { date: "2025-09-10" } }));
    expect(res.result.isError).toBe(false);
    expect(calls).toEqual(["2025-09-10"]);
  });

  it("logs an unexpected tool failure, answers isError and keeps serving (REQ-P13.5 AC6)", async () => {
    const { deps, logs } = makeDeps({
      hash: {
        hash: () => Promise.reject(new Error("boom")),
      },
    });
    const handler = createHandler(deps);
    const bad = JSON.parse((await handler(JSON.stringify(req(1, "tools/call", { name: "verify_chain" }))))!);
    expect(bad.result.isError).toBe(true);
    expect(bad.result.content[0].text).toMatch(/boom/);
    expect(logs.join("\n")).toMatch(/boom/);

    const ok = JSON.parse((await handler(JSON.stringify(req(2, "ping"))))!);
    expect(ok.result).toEqual({});
  });

  it("answers isError, not a crash, when the project cannot be read", async () => {
    const { deps } = makeDeps({ getProject: () => Promise.reject(new Error("file gone")) });
    const res = await send(deps, req(1, "tools/call", { name: "project_summary" }));
    expect(res.result.isError).toBe(true);
    expect(res.result.content[0].text).toMatch(/file gone/);
  });

  it.each([
    ["no params", undefined],
    ["params not an object", 5],
    ["params an array", []],
    ["name missing", { arguments: {} }],
    ["name not a string", { name: 7 }],
    ["unknown tool", { name: "delete_everything", arguments: {} }],
  ])("rejects %s with -32602", async (_name, params) => {
    const { deps } = makeDeps();
    const res = await send(deps, req(13, "tools/call", params));
    expect(res.error.code).toBe(-32602);
    expect(res.id).toBe(13);
  });

  it("names the unknown tool in the error", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(1, "tools/call", { name: "write_file" }));
    expect(res.error.message).toMatch(/write_file/);
  });
});

describe("error codes (REQ-P13.5)", () => {
  it("-32700 with id null for text that is not JSON", async () => {
    const { deps } = makeDeps();
    for (const line of ["{bad", "not json", '{"jsonrpc":"2.0",', "\u0000"]) {
      const res = await send(deps, line);
      expect(res.error.code).toBe(-32700);
      expect(res.id).toBeNull();
    }
  });

  it("-32600 with id null for JSON that is not a request, batches included", async () => {
    const { deps } = makeDeps();
    const cases: unknown[] = [
      [],
      [req(1, "ping")],
      42,
      "ping",
      null,
      true,
      {},
      { jsonrpc: "1.0", id: 1, method: "ping" },
      { id: 1, method: "ping" },
      { jsonrpc: "2.0", id: 1 },
      { jsonrpc: "2.0", id: 1, method: 5 },
      { jsonrpc: "2.0", id: {}, method: "ping" },
      { jsonrpc: "2.0", id: true, method: "ping" },
      { jsonrpc: "2.0", id: null, method: "ping" },
      { jsonrpc: "2.0", id: [1], method: "ping" },
    ];
    for (const c of cases) {
      const res = await send(deps, JSON.stringify(c));
      expect(res.error.code, JSON.stringify(c)).toBe(-32600);
      expect(res.id, JSON.stringify(c)).toBeNull();
    }
  });

  it("-32601 for an unknown method, with the id echoed", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req("m-1", "resources/list"));
    expect(res.error.code).toBe(-32601);
    expect(res.id).toBe("m-1");
    expect(res.error.message).toMatch(/resources\/list/);
  });

  it("-32602 for invalid params (see initialize and tools/call above)", async () => {
    const { deps } = makeDeps();
    const res = await send(deps, req(1, "initialize", {}));
    expect(res.error.code).toBe(-32602);
  });

  it("exactly one of result and error in every reply", async () => {
    const { deps } = makeDeps();
    const lines = [
      req(1, "ping"),
      req(2, "nope"),
      req(3, "initialize", {}),
      req(4, "tools/call", { name: "verify_chain" }),
      "{bad",
    ];
    for (const l of lines) {
      const res = await send(deps, l);
      expect(Number("result" in res) + Number("error" in res)).toBe(1);
    }
  });
});

describe("id echo", () => {
  it("echoes string, integer and fractional ids unchanged", async () => {
    const { deps } = makeDeps();
    for (const id of ["abc", "", "0", 0, 1, -5, 2 ** 40, 1.5]) {
      const res = await send(deps, req(id, "ping"));
      expect(res.id).toBe(id);
    }
  });

  it("handles requests through handleMessage with a parsed object", async () => {
    const { deps } = makeDeps();
    const res = await handleMessage(deps, req(1, "ping"));
    expect(res).toEqual({ jsonrpc: "2.0", id: 1, result: {} });
    expect(await handleMessage(deps, { jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
  });
});

describe("output framing", () => {
  it("never contains a raw newline, even when the payload has line breaks", async () => {
    const { deps } = makeDeps();
    const handler = createHandler(deps);
    const out = await handler(JSON.stringify(req(1, "tools/call", { name: "run_ghost_hunt" })));
    expect(out).not.toBeNull();
    expect(out!.includes("\n")).toBe(false);
    expect(out!.includes("\r")).toBe(false);
  });
});

// ── properties ────────────────────────────────────────────

const METHODS = ["initialize", "ping", "tools/list", "tools/call", "notifications/initialized", "resources/list", "__proto__", ""];

describe("P20 — JSON-RPC totality", () => {
  it("never throws and answers null or one well-formed single-line response", async () => {
    const { deps } = makeDeps();
    const handler = createHandler(deps);

    const messageArb = fc
      .record(
        {
          jsonrpc: fc.constantFrom("2.0", "1.0", 2),
          id: fc.oneof(fc.string(), fc.integer(), fc.constant(null), fc.boolean()),
          method: fc.oneof(fc.constantFrom(...METHODS), fc.string()),
          params: fc.jsonValue(),
        },
        { requiredKeys: [] },
      )
      .map((m) => JSON.stringify(m));

    const lineArb = fc.oneof(fc.string(), fc.fullUnicodeString(), fc.json(), messageArb);

    await fc.assert(
      fc.asyncProperty(lineArb, async (line) => {
        const out = await handler(line);
        if (out === null) return true;
        expect(out.includes("\n")).toBe(false);
        const parsed = JSON.parse(out);
        expect(parsed.jsonrpc).toBe("2.0");
        expect(Number("result" in parsed) + Number("error" in parsed)).toBe(1);
        return true;
      }),
      { numRuns: 1000 },
    );
  });
});

describe("P21 — id echo and notifications", () => {
  const idArb = fc.oneof(fc.string(), fc.integer());
  const requestArb = fc.oneof(
    fc.constant(["initialize", { protocolVersion: "2025-06-18" }] as const),
    fc.constant(["initialize", {}] as const),
    fc.constant(["ping", undefined] as const),
    fc.constant(["tools/list", undefined] as const),
    fc.constant(["tools/call", { name: "project_summary" }] as const),
    fc.constant(["tools/call", { name: "nope" }] as const),
    fc.string().map((s) => ["x/" + s, undefined] as const),
  );

  it("response.id equals the request id for string and integer ids", async () => {
    const { deps } = makeDeps();
    const handler = createHandler(deps);
    await fc.assert(
      fc.asyncProperty(idArb, requestArb, async (id, [method, params]) => {
        const out = await handler(JSON.stringify(req(id, method, params)));
        expect(out).not.toBeNull();
        expect(JSON.parse(out!).id).toStrictEqual(id);
        return true;
      }),
      { numRuns: 1000 },
    );
  });

  it("a valid message without id gets no response", async () => {
    const { deps } = makeDeps();
    const handler = createHandler(deps);
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(fc.constantFrom(...METHODS), fc.string()),
        fc.jsonValue(),
        async (method, params) => {
          const out = await handler(JSON.stringify({ jsonrpc: "2.0", method, params }));
          expect(out).toBeNull();
          return true;
        },
      ),
      { numRuns: 1000 },
    );
  });
});

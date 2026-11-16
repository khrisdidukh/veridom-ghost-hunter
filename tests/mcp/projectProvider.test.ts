import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProjectProvider, parseProjectFile } from "../../mcp/projectProvider";
import { buildDemoProject } from "@/demo/demoData";
import { fakeSha256 } from "@/diary/hash";
import { serializeForExport } from "@/diary/serialize";
import type { Project } from "@/domain/types";

/**
 * Project provider for the MCP server (REQ-P13.1 AC4–AC5, P13.4 AC3, design §14.4).
 * Uses temp files only; no network.
 */

let dir: string;
let demo: Project;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "veridom-mcp-"));
  demo = await buildDemoProject(fakeSha256);
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** Write a file and pin its mtime (seconds) so the test never depends on clock resolution. */
function put(name: string, text: string, mtimeSec: number): string {
  const path = join(dir, name);
  writeFileSync(path, text);
  utimesSync(path, mtimeSec, mtimeSec);
  return path;
}

describe("parseProjectFile", () => {
  it("reads an export document", () => {
    const p = parseProjectFile(serializeForExport(demo, "2026-11-16T00:00:00.000Z"));
    expect(p.entries).toHaveLength(20);
    expect(p.meta.isDemo).toBe(true);
  });

  it("reads a bare project", () => {
    const p = parseProjectFile(JSON.stringify(demo));
    expect(p.entries).toHaveLength(20);
    expect(p.photos).toHaveLength(17);
    expect(p.checks).toHaveLength(8);
  });

  it("fills in findings when a bare project has none", () => {
    const { findings: _f, ...rest } = demo;
    const p = parseProjectFile(JSON.stringify(rest));
    expect(p.findings).toEqual([]);
  });

  it("rejects garbage with a one-line reason", () => {
    for (const text of ["", "not json", "42", "null", "[]", "{}", '{"meta":{}}']) {
      let message = "";
      try {
        parseProjectFile(text);
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message, JSON.stringify(text)).not.toBe("");
      expect(message).not.toContain("\n");
    }
  });

  it("rejects a bare project whose array fields are missing", () => {
    const { checks: _c, ...rest } = demo;
    expect(() => parseProjectFile(JSON.stringify(rest))).toThrow(/checks/);
  });

  it("rejects an export with an unsupported format version", () => {
    const doc = JSON.stringify({ formatVersion: 99, exportedAt: "x", project: demo });
    expect(() => parseProjectFile(doc)).toThrow(/version/i);
  });
});

describe("createProjectProvider", () => {
  it("loads an export file", async () => {
    const path = put("export.json", serializeForExport(demo, "2026-11-16T00:00:00.000Z"), 1_000_000);
    const provider = createProjectProvider(path);
    const p = await provider.getProject();
    expect(p.entries).toHaveLength(20);
  });

  it("loads a bare project file", async () => {
    const path = put("bare.json", JSON.stringify(demo), 1_000_000);
    const p = await createProjectProvider(path).getProject();
    expect(p.meta.projectId).toBe(demo.meta.projectId);
  });

  it("rejects when the file is missing, with a one-line reason naming the path", async () => {
    const path = join(dir, "does-not-exist.json");
    const err = await createProjectProvider(path).getProject().catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    const message = (err as Error).message;
    expect(message).toContain("does-not-exist.json");
    expect(message).not.toContain("\n");
  });

  it("rejects when the file is garbage", async () => {
    const path = put("garbage.json", "{ nope", 1_000_000);
    await expect(createProjectProvider(path).getProject()).rejects.toThrow(/project file/i);
  });

  it("does not re-read while the modification time is unchanged", async () => {
    const path = put("cache.json", JSON.stringify(demo), 1_000_000);
    const provider = createProjectProvider(path);
    const first = await provider.getProject();
    const second = await provider.getProject();
    expect(second).toBe(first);
  });

  it("re-reads when the modification time changes", async () => {
    const path = put("reread.json", JSON.stringify(demo), 1_000_000);
    const provider = createProjectProvider(path);
    const first = await provider.getProject();
    expect(first.meta.name).toBe(demo.meta.name);

    const renamed: Project = { ...demo, meta: { ...demo.meta, name: "Renamed project" } };
    put("reread.json", JSON.stringify(renamed), 1_000_100);

    const second = await provider.getProject();
    expect(second).not.toBe(first);
    expect(second.meta.name).toBe("Renamed project");
  });

  it("reports a broken replacement and claims no stale data, then recovers", async () => {
    const path = put("replaced.json", JSON.stringify(demo), 1_000_000);
    const provider = createProjectProvider(path);
    await provider.getProject();

    put("replaced.json", "{ broken", 1_000_100);
    await expect(provider.getProject()).rejects.toThrow();
    // still broken on the next call: no stale project is served
    await expect(provider.getProject()).rejects.toThrow();

    put("replaced.json", JSON.stringify(demo), 1_000_200);
    const again = await provider.getProject();
    expect(again.entries).toHaveLength(20);
  });
});

import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const POWER_DIR = join(ROOT, "powers", "veridom-evidence");
const FOLDER = "veridom-evidence";

const readJson = (p: string): any => JSON.parse(readFileSync(p, "utf8"));

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

function skillFiles(): { folder: string; path: string }[] {
  const skillsDir = join(POWER_DIR, "skills");
  if (!existsSync(skillsDir)) return [];
  return readdirSync(skillsDir)
    .filter((f) => statSync(join(skillsDir, f)).isDirectory())
    .map((folder) => ({ folder, path: join(skillsDir, folder, "SKILL.md") }));
}

function frontmatter(text: string): Record<string, string> | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!m || m[1] === undefined) return null;
  const out: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (kv && kv[1] !== undefined) out[kv[1]] = (kv[2] ?? "").trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

describe("power veridom-evidence: plugin.json", () => {
  const plugin = readJson(join(POWER_DIR, "plugin.json"));

  it("has schema, kebab-case name equal to the folder, semver, description, author", () => {
    expect(plugin["$schema"]).toBe("https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
    expect(plugin.name).toBe(FOLDER);
    expect(plugin.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(plugin.version).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/);
    expect(typeof plugin.description).toBe("string");
    expect(plugin.description.trim().length).toBeGreaterThan(0);
    expect(plugin.author?.name).toBeTruthy();
  });

  it("has unique lowercase keywords", () => {
    const kw: unknown = plugin.keywords;
    expect(Array.isArray(kw)).toBe(true);
    const list = kw as string[];
    expect(list.length).toBeGreaterThan(0);
    for (const k of list) {
      expect(typeof k).toBe("string");
      expect(k).toBe(k.toLowerCase());
      expect(k.trim()).not.toBe("");
    }
    expect(new Set(list).size).toBe(list.length);
  });
});

describe("power veridom-evidence: mcp.json", () => {
  const mcp = readJson(join(POWER_DIR, "mcp.json"));
  const workspace = readJson(join(ROOT, ".kiro", "settings", "mcp.json"));
  const reference = workspace.mcpServers["veridom-evidence"];

  it("has exactly one stdio server with the workspace command and args", () => {
    expect(mcp["$schema"]).toBe("https://agent-plugins.org/schemas/1.0.0/mcp.schema.json");
    const servers = Object.entries(mcp.mcpServers ?? {});
    expect(servers.length).toBe(1);
    const [name, server] = servers[0] as [string, any];
    expect(name).toBe("evidence");
    expect(server.type).toBe("stdio");
    expect(server.command).toBe(reference.command);
    expect(server.args).toEqual(reference.args);
  });

  it("names a server file and a project file that exist", () => {
    const server: any = Object.values(mcp.mcpServers)[0];
    const [, serverFile, projectFile] = server.args as string[];
    expect(existsSync(join(ROOT, serverFile as string))).toBe(true);
    expect(existsSync(join(ROOT, projectFile as string))).toBe(true);
  });
});

describe("power veridom-evidence: skills", () => {
  const skills = skillFiles();

  it("bundles the two skills", () => {
    expect(skills.map((s) => s.folder).sort()).toEqual(["contractor-letter", "explain-ghosts"]);
  });

  for (const { folder, path } of skills) {
    describe(folder, () => {
      const text = readFileSync(path, "utf8");

      it("has frontmatter with matching name and a description", () => {
        const fm = frontmatter(text);
        expect(fm).not.toBeNull();
        expect(fm?.name).toBe(folder);
        expect((fm?.description ?? "").length).toBeGreaterThan(0);
      });

      it("contains no number followed by a unit", () => {
        expect(text).not.toMatch(/\d\s*(mm|cm|m²|m2|bar|°\s?C|%|€|EUR)/i);
      });

      it("mentions verify_chain before run_ghost_hunt or the finding ids", () => {
        const v = text.indexOf("verify_chain");
        expect(v).toBeGreaterThanOrEqual(0);
        const later = [text.indexOf("run_ghost_hunt"), text.indexOf("findingId")].filter((i) => i >= 0);
        expect(later.length).toBeGreaterThan(0);
        expect(v).toBeLessThan(Math.min(...later));
      });
    });
  }
});

describe("power veridom-evidence: no secrets", () => {
  it("has no password, api_key, secret or token in any file", () => {
    for (const file of listFiles(POWER_DIR)) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/password|api_key|secret|token/i);
    }
  });
});

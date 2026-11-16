import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { TOOLS } from "../../mcp/tools";

/**
 * The `ghost-hunter` agent and the workspace MCP registration
 * (REQ-P14.1, P14.2, P15.1, design §15).
 */
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const AGENT_PATH = resolve(ROOT, ".kiro/agents/ghost-hunter.json");
const MCP_PATH = resolve(ROOT, ".kiro/settings/mcp.json");

const readJson = (path: string): any => JSON.parse(readFileSync(path, "utf8"));

const SERVER = "veridom-evidence";
const FORBIDDEN = [
  "fs_write",
  "shell",
  "execute_bash",
  "execute_cmd",
  "web_fetch",
  "web_search",
  "use_aws",
  "subagent",
  "delegate",
  "knowledge",
  "thinking",
  "todo_list",
  "introspect",
];

describe("workspace registration .kiro/settings/mcp.json", () => {
  it("is valid JSON and registers veridom-evidence", () => {
    const mcp = readJson(MCP_PATH);
    expect(Object.keys(mcp.mcpServers)).toEqual([SERVER]);
    const s = mcp.mcpServers[SERVER];
    expect(s.command).toBe("npx");
    expect(s.args).toEqual(["vite-node", "mcp/server.ts", "public/demo/project.json"]);
    expect(s.disabled).toBe(false);
    expect(typeof s.timeout).toBe("number");
  });

  it("uses only fields documented for the CLI and no autoApprove (D5)", () => {
    const s = readJson(MCP_PATH).mcpServers[SERVER];
    const allowed = new Set(["command", "args", "env", "timeout", "disabled"]);
    for (const key of Object.keys(s)) expect(allowed.has(key), key).toBe(true);
    expect("autoApprove" in s).toBe(false);
  });

  it("names a server file and a project file that exist", () => {
    const [, serverFile, projectFile] = readJson(MCP_PATH).mcpServers[SERVER].args as string[];
    expect(existsSync(resolve(ROOT, serverFile!))).toBe(true);
    expect(existsSync(resolve(ROOT, projectFile!))).toBe(true);
  });

  it("matches the npm script", () => {
    const pkg = readJson(resolve(ROOT, "package.json"));
    expect(pkg.scripts.mcp).toBe("vite-node mcp/server.ts public/demo/project.json");
  });
});

describe("agent .kiro/agents/ghost-hunter.json", () => {
  const agent = readJson(AGENT_PATH);

  it("is named ghost-hunter and has a description and welcome message", () => {
    expect(agent.name).toBe("ghost-hunter");
    expect(typeof agent.description).toBe("string");
    expect(typeof agent.welcomeMessage).toBe("string");
  });

  it("lists as tools only fs_read and @veridom-evidence (REQ-P14.1 AC1)", () => {
    expect(agent.tools).toEqual(["fs_read", `@${SERVER}`]);
  });

  it("has no write, shell, network or other tool, and no hooks (REQ-P14.1 AC2)", () => {
    const listed: string[] = [...agent.tools, ...agent.allowedTools];
    for (const bad of FORBIDDEN) {
      expect(listed.some((t) => t === bad || t === `@${bad}`), bad).toBe(false);
    }
    for (const t of listed) {
      expect(t === "fs_read" || t === `@${SERVER}` || t.startsWith(`@${SERVER}/`), t).toBe(true);
    }
    expect(agent.hooks === undefined || Object.keys(agent.hooks).length === 0).toBe(true);
    expect("toolsSettings" in agent && agent.toolsSettings?.fs_write).toBeFalsy();
  });

  it("auto-allows fs_read and the five offline tools, not get_weather_history (REQ-P14.1 AC3)", () => {
    const registered = TOOLS.map((t) => t.name);
    const allowedServerTools = (agent.allowedTools as string[])
      .filter((t) => t.startsWith(`@${SERVER}/`))
      .map((t) => t.slice(`@${SERVER}/`.length));

    for (const name of allowedServerTools) expect(registered, name).toContain(name);
    expect(allowedServerTools.sort()).toEqual(
      ["get_diary_entry", "list_checks", "project_summary", "run_ghost_hunt", "verify_chain"],
    );
    expect(agent.allowedTools).toContain("fs_read");
    expect(agent.allowedTools).not.toContain(`@${SERVER}`);
    expect(agent.allowedTools).not.toContain(`@${SERVER}/get_weather_history`);
    expect(registered).toContain("get_weather_history");
  });

  it("declares the same mcpServers entry as the workspace registration (REQ-P14.1 AC4, P15.1 AC3)", () => {
    expect(agent.mcpServers).toEqual(readJson(MCP_PATH).mcpServers);
  });

  it("reads steering and the README as resources", () => {
    expect(agent.resources).toEqual(["file://.kiro/steering/**/*.md", "file://README.md"]);
  });

  describe("prompt (REQ-P14.2)", () => {
    const prompt: string = agent.prompt;

    it("is plain text addressed to the owner, not an engineer", () => {
      expect(typeof prompt).toBe("string");
      expect(prompt).toMatch(/owner/i);
      expect(prompt).toMatch(/not an engineer/i);
    });

    it("asks for plain language with German terms explained in English (AC1)", () => {
      expect(prompt).toMatch(/plain language/i);
      expect(prompt).toMatch(/German/);
      expect(prompt).toMatch(/English/);
    });

    it("requires citing the ids the tools return (AC2)", () => {
      expect(prompt).toMatch(/cite/i);
      for (const id of ["findingId", "entryId", "photoId", "checkId", "areaId"]) {
        expect(prompt, id).toContain(id);
      }
    });

    it('requires "no evidence" instead of guessing (AC3)', () => {
      expect(prompt).toMatch(/no evidence/i);
      expect(prompt).toMatch(/never guess/i);
    });

    it("forbids norm values, prices and cost estimates, and leaves the decision to the owner (AC4)", () => {
      expect(prompt).toMatch(/never state a norm value/i);
      expect(prompt).toMatch(/price/i);
      expect(prompt).toMatch(/cost estimate/i);
      expect(prompt).toMatch(/owner decides/i);
      expect(prompt).toMatch(/cannot change anything/i);
    });

    it("starts with verify_chain and reports a failing chain first (AC5)", () => {
      expect(prompt).toMatch(/verify_chain/);
      expect(prompt).toMatch(/start with `?verify_chain/i);
      expect(prompt).toMatch(/fails?, say so first/i);
    });

    it("names the author-written advice and restricts the network tool", () => {
      expect(prompt).toMatch(/as written/i);
      expect(prompt).toMatch(/get_weather_history/);
      expect(prompt).toMatch(/network/i);
    });

    it("only names tools that exist", () => {
      const named = prompt.match(/\b(?:project_summary|verify_chain|run_ghost_hunt|get_diary_entry|list_checks|get_weather_history)\b/g) ?? [];
      const registered = new Set(TOOLS.map((t) => t.name));
      for (const n of named) expect(registered.has(n), n).toBe(true);
    });
  });
});

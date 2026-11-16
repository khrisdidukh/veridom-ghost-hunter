import { readFileSync, statSync } from "node:fs";
import type { Project } from "@/domain/types";
import { parseImport } from "@/diary/serialize";

/**
 * Where the MCP server gets its project from (design §14.4).
 *
 * The file is read on first use and again whenever its modification time
 * changes, so a newly exported file is picked up without a restart
 * (REQ-P13.4 AC3). The server never writes the file.
 */

export interface ProjectProvider {
  /** The current project, or a rejection with a one-line reason. */
  getProject(): Promise<Project>;
}

/** One line, no control characters, for stderr and tool errors. */
function oneLine(message: string): string {
  return message.replace(/\s+/g, " ").trim();
}

/**
 * Parse project file text: an export document (`formatVersion` + `project`)
 * or a bare `Project`. Throws an `Error` with a one-line reason.
 */
export function parseProjectFile(text: string): Project {
  let project: Project;
  try {
    project = parseDocument(text);
    assertUsable(project);
  } catch (err) {
    throw new Error(oneLine(err instanceof Error ? err.message : String(err)));
  }
  return project;
}

function parseDocument(text: string): Project {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`not valid JSON (${err instanceof Error ? err.message : String(err)})`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("expected a JSON object");
  }
  const obj = parsed as Record<string, unknown>;

  if ("formatVersion" in obj && "project" in obj) {
    return parseImport(text);
  }

  for (const field of ["planSheets", "entries", "photos", "checks"] as const) {
    if (!Array.isArray(obj[field])) {
      throw new Error(`not a project: "${field}" is missing or not a list`);
    }
  }
  if (typeof obj.meta !== "object" || obj.meta === null) {
    throw new Error('not a project: "meta" is missing');
  }
  const findings = Array.isArray(obj.findings) ? obj.findings : [];
  return { ...(obj as unknown as Project), findings };
}

/** Fields the tools rely on; failing here beats failing inside a tool. */
function assertUsable(project: Project): void {
  const meta = project.meta as Partial<Project["meta"]>;
  if (typeof meta.projectId !== "string" || typeof meta.name !== "string") {
    throw new Error('not a project: "meta" needs projectId and name');
  }
  const loc = meta.location;
  if (
    typeof loc !== "object" ||
    loc === null ||
    typeof loc.lat !== "number" ||
    typeof loc.lng !== "number"
  ) {
    throw new Error('not a project: "meta.location" needs lat and lng');
  }
}

/** Create a provider for a project file path. */
export function createProjectProvider(path: string): ProjectProvider {
  let cache: { mtimeMs: number; project: Project } | null = null;

  return {
    async getProject(): Promise<Project> {
      try {
        const mtimeMs = statSync(path).mtimeMs;
        if (cache && cache.mtimeMs === mtimeMs) return cache.project;
        const project = parseProjectFile(readFileSync(path, "utf8"));
        cache = { mtimeMs, project };
        return project;
      } catch (err) {
        cache = null; // never serve stale data after a failed read
        const reason = err instanceof Error ? err.message : String(err);
        throw new Error(oneLine(`Project file ${path}: ${reason}`));
      }
    },
  };
}

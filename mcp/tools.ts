import type { Project, SourceRef, Weather } from "@/domain/types";
import type { Sha256 } from "@/diary/hash";
import { verifyChain } from "@/diary/verifyChain";
import { chainMarks } from "@/diary/chainMarks";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { describeSource, findArea } from "@/ui/ghosts/findingView";
import { affectedAreaId } from "@/ui/ghosts/ghostMap";
import { validateArgs, type JsonSchema } from "./schema";

/**
 * The six read-only tools of the `veridom-evidence` MCP server (design §14.5).
 *
 * Each tool is a thin layer over the existing pure modules (`verifyChain`,
 * `runGhostHunt`, `describeSource`, `chainMarks`). Nothing here writes, and
 * nothing mutates the project it is given. Only `get_weather_history` uses the
 * network, through the injected `fetchWeather`.
 */

export interface ToolDeps {
  getProject(): Promise<Project>;
  hash: Sha256;
  fetchWeather(date: string, lat: number, lng: number): Promise<Weather | null>;
  /** Diagnostics; the server writes this to stderr. */
  log(message: string): void;
}

/** An expected failure whose message goes to the agent as is. */
export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}

export interface ToolDef {
  name: string;
  description: string;
  inputSchema: JsonSchema & { type: "object" };
  /**
   * Server-side rule: exactly one of these arguments must be given. Not part of
   * the published schema, because model APIs reject top-level oneOf/anyOf/allOf
   * in a tool's input_schema. The description tells the agent about the rule.
   */
  exactlyOneOf?: readonly string[];
  annotations: { readOnlyHint: true; openWorldHint?: true };
  run(args: Record<string, unknown>, deps: ToolDeps): Promise<unknown>;
}

/** The MCP `tools/call` result. */
export interface ToolCallResult {
  content: { type: "text"; text: string }[];
  structuredContent?: unknown;
  isError: boolean;
}

const DATE_PATTERN = "^\\d{4}-\\d{2}-\\d{2}$";
const SEVERITIES = ["cover-up-soon", "covered", "info"] as const;

// ── helpers ───────────────────────────────────────────────

async function loadProject(deps: ToolDeps): Promise<Project> {
  try {
    return await deps.getProject();
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new ToolError(`Project unavailable: ${reason}`);
  }
}

function isRealDate(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

function areaExists(project: Project, areaId: string): boolean {
  return (
    findArea(project, areaId) !== null ||
    project.checks.some((c) => c.planAreaId === areaId)
  );
}

function noSuchArea(areaId: string): ToolError {
  return new ToolError(`No plan area "${areaId}" in this project — no evidence.`);
}

function sourceOut(project: Project, source: SourceRef): Record<string, unknown> {
  const d = describeSource(project, source);
  switch (source.kind) {
    case "plan":
      return { kind: "plan", sheetId: source.sheetId, areaId: source.areaId, label: d.label };
    case "diary":
      return { kind: "diary", entryId: source.entryId, label: d.label };
    case "photo":
      return { kind: "photo", photoId: source.photoId, label: d.label };
    case "check":
      return {
        kind: "check",
        checkId: source.checkId,
        label: d.label,
        ...(d.note !== undefined ? { note: d.note } : {}),
      };
  }
}

function lastEntry(project: Project) {
  return project.entries[project.entries.length - 1];
}

// ── tools ─────────────────────────────────────────────────

const projectSummary: ToolDef = {
  name: "project_summary",
  description:
    "Summarise the building project: name, location, counts of diary entries, corrections, photos, plan sheets, areas and checks, the date range of the diary, and whether the hash chain verifies.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
  async run(_args, deps) {
    const project = await loadProject(deps);
    const v = await verifyChain(project.entries, deps.hash);
    const dates = project.entries.map((e) => e.date).sort();
    const last = lastEntry(project);
    return {
      name: project.meta.name,
      isDemo: project.meta.isDemo,
      location: project.meta.location,
      counts: {
        entries: project.entries.length,
        corrections: project.entries.filter((e) => e.correctionOf !== undefined).length,
        photos: project.photos.length,
        planSheets: project.planSheets.length,
        areas: project.planSheets.reduce((n, s) => n + s.areas.length, 0),
        checks: project.checks.length,
      },
      dateRange: dates.length > 0 ? { first: dates[0], last: dates[dates.length - 1] } : null,
      chain: { ok: v.ok, tamperedEntries: v.tamperedEntries, brokenLinks: v.brokenLinks.length },
      lastEntryId: last?.entryId ?? null,
      lastHash: last?.hash ?? null,
    };
  },
};

const verifyChainTool: ToolDef = {
  name: "verify_chain",
  description:
    "Recompute the SHA-256 hash of every diary entry and check every link to the previous entry. Returns the tampered entries and broken links, if any. Call this before relying on the diary.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
  async run(_args, deps) {
    const project = await loadProject(deps);
    const v = await verifyChain(project.entries, deps.hash);
    return {
      ok: v.ok,
      tamperedEntries: v.tamperedEntries,
      brokenLinks: v.brokenLinks,
      entriesChecked: project.entries.length,
      lastHash: lastEntry(project)?.hash ?? null,
    };
  },
};

const runGhostHuntTool: ToolDef = {
  name: "run_ghost_hunt",
  description:
    "Run the deterministic ghost hunt over plan, diary, photos and checklist. Every finding lists its sources with ids and labels, and author-written advice when the check has any. Optional filters: severity, areaId.",
  inputSchema: {
    type: "object",
    properties: {
      severity: { type: "string", enum: [...SEVERITIES], description: "Only findings of this severity." },
      areaId: { type: "string", description: "Only findings that concern this plan area." },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
  async run(args, deps) {
    const project = await loadProject(deps);
    const severity = args.severity as string | undefined;
    const areaId = args.areaId as string | undefined;
    if (areaId !== undefined && !areaExists(project, areaId)) throw noSuchArea(areaId);

    let findings = runGhostHunt(project);
    if (severity !== undefined) findings = findings.filter((f) => f.severity === severity);
    if (areaId !== undefined) {
      findings = findings.filter((f) => affectedAreaId(project, f) === areaId);
    }

    const bySeverity = { "cover-up-soon": 0, covered: 0, info: 0 };
    for (const f of findings) bySeverity[f.severity]++;

    return {
      total: findings.length,
      bySeverity,
      findings: findings.map((f) => ({
        findingId: f.findingId,
        ruleId: f.ruleId,
        severity: f.severity,
        title: f.title,
        description: f.description,
        sources: f.sources.map((s) => sourceOut(project, s)),
        whatToDoNow: f.whatToDoNow,
        whyCheaperNow: f.whyCheaperNow,
        ...(f.advice ? { advice: { now: f.advice.now, later: f.advice.later } } : {}),
      })),
    };
  },
};

const getDiaryEntry: ToolDef = {
  name: "get_diary_entry",
  description:
    "Read diary entries, by entryId or by date (YYYY-MM-DD). Give exactly one of the two. Each entry carries its chain mark (sealed or broken) and the id of the correction that supersedes it, if any.",
  inputSchema: {
    type: "object",
    properties: {
      entryId: { type: "string", description: "The id of one diary entry." },
      date: { type: "string", pattern: DATE_PATTERN, description: "A site day, YYYY-MM-DD." },
    },
    additionalProperties: false,
  },
  exactlyOneOf: ["entryId", "date"],
  annotations: { readOnlyHint: true },
  async run(args, deps) {
    const project = await loadProject(deps);
    const entryId = args.entryId as string | undefined;
    const date = args.date as string | undefined;

    const matches =
      entryId !== undefined
        ? project.entries.filter((e) => e.entryId === entryId)
        : project.entries.filter((e) => e.date === date);
    if (matches.length === 0) {
      throw new ToolError(
        entryId !== undefined
          ? `No diary entry with id "${entryId}" — no evidence.`
          : `No diary entry dated ${date} — no evidence.`,
      );
    }

    const verification = await verifyChain(project.entries, deps.hash);
    const marks = chainMarks(project.entries, verification);
    const supersededBy = new Map<string, string>();
    for (const e of project.entries) {
      if (e.correctionOf !== undefined) supersededBy.set(e.correctionOf, e.entryId);
    }

    return {
      entries: matches.map((e) => ({
        ...e,
        chain: marks.get(e.entryId) ?? "broken",
        supersededBy: supersededBy.get(e.entryId) ?? null,
      })),
    };
  },
};

const listChecks: ToolDef = {
  name: "list_checks",
  description:
    "List the cover-up checklist: what to verify, in which plan area, which work will cover it, the norm reference (document, edition, issuer, review date, link; never a value) and the author-written advice if it is missed. Optional filter: areaId.",
  inputSchema: {
    type: "object",
    properties: {
      areaId: { type: "string", description: "Only checks for this plan area." },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
  async run(args, deps) {
    const project = await loadProject(deps);
    const areaId = args.areaId as string | undefined;
    if (areaId !== undefined && !areaExists(project, areaId)) throw noSuchArea(areaId);

    const checks = project.checks.filter((c) => areaId === undefined || c.planAreaId === areaId);
    return {
      checks: checks.map((c) => ({
        checkId: c.checkId,
        description: c.description,
        planAreaId: c.planAreaId,
        areaLabel: findArea(project, c.planAreaId)?.area.label ?? c.planAreaId,
        coveringWork: c.coveringWork,
        ownerDefined: c.reference === undefined,
        reference: c.reference
          ? {
              document: c.reference.document,
              edition: c.reference.edition,
              issuer: c.reference.issuer,
              reviewedAt: c.reference.reviewedAt,
              ...(c.reference.url !== undefined ? { url: c.reference.url } : {}),
            }
          : null,
        ifMissed: c.ifMissed ? { now: c.ifMissed.now, later: c.ifMissed.later } : null,
      })),
    };
  },
};

const getWeatherHistory: ToolDef = {
  name: "get_weather_history",
  description:
    "Look up historical weather for one day from the Open-Meteo archive. Uses the network. Defaults to the project location; give latitude and longitude together to look elsewhere.",
  inputSchema: {
    type: "object",
    properties: {
      date: { type: "string", pattern: DATE_PATTERN, description: "The day, YYYY-MM-DD." },
      latitude: { type: "number", minimum: -90, maximum: 90 },
      longitude: { type: "number", minimum: -180, maximum: 180 },
    },
    required: ["date"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, openWorldHint: true },
  async run(args, deps) {
    const date = args.date as string;
    const lat = args.latitude as number | undefined;
    const lng = args.longitude as number | undefined;
    if (!isRealDate(date)) throw new ToolError(`"${date}" is not a calendar date.`);
    if ((lat === undefined) !== (lng === undefined)) {
      throw new ToolError("Give latitude and longitude together, or neither.");
    }

    let latitude: number;
    let longitude: number;
    if (lat !== undefined && lng !== undefined) {
      latitude = lat;
      longitude = lng;
    } else {
      const project = await loadProject(deps);
      latitude = project.meta.location.lat;
      longitude = project.meta.location.lng;
    }

    const weather = await deps.fetchWeather(date, latitude, longitude);
    if (weather === null) {
      throw new ToolError(`weather unavailable for ${date} at ${latitude}, ${longitude}.`);
    }
    return { date, latitude, longitude, weather, source: "open-meteo" };
  },
};

export const TOOLS: readonly ToolDef[] = [
  projectSummary,
  verifyChainTool,
  runGhostHuntTool,
  getDiaryEntry,
  listChecks,
  getWeatherHistory,
];

export function getTool(name: string): ToolDef | undefined {
  return TOOLS.find((t) => t.name === name);
}

function errorResult(message: string): ToolCallResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/**
 * Validate the arguments, run the tool and wrap the outcome as an MCP result.
 * Never throws: an expected failure becomes `isError` with its message, an
 * unexpected one is logged and becomes `isError` too (REQ-P13.5 AC5, AC6).
 */
export async function callTool(
  tool: ToolDef,
  rawArgs: unknown,
  deps: ToolDeps,
): Promise<ToolCallResult> {
  const check = validateArgs(tool.inputSchema, rawArgs);
  const errors = [...check.errors];
  if (tool.exactlyOneOf && check.ok) {
    const given = (rawArgs ?? {}) as Record<string, unknown>;
    const count = tool.exactlyOneOf.filter((k) => Object.prototype.hasOwnProperty.call(given, k)).length;
    if (count !== 1) errors.push(`provide exactly one of: ${tool.exactlyOneOf.join(" or ")}`);
  }
  if (errors.length > 0) {
    return errorResult(`Invalid arguments for ${tool.name}: ${errors.join("; ")}.`);
  }
  const args = (rawArgs ?? {}) as Record<string, unknown>;

  try {
    const raw = await tool.run(args, deps);
    // Normalise so the text and structuredContent are the same JSON.
    const payload: unknown = JSON.parse(JSON.stringify(raw));
    return {
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
      isError: false,
    };
  } catch (err) {
    if (err instanceof ToolError) return errorResult(err.message);
    const reason = err instanceof Error ? err.message : String(err);
    deps.log(`tool ${tool.name} failed: ${err instanceof Error ? (err.stack ?? reason) : reason}`);
    return errorResult(`${tool.name} failed unexpectedly: ${reason}`);
  }
}

/**
 * Pure helpers for the ghost map (TP3.1, design §9).
 *
 * A ghost marker sits on every plan area that has findings. These functions
 * decide which area a finding belongs to, group findings per area, write the
 * summary line and the accessible marker name, and place a marker on the page.
 * No React, no DOM: they run in the node test environment.
 *
 * The module has no imports from `findingView.ts` (that file imports
 * `affectedAreaId` from here), so it keeps its own small area lookup.
 */
import { SEVERITY_RANK } from "@/domain/constants";
import type { Finding, Point, Project, Severity } from "@/domain/types";
import { bboxOf } from "../plan/planGeometry";

/** The findings that fall on one plan area. */
export interface AreaGhosts {
  areaId: string;
  sheetId: string;
  count: number;
  /** The most urgent severity among the area's findings. */
  worst: Severity;
  /** Ids of the findings in the area, in the order they were given. */
  findingIds: string[];
}

export interface FindingSummary {
  total: number;
  covered: number;
  coverUpSoon: number;
  info: number;
}

/** Area id -> sheet id, first sheet wins. */
function areaSheetMap(project: Project): Map<string, string> {
  const map = new Map<string, string>();
  for (const sheet of project.planSheets) {
    for (const area of sheet.areas) {
      if (!map.has(area.areaId)) map.set(area.areaId, sheet.sheetId);
    }
  }
  return map;
}

/**
 * The id of the plan area a finding concerns (REQ-P8.1 AC4). Priority: a
 * `plan` source, else the area of a `check` source, else the first area of a
 * `diary` source. Only areas that exist on a sheet count. `null` if none.
 */
export function affectedAreaId(
  project: Project,
  finding: Finding,
): string | null {
  const known = areaSheetMap(project);

  for (const s of finding.sources) {
    if (s.kind === "plan" && known.has(s.areaId)) return s.areaId;
  }
  for (const s of finding.sources) {
    if (s.kind === "check") {
      const check = project.checks.find((c) => c.checkId === s.checkId);
      if (check && known.has(check.planAreaId)) return check.planAreaId;
    }
  }
  for (const s of finding.sources) {
    if (s.kind === "diary") {
      const entry = project.entries.find((e) => e.entryId === s.entryId);
      const areaId = entry?.areaIds[0];
      if (areaId && known.has(areaId)) return areaId;
    }
  }
  return null;
}

/**
 * Group findings by the area they concern. Areas are ordered by sheet, then by
 * their position on the sheet. Findings with no derivable area are returned in
 * `unassigned`, in input order.
 */
export function ghostsByArea(
  project: Project,
  findings: Finding[],
): { byArea: AreaGhosts[]; unassigned: Finding[] } {
  const sheetOf = areaSheetMap(project);
  const groups = new Map<string, Finding[]>();
  const unassigned: Finding[] = [];

  for (const f of findings) {
    const areaId = affectedAreaId(project, f);
    if (areaId === null) {
      unassigned.push(f);
      continue;
    }
    const list = groups.get(areaId);
    if (list) list.push(f);
    else groups.set(areaId, [f]);
  }

  const byArea: AreaGhosts[] = [];
  for (const sheet of project.planSheets) {
    for (const area of sheet.areas) {
      const list = groups.get(area.areaId);
      // An area id repeated on a later sheet is already consumed.
      if (!list || sheetOf.get(area.areaId) !== sheet.sheetId) continue;
      groups.delete(area.areaId);
      byArea.push({
        areaId: area.areaId,
        sheetId: sheet.sheetId,
        count: list.length,
        worst: worstOf(list),
        findingIds: list.map((f) => f.findingId),
      });
    }
  }
  return { byArea, unassigned };
}

function worstOf(findings: Finding[]): Severity {
  let worst = findings[0]!.severity;
  for (const f of findings) {
    if (SEVERITY_RANK[f.severity] < SEVERITY_RANK[worst]) worst = f.severity;
  }
  return worst;
}

/** Counts per severity (REQ-P8.3). */
export function summarize(findings: Finding[]): FindingSummary {
  let covered = 0;
  let coverUpSoon = 0;
  let info = 0;
  for (const f of findings) {
    if (f.severity === "covered") covered++;
    else if (f.severity === "cover-up-soon") coverUpSoon++;
    else info++;
  }
  return { total: findings.length, covered, coverUpSoon, info };
}

/** The one-sentence summary at the top of the Ghosts screen. */
export function summaryLine(s: FindingSummary): string {
  if (s.total === 0) {
    return "No ghosts found. That is not proof there are none: only the recorded checks were compared.";
  }
  const noun = s.total === 1 ? "ghost" : "ghosts";
  return `${s.total} ${noun}: ${s.covered} already covered, ${s.coverUpSoon} about to be covered, ${s.info} to clarify.`;
}

const WORST_TEXT: Record<Severity, string> = {
  "cover-up-soon": "cover-up soon",
  covered: "covered",
  info: "info",
};

/** Accessible name of a marker, so colour is not the only signal. */
export function markerLabel(
  areaLabel: string,
  count: number,
  worst: Severity,
): string {
  const noun = count === 1 ? "ghost" : "ghosts";
  return `${count} ${noun} in ${areaLabel}, worst: ${WORST_TEXT[worst]}`;
}

/** Distance of the marker centre from the corner of the area, in page units. */
const MARKER_INSET = 14;

/**
 * Where a marker is centred: inside the top-right corner of the area's
 * bounding box, as a percentage of the page size. The inset shrinks for boxes
 * smaller than twice the inset so the marker stays inside the box.
 */
export function markerAnchor(
  polygon: Point[],
  pageWidth: number,
  pageHeight: number,
): { xPct: number; yPct: number } {
  const b = bboxOf(polygon);
  const insetX = Math.min(MARKER_INSET, (b.maxX - b.minX) / 2);
  const insetY = Math.min(MARKER_INSET, (b.maxY - b.minY) / 2);
  const w = pageWidth > 0 ? pageWidth : 1;
  const h = pageHeight > 0 ? pageHeight : 1;
  return {
    xPct: ((b.maxX - insetX) / w) * 100,
    yPct: ((b.minY + insetY) / h) * 100,
  };
}

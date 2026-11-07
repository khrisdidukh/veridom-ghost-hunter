/**
 * Pure helpers for the cover-up checklist screen (T9.1).
 *
 * DOM-free so they can be unit-tested in the node environment:
 *
 * - `groupChecksByArea` groups checks by their target plan area, resolving a
 *   display label for each area (REQ-5.1 AC2). Grouping order is stable:
 *   groups appear in the order areas are declared across the plan sheets, then
 *   any checks whose area is unknown fall into a trailing group.
 * - `hasNormReference` distinguishes owner-defined checks (REQ-5.2 AC3).
 */
import type { Area, Check, Project } from "@/domain/types";

export interface CheckGroup {
  areaId: string;
  /** Display label for the area, or the raw id if the area is unknown. */
  areaLabel: string;
  checks: Check[];
}

/** All areas across all plan sheets, in declaration order. */
export function allAreas(project: Project): Area[] {
  return project.planSheets.flatMap((s) => s.areas);
}

/** True when the check carries a norm reference (vs an owner-defined check). */
export function hasNormReference(check: Check): boolean {
  return check.reference !== undefined;
}

/**
 * Group checks by plan area (REQ-5.1 AC2).
 *
 * Groups are ordered by the area declaration order so the view is
 * deterministic. Checks whose `planAreaId` matches no known area are collected
 * into a final group labelled by the raw id — the data should not contain
 * these, but the UI must not drop them silently.
 */
export function groupChecksByArea(project: Project): CheckGroup[] {
  const areas = allAreas(project);
  const labelById = new Map(areas.map((a) => [a.areaId, a.label]));

  const byArea = new Map<string, Check[]>();
  for (const check of project.checks) {
    const list = byArea.get(check.planAreaId);
    if (list) list.push(check);
    else byArea.set(check.planAreaId, [check]);
  }

  const groups: CheckGroup[] = [];
  // Known areas first, in declaration order.
  for (const area of areas) {
    const checks = byArea.get(area.areaId);
    if (checks && checks.length > 0) {
      groups.push({ areaId: area.areaId, areaLabel: area.label, checks });
    }
  }
  // Then any checks whose area is unknown, in first-seen order.
  for (const [areaId, checks] of byArea) {
    if (!labelById.has(areaId)) {
      groups.push({ areaId, areaLabel: areaId, checks });
    }
  }
  return groups;
}

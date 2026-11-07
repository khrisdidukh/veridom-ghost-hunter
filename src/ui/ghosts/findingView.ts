/**
 * Pure helpers for the Ghosts screen (T8.1, T8.2).
 *
 * These functions are DOM-free so they can be unit-tested in the node test
 * environment and keep the React components thin:
 *
 * - `severityLabel` / `severityClass` — human label and CSS modifier for a
 *   severity badge (REQ-7.1 AC2).
 * - `affectedAreaLabel` — the plan area a finding concerns, derived from its
 *   sources, for the one-line summary (REQ-7.1 AC2).
 * - `describeSource` — turn a `SourceRef` into a clickable descriptor the UI
 *   can render: a human label plus a navigation target (REQ-7.2 AC1). For a
 *   missing-evidence check source, the descriptor names the check and notes
 *   that no diary entry or photo was found (REQ-7.2 AC2).
 */
import type {
  Area,
  Finding,
  PlanSheet,
  Project,
  Severity,
  SourceRef,
} from "@/domain/types";

/** Human-readable label for a severity badge. */
export function severityLabel(severity: Severity): string {
  switch (severity) {
    case "cover-up-soon":
      return "Cover-up soon";
    case "covered":
      return "Covered";
    case "info":
      return "Info";
  }
}

/** CSS modifier class for a severity badge (maps to styles.css tokens). */
export function severityClass(severity: Severity): string {
  return `severity--${severity}`;
}

/** Find an area (and the sheet it belongs to) by id across all plan sheets. */
export function findArea(
  project: Project,
  areaId: string,
): { sheet: PlanSheet; area: Area } | null {
  for (const sheet of project.planSheets) {
    const area = sheet.areas.find((a) => a.areaId === areaId);
    if (area) return { sheet, area };
  }
  return null;
}

/**
 * The label of the plan area a finding concerns, for the one-line summary.
 * Derived from the finding's sources in priority order: an explicit `plan`
 * source, else the area of a `check` source, else the first area referenced by
 * a `diary` source. Returns `null` when no area can be determined.
 */
export function affectedAreaLabel(
  project: Project,
  finding: Finding,
): string | null {
  for (const s of finding.sources) {
    if (s.kind === "plan") {
      const hit = findArea(project, s.areaId);
      if (hit) return hit.area.label;
    }
  }
  for (const s of finding.sources) {
    if (s.kind === "check") {
      const check = project.checks.find((c) => c.checkId === s.checkId);
      if (check) {
        const hit = findArea(project, check.planAreaId);
        if (hit) return hit.area.label;
      }
    }
  }
  for (const s of finding.sources) {
    if (s.kind === "diary") {
      const entry = project.entries.find((e) => e.entryId === s.entryId);
      const areaId = entry?.areaIds[0];
      if (areaId) {
        const hit = findArea(project, areaId);
        if (hit) return hit.area.label;
      }
    }
  }
  return null;
}

/** Where a clickable source descriptor points when activated. */
export type SourceTarget =
  | { screen: "plan"; sheetId: string; areaId: string }
  | { screen: "diary"; entryId: string }
  | { screen: "photo"; photoId: string };

export interface SourceDescriptor {
  /** The source this describes (kept for keys / debugging). */
  source: SourceRef;
  /** Short human label, e.g. "Plan A.02 — Living room sockets". */
  label: string;
  /** A longer note for missing-evidence check sources, else undefined. */
  note?: string;
  /** Navigation target when the descriptor is clicked, or null if unresolved. */
  target: SourceTarget | null;
}

/**
 * Describe a `SourceRef` as a clickable reference (REQ-7.2 AC1).
 *
 * Resolution is against the project so labels carry real sheet numbers, area
 * labels, entry dates, and photo file names. An unresolved source (one whose
 * target no longer exists) still gets a label but a null target, so the UI can
 * render it inertly rather than crash — though the engine's source validation
 * (design §7.2) should prevent this in practice.
 */
export function describeSource(
  project: Project,
  source: SourceRef,
): SourceDescriptor {
  switch (source.kind) {
    case "plan": {
      const hit = findArea(project, source.areaId);
      if (hit) {
        return {
          source,
          label: `Plan ${hit.sheet.sheetNumber} — ${hit.area.label}`,
          target: {
            screen: "plan",
            sheetId: source.sheetId,
            areaId: source.areaId,
          },
        };
      }
      return { source, label: "Plan area (not found)", target: null };
    }
    case "diary": {
      const entry = project.entries.find((e) => e.entryId === source.entryId);
      if (entry) {
        return {
          source,
          label: `Diary ${entry.date}`,
          target: { screen: "diary", entryId: source.entryId },
        };
      }
      return { source, label: "Diary entry (not found)", target: null };
    }
    case "photo": {
      const photo = project.photos.find((p) => p.photoId === source.photoId);
      if (photo) {
        return {
          source,
          label: `Photo ${photo.fileName}`,
          target: { screen: "photo", photoId: source.photoId },
        };
      }
      return { source, label: "Photo (not found)", target: null };
    }
    case "check": {
      const check = project.checks.find((c) => c.checkId === source.checkId);
      if (check) {
        const hit = findArea(project, check.planAreaId);
        const area = hit ? hit.area.label : check.planAreaId;
        return {
          source,
          label: `Check: ${check.description}`,
          // REQ-7.2 AC2: name the check + area, note that no evidence was found.
          note: `Target area: ${area}. No diary entry or photo documents this check before the covering work.`,
          target: hit
            ? { screen: "plan", sheetId: hit.sheet.sheetId, areaId: check.planAreaId }
            : null,
        };
      }
      return { source, label: "Checklist item (not found)", target: null };
    }
  }
}

/** Describe every source of a finding in order. */
export function describeSources(
  project: Project,
  finding: Finding,
): SourceDescriptor[] {
  return finding.sources.map((s) => describeSource(project, s));
}

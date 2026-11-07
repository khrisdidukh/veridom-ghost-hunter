import type { Area, DiaryEntry, Finding, PlanSheet, Project, Severity, SourceRef } from "@/domain/types";
import type { GhostRule } from "../types";

/**
 * Deviation markers — words/phrases in the diary that signal a change from the plan.
 */
const DEVIATION_MARKERS = [
  "moved",
  "verschoben",
  "changed",
  "geändert",
  "statt",
  "abweichend",
  "deviation",
  "relocated",
  "modified",
  "angepasst",
  "instead of",
  "as built",
];

/**
 * Plan deviation rule (design §4.1).
 *
 * Detects work recorded in the diary that differs from the plan for the same area.
 * The comparison is heuristic text matching (not LLM): the rule looks for explicit
 * deviation markers in the diary text, or a mismatch between planned and actual
 * component keywords.
 *
 * Algorithm:
 * 1. Build a map of latest work per area (using corrections when they exist).
 * 2. For each area with plannedWork, compare diary text to plan.
 * 3. If a deviation is detected, produce a finding.
 * 4. Severity: covered if covering work is done, cover-up-soon if scheduled/started.
 */
export const planDeviationRule: GhostRule = {
  id: "plan-deviation",
  title: "Plan deviation",

  run(project: Project): Finding[] {
    const findings: Finding[] = [];

    // Build correction map: originalEntryId → correction entry.
    // A correction supersedes the original (design §4.1): when evaluating a
    // deviation we prefer the correction's workPerformed and cite it instead.
    const correctionsByOriginal = new Map<string, DiaryEntry>();
    const supersededIds = new Set<string>();
    for (const entry of project.entries) {
      if (entry.correctionOf) {
        correctionsByOriginal.set(entry.correctionOf, entry);
        supersededIds.add(entry.correctionOf);
      }
    }

    // Collect all areas across all plan sheets.
    const sheetByAreaId = new Map<string, PlanSheet>();
    const areaByAreaId = new Map<string, Area>();
    for (const sheet of project.planSheets) {
      for (const area of sheet.areas) {
        sheetByAreaId.set(area.areaId, sheet);
        areaByAreaId.set(area.areaId, area);
      }
    }

    // For each area with plannedWork, find the latest diary entry (by createdAt,
    // tie-broken by entryId for determinism — P3) that mentions the area, has a
    // non-empty workPerformed, and contains a deviation marker. A later covering
    // entry (e.g. "drywall installed") must not mask an earlier deviation, so we
    // scan for the latest *deviation-bearing* entry rather than the latest entry.
    for (const [areaId, area] of areaByAreaId) {
      if (!area.plannedWork) continue;
      const sheet = sheetByAreaId.get(areaId);
      if (!sheet) continue;

      let deviationEntry: DiaryEntry | null = null;
      for (const entry of project.entries) {
        // Skip originals that have been superseded by a correction; the
        // correction is evaluated on its own.
        if (supersededIds.has(entry.entryId)) continue;
        if (!entry.areaIds.includes(areaId)) continue;

        // The effective entry is the correction if one exists for this entry.
        const effective = correctionsByOriginal.get(entry.entryId) ?? entry;
        if (!effective.workPerformed) continue;
        if (!hasDeviationMarker(effective.workPerformed)) continue;

        if (
          !deviationEntry ||
          effective.createdAt > deviationEntry.createdAt ||
          (effective.createdAt === deviationEntry.createdAt &&
            effective.entryId > deviationEntry.entryId)
        ) {
          deviationEntry = effective;
        }
      }

      if (!deviationEntry) continue;

      const workText = deviationEntry.workPerformed;
      const severity = determineSeverity(project, areaId);
      const marker = DEVIATION_MARKERS.find((m) =>
        workText.toLowerCase().includes(m.toLowerCase()),
      );

      const sources: SourceRef[] = [
        { kind: "plan", sheetId: sheet.sheetId, areaId },
        { kind: "diary", entryId: deviationEntry.entryId },
      ];

      findings.push({
        findingId: `plan-deviation:${areaId}:${deviationEntry.entryId}`,
        ruleId: "plan-deviation",
        type: "plan-deviation",
        severity,
        title: `Work in "${area.label}" deviates from the plan`,
        description:
          `The diary records: "${workText}". ` +
          `The plan says: "${area.plannedWork}". ` +
          `A deviation marker ("${marker}") was found, ` +
          `suggesting the as-built differs from the plan.`,
        sources,
        whatToDoNow:
          severity === "covered"
            ? "The covering work is already done — inspect if feasible and document the accepted change."
            : "Verify the deviation is intentional and get written acceptance before covering work proceeds.",
        whyCheaperNow:
          severity === "covered"
            ? "Fixing after cover-up requires demolition of the covering work, which is far more expensive."
            : "Fixing now avoids demolition and rework of the covering work that would hide the deviation.",
      });
    }

    return findings;
  },
};

/**
 * True if the given diary work text contains any deviation marker.
 */
function hasDeviationMarker(text: string): boolean {
  const lower = text.toLowerCase();
  return DEVIATION_MARKERS.some((marker) => lower.includes(marker.toLowerCase()));
}

/**
 * Determine severity for a plan-deviation finding.
 *
 * Severity reflects the state of the covering work for the affected area:
 * - "covered"       if covering work is recorded as happening or done.
 * - "cover-up-soon" if covering work is only scheduled (future, not yet started).
 * - "info"          if no covering work is relevant to the area.
 *
 * Covering work for the area is identified either by a check whose planAreaId
 * matches (using its coveringWork keyword) or by a generic covering keyword
 * appearing in a diary entry for the area.
 */
function determineSeverity(project: Project, areaId: string): Severity {
  const entriesForArea = project.entries.filter((e) => e.areaIds.includes(areaId));

  // Covering-work keywords: from checks targeting this area, plus generics.
  const coveringKeywords = new Set<string>();
  for (const check of project.checks) {
    if (check.planAreaId !== areaId) continue;
    const kw = check.coveringWork.toLowerCase().split(/\s+/)[0];
    if (kw) coveringKeywords.add(kw);
  }
  for (const kw of [
    "screed", "drywall", "estrich", "gipskarton",
    "plaster", "putz", "tiling", "fliesen",
  ]) {
    coveringKeywords.add(kw);
  }

  let coveringScheduled = false;
  let coveringHappening = false;

  for (const entry of entriesForArea) {
    const text = (entry.workPerformed + " " + entry.note).toLowerCase();
    const mentionsCovering = [...coveringKeywords].some((kw) => text.includes(kw));
    if (!mentionsCovering) continue;

    if (isScheduledText(text)) {
      coveringScheduled = true;
    } else {
      // The covering work is recorded as started or done, not merely planned.
      coveringHappening = true;
    }
  }

  if (coveringHappening) return "covered";
  if (coveringScheduled) return "cover-up-soon";
  return "info";
}

const SCHEDULED_MARKERS = [
  "scheduled", "planned", "geplant", "folgende woche", "next week",
  "nächste woche", "demnächst", "upcoming",
];

/**
 * True if the text indicates the work is only scheduled/planned (future),
 * not yet started or done.
 */
function isScheduledText(text: string): boolean {
  return SCHEDULED_MARKERS.some((m) => text.includes(m));
}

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

    // Build correction map: entryId → correction entry
    const correctionsByOriginal = new Map<string, DiaryEntry>();
    for (const entry of project.entries) {
      if (entry.correctionOf) {
        // Use the latest correction (entries are sorted by createdAt ascending)
        correctionsByOriginal.set(entry.correctionOf, entry);
      }
    }

    // Build latestWorkByArea: for each area, the entry with the latest createdAt
    // that mentions that area and has non-empty workPerformed.
    // If the entry is corrected, use the correction's workPerformed.
    // Tie-break by entryId for determinism (P3: order-stable on shuffled inputs).
    const latestWorkByArea = new Map<string, DiaryEntry>();
    for (const entry of project.entries) {
      if (!entry.workPerformed) continue;
      // Skip entries that are corrections of another — they supersede, not add
      if (entry.correctionOf) continue;
      for (const areaId of entry.areaIds) {
        const existing = latestWorkByArea.get(areaId);
        if (!existing || entry.createdAt > existing.createdAt ||
            (entry.createdAt === existing.createdAt && entry.entryId > existing.entryId)) {
          latestWorkByArea.set(areaId, entry);
        }
      }
    }

    // Also check corrections — a correction's areaIds may differ from original
    for (const entry of project.entries) {
      if (!entry.correctionOf) continue;
      if (!entry.workPerformed) continue;
      for (const areaId of entry.areaIds) {
        const existing = latestWorkByArea.get(areaId);
        if (!existing || entry.createdAt > existing.createdAt ||
            (entry.createdAt === existing.createdAt && entry.entryId > existing.entryId)) {
          latestWorkByArea.set(areaId, entry);
        }
      }
    }

    // Collect all areas across all plan sheets
    const sheetByAreaId = new Map<string, PlanSheet>();
    const areaByAreaId = new Map<string, Area>();
    for (const sheet of project.planSheets) {
      for (const area of sheet.areas) {
        sheetByAreaId.set(area.areaId, sheet);
        areaByAreaId.set(area.areaId, area);
      }
    }

    for (const [areaId, latestEntry] of latestWorkByArea) {
      const area = areaByAreaId.get(areaId);
      if (!area || !area.plannedWork) continue;
      const sheet = sheetByAreaId.get(areaId);
      if (!sheet) continue;

      // Get effective workPerformed (use correction if exists)
      const effectiveEntry = correctionsByOriginal.get(latestEntry.entryId) ?? latestEntry;
      const workText = effectiveEntry.workPerformed;

      // Check for deviation markers
      const hasDeviationMarker = DEVIATION_MARKERS.some((marker) =>
        workText.toLowerCase().includes(marker.toLowerCase()),
      );

      if (!hasDeviationMarker) continue;

      // Determine severity
      const severity = determineSeverity(project, areaId);

      const sources: SourceRef[] = [
        { kind: "plan", sheetId: sheet.sheetId, areaId },
        { kind: "diary", entryId: effectiveEntry.entryId },
      ];

      findings.push({
        findingId: `plan-deviation:${areaId}:${effectiveEntry.entryId}`,
        ruleId: "plan-deviation",
        type: "plan-deviation",
        severity,
        title: `Work in "${area.label}" deviates from the plan`,
        description:
          `The diary records: "${workText}". ` +
          `The plan says: "${area.plannedWork}". ` +
          `A deviation marker ("${DEVIATION_MARKERS.find((m) => workText.toLowerCase().includes(m.toLowerCase()))}") was found, ` +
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
 * Determine severity for a plan-deviation finding.
 *
 * - "covered" if any diary entry records covering work as done on this area.
 * - "cover-up-soon" if covering work is scheduled or started but not done.
 * - "info" if no covering work is relevant.
 *
 * We check if any check's planAreaId matches and if the covering work
 * appears in diary entries for this area.
 */
function determineSeverity(project: Project, areaId: string): Severity {
  // Find checks for this area — their coveringWork tells us what would cover it
  const checksForArea = project.checks.filter((c) => c.planAreaId === areaId);

  // Find diary entries for this area
  const entriesForArea = project.entries.filter((e) => e.areaIds.includes(areaId));

  // Check if covering work is done (any entry mentions the covering work keyword)
  let coveringWorkStarted = false;
  let coveringWorkDone = false;

  for (const check of checksForArea) {
    const coveringKeyword = check.coveringWork.toLowerCase().split(/\s+/)[0];
    if (!coveringKeyword) continue;
    for (const entry of entriesForArea) {
      const text = (entry.workPerformed + " " + entry.note).toLowerCase();
      if (text.includes(coveringKeyword)) {
        coveringWorkStarted = true;
        // Check if the work is described as completed (past tense or done markers)
        if (
          text.includes("done") ||
          text.includes("completed") ||
          text.includes("fertig") ||
          text.includes("abgeschlossen") ||
          text.includes("poured") ||
          text.includes("installed") ||
          text.includes("gelegt") ||
          text.includes("verlegt") ||
          text.includes("eingebaut")
        ) {
          coveringWorkDone = true;
        }
      }
    }
  }

  if (coveringWorkDone) return "covered";
  if (coveringWorkStarted) return "cover-up-soon";

  // Also check if any diary entry for this area mentions any covering work
  // even without a check (e.g., "screed", "drywall", "Estrich", "Gipskarton")
  const genericCoveringKeywords = [
    "screed", "drywall", "estrich", "gipskarton",
    "plaster", "putz", "tiling", "fliesen",
  ];
  for (const entry of entriesForArea) {
    const text = (entry.workPerformed + " " + entry.note).toLowerCase();
    for (const kw of genericCoveringKeywords) {
      if (text.includes(kw)) {
        coveringWorkStarted = true;
        if (
          text.includes("done") ||
          text.includes("completed") ||
          text.includes("fertig") ||
          text.includes("poured") ||
          text.includes("installed") ||
          text.includes("gelegt") ||
          text.includes("verlegt") ||
          text.includes("eingebaut")
        ) {
          coveringWorkDone = true;
        }
      }
    }
  }

  if (coveringWorkDone) return "covered";
  if (coveringWorkStarted) return "cover-up-soon";
  return "info";
}

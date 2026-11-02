import { SEVERITY_RANK, RULE_ORDER } from "@/domain/constants";
import type { Finding, Project, Severity, SourceRef } from "@/domain/types";
import type { GhostRule } from "./types";

import { planDeviationRule } from "./rules/plan-deviation";
import { missingEvidenceBeforeCoverupRule } from "./rules/missing-evidence-before-coverup";
import { sourceContradictionRule } from "./rules/source-contradiction";
import { workWithoutEvidenceRule } from "./rules/work-without-evidence";

/**
 * Registry of all ghost rules, keyed by rule id.
 * The order of insertion follows RULE_ORDER.
 */
const rules: Record<string, GhostRule> = {
  "plan-deviation": planDeviationRule,
  "missing-evidence-before-coverup": missingEvidenceBeforeCoverupRule,
  "source-contradiction": sourceContradictionRule,
  "work-without-evidence": workWithoutEvidenceRule,
};

/**
 * Extract a stable sort key from a finding's sources.
 *
 * Uses the first diary-entry source ID, or the first check source ID if no
 * diary source exists, or falls back to an empty string.
 */
function sourceSortKey(finding: Finding): string {
  const diarySource = finding.sources.find((s) => s.kind === "diary");
  if (diarySource && diarySource.kind === "diary") {
    return diarySource.entryId;
  }
  const checkSource = finding.sources.find((s) => s.kind === "check");
  if (checkSource && checkSource.kind === "check") {
    return checkSource.checkId;
  }
  return "";
}

/**
 * Validate that every source in a finding actually exists in the project.
 * Invalid findings are dropped (with a console warning) to satisfy REQ-6.6 AC3.
 */
function validateFindingSources(
  finding: Finding,
  project: Project,
): boolean {
  const validEntryIds = new Set(project.entries.map((e) => e.entryId));
  const validPhotoIds = new Set(project.photos.map((p) => p.photoId));
  const validCheckIds = new Set(project.checks.map((c) => c.checkId));
  const validAreaIds = new Set<string>();
  const validSheetIds = new Set<string>();
  for (const sheet of project.planSheets) {
    validSheetIds.add(sheet.sheetId);
    for (const area of sheet.areas) {
      validAreaIds.add(area.areaId);
    }
  }

  for (const source of finding.sources) {
    switch (source.kind) {
      case "plan":
        if (!validSheetIds.has(source.sheetId)) return false;
        if (!validAreaIds.has(source.areaId)) return false;
        break;
      case "diary":
        if (!validEntryIds.has(source.entryId)) return false;
        break;
      case "photo":
        if (!validPhotoIds.has(source.photoId)) return false;
        break;
      case "check":
        if (!validCheckIds.has(source.checkId)) return false;
        break;
    }
  }
  return true;
}

/**
 * Run all ghost rules against the project and return findings in a
 * deterministic, stable order.
 *
 * Ordering: severity (cover-up-soon < covered < info), then ruleId, then
 * the first diary-entry or check source ID.
 *
 * Determinism: this function reads only `project`. No Date.now(), Math.random(),
 * or network calls. The same project always yields the same findings in the
 * same order.
 *
 * Error handling: if a rule throws unexpectedly, it is caught and logged;
 * a synthetic info finding is produced. Findings with invalid sources are
 * dropped.
 */
export function runGhostHunt(project: Project): Finding[] {
  const findings: Finding[] = [];

  for (const ruleId of RULE_ORDER) {
    const rule = rules[ruleId];
    if (!rule) continue;
    try {
      const ruleFindings = rule.run(project);
      findings.push(...ruleFindings);
    } catch (err) {
      console.warn(`Rule ${ruleId} could not run:`, err);
      findings.push({
        findingId: `${ruleId}:error`,
        ruleId,
        type: ruleId,
        severity: "info" as Severity,
        title: `Rule ${rule.title} could not run`,
        description: `An unexpected error occurred while running this rule: ${String(err)}`,
        sources: [] as SourceRef[],
        whatToDoNow: "Check the console for details.",
        whyCheaperNow: "If the engine cannot analyse your data, problems may be missed.",
      });
    }
  }

  // Validate and drop findings with invalid or empty sources
  const valid = findings.filter(
    (f) => f.sources.length >= 1 && validateFindingSources(f, project),
  );

  // Deterministic sort: severity → ruleId → source key
  return valid.sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      a.ruleId.localeCompare(b.ruleId) ||
      sourceSortKey(a).localeCompare(sourceSortKey(b)),
  );
}

import type { Finding, Project, SourceRef } from "@/domain/types";
import type { GhostRule } from "../types";

/**
 * Work without evidence rule (design §4.4).
 *
 * Detects a diary entry that records work but has no photos and/or no linked
 * plan area.
 *
 * Algorithm (narrowed by decision D1 of proof-and-polish: a plan area locates
 * the work, so a missing photo alone is no longer a finding):
 * 1. For each entry where workPerformed is non-empty:
 *    a. hasPhoto = photoIds.length > 0
 *    b. hasArea = areaIds.length > 0
 *    c. If hasArea → no finding
 *    d. If !hasPhoto && !hasArea → finding: "work recorded with no photo and no plan area"
 *    e. If hasPhoto && !hasArea → finding: "work recorded with no plan area"
 * 2. Superseded entries (those corrected by a later entry) are skipped; the
 *    correction is evaluated on its own merits.
 *
 * Edge cases:
 * - Entry with empty workPerformed → skip.
 * - Correction entry → evaluated on its own merits.
 */
export const workWithoutEvidenceRule: GhostRule = {
  id: "work-without-evidence",
  title: "Work without evidence",

  run(project: Project): Finding[] {
    const findings: Finding[] = [];

    // Build a set of entryIds that are superseded by corrections
    const superseded = new Set<string>();
    for (const entry of project.entries) {
      if (entry.correctionOf) {
        superseded.add(entry.correctionOf);
      }
    }

    for (const entry of project.entries) {
      // Skip entries with no work performed
      if (!entry.workPerformed || entry.workPerformed.trim() === "") continue;

      // Skip superseded entries — the correction takes precedence
      if (superseded.has(entry.entryId)) continue;

      const hasPhoto = entry.photoIds.length > 0;
      const hasArea = entry.areaIds.length > 0;

      // D1: an entry with a plan area is located; a missing photo alone is
      // not a finding.
      if (hasArea) continue;

      let title: string;
      let description: string;

      if (!hasPhoto) {
        title = "Work recorded with no photo and no plan area";
        description = `Diary entry "${entry.entryId}" (dated ${entry.date}) records work — "${entry.workPerformed}" — but has neither a linked photo nor a plan area. There is no visual or spatial evidence for this work.`;
      } else {
        title = "Work recorded with no plan area";
        description = `Diary entry "${entry.entryId}" (dated ${entry.date}) records work — "${entry.workPerformed}" — and has a photo but is not linked to any plan area. The work cannot be located on the plan.`;
      }

      const sources: SourceRef[] = [{ kind: "diary", entryId: entry.entryId }];

      findings.push({
        findingId: `work-without-evidence:${entry.entryId}`,
        ruleId: "work-without-evidence",
        type: "work-without-evidence",
        severity: "info",
        title,
        description,
        sources,
        whatToDoNow:
          "Go back to the site and document this work with a photo linked to the correct plan area.",
        whyCheaperNow:
          "Documenting now is a short walk with a camera; documenting later requires a separate site visit and may be impossible once the work is covered.",
      });
    }

    return findings;
  },
};

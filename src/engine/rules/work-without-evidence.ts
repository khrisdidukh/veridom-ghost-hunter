import type { Finding, Project, SourceRef } from "@/domain/types";
import type { GhostRule } from "../types";

/**
 * Work without evidence rule (design §4.4).
 *
 * Detects a diary entry that records work but has no photos and/or no linked
 * plan area.
 *
 * Algorithm:
 * 1. For each entry where workPerformed is non-empty:
 *    a. hasPhoto = photoIds.length > 0
 *    b. hasArea = areaIds.length > 0
 *    c. If !hasPhoto && !hasArea → finding: "work recorded with no photo and no plan area"
 *    d. If hasArea && !hasPhoto → finding: "work recorded with no photo"
 *    e. If !hasArea && hasPhoto → finding: "work recorded with no plan area"
 *    f. If hasPhoto && hasArea → no finding
 * 2. Skip entries that are corrections of another entry only if the correction
 *    itself has evidence. The original is superseded.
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

      if (hasPhoto && hasArea) continue;

      let title: string;
      let description: string;

      if (!hasPhoto && !hasArea) {
        title = "Work recorded with no photo and no plan area";
        description = `Diary entry "${entry.entryId}" (dated ${entry.date}) records work — "${entry.workPerformed}" — but has neither a linked photo nor a plan area. There is no visual or spatial evidence for this work.`;
      } else if (hasArea && !hasPhoto) {
        title = "Work recorded with no photo";
        description = `Diary entry "${entry.entryId}" (dated ${entry.date}) records work — "${entry.workPerformed}" — and links to a plan area but has no photo. Without a photo, the work cannot be visually verified.`;
      } else {
        // !hasArea && hasPhoto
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

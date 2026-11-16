import type {
  Area,
  DiaryEntry,
  Finding,
  PhotoMeta,
  PlanSheet,
  Project,
  Severity,
  SourceRef,
} from "@/domain/types";
import type { GhostRule } from "../types";

/**
 * Missing evidence before cover-up rule (design §4.2).
 *
 * Detects a required check that has no evidence (no diary entry, no photo)
 * before the covering work is done.
 *
 * Algorithm:
 * 1. For each check in project.checks:
 *    a. Find the diary entry that records the check.coveringWork on check.planAreaId.
 *       Match: entry has check.planAreaId in areaIds and workPerformed contains a
 *       covering-work keyword.
 *    b. If such a covering entry exists:
 *       i. Look for evidence of the check itself: any diary entry whose
 *          workPerformed or note mentions the check's description keyword and
 *          whose date is on or before the covering entry's date, OR any photo
 *          linked to check.planAreaId with capturedAt on or before the covering date.
 *       ii. If no evidence is found → produce a finding.
 *    c. If the covering work is scheduled but not started → also produce a finding
 *       with cover-up-soon.
 * 2. Severity:
 *    - Covering work done → "covered"
 *    - Covering work started or scheduled but not done → "cover-up-soon"
 *    - Covering work not yet mentioned → no finding (too early)
 *
 * Edge cases:
 * - Check references a non-existent area → skip.
 * - Multiple entries record covering work → use the earliest.
 * - Photo dated after covering → does not count as evidence.
 */

// Keywords that indicate covering work is scheduled but not started
const SCHEDULED_MARKERS = [
  "scheduled", "planned", "geplant", "folgende woche", "next week",
  "nächste woche", "demnächst", "upcoming",
];

export const missingEvidenceBeforeCoverupRule: GhostRule = {
  id: "missing-evidence-before-coverup",
  title: "Missing evidence before cover-up",

  run(project: Project): Finding[] {
    const findings: Finding[] = [];

    // Build area lookup: areaId → { area, sheet }
    const areaById = new Map<string, { area: Area; sheet: PlanSheet }>();
    for (const sheet of project.planSheets) {
      for (const area of sheet.areas) {
        areaById.set(area.areaId, { area, sheet });
      }
    }

    // Build photo lookup by area: areaId → PhotoMeta[]
    const photosByArea = new Map<string, PhotoMeta[]>();
    for (const photo of project.photos) {
      for (const areaId of photo.areaIds) {
        if (!photosByArea.has(areaId)) {
          photosByArea.set(areaId, []);
        }
        photosByArea.get(areaId)!.push(photo);
      }
    }

    for (const check of project.checks) {
      // Skip checks referencing non-existent areas
      if (!areaById.has(check.planAreaId)) continue;

      const coveringKeyword = extractKeyword(check.coveringWork);
      if (!coveringKeyword) continue;

      // Find covering entries for this area
      const coveringEntries = findCoveringEntries(
        project.entries,
        check.planAreaId,
        coveringKeyword,
      );

      if (coveringEntries.length === 0) continue;

      // Use the earliest covering entry
      const earliestCovering = coveringEntries[0]!;

      // Determine if covering work is scheduled (future) or recorded (started/done).
      const coveringText = (
        earliestCovering.workPerformed + " " + earliestCovering.note
      ).toLowerCase();
      const isScheduled = SCHEDULED_MARKERS.some((m) => coveringText.includes(m));

      // A covering entry that matches the keyword means the covering work is at
      // least mentioned. Per design §4.2: scheduled-but-not-started → cover-up-soon;
      // started or done → covered. (We treat any non-scheduled covering record as
      // the work having physically begun, so the evidence window has closed.)
      const severity: Severity = isScheduled ? "cover-up-soon" : "covered";

      // Check for evidence of the check's description before the covering date
      const checkKeyword = extractKeyword(check.description);
      const hasEvidence = checkKeyword
        ? hasEvidenceBeforeDate(
            project.entries,
            project.photos,
            check.planAreaId,
            checkKeyword,
            earliestCovering.date,
            photosByArea,
          )
        : false;

      if (hasEvidence) continue;

      // Build sources
      const areaInfo = areaById.get(check.planAreaId)!;
      const sources: SourceRef[] = [
        { kind: "check", checkId: check.checkId },
        { kind: "plan", sheetId: areaInfo.sheet.sheetId, areaId: check.planAreaId },
        { kind: "diary", entryId: earliestCovering.entryId },
      ];

      const normText = check.reference
        ? ` (Norm: ${check.reference.document}, ${check.reference.edition})`
        : " (owner-defined check — no norm reference)";

      const finding: Finding = {
        findingId: `missing-evidence-before-coverup:${check.checkId}:${check.planAreaId}`,
        ruleId: "missing-evidence-before-coverup",
        type: "missing-evidence-before-coverup",
        severity,
        title: `"${check.description}" has no evidence before cover-up in "${areaInfo.area.label}"`,
        description:
          `The check "${check.description}"${normText} targets area "${areaInfo.area.label}" ` +
          `with covering work "${check.coveringWork}". The covering work is recorded in diary ` +
          `entry ${earliestCovering.entryId} (dated ${earliestCovering.date}). ` +
          `No diary entry or photo documents this check before the covering work date. ` +
          `The evidence is missing — it may be hidden beneath the covering work.`,
        sources,
        whatToDoNow:
          severity === "covered"
            ? "Inspect behind the covering work if feasible, or document the acceptance of the missing check."
            : "Inspect and document this check now, before the covering work proceeds.",
        whyCheaperNow:
          severity === "covered"
            ? "Fixing a hidden defect after cover-up requires demolition of the covering work, which is far more expensive."
            : "Documenting the check now is a quick inspection; after the cover-up it requires demolition to verify.",
      };
      // Author-written advice is additive (D3): the generic texts stay filled.
      if (check.ifMissed) {
        finding.advice = { now: check.ifMissed.now, later: check.ifMissed.later };
      }
      findings.push(finding);
    }

    return findings;
  },
};

/**
 * Extract the primary keyword from a covering-work or check description.
 * Uses the first significant word (ignoring common stop words).
 */
function extractKeyword(text: string): string | null {
  const stopWords = new Set([
    "the", "a", "an", "of", "in", "on", "at", "to", "for", "and", "or",
    "der", "die", "das", "von", "im", "am", "für", "und",
  ]);
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  for (const word of words) {
    if (!stopWords.has(word)) {
      return word;
    }
  }
  // Fallback: use first word if all are stop words
  return words[0] ?? null;
}

/**
 * Find diary entries that record covering work on a specific area.
 * Returns entries sorted by createdAt ascending (earliest first).
 */
function findCoveringEntries(
  entries: DiaryEntry[],
  areaId: string,
  coveringKeyword: string,
): DiaryEntry[] {
  const matching = entries.filter((entry) => {
    if (!entry.areaIds.includes(areaId)) return false;
    const text = (entry.workPerformed + " " + entry.note).toLowerCase();
    return text.includes(coveringKeyword);
  });
  // Sort by createdAt ascending, tie-break by entryId for determinism (P3)
  return matching.sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.entryId.localeCompare(b.entryId),
  );
}

/**
 * Check if evidence of the check exists before the covering date.
 *
 * Evidence can be:
 * - A diary entry whose workPerformed or note mentions the check keyword and
 *   whose date is on or before the covering date.
 * - A photo linked to the area with capturedAt on or before the covering date.
 */
function hasEvidenceBeforeDate(
  entries: DiaryEntry[],
  _photos: PhotoMeta[],
  areaId: string,
  checkKeyword: string,
  coveringDate: string,
  photosByArea: Map<string, PhotoMeta[]>,
): boolean {
  // Check diary entries
  for (const entry of entries) {
    if (!entry.areaIds.includes(areaId)) continue;
    if (entry.date > coveringDate) continue;
    const text = (entry.workPerformed + " " + entry.note).toLowerCase();
    if (text.includes(checkKeyword)) {
      return true;
    }
  }

  // Check photos linked to the area
  const areaPhotos = photosByArea.get(areaId) ?? [];
  for (const photo of areaPhotos) {
    if (!photo.capturedAt) continue;
    // Compare dates as ISO 8601 strings (date portion)
    const photoDate = photo.capturedAt.split("T")[0]!;
    const coverDate = coveringDate.split("T")[0]!;
    if (photoDate <= coverDate) {
      return true;
    }
  }

  return false;
}

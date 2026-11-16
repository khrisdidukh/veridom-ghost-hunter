import type { ChainVerification, DiaryEntry } from "@/domain/types";

export type ChainMark = "sealed" | "broken";

/**
 * One mark per entry (REQ-P9.3). "broken" for any entry named in
 * `tamperedEntries` or `brokenLinks` of the verification, "sealed" otherwise.
 */
export function chainMarks(
  entries: readonly DiaryEntry[],
  verification: ChainVerification,
): Map<string, ChainMark> {
  const flagged = new Set<string>(verification.tamperedEntries);
  for (const link of verification.brokenLinks) flagged.add(link.entryId);
  const marks = new Map<string, ChainMark>();
  for (const e of entries) {
    marks.set(e.entryId, flagged.has(e.entryId) ? "broken" : "sealed");
  }
  return marks;
}

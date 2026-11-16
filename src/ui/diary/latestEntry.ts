/**
 * The entry the Diary opens on (REQ-P7.1): greatest `createdAt`, ties broken
 * by the greater `entryId`. Independent of array order.
 */
import type { DiaryEntry } from "@/domain/types";

export function latestEntry(entries: readonly DiaryEntry[]): DiaryEntry | undefined {
  let best: DiaryEntry | undefined;
  for (const e of entries) {
    if (
      !best ||
      e.createdAt > best.createdAt ||
      (e.createdAt === best.createdAt && e.entryId > best.entryId)
    ) {
      best = e;
    }
  }
  return best;
}

import { buildEntry } from "./entryBuilder";
import type { Sha256 } from "./hash";
import type { DiaryEntry, EntryInput } from "@/domain/types";

/**
 * Build a correction entry for an existing diary entry.
 *
 * A correction is a new diary entry whose `correctionOf` field is set to the
 * original entry's ID. The original entry is never mutated; the correction is
 * appended to the chain like any other entry.
 *
 * @param original     the entry being corrected (never modified)
 * @param input        the corrected form data (date, note, work, etc.)
 * @param chain        the full chain of existing entries (used to find the last entry for linking)
 * @param hashFn       the SHA-256 implementation
 * @returns a new DiaryEntry with `correctionOf` set to the original's entryId
 */
export async function buildCorrection(
  original: DiaryEntry,
  input: EntryInput,
  chain: DiaryEntry[],
  hashFn: Sha256,
): Promise<DiaryEntry> {
  const lastEntry = chain.length > 0 ? chain[chain.length - 1]! : null;
  const correctionInput: EntryInput = {
    ...input,
    correctionOf: original.entryId,
  };
  return buildEntry(correctionInput, lastEntry, hashFn);
}

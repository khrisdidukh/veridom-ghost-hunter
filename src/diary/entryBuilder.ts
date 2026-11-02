import { canonicalContent } from "./canonical";
import type { Sha256 } from "./hash";
import { GENESIS_HASH } from "@/domain/constants";
import type { DiaryEntry, EntryInput } from "@/domain/types";

/**
 * Build a diary entry from form input, linking it to the previous entry
 * in the hash chain.
 *
 * - The entry's `previousHash` is set to the previous entry's hash,
 *   or `"genesis"` if this is the first entry.
 * - `areaIds` and `photoIds` are sorted before hashing so that the same
 *   set of links always produces the same hash.
 * - The entry's `hash` is computed over the canonical content (all fields
 *   except `hash` and `previousHash`).
 *
 * @param input      the form data (EntryInput)
 * @param previousEntry the preceding entry in the chain, or null for the first entry
 * @param hashFn     the SHA-256 implementation (real or fake for tests)
 * @returns a complete DiaryEntry with hash and previousHash set
 */
export async function buildEntry(
  input: EntryInput,
  previousEntry: DiaryEntry | null,
  hashFn: Sha256,
): Promise<DiaryEntry> {
  const entryId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const previousHash = previousEntry?.hash ?? GENESIS_HASH;

  const partial: Omit<DiaryEntry, "hash"> = {
    entryId,
    createdAt,
    author: input.author,
    date: input.date,
    personnel: input.personnel,
    workPerformed: input.workPerformed,
    deliveries: input.deliveries,
    problems: input.problems,
    note: input.note,
    areaIds: [...input.areaIds].sort(),
    photoIds: [...input.photoIds].sort(),
    weather: input.weather,
    correctionOf: input.correctionOf,
    previousHash,
  };

  const hash = await hashFn.hash(
    canonicalContent(partial as DiaryEntry),
  );

  return { ...partial, hash } as DiaryEntry;
}

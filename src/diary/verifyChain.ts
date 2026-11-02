import { canonicalContent } from "./canonical";
import type { Sha256 } from "./hash";
import { GENESIS_HASH } from "@/domain/constants";
import type { ChainVerification, DiaryEntry } from "@/domain/types";

/**
 * Verify the integrity of a diary entry hash chain.
 *
 * For each entry:
 * - Recompute the SHA-256 hash from the entry's canonical content and compare
 *   it to the stored `hash`. A mismatch means the entry was tampered after saving.
 * - Compare the entry's `previousHash` to the preceding entry's hash
 *   (or `"genesis"` for the first entry). A mismatch means the chain is broken
 *   at that link.
 *
 * Both checks are independent: a single corruption can trigger both a tampered
 * entry (its own hash mismatches) and a broken link (the next entry's
 * previousHash no longer points to a valid hash).
 *
 * @param entries the diary entries in chain order (createdAt ascending)
 * @param hashFn  the SHA-256 implementation (real or fake for tests)
 * @returns a ChainVerification result
 */
export async function verifyChain(
  entries: DiaryEntry[],
  hashFn: Sha256,
): Promise<ChainVerification> {
  const tampered: string[] = [];
  const broken: { entryId: string; expected: string; actual: string }[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;

    // Check: stored hash matches recomputed hash
    const recomputed = await hashFn.hash(canonicalContent(entry));
    if (recomputed !== entry.hash) {
      tampered.push(entry.entryId);
    }

    // Check: previousHash links to the correct predecessor
    const expectedPrev = i === 0 ? GENESIS_HASH : entries[i - 1]!.hash;
    if (entry.previousHash !== expectedPrev) {
      broken.push({
        entryId: entry.entryId,
        expected: expectedPrev,
        actual: entry.previousHash,
      });
    }
  }

  return {
    ok: tampered.length === 0 && broken.length === 0,
    tamperedEntries: tampered,
    brokenLinks: broken,
  };
}

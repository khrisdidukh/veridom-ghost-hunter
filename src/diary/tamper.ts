/**
 * Tamper test (REQ-P9, design §10).
 *
 * Pure helpers that rewrite one word of an old entry in an in-memory copy of
 * the diary and explain what the hash chain makes of it. Nothing here touches
 * storage or project state; the input array is never mutated.
 */
import { canonicalContent } from "./canonical";
import type { Sha256 } from "./hash";
import { shortHash } from "./shortHash";
import type { ChainVerification, DiaryEntry } from "@/domain/types";

/** Common words that make a dull rewrite target. Lower-case. */
const STOPWORDS = new Set([
  "about", "after", "again", "being", "before", "could", "every", "other",
  "their", "there", "these", "those", "which", "while", "would", "where",
  "should", "because",
  "aber", "auch", "einem", "einen", "einer", "nicht", "oder", "wurde",
  "wurden", "werden", "dieser", "diese", "dieses", "sind", "noch",
]);

const MIN_LETTERS = 5;

/** The first non-stopword run of at least five letters, with its position. */
function findWord(text: string): { word: string; start: number } | null {
  for (const m of text.matchAll(/\p{L}+/gu)) {
    const word = m[0];
    if ([...word].length >= MIN_LETTERS && !STOPWORDS.has(word.toLowerCase())) {
      return { word, start: m.index ?? 0 };
    }
  }
  return null;
}

/**
 * The oldest entry that has a later entry and a usable word in
 * `workPerformed`, with that word. `null` if there is none.
 */
export function pickTarget(
  entries: readonly DiaryEntry[],
): { index: number; word: string } | null {
  for (let i = 0; i <= entries.length - 2; i++) {
    const found = findWord(entries[i]!.workPerformed);
    if (found) return { index: i, word: found.word };
  }
  return null;
}

export interface TamperResult {
  copy: DiaryEntry[];
  entryId: string;
  before: string;
  after: string;
  wordBefore: string;
  wordAfter: string;
}

/**
 * Copy the diary and replace the picked word with "nothing" (or "something"
 * if it already is "nothing"). The input is not modified.
 */
export function tamperCopy(entries: readonly DiaryEntry[]): TamperResult | null {
  const target = pickTarget(entries);
  if (!target) return null;
  const copy = structuredClone([...entries]) as DiaryEntry[];
  const entry = copy[target.index]!;
  const before = entry.workPerformed;
  const found = findWord(before)!;
  const wordAfter = found.word.toLowerCase() === "nothing" ? "something" : "nothing";
  const after =
    before.slice(0, found.start) + wordAfter + before.slice(found.start + found.word.length);
  entry.workPerformed = after;
  return {
    copy,
    entryId: entry.entryId,
    before,
    after,
    wordBefore: found.word,
    wordAfter,
  };
}

export type TamperFinding =
  | {
      kind: "tampered";
      entryId: string;
      date: string;
      storedHash: string;
      recomputedHash: string;
      reason: string;
    }
  | {
      kind: "broken-link";
      entryId: string;
      date: string;
      expected: string;
      actual: string;
      reason: string;
    };

/**
 * Describe each failure of `verification` (computed on `copy`). Hashes are
 * shortened with `shortHash`. `original` supplies the sealed values.
 */
export async function explain(
  original: readonly DiaryEntry[],
  copy: readonly DiaryEntry[],
  verification: ChainVerification,
  hashFn: Sha256,
): Promise<TamperFinding[]> {
  const out: TamperFinding[] = [];
  for (const entryId of verification.tamperedEntries) {
    const sealed = original.find((e) => e.entryId === entryId);
    const changed = copy.find((e) => e.entryId === entryId);
    if (!changed) continue;
    const recomputed = await hashFn.hash(canonicalContent(changed));
    out.push({
      kind: "tampered",
      entryId,
      date: (sealed ?? changed).date,
      storedHash: shortHash((sealed ?? changed).hash),
      recomputedHash: shortHash(recomputed),
      reason:
        "The text no longer produces the hash that was stored when the entry was saved.",
    });
  }
  for (const link of verification.brokenLinks) {
    const e = copy.find((x) => x.entryId === link.entryId);
    out.push({
      kind: "broken-link",
      entryId: link.entryId,
      date: e?.date ?? "",
      expected: shortHash(link.expected),
      actual: shortHash(link.actual),
      reason: "This entry does not point to the hash of the entry before it.",
    });
  }
  return out;
}

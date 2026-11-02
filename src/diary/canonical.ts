import stableStringifyLib from "fast-json-stable-stringify";
import type { DiaryEntry } from "@/domain/types";

/**
 * Deterministic JSON serialisation.
 *
 * - Recursively sorts object keys alphabetically (Unicode code-point order).
 * - No whitespace, no trailing newline.
 * - Arrays keep their element order (order is meaningful for areaIds, photoIds).
 * - `undefined` fields are omitted; `null` is preserved.
 * - Numbers are serialised as-is (JS JSON.stringify is deterministic for finite numbers).
 * - Strings are UTF-8 encoded.
 *
 * Uses `fast-json-stable-stringify` which satisfies the same contract.
 * Pinned to 2.1.0.
 */
export function stableStringify(obj: unknown): string {
  return stableStringifyLib(obj as object);
}

/**
 * Extract the canonical content of a diary entry for hashing.
 *
 * The hash is computed over all fields except `hash` and `previousHash`.
 * This ensures the chain is self-referential: changing any content field of
 * any entry invalidates its own hash and every subsequent entry's previousHash link.
 */
export function canonicalContent(entry: DiaryEntry): string {
  const { hash: _hash, previousHash: _previousHash, ...content } = entry;
  return stableStringify(content);
}

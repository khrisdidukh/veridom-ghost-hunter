/**
 * Pure helpers for presenting a `ChainVerification` to the user (T12.1, T12.3).
 *
 * DOM-free so they can be unit-tested in the node environment. The chain
 * verification runs on load (REQ-2.2 AC1) and on demand from Settings (design
 * §5.5); these helpers turn the result into the status label and the lists of
 * affected entry ids shown in the warning modal (REQ-2.2 AC2–AC3).
 */
import type { ChainVerification } from "@/domain/types";

export type ChainStatus = "ok" | "tampered" | "broken" | "tampered-and-broken";

/**
 * Classify a verification result. Used to pick the status label and styling.
 * - `ok`: the chain verifies.
 * - `tampered`: one or more entries' recomputed hash ≠ stored hash.
 * - `broken`: one or more `previousHash` links do not match.
 * - `tampered-and-broken`: both problems are present.
 */
export function chainStatus(v: ChainVerification): ChainStatus {
  const tampered = v.tamperedEntries.length > 0;
  const broken = v.brokenLinks.length > 0;
  if (tampered && broken) return "tampered-and-broken";
  if (tampered) return "tampered";
  if (broken) return "broken";
  return "ok";
}

/** A short, human-readable status line for the Settings panel / banner. */
export function chainStatusLabel(v: ChainVerification): string {
  switch (chainStatus(v)) {
    case "ok":
      return "Chain intact — every entry verifies.";
    case "tampered":
      return `Chain tampered — ${v.tamperedEntries.length} entry(ies) do not match their stored hash.`;
    case "broken":
      return `Chain broken — ${v.brokenLinks.length} link(s) do not point to the preceding entry.`;
    case "tampered-and-broken":
      return `Chain tampered and broken — ${v.tamperedEntries.length} altered entry(ies) and ${v.brokenLinks.length} broken link(s).`;
  }
}

/**
 * The flat list of entry ids a verification flags, de-duplicated and in a
 * stable order (tampered entries first, then broken-link entries). Suitable for
 * the warning modal's "affected entries" list (REQ-2.2 AC2–AC3).
 */
export function affectedEntryIds(v: ChainVerification): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of v.tamperedEntries) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  for (const link of v.brokenLinks) {
    if (!seen.has(link.entryId)) {
      seen.add(link.entryId);
      out.push(link.entryId);
    }
  }
  return out;
}

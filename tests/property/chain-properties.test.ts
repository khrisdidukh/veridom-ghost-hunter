import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { buildEntry } from "@/diary/entryBuilder";
import { verifyChain } from "@/diary/verifyChain";
import { buildCorrection } from "@/diary/corrections";
import { fakeSha256 } from "@/diary/hash";
import { GENESIS_HASH } from "@/domain/constants";
import type { DiaryEntry, EntryInput } from "@/domain/types";

/**
 * P1 — Chain verifies iff untouched
 *
 * Generator: a sequence of EntryInput objects (random content, 1–50 entries).
 * Property:
 *   buildChain(inputs) → entries
 *   verifyChain(entries).ok === true
 *
 *   mutate any entry's content field → entries'
 *   verifyChain(entries').ok === false
 */

// Generator for EntryInput
const fcEntryInput = fc.record({
  date: fc.string({ minLength: 1, maxLength: 20 }),
  author: fc.constantFrom("owner" as const, "contractor" as const),
  personnel: fc.string({ maxLength: 50 }),
  workPerformed: fc.string({ maxLength: 200 }),
  deliveries: fc.string({ maxLength: 200 }),
  problems: fc.string({ maxLength: 200 }),
  note: fc.string({ maxLength: 200 }),
  areaIds: fc.array(fc.string({ minLength: 1, maxLength: 10 }), {
    maxLength: 5,
  }),
  photoIds: fc.array(fc.string({ minLength: 1, maxLength: 10 }), {
    maxLength: 5,
  }),
});

// Build a chain from a list of inputs
async function buildChain(inputs: EntryInput[]): Promise<DiaryEntry[]> {
  const entries: DiaryEntry[] = [];
  let prev: DiaryEntry | null = null;
  for (const input of inputs) {
    const entry = await buildEntry(input, prev, fakeSha256);
    entries.push(entry);
    prev = entry;
  }
  return entries;
}

describe("P1 — chain verifies iff untouched", () => {
  it(
    "verifyChain passes for any freshly built chain",
    async () => {
      await fc.assert(
        fc.asyncProperty(fc.array(fcEntryInput, { minLength: 1, maxLength: 50 }), async (inputs) => {
          const entries = await buildChain(inputs);
          const result = await verifyChain(entries, fakeSha256);
          return result.ok;
        }),
        { numRuns: 1000 },
      );
    },
    { timeout: 30000 },
  );

  it(
    "verifyChain fails when any entry's content is mutated",
    async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(
            fc.array(fcEntryInput, { minLength: 1, maxLength: 50 }),
            fc.nat({ max: 49 }), // index into the chain (will be clamped)
            fc.string({ minLength: 1 }),
          ),
          async ([inputs, index, mutation]) => {
            const entries = await buildChain(inputs);
            if (entries.length === 0) return true;
            const i = Math.min(index, entries.length - 1);
            // Mutate a content field
            const mutated = entries.map((e, idx) =>
              idx === i
                ? { ...e, workPerformed: e.workPerformed + mutation }
                : e,
            );
            const result = await verifyChain(mutated, fakeSha256);
            return !result.ok;
          },
        ),
        { numRuns: 1000 },
      );
    },
    { timeout: 30000 },
  );

  it(
    "first entry always has previousHash = genesis",
    async () => {
      await fc.assert(
        fc.asyncProperty(fcEntryInput, async (input) => {
          const entry = await buildEntry(input, null, fakeSha256);
          return entry.previousHash === GENESIS_HASH;
        }),
        { numRuns: 1000 },
      );
    },
    { timeout: 30000 },
  );
});

/**
 * P4 — Corrections never mutate originals
 *
 * Generator: a chain with at least one entry, then a correction of an entry.
 * Property:
 *   entriesBefore = [...chain]
 *   c = buildCorrection(e, chain)
 *   chain' = [...chain, c]
 *   verifyChain(chain').ok === true
 *   entriesBefore.every((entry, i) => entry === chain'[i])  // original entries unchanged
 *   e.hash === chain'[0].hash  // specifically the corrected entry is unchanged
 */
describe("P4 — corrections never mutate originals", () => {
  it(
    "adding a correction keeps the chain valid and originals unchanged",
    async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(
            fc.array(fcEntryInput, { minLength: 1, maxLength: 30 }),
            fc.nat({ max: 29 }),
            fcEntryInput,
          ),
          async ([inputs, index, correctionInput]) => {
            const chain = await buildChain(inputs);
            if (chain.length === 0) return true;
            const i = Math.min(index, chain.length - 1);
            const original = chain[i]!;

            // Snapshot all entries
            const snapshots = chain.map((e) => ({ ...e }));
            const originalHash = original.hash;

            // Build correction
            const correction = await buildCorrection(
              original,
              correctionInput,
              chain,
              fakeSha256,
            );
            const newChain = [...chain, correction];

            // Chain still verifies
            const result = await verifyChain(newChain, fakeSha256);

            // Original entries are unchanged (same reference)
            const originalsUnchanged = chain.every(
              (e, idx) => e.hash === snapshots[idx]!.hash,
            );

            // Corrected entry's hash is specifically unchanged
            const correctedUnchanged = original.hash === originalHash;

            return result.ok && originalsUnchanged && correctedUnchanged;
          },
        ),
        { numRuns: 1000 },
      );
    },
    { timeout: 30000 },
  );
});

import { describe, it, expect } from "vitest";
import { buildEntry } from "@/diary/entryBuilder";
import { fakeSha256 } from "@/diary/hash";
import { verifyChain } from "@/diary/verifyChain";
import { buildCorrection } from "@/diary/corrections";
import type { DiaryEntry, EntryInput } from "@/domain/types";

function makeInput(overrides?: Partial<EntryInput>): EntryInput {
  return {
    date: "2025-09-01",
    author: "owner",
    personnel: "Max Mustermann",
    workPerformed: "Demolition of bathroom tiles",
    deliveries: "",
    problems: "",
    note: "Tiles removed.",
    areaIds: ["a1"],
    photoIds: [],
    ...overrides,
  };
}

async function makeChain(count: number): Promise<DiaryEntry[]> {
  const entries: DiaryEntry[] = [];
  let prev: DiaryEntry | null = null;
  for (let i = 0; i < count; i++) {
    const input = makeInput({ date: `2025-09-${String(i + 1).padStart(2, "0")}` });
    const entry = await buildEntry(input, prev, fakeSha256);
    entries.push(entry);
    prev = entry;
  }
  return entries;
}

describe("buildCorrection", () => {
  it("creates a correction entry with correctionOf set to original entryId", async () => {
    const chain = await makeChain(3);
    const original = chain[1]!;
    const correctionInput = makeInput({
      date: original.date,
      note: "Corrected: tiles were actually on the south wall",
    });
    const correction = await buildCorrection(
      original,
      correctionInput,
      chain,
      fakeSha256,
    );
    expect(correction.correctionOf).toBe(original.entryId);
  });

  it("original entry is unchanged after correction", async () => {
    const chain = await makeChain(3);
    const original = chain[1]!;
    const originalHash = original.hash;
    const originalContent = original.note;
    const correctionInput = makeInput({
      date: original.date,
      note: "Corrected note",
    });
    await buildCorrection(original, correctionInput, chain, fakeSha256);
    // The original entry object should be the same reference (unchanged)
    expect(original.hash).toBe(originalHash);
    expect(original.note).toBe(originalContent);
  });

  it("chain with correction still verifies", async () => {
    const chain = await makeChain(3);
    const original = chain[1]!;
    const correctionInput = makeInput({
      date: original.date,
      note: "Corrected note",
    });
    const correction = await buildCorrection(original, correctionInput, chain, fakeSha256);
    const newChain = [...chain, correction];
    const result = await verifyChain(newChain, fakeSha256);
    expect(result.ok).toBe(true);
  });

  it("correction's previousHash points to the last entry in the chain", async () => {
    const chain = await makeChain(3);
    const original = chain[1]!;
    const lastEntry = chain[chain.length - 1]!;
    const correctionInput = makeInput({
      date: original.date,
      note: "Corrected note",
    });
    const correction = await buildCorrection(original, correctionInput, chain, fakeSha256);
    expect(correction.previousHash).toBe(lastEntry.hash);
  });

  it("all original entries remain unchanged (P4 property)", async () => {
    const chain = await makeChain(4);
    const snapshots = chain.map((e) => ({ ...e }));
    const original = chain[2]!;
    const correctionInput = makeInput({
      date: original.date,
      note: "Corrected",
    });
    const correction = await buildCorrection(original, correctionInput, chain, fakeSha256);
    const newChain = [...chain, correction];

    // Every original entry is unchanged
    for (let i = 0; i < chain.length; i++) {
      expect(newChain[i]).toBe(chain[i]);
      expect(newChain[i]!.hash).toBe(snapshots[i]!.hash);
    }

    // Specifically the corrected entry is unchanged
    expect(original.hash).toBe(snapshots[2]!.hash);
  });
});

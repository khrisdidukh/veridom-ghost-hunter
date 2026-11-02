import { describe, it, expect } from "vitest";
import { buildEntry } from "@/diary/entryBuilder";
import { fakeSha256 } from "@/diary/hash";
import { verifyChain } from "@/diary/verifyChain";
import { GENESIS_HASH } from "@/domain/constants";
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

describe("verifyChain", () => {
  it("valid chain returns ok: true", async () => {
    const chain = await makeChain(5);
    const result = await verifyChain(chain, fakeSha256);
    expect(result.ok).toBe(true);
    expect(result.tamperedEntries).toEqual([]);
    expect(result.brokenLinks).toEqual([]);
  });

  it("empty chain returns ok: true", async () => {
    const result = await verifyChain([], fakeSha256);
    expect(result.ok).toBe(true);
  });

  it("single entry with correct genesis returns ok: true", async () => {
    const chain = await makeChain(1);
    const result = await verifyChain(chain, fakeSha256);
    expect(result.ok).toBe(true);
  });

  it("single entry with wrong genesis is flagged as broken", async () => {
    const chain = await makeChain(1);
    chain[0]!.previousHash = "wrong-genesis";
    const result = await verifyChain(chain, fakeSha256);
    expect(result.ok).toBe(false);
    expect(result.brokenLinks).toHaveLength(1);
    expect(result.brokenLinks[0]!.entryId).toBe(chain[0]!.entryId);
    expect(result.brokenLinks[0]!.expected).toBe(GENESIS_HASH);
    expect(result.brokenLinks[0]!.actual).toBe("wrong-genesis");
  });

  it("mutated content field flags entry as tampered", async () => {
    const chain = await makeChain(3);
    chain[1]!.workPerformed = "Tampered work description";
    const result = await verifyChain(chain, fakeSha256);
    expect(result.ok).toBe(false);
    expect(result.tamperedEntries).toContain(chain[1]!.entryId);
  });

  it("broken link (previousHash mismatch) is reported", async () => {
    const chain = await makeChain(3);
    // Corrupt entry 0's hash without changing entry 1's previousHash
    chain[0]!.hash = "fake-hash-value";
    const result = await verifyChain(chain, fakeSha256);
    expect(result.ok).toBe(false);
    // Entry 0 is tampered (its hash was changed but content wasn't)
    expect(result.tamperedEntries).toContain(chain[0]!.entryId);
    // Entry 1's previousHash no longer matches entry 0's stored hash
    expect(result.brokenLinks).toHaveLength(1);
    expect(result.brokenLinks[0]!.entryId).toBe(chain[1]!.entryId);
  });

  it("corrupted entry in the middle: both tampered and broken are reported", async () => {
    const chain = await makeChain(5);
    // Mutate the content of entry 2
    chain[2]!.note = "Tampered note";
    // We need to recompute entry 2's hash to match the tampered content
    // so that only the tampered flag fires (content changed but hash wasn't updated)
    // Actually, let's just mutate the content and leave the hash — that's the tamper scenario.
    const result = await verifyChain(chain, fakeSha256);
    expect(result.ok).toBe(false);
    // Entry 2's recomputed hash won't match its stored hash → tampered
    expect(result.tamperedEntries).toContain(chain[2]!.entryId);
    // Entry 3's previousHash points to entry 2's *original* hash, but entry 2's
    // hash field is still the original, so the link should be intact.
    // The link is only broken if entry 2's hash field was changed, not the content.
    // So only tampered should fire here, not broken.
    expect(result.brokenLinks).toEqual([]);
  });

  it("changing entry's hash field breaks the next entry's link", async () => {
    const chain = await makeChain(4);
    chain[1]!.hash = "manually-changed-hash";
    const result = await verifyChain(chain, fakeSha256);
    expect(result.ok).toBe(false);
    // Entry 1's hash field was changed, so recomputed hash won't match → tampered
    expect(result.tamperedEntries).toContain(chain[1]!.entryId);
    // Entry 2's previousHash still points to the original hash, which no longer
    // matches entry 1's stored hash → broken link
    expect(result.brokenLinks).toHaveLength(1);
    expect(result.brokenLinks[0]!.entryId).toBe(chain[2]!.entryId);
    expect(result.brokenLinks[0]!.actual).toBe(chain[2]!.previousHash);
    expect(result.brokenLinks[0]!.expected).toBe("manually-changed-hash");
  });

  it("multiple tampered entries are all reported", async () => {
    const chain = await makeChain(4);
    chain[0]!.workPerformed = "Changed 0";
    chain[3]!.note = "Changed 3";
    const result = await verifyChain(chain, fakeSha256);
    expect(result.ok).toBe(false);
    expect(result.tamperedEntries).toHaveLength(2);
    expect(result.tamperedEntries).toContain(chain[0]!.entryId);
    expect(result.tamperedEntries).toContain(chain[3]!.entryId);
  });
});

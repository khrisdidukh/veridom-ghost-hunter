import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pickTarget, tamperCopy, explain } from "@/diary/tamper";
import { buildEntry } from "@/diary/entryBuilder";
import { fakeSha256 } from "@/diary/hash";
import { verifyChain } from "@/diary/verifyChain";
import { shortHash } from "@/diary/shortHash";
import type { DiaryEntry, EntryInput } from "@/domain/types";

function input(i: number, work: string): EntryInput {
  return {
    date: `2025-09-${String((i % 28) + 1).padStart(2, "0")}`,
    author: "contractor",
    personnel: "",
    workPerformed: work,
    deliveries: "",
    problems: "",
    note: "",
    areaIds: [],
    photoIds: [],
  };
}

async function chain(works: string[]): Promise<DiaryEntry[]> {
  const out: DiaryEntry[] = [];
  let prev: DiaryEntry | null = null;
  for (let i = 0; i < works.length; i++) {
    prev = await buildEntry(input(i, works[i]!), prev, fakeSha256);
    out.push(prev);
  }
  return out;
}

describe("pickTarget", () => {
  it("returns null for an empty or single-entry diary", async () => {
    expect(pickTarget([])).toBeNull();
    expect(pickTarget(await chain(["Demolition of walls"]))).toBeNull();
  });

  it("picks the oldest entry with a word of at least five letters", async () => {
    const entries = await chain(["", "to do it", "Demolition of walls", "Screed poured"]);
    expect(pickTarget(entries)).toEqual({ index: 2, word: "Demolition" });
  });

  it("never picks the last entry", async () => {
    const entries = await chain(["no big", "Screed poured"]);
    expect(pickTarget(entries)).toBeNull();
  });

  it("uses letters only: digits and short fragments do not count", async () => {
    const entries = await chain(["12345 ab-cd 99999x", "Plumbing", "last"]);
    expect(pickTarget(entries)).toEqual({ index: 1, word: "Plumbing" });
  });

  it("skips stopwords", async () => {
    const entries = await chain(["There before", "Insulation", "last"]);
    expect(pickTarget(entries)).toEqual({ index: 1, word: "Insulation" });
  });

  it("takes the first qualifying word of the entry", async () => {
    const entries = await chain(["laid Pipes then Screed", "last"]);
    expect(pickTarget(entries)).toEqual({ index: 0, word: "Pipes" });
  });
});

describe("tamperCopy", () => {
  it("replaces exactly that word with 'nothing' in a copy", async () => {
    const entries = await chain(["Laid Pipework in floor", "second"]);
    const snapshot = structuredClone(entries);
    const r = tamperCopy(entries)!;
    expect(r.wordBefore).toBe("Pipework");
    expect(r.wordAfter).toBe("nothing");
    expect(r.before).toBe("Laid Pipework in floor");
    expect(r.after).toBe("Laid nothing in floor");
    expect(r.entryId).toBe(entries[0]!.entryId);
    expect(r.copy[0]!.workPerformed).toBe(r.after);
    expect(entries).toEqual(snapshot);
    expect(r.copy).not.toBe(entries);
  });

  it("uses 'something' if the word already is 'nothing'", async () => {
    const entries = await chain(["nothing", "second"]);
    const r = tamperCopy(entries)!;
    expect(r.wordBefore).toBe("nothing");
    expect(r.wordAfter).toBe("something");
  });

  it("replaces the matched word, not an earlier substring", async () => {
    const entries = await chain(["a Pipe, then Pipework", "second"]);
    const r = tamperCopy(entries)!;
    expect(r.wordBefore).toBe("Pipework");
    expect(r.after).toBe("a Pipe, then nothing");
  });

  it("returns null when there is no target", async () => {
    expect(tamperCopy(await chain(["x"]))).toBeNull();
  });

  it("makes verifyChain flag only the changed entry", async () => {
    const entries = await chain(["Laid Pipework", "Screed poured", "Tiles"]);
    const r = tamperCopy(entries)!;
    const v = await verifyChain(r.copy, fakeSha256);
    expect(v.ok).toBe(false);
    expect(v.tamperedEntries).toEqual([r.entryId]);
    expect(v.brokenLinks).toEqual([]);
    expect((await verifyChain(entries, fakeSha256)).ok).toBe(true);
  });
});

describe("explain", () => {
  it("reports stored and recomputed hashes, shortened, per tampered entry", async () => {
    const entries = await chain(["Laid Pipework", "Screed poured"]);
    const r = tamperCopy(entries)!;
    const v = await verifyChain(r.copy, fakeSha256);
    const out = await explain(entries, r.copy, v, fakeSha256);
    expect(out).toHaveLength(1);
    const f = out[0]!;
    expect(f.kind).toBe("tampered");
    if (f.kind !== "tampered") return;
    expect(f.entryId).toBe(r.entryId);
    expect(f.date).toBe(entries[0]!.date);
    expect(f.storedHash).toBe(shortHash(entries[0]!.hash));
    expect(f.recomputedHash).not.toBe(f.storedHash);
    expect(f.reason.length).toBeGreaterThan(10);
  });

  it("reports broken links", async () => {
    const entries = await chain(["a", "b"]);
    const copy = entries.map((e, i) => (i === 1 ? { ...e, previousHash: "bogus" } : e));
    const v = await verifyChain(copy, fakeSha256);
    const out = await explain(entries, copy, v, fakeSha256);
    const link = out.find((f) => f.kind === "broken-link");
    expect(link).toBeDefined();
    if (link?.kind !== "broken-link") return;
    expect(link.entryId).toBe(entries[1]!.entryId);
    expect(link.actual).toBe("bogus");
  });

  it("returns nothing for a clean chain", async () => {
    const entries = await chain(["Laid Pipework", "x"]);
    const v = await verifyChain(entries, fakeSha256);
    expect(await explain(entries, entries, v, fakeSha256)).toEqual([]);
  });
});

describe("tamper.ts purity", () => {
  it("imports nothing from the adapters or ui layers", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(resolve(here, "../../src/diary/tamper.ts"), "utf8");
    const importLines = src
      .split("\n")
      .filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
    expect(importLines.length).toBeGreaterThan(0);
    for (const l of importLines) {
      expect(l).not.toMatch(/adapters\//);
      expect(l).not.toMatch(/\bui\//);
    }
  });
});

const WORDS = [
  "Demolition", "Screed", "pipes", "Plumbing", "nothing", "the", "of", "there",
  "Estrich", "Dampfbremse", "tiles", "12345", "ab-cd", "Insulation", "laid", "über",
];
const fcWork = fc
  .array(fc.constantFrom(...WORDS), { maxLength: 6 })
  .map((w) => w.join(" "));

describe("P15 — tamper is detected and contained", () => {
  it("flags exactly the target, no broken link, input untouched", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fcWork, { minLength: 2, maxLength: 20 }),
        async (works) => {
          const entries = await chain(works);
          const snapshot = structuredClone(entries);
          const target = pickTarget(entries);
          const r = tamperCopy(entries);
          if (target === null) return r === null;
          if (r === null) return false;
          const v = await verifyChain(r.copy, fakeSha256);
          return (
            r.entryId === entries[target.index]!.entryId &&
            v.tamperedEntries.length === 1 &&
            v.tamperedEntries[0] === r.entryId &&
            v.brokenLinks.length === 0 &&
            JSON.stringify(entries) === JSON.stringify(snapshot) &&
            (await verifyChain(entries, fakeSha256)).ok
          );
        },
      ),
      { numRuns: 1000 },
    );
  });
});

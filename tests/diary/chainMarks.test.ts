import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { chainMarks } from "@/diary/chainMarks";
import { buildEntry } from "@/diary/entryBuilder";
import { fakeSha256 } from "@/diary/hash";
import { verifyChain } from "@/diary/verifyChain";
import type { ChainVerification, DiaryEntry, EntryInput } from "@/domain/types";

function input(i: number): EntryInput {
  return {
    date: `2025-09-${String((i % 28) + 1).padStart(2, "0")}`,
    author: "owner",
    personnel: "",
    workPerformed: `Work number ${i}`,
    deliveries: "",
    problems: "",
    note: "",
    areaIds: [],
    photoIds: [],
  };
}

async function chain(n: number): Promise<DiaryEntry[]> {
  const out: DiaryEntry[] = [];
  let prev: DiaryEntry | null = null;
  for (let i = 0; i < n; i++) {
    prev = await buildEntry(input(i), prev, fakeSha256);
    out.push(prev);
  }
  return out;
}

const OK: ChainVerification = { ok: true, tamperedEntries: [], brokenLinks: [] };

describe("chainMarks", () => {
  it("marks every entry sealed when the chain verifies", async () => {
    const entries = await chain(3);
    const marks = chainMarks(entries, OK);
    expect([...marks.values()]).toEqual(["sealed", "sealed", "sealed"]);
  });

  it("marks tampered entries broken", async () => {
    const entries = await chain(3);
    const v: ChainVerification = {
      ok: false,
      tamperedEntries: [entries[1]!.entryId],
      brokenLinks: [],
    };
    const marks = chainMarks(entries, v);
    expect(marks.get(entries[0]!.entryId)).toBe("sealed");
    expect(marks.get(entries[1]!.entryId)).toBe("broken");
    expect(marks.get(entries[2]!.entryId)).toBe("sealed");
  });

  it("marks entries with a broken link broken", async () => {
    const entries = await chain(3);
    const v: ChainVerification = {
      ok: false,
      tamperedEntries: [],
      brokenLinks: [{ entryId: entries[2]!.entryId, expected: "a", actual: "b" }],
    };
    const marks = chainMarks(entries, v);
    expect(marks.get(entries[2]!.entryId)).toBe("broken");
    expect(marks.get(entries[0]!.entryId)).toBe("sealed");
  });

  it("returns an empty map for no entries", () => {
    expect(chainMarks([], OK).size).toBe(0);
  });
});

describe("P16 — chain marks", () => {
  it("every entry has a mark, broken iff flagged by verifyChain", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 12 }),
        fc.array(fc.nat({ max: 11 }), { maxLength: 4 }),
        fc.array(fc.nat({ max: 11 }), { maxLength: 4 }),
        async (n, tamperAt, relinkAt) => {
          const entries = await chain(n);
          const damaged = entries.map((e, i) => {
            let x = e;
            if (tamperAt.includes(i)) x = { ...x, workPerformed: x.workPerformed + "!" };
            if (relinkAt.includes(i)) x = { ...x, previousHash: "wrong" };
            return x;
          });
          const v = await verifyChain(damaged, fakeSha256);
          const marks = chainMarks(damaged, v);
          const flagged = new Set([
            ...v.tamperedEntries,
            ...v.brokenLinks.map((b) => b.entryId),
          ]);
          return (
            marks.size === damaged.length &&
            damaged.every(
              (e) =>
                marks.get(e.entryId) === (flagged.has(e.entryId) ? "broken" : "sealed"),
            )
          );
        },
      ),
      { numRuns: 1000 },
    );
  });
});

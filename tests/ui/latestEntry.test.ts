import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { latestEntry } from "@/ui/diary/latestEntry";
import type { DiaryEntry } from "@/domain/types";

function entry(entryId: string, createdAt: string): DiaryEntry {
  return {
    entryId,
    date: createdAt.slice(0, 10),
    createdAt,
    author: "owner",
    personnel: "",
    workPerformed: "",
    deliveries: "",
    problems: "",
    note: "",
    areaIds: [],
    photoIds: [],
    previousHash: "genesis",
    hash: entryId,
  };
}

describe("latestEntry", () => {
  it("returns undefined for an empty list", () => {
    expect(latestEntry([])).toBeUndefined();
  });

  it("returns the entry with the greatest createdAt", () => {
    const a = entry("a", "2025-09-01T10:00:00.000Z");
    const b = entry("b", "2025-09-03T10:00:00.000Z");
    const c = entry("c", "2025-09-02T10:00:00.000Z");
    expect(latestEntry([a, b, c])).toBe(b);
  });

  it("breaks ties by the greater entryId", () => {
    const a = entry("a", "2025-09-01T10:00:00.000Z");
    const b = entry("b", "2025-09-01T10:00:00.000Z");
    expect(latestEntry([a, b])).toBe(b);
    expect(latestEntry([b, a])).toBe(b);
  });

  it("does not mutate its input", () => {
    const list = [
      entry("a", "2025-09-02T10:00:00.000Z"),
      entry("b", "2025-09-01T10:00:00.000Z"),
    ];
    const copy = [...list];
    latestEntry(list);
    expect(list).toEqual(copy);
  });

  it("P18 — returns an element with the maximal (createdAt, entryId) in any order", () => {
    const arbEntry = fc
      .record({
        id: fc.stringMatching(/^[a-z0-9]{1,6}$/),
        day: fc.integer({ min: 1, max: 28 }),
        hour: fc.integer({ min: 0, max: 23 }),
      })
      .map(({ id, day, hour }) =>
        entry(
          id,
          `2025-09-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00.000Z`,
        ),
      );
    fc.assert(
      fc.property(
        fc.array(arbEntry, { minLength: 1, maxLength: 30 }),
        fc.nat(),
        (entries, seed) => {
          const rotated = [...entries.slice(seed % entries.length), ...entries.slice(0, seed % entries.length)].reverse();
          const key = (e: DiaryEntry) => `${e.createdAt}|${e.entryId}`;
          const max = entries.map(key).sort().at(-1)!;
          const got = latestEntry(rotated)!;
          return key(got) === max && rotated.includes(got);
        },
      ),
      { numRuns: 1000 },
    );
  });
});

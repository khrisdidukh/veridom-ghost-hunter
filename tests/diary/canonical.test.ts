import { describe, it, expect } from "vitest";
import { canonicalContent, stableStringify } from "@/diary/canonical";
import type { DiaryEntry } from "@/domain/types";

function makePartialEntry(overrides?: Partial<DiaryEntry>): Omit<DiaryEntry, "hash"> {
  return {
    entryId: "e1",
    date: "2025-09-01",
    createdAt: "2025-09-01T08:00:00.000Z",
    author: "owner" as const,
    personnel: "Max Mustermann",
    workPerformed: "Demolition of bathroom tiles",
    deliveries: "Skip container delivered",
    problems: "",
    note: "All tiles removed from north wall.",
    areaIds: ["a2", "a1"],
    photoIds: ["p3", "p1"],
    previousHash: "genesis",
    ...overrides,
  };
}

describe("stableStringify", () => {
  it("sorts object keys alphabetically", () => {
    const obj = { b: 1, a: 2, c: 3 };
    expect(stableStringify(obj)).toBe('{"a":2,"b":1,"c":3}');
  });

  it("sorts nested object keys alphabetically", () => {
    const obj = { outer: { z: 1, a: 2 } };
    expect(stableStringify(obj)).toBe('{"outer":{"a":2,"z":1}}');
  });

  it("preserves array element order", () => {
    const obj = { arr: [3, 1, 2] };
    expect(stableStringify(obj)).toBe('{"arr":[3,1,2]}');
  });

  it("omits undefined fields", () => {
    const obj = { a: 1, b: undefined, c: 3 };
    expect(stableStringify(obj)).toBe('{"a":1,"c":3}');
  });

  it("preserves null values", () => {
    const obj = { a: null, b: 2 };
    expect(stableStringify(obj)).toBe('{"a":null,"b":2}');
  });

  it("produces no whitespace or trailing newline", () => {
    expect(stableStringify({ a: 1 })).toBe('{"a":1}');
    expect(stableStringify({ a: 1 })).not.toContain("\n");
    expect(stableStringify({ a: 1 })).not.toContain(" ");
  });
});

describe("canonicalContent", () => {
  it("excludes hash and previousHash from the output", () => {
    const partial = makePartialEntry();
    const entry = { ...partial, hash: "abc123" } as DiaryEntry;
    const result = canonicalContent(entry);
    const parsed = JSON.parse(result);
    expect(parsed).not.toHaveProperty("hash");
    expect(parsed).not.toHaveProperty("previousHash");
  });

  it("includes all other fields", () => {
    const partial = makePartialEntry();
    const entry = { ...partial, hash: "abc123" } as DiaryEntry;
    const result = canonicalContent(entry);
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("entryId", "e1");
    expect(parsed).toHaveProperty("date", "2025-09-01");
    expect(parsed).toHaveProperty("author", "owner");
    expect(parsed).toHaveProperty("workPerformed");
    expect(parsed).toHaveProperty("areaIds");
    expect(parsed).toHaveProperty("photoIds");
  });

  it("is idempotent: re-parsing and re-serialising produces the same string (P5)", () => {
    const partial = makePartialEntry({
      weather: {
        temperatureMin: 5,
        temperatureMax: 12,
        temperatureAvg: 8.5,
        precipitation: 0.2,
        windSpeed: 15,
        source: "open-meteo",
      },
      correctionOf: "e0",
    });
    const entry = { ...partial, hash: "abc123" } as DiaryEntry;
    const first = canonicalContent(entry);
    const reparsed = JSON.parse(first);
    const second = stableStringify(reparsed);
    expect(second).toBe(first);
  });

  it("omits undefined optional fields (weather, correctionOf)", () => {
    const partial = makePartialEntry();
    const entry = { ...partial, hash: "abc123" } as DiaryEntry;
    const result = canonicalContent(entry);
    const parsed = JSON.parse(result);
    expect(parsed).not.toHaveProperty("weather");
    expect(parsed).not.toHaveProperty("correctionOf");
  });

  it("produces deterministic output regardless of input key insertion order", () => {
    const entry1 = makePartialEntry();
    const entry2 = makePartialEntry();
    // Rebuild entry2 with keys in a different insertion order
    const reordered = {
      photoIds: entry1.photoIds,
      areaIds: entry1.areaIds,
      note: entry1.note,
      problems: entry1.problems,
      deliveries: entry1.deliveries,
      workPerformed: entry1.workPerformed,
      personnel: entry1.personnel,
      author: entry1.author,
      createdAt: entry1.createdAt,
      date: entry1.date,
      entryId: entry1.entryId,
      previousHash: entry1.previousHash,
    };
    const e1 = { ...entry1, hash: "x" } as DiaryEntry;
    const e2 = { ...reordered, hash: "x" } as DiaryEntry;
    expect(canonicalContent(e1)).toBe(canonicalContent(e2));
  });
});

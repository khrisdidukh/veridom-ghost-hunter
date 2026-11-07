import { describe, it, expect } from "vitest";
import {
  chainStatus,
  chainStatusLabel,
  affectedEntryIds,
} from "@/ui/components/verificationView";
import type { ChainVerification } from "@/domain/types";

const ok: ChainVerification = { ok: true, tamperedEntries: [], brokenLinks: [] };

const tampered: ChainVerification = {
  ok: false,
  tamperedEntries: ["e2"],
  brokenLinks: [],
};

const broken: ChainVerification = {
  ok: false,
  tamperedEntries: [],
  brokenLinks: [{ entryId: "e3", expected: "h2", actual: "nope" }],
};

const both: ChainVerification = {
  ok: false,
  tamperedEntries: ["e2"],
  brokenLinks: [{ entryId: "e3", expected: "h2", actual: "nope" }],
};

describe("chainStatus", () => {
  it("classifies each verification result", () => {
    expect(chainStatus(ok)).toBe("ok");
    expect(chainStatus(tampered)).toBe("tampered");
    expect(chainStatus(broken)).toBe("broken");
    expect(chainStatus(both)).toBe("tampered-and-broken");
  });
});

describe("chainStatusLabel", () => {
  it("reports an intact chain", () => {
    expect(chainStatusLabel(ok)).toContain("intact");
  });

  it("reports counts for tampered / broken chains", () => {
    expect(chainStatusLabel(tampered)).toContain("1 entry");
    expect(chainStatusLabel(broken)).toContain("1 link");
    expect(chainStatusLabel(both)).toContain("1 altered entry");
    expect(chainStatusLabel(both)).toContain("1 broken link");
  });
});

describe("affectedEntryIds", () => {
  it("is empty for an intact chain", () => {
    expect(affectedEntryIds(ok)).toEqual([]);
  });

  it("lists tampered entries first, then broken-link entries", () => {
    expect(affectedEntryIds(both)).toEqual(["e2", "e3"]);
  });

  it("de-duplicates an entry that is both tampered and a broken link", () => {
    const v: ChainVerification = {
      ok: false,
      tamperedEntries: ["e2"],
      brokenLinks: [{ entryId: "e2", expected: "h1", actual: "x" }],
    };
    expect(affectedEntryIds(v)).toEqual(["e2"]);
  });
});

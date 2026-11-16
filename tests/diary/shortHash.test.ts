import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { shortHash } from "@/diary/shortHash";

describe("shortHash", () => {
  const full = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  it("keeps the first 8 and the last 6 characters", () => {
    expect(shortHash(full)).toBe("01234567…abcdef");
  });

  it("returns short values unchanged", () => {
    expect(shortHash("genesis")).toBe("genesis");
    expect(shortHash("")).toBe("");
    expect(shortHash("1234567890123")).toBe("1234567890123"); // 13 chars
  });

  it("shortens from 14 characters up", () => {
    expect(shortHash("12345678901234")).toBe("12345678…901234");
  });

  it("is a prefix/suffix view of long hashes", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 14, maxLength: 80 }), (h) => {
        const s = shortHash(h);
        return s.startsWith(h.slice(0, 8)) && s.endsWith(h.slice(-6));
      }),
    );
  });
});

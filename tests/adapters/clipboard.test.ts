import { describe, it, expect, vi, afterEach } from "vitest";
import { clipboardAdapter } from "@/adapters/clipboard";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("clipboardAdapter", () => {
  it("copies and returns true", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await clipboardAdapter.copy("abc")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("abc");
  });

  it("returns false when the Clipboard API is missing", async () => {
    vi.stubGlobal("navigator", {});
    expect(await clipboardAdapter.copy("abc")).toBe(false);
  });

  it("returns false when writing is rejected", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    expect(await clipboardAdapter.copy("abc")).toBe(false);
  });
});

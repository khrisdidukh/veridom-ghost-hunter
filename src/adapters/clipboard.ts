/**
 * Clipboard adapter (REQ-P9.4). Uses the async Clipboard API where it exists.
 * Never throws: failure is reported as `false` so the UI can show the full
 * value as selectable text instead.
 */
import type { Clipboard } from "./interfaces";

export const clipboardAdapter: Clipboard = {
  async copy(text: string): Promise<boolean> {
    try {
      const nav = typeof navigator === "undefined" ? undefined : navigator;
      if (!nav?.clipboard || typeof nav.clipboard.writeText !== "function") {
        return false;
      }
      await nav.clipboard.writeText(text);
      return true;
    } catch (err) {
      console.warn("Clipboard copy failed:", err);
      return false;
    }
  },
};

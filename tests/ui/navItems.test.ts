import { describe, it, expect } from "vitest";
import { NAV_ITEMS, activeNavScreen } from "@/ui/layout/navItems";

describe("activeNavScreen", () => {
  it("is the current screen once a project is loaded", () => {
    expect(activeNavScreen("plan", true)).toBe("plan");
  });

  it("is null while the landing screen is shown (no project)", () => {
    expect(activeNavScreen("diary", false)).toBeNull();
  });
});

describe("NAV_ITEMS (REQ-P1.1, design §3)", () => {
  it("has the six screens in order", () => {
    expect(NAV_ITEMS.map((i) => i.screen)).toEqual([
      "diary",
      "plan",
      "ghosts",
      "evidence",
      "checklist",
      "settings",
    ]);
  });

  it("has unique screens, labels, short labels and icons", () => {
    expect(NAV_ITEMS).toHaveLength(6);
    for (const key of ["screen", "label", "shortLabel", "icon"] as const) {
      expect(new Set(NAV_ITEMS.map((i) => i[key])).size).toBe(6);
    }
  });

  it("keeps short labels to 8 characters or fewer", () => {
    for (const item of NAV_ITEMS) {
      expect(item.shortLabel.length).toBeGreaterThan(0);
      expect(item.shortLabel.length).toBeLessThanOrEqual(8);
    }
  });
});

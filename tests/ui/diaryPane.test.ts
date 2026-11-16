import { describe, it, expect } from "vitest";
import {
  initialPane,
  nextPane,
  type DiaryPane,
  type PaneEvent,
} from "../../src/ui/diary/diaryPane";

describe("diary mobile pane (REQ-P1.2 AC3)", () => {
  it("starts on the list when entries exist", () => {
    expect(initialPane(5)).toBe("list");
  });

  it("starts on the detail pane (the form) when the diary is empty", () => {
    expect(initialPane(0)).toBe("detail");
  });

  it.each<PaneEvent>(["select", "new", "correct", "focus", "cancel"])(
    "%s shows the detail pane",
    (event) => {
      expect(nextPane("list", event)).toBe("detail");
      expect(nextPane("detail", event)).toBe("detail");
    },
  );

  it.each<PaneEvent>(["back", "saved"])("%s shows the list", (event) => {
    expect(nextPane("detail", event)).toBe("list");
    expect(nextPane("list", event)).toBe("list");
  });

  it("is total: every pane and event gives a pane", () => {
    const panes: DiaryPane[] = ["list", "detail"];
    const events: PaneEvent[] = [
      "select",
      "new",
      "correct",
      "focus",
      "cancel",
      "back",
      "saved",
    ];
    for (const p of panes) {
      for (const e of events) {
        expect(["list", "detail"]).toContain(nextPane(p, e));
      }
    }
  });
});

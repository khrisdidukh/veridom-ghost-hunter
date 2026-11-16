/**
 * Which Diary pane is visible on a narrow screen (REQ-P1.2 AC3, design §3).
 * Pure, so it is testable without a browser. Desktop shows both panes and
 * ignores this state.
 */
export type DiaryPane = "list" | "detail";

export type PaneEvent =
  | "select" // an entry was chosen in the list
  | "new" // "New entry" pressed
  | "correct" // "Correct this entry" pressed
  | "focus" // a finding source deep-linked to an entry
  | "cancel" // a correction form was cancelled
  | "back" // "← All entries" pressed
  | "saved"; // an entry was saved

/** An empty diary opens on the form, which lives in the detail pane. */
export function initialPane(entryCount: number): DiaryPane {
  return entryCount === 0 ? "detail" : "list";
}

export function nextPane(_current: DiaryPane, event: PaneEvent): DiaryPane {
  switch (event) {
    case "back":
    case "saved":
      return "list";
    case "select":
    case "new":
    case "correct":
    case "focus":
    case "cancel":
      return "detail";
  }
}

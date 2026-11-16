import { describe, it, expect } from "vitest";
import { adviceBlocks } from "@/ui/ghosts/adviceView";
import type { Finding } from "@/domain/types";

function finding(overrides?: Partial<Finding>): Finding {
  return {
    findingId: "r:1",
    ruleId: "r",
    type: "r",
    severity: "covered",
    title: "t",
    description: "d",
    sources: [{ kind: "diary", entryId: "e1" }],
    whatToDoNow: "Generic now.",
    whyCheaperNow: "Generic why.",
    ...overrides,
  };
}

describe("adviceBlocks (REQ-P6.2, P6.3)", () => {
  it("shows the author-written advice in two labelled blocks", () => {
    const blocks = adviceBlocks(
      finding({ advice: { now: "Ask the plumber.", later: "Open the floor." } }),
    );
    expect(blocks).toEqual([
      { heading: "What to do now", text: "Ask the plumber." },
      { heading: "What it takes later", text: "Open the floor." },
    ]);
  });

  it("falls back to the generic texts when there is no advice", () => {
    expect(adviceBlocks(finding())).toEqual([
      { heading: "What to do now", text: "Generic now." },
      { heading: "Why it is cheaper now", text: "Generic why." },
    ]);
  });

  it("returns advice text unchanged, with no markup interpretation", () => {
    const text = "<b>bold</b> & **md**";
    const blocks = adviceBlocks(finding({ advice: { now: text, later: text } }));
    expect(blocks.map((b) => b.text)).toEqual([text, text]);
  });

  it("does not mutate the finding", () => {
    const f = finding({ advice: { now: "a", later: "b" } });
    const snapshot = JSON.stringify(f);
    adviceBlocks(f);
    expect(JSON.stringify(f)).toBe(snapshot);
  });
});

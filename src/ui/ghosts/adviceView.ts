/**
 * Pure helper for the advice blocks of a finding (REQ-P6.2, P6.3).
 *
 * With author-written `advice`: "What to do now" and "What it takes later".
 * Without: the generic `whatToDoNow` and `whyCheaperNow` texts, as before.
 * The report reuses this function so both views say the same thing.
 * Text is returned as is; React renders it as plain text.
 */
import type { Finding } from "@/domain/types";

export interface AdviceBlock {
  heading: string;
  text: string;
}

export function adviceBlocks(finding: Finding): AdviceBlock[] {
  if (finding.advice) {
    return [
      { heading: "What to do now", text: finding.advice.now },
      { heading: "What it takes later", text: finding.advice.later },
    ];
  }
  return [
    { heading: "What to do now", text: finding.whatToDoNow },
    { heading: "Why it is cheaper now", text: finding.whyCheaperNow },
  ];
}

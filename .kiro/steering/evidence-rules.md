---
inclusion: fileMatch
fileMatchPattern: "src/engine/**"
---

# Evidence rules for the ghost engine

- A finding must reference at least one source that exists in the project (plan area, diary entry, photo, check).
- A finding about missing evidence references the check and the plan area it applies to, and the diary days in which the covering work was recorded.
- Never output a number for a building norm. Checks carry `reference: { document, edition, issuer, reviewedAt, url? }`.
- Severity: `cover-up-soon` (the covering work is scheduled or started), `covered` (already covered: fixing now costs more), `info`.
- Each finding says what to do now in one sentence and why it is cheaper now than later.
- The same input always yields the same findings in the same order.
- Advice is written by a person. A check may carry `ifMissed: { now, later }`; the engine copies it into `Finding.advice` and never generates or edits advice text. Advice never changes which findings exist, their severity, sources or order.
- Advice and findings contain no price, no cost estimate and no norm value. Demo advice contains no digit.
- Without `advice`, a finding keeps the generic `whatToDoNow` and `whyCheaperNow`.
- "Work without evidence" means no photo and no plan area, or a photo but no plan area. A plan area without a photo is not a finding.
- Agents and the MCP server only read. Every statement they make cites an id the tools return; "no evidence" is said when a tool returns nothing.

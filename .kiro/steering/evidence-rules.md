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

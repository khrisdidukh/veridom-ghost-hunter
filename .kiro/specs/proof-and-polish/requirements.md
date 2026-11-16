# Requirements — Proof and Polish

## Introduction

This is the second spec of Veridom Ghost Hunter. The first spec (`.kiro/specs/ghost-hunter`, 189 tests green) built the diary, the hash chain, the four-rule ghost engine and the demo. A Playwright audit of the live build at 1440 px and 390 px (input: `docs/brief-2-proof-and-polish.md`, dated 2026-11-16) found layout bugs, a demo whose plan and photos do not tell a believable story, generic advice in findings, and several places where the proof the app collects is not visible. It also found no way for an AI agent to read the evidence.

This spec has three parts, taken from the brief:

- **A. Bugs** (A1–A7): phone layout, plan clipping, double labels, the demo plan drawing, demo photos, generic advice, the empty diary form.
- **B. Making the proof visible** (B1–B5): ghost map, tamper test, evidence report, landing screen, visual identity.
- **C. Evidence for agents** (C1–C3): a read-only MCP server, a `ghost-hunter` custom agent, and workspace registration.

Every rule in `.kiro/steering` still holds: no runtime LLM, no backend, no new network calls (Open-Meteo stays the only one), no prices, no norm values, and no finding without a source.

Numbering continues the style of the first spec. Requirements are `REQ-P<section>.<n>` (the `P` stands for *proof and polish* and keeps these ids apart from `REQ-1.1` … `REQ-10.3` of the first spec). Sections P1–P15 follow the brief items one to one, see the traceability table below. Phases of the task plan are also called P1–P4; a phase is always written "Phase P1", a requirement section "REQ-P1.x".

### Users

Unchanged from the first spec: the **owner** (primary) and the **site manager / contractor** (secondary). Two new readers are added:

- **Third party**: a contractor, expert or lawyer who receives the evidence report (B3). They never use the app.
- **Agent**: an AI agent in Kiro (IDE or CLI) that reads the project through the MCP server (C1) and explains it to the owner.

### Design principles (additions)

- **Proof must be visible.** A chain that nobody can see failing, a finding nobody can locate, or evidence nobody can hand over is not proof.
- **Advice is written by a person.** The app never generates advice text. Checklist authors write `ifMissed` advice; the app shows it.
- **The agent reads, the owner decides.** The MCP server has no write path. The agent explains and must cite; it never edits.
- **Demo data tells one true story.** Every demo photo shows what the diary line says it shows.

---

## Glossary (additions)

| Term | Definition |
|------|------------|
| **Ghost map** | The plan sheet with one ghost marker per area that has findings. Shown on the Plan screen and at the top of the Ghosts screen. |
| **Ghost marker** | A small ghost icon with a count, placed on an area, coloured by the worst severity of the findings in that area. |
| **Tamper test** | A Settings action that rewrites one word of an old entry in an in-memory copy of the diary, verifies the copy and shows which entry fails and why. The stored project is never touched. |
| **Chain mark** | A small badge on a diary entry: *Sealed* (verifies) or *Broken* (does not). |
| **Evidence report** | A print-ready A4 document (browser print to PDF) with project facts, chain status, findings with sources and advice, the diary table with photo thumbnails and, for the demo, photo credits. |
| **ifMissed** | Optional advice on a `Check`, written by the checklist author, with two parts: `now` and `later`. |
| **Advice** | The `ifMissed` text copied into a finding. Shown as "What to do now" and "What it takes later". |
| **Fit to width** | Plan zoom level 1: the rendered sheet is exactly as wide as its container. |
| **Tab bar** | The bottom navigation under 760 px viewport width. |
| **MCP** | Model Context Protocol. JSON-RPC 2.0 between an agent host (Kiro) and a tool server. |
| **veridom-evidence** | The MCP server of this project (`mcp/server.ts`). Read-only. |
| **Ghost-hunter agent** | The Kiro custom agent in `.kiro/agents/ghost-hunter.json`. Not to be confused with `ghost-builder`, which builds the app. |
| **Short label** | Optional `Area.shortLabel`, the text drawn on the plan overlay (for example "Bathroom" instead of "Ground floor — Bathroom"). |

---

## Traceability: brief item → requirements

| Brief | Topic | Requirements |
|-------|-------|--------------|
| A1 | Phone layout | REQ-P1.1, P1.2, P1.3 |
| A2 | Plan fit to width | REQ-P2.1, P2.2, P2.3 |
| A3 | One label per area | REQ-P3.1, P3.2 |
| A4 | Demo plan drawing | REQ-P4.1, P4.2, P4.3, P4.4 |
| A5 | Demo photos and story | REQ-P5.1, P5.2, P5.3, P5.4, P5.5 |
| A6 | `ifMissed` advice | REQ-P6.1, P6.2, P6.3, P6.4, P6.5 |
| A7 | Diary opens on latest entry | REQ-P7.1, P7.2, P7.3 |
| B1 | Ghost map | REQ-P8.1, P8.2, P8.3, P8.4 |
| B2 | Tamper test | REQ-P9.1, P9.2, P9.3, P9.4 |
| B3 | Evidence report | REQ-P10.1, P10.2, P10.3, P10.4 |
| B4 | First screen | REQ-P11.1, P11.2, P11.3 |
| B5 | Look | REQ-P12.1, P12.2, P12.3, P12.4 |
| C1 | MCP server | REQ-P13.1, P13.2, P13.3, P13.4, P13.5, P13.6 |
| C2 | `ghost-hunter` agent | REQ-P14.1, P14.2 |
| C3 | MCP registration | REQ-P15.1 |

---

## Requirements

### P1. Phone layout (brief A1)

#### REQ-P1.1 — Bottom tab bar on narrow screens

**User story:** As an owner on site with a phone, I want the navigation at the bottom of the screen so that the content gets the full width.

**Acceptance criteria:**

1. WHILE the viewport is narrower than 760 px, THE SYSTEM SHALL show the navigation as a bar fixed to the bottom edge with exactly six items: Diary, Plan, Ghosts, Evidence, Checklist, Settings.
2. THE SYSTEM SHALL show each tab-bar item as an icon above a short label.
3. THE SYSTEM SHALL pad the tab bar by the bottom safe-area inset of the device, so that it does not sit under the home indicator.
4. WHILE the viewport is 760 px or wider, THE SYSTEM SHALL show the navigation as the left rail, as before.
5. THE SYSTEM SHALL render the navigation once (one `<nav>` element), restyled by viewport width, so that assistive technology does not find two navigations.
6. WHILE the tab bar is shown, THE SYSTEM SHALL add bottom padding to the content so that no content is hidden behind the bar.

#### REQ-P1.2 — One column, no horizontal page scroll

**User story:** As an owner on a phone, I want every screen in a single readable column so that I never have to scroll sideways.

**Acceptance criteria:**

1. WHILE the viewport is narrower than 760 px, THE SYSTEM SHALL lay out every screen (Diary, Plan, Ghosts, Evidence, Checklist, Settings, landing) in one column.
2. WHILE the viewport is narrower than 760 px, THE SYSTEM SHALL NOT produce horizontal scrolling of the page. Wide content (tables, the zoomed plan) SHALL scroll inside its own container.
3. WHILE the viewport is narrower than 760 px, THE SYSTEM SHALL show the Diary as list or detail, one at a time, with a back control from the detail to the list.
4. THE SYSTEM SHALL let finding titles use the full content width, so that a title does not wrap one word per line at 390 px.

#### REQ-P1.3 — Tap targets and focus

**User story:** As an owner with dirty hands on a phone, I want large tap targets so that I hit the right control.

**Acceptance criteria:**

1. THE SYSTEM SHALL give every button, tab-bar item, link-styled control, input, select and checkbox a hit area of at least 44 × 44 px.
2. THE SYSTEM SHALL keep at least 8 px between two adjacent tap targets.

---

### P2. Plan sheet fits its container (brief A2)

#### REQ-P2.1 — Fit to width by default

**User story:** As an owner, I want the whole plan visible when I open it so that I see the full drawing without cutting.

**Acceptance criteria:**

1. WHEN a plan sheet is opened, THE SYSTEM SHALL render it so that its width equals the width of its container (zoom level "Fit").
2. WHEN the container is resized (window resize, rotation, a side panel opening), THE SYSTEM SHALL recompute the fit and keep the sheet exactly as wide as the container while the zoom level is "Fit".
3. THE SYSTEM SHALL NOT clip the right edge of the sheet at zoom level "Fit".

#### REQ-P2.2 — Zoom steps on top of fit

**User story:** As an owner, I want to zoom into a part of the plan so that I can read details.

**Acceptance criteria:**

1. THE SYSTEM SHALL offer zoom steps that multiply the fit scale: Fit, 150 %, 200 %, 300 % (of fit width).
2. THE SYSTEM SHALL provide zoom-in, zoom-out and a "Fit" reset control, each disabled when it has no effect.
3. WHILE the zoom is above Fit, THE SYSTEM SHALL scroll the sheet horizontally inside the plan container. WHILE the zoom is Fit, THE SYSTEM SHALL show no horizontal scrollbar.
4. THE SYSTEM SHALL render the PDF canvas at the device pixel ratio (capped at 2) so that the drawing is sharp, while its CSS size equals the fitted size.

#### REQ-P2.3 — Overlay alignment

**User story:** As an owner, I want the area overlay to stay on the right rooms at every zoom level.

**Acceptance criteria:**

1. THE SYSTEM SHALL size the overlay (areas, labels, ghost markers) from the same fitted size as the canvas, so that an area polygon covers the same part of the drawing at every zoom and container width.
2. WHEN the zoom or container width changes, THE SYSTEM SHALL update the overlay without waiting for the PDF to render again.

---

### P3. One clean label per area (brief A3)

#### REQ-P3.1 — Single overlay label

**User story:** As an owner, I want one readable label per room so that I can tell the rooms apart.

**Acceptance criteria:**

1. THE SYSTEM SHALL draw exactly one text label per area on the plan overlay.
2. THE SYSTEM SHALL draw the label from `Area.shortLabel` when present, otherwise from `Area.label`.
3. THE SYSTEM SHALL draw the label without a heavy outline: a thin halo of at most 2 screen pixels, or none.
4. THE SYSTEM SHALL choose the font size so that the label stays between 7 and 12 screen pixels and, where this range allows it, fits inside the width of its area.
5. THE SYSTEM SHALL anchor the label at the centre of the area's bounding box.

#### REQ-P3.2 — The PDF carries the drawing, not the names

**User story:** As an owner, I want the plan PDF to show the drawing only, so that room names are not printed twice.

**Acceptance criteria:**

1. THE demo plan generator SHALL NOT draw any room name or area label as text on the sheets.
2. THE demo plan generator SHALL draw only these texts: title block, scale, dimension, north mark, legend and the demo notice.

---

### P4. A believable demo plan (brief A4)

#### REQ-P4.1 — Architectural drawing

**User story:** As a judge, I want the demo plan to look like a real floor plan so that the demo is credible.

**Acceptance criteria:**

1. THE demo plan generator (`scripts/generate-plans.mjs`) SHALL draw, on sheet A.01: thick outer walls, thinner inner walls, door openings with a door leaf and a swing arc, window marks in the outer walls, one dimension line, and a north arrow.
2. THE demo plan generator SHALL draw the flat at scale 1:50 on an A4 landscape page, so that dimension values equal the drawn length in metres at that scale.
3. THE demo plan generator SHALL draw walls, doors and windows from data (wall segments, openings), not from room rectangles.

#### REQ-P4.2 — Title block

**User story:** As a judge, I want a title block so that the sheet reads as a plan sheet.

**Acceptance criteria:**

1. THE demo plan generator SHALL draw a title block on every sheet with: sheet number, sheet title, scale "1:50", and the text "DEMO — sample plan, not a real site".
2. THE sheet number and title in the title block SHALL come from the same data as `PlanSheet.sheetNumber` and `PlanSheet.title` in the project JSON.

#### REQ-P4.3 — Electrical sheet

**User story:** As a judge, I want the electrical sheet to show the same flat with the planned sockets so that the plan deviation ghost is credible.

**Acceptance criteria:**

1. THE demo plan generator SHALL draw on sheet A.02 the same wall geometry as A.01 in grey, plus a socket symbol at every planned socket position.
2. THE planned socket of the living room SHALL sit on the north wall, which is where `plannedWork` ("Socket on north wall") says it is.
3. THE planned outlets of the bathroom SHALL sit on its east wall ("Outlets on east wall").

#### REQ-P4.4 — Containment and one source of truth

**User story:** As a maintainer, I want the drawing and the area polygons to come from one place so that they cannot drift apart.

**Acceptance criteria:**

1. THE SYSTEM SHALL define walls, openings, sockets and area polygons in `scripts/demo-layout.mjs` only. `generate-plans.mjs`, `generate-project.mjs` and `src/demo/demoData.ts` SHALL derive from it (the TypeScript copy is guarded by a drift test).
2. THE SYSTEM SHALL keep every area polygon inside the inner face of the outer walls, with no overlap between two areas of the same sheet and no overlap with a wall.
3. THE SYSTEM SHALL keep every door swing and every window inside the building outline.
4. IF a layout invariant is violated, THEN the test suite SHALL fail with the name of the offending element.

---

### P5. Demo photos and story (brief A5)

#### REQ-P5.1 — Every photo once, where its subject matches

**User story:** As a judge, I want each demo photo to appear once and to show what the diary line says, so that the demo does not contradict itself.

**Acceptance criteria:**

1. THE demo project SHALL contain exactly 17 photos, one per Creative Commons source file in `public/demo/photos-src/`, each used once.
2. THE demo project SHALL link a photo to a diary entry only if the photo's subject (underfloor heating, screed, electrical rough-in, window with membrane, vapour barrier) matches the work in that entry.
3. THE demo project SHALL NOT duplicate a source file under a second photo id.
4. THE photo-to-day assignment SHALL be exactly the table in design §7.3.

#### REQ-P5.2 — Bedroom contrast

**User story:** As a judge, I want to see how a satisfied check looks next to the ghost in the living room.

**Acceptance criteria:**

1. THE demo plan sheet A.01 SHALL contain a **Bedroom** area.
2. THE demo project SHALL contain a diary entry in the bedroom that records the vapour barrier, linked to the two vapour-barrier photos, dated before the entry that records the drywall in the bedroom.
3. THE demo project SHALL contain a vapour-barrier check for the bedroom that the ghost hunt finds satisfied (no finding).
4. THE living room SHALL have no photo linked to it and no diary text about a vapour barrier before its drywall entry, so that ghost A (no vapour barrier evidence before drywall) stays.

#### REQ-P5.3 — Days without a photo

**User story:** As a judge, I want honest gaps: work we have no photo for stays in the diary without a photo.

**Acceptance criteria:**

1. THE demo project SHALL keep demolition, tiling, kitchen units and jointing, with their plan area and without a photo.
2. THE ghost hunt SHALL NOT report "work without evidence" for a diary entry that has a plan area but no photo. (Design decision D1: the rule narrows to the case that the brief and README already describe, "no photo and no plan area" and "photo but no plan area".)
3. THE ghost hunt SHALL still report work that has no plan area.

#### REQ-P5.4 — Exactly four ghosts

**User story:** As a judge, I want the demo to show exactly the four planted ghosts and no noise.

**Acceptance criteria:**

1. WHEN the ghost hunt runs on the demo project, THE SYSTEM SHALL return exactly four findings: A (missing vapour-barrier evidence before drywall, living room, covered), B (socket moved vs plan, living-room sockets, info), C (screed with no pressure-test evidence, bathroom, covered), D (kitchen window photo date contradicts the diary, info).
2. THE four findings SHALL cite the check, area, diary entry and photo ids given in design §7.5.
3. THE demo diary SHALL have 20 entries and a valid hash chain.

#### REQ-P5.5 — Numbers and files stay consistent

**User story:** As a maintainer, I want the README, project JSON, generator scripts and tests to say the same thing.

**Acceptance criteria:**

1. THE SYSTEM SHALL update `src/demo/demoData.ts`, `scripts/generate-project.mjs`, `scripts/prepare-photos.mjs`, `public/demo/project.json`, `public/demo/photo-manifest.json`, `public/demo/CREDITS.md` and the tests in one change set.
2. THE README SHALL state 20 diary days and 17 photos, and the test count of the final run.
3. A test SHALL fail if `public/demo/project.json` differs from the builder in `demoData.ts` (the existing drift guard) or if `photo-manifest.json` differs from the photo table.
4. A test SHALL fail if `public/demo/photos/` holds a file that is not in the manifest (stale files from the 30-photo version).

---

### P6. Concrete advice per check (brief A6)

#### REQ-P6.1 — `ifMissed` on a check, advice on a finding

**User story:** As an owner, I want advice that fits the missing check, not the same sentence for every ghost.

**Acceptance criteria:**

1. THE SYSTEM SHALL allow a `Check` to carry an optional `ifMissed` with two plain-text parts, `now` and `later`.
2. WHEN the missing-evidence rule produces a finding for a check that has `ifMissed`, THE SYSTEM SHALL set `Finding.advice` to a copy of that `ifMissed`.
3. THE SYSTEM SHALL NOT change which findings are produced, their severity, their sources or their order because of `ifMissed`.
4. THE SYSTEM SHALL keep `ifMissed` and `advice` through export and import unchanged.

#### REQ-P6.2 — Display

**User story:** As an owner, I want to read what to do now and what it takes later, side by side.

**Acceptance criteria:**

1. WHEN a finding has `advice`, THE SYSTEM SHALL show it in two blocks labelled "What to do now" and "What it takes later", in the Ghosts screen and in the evidence report.
2. THE SYSTEM SHALL show the advice text as plain text (no markup interpretation).

#### REQ-P6.3 — Generic fallback

**User story:** As an owner with my own checks, I still want some advice when the author wrote none.

**Acceptance criteria:**

1. WHEN a finding has no `advice`, THE SYSTEM SHALL show the existing `whatToDoNow` and `whyCheaperNow` texts, as before.
2. THE existing generic texts SHALL stay unchanged in the engine.

#### REQ-P6.4 — Demo advice

**User story:** As a judge, I want the demo checks to carry concrete, honest advice.

**Acceptance criteria:**

1. THE demo project SHALL give every demo check an `ifMissed` with non-empty `now` and `later`.
2. THE `ifMissed` of the pipework pressure test SHALL tell the owner to ask the plumber for the signed pressure-test record, to repeat the test before tiling if there is none, and that a leak under finished tiles means opening the floor.
3. THE texts SHALL be those in design §8.3 (or reviewed replacements that satisfy REQ-P6.5).

#### REQ-P6.5 — No prices, no norm values

**User story:** As the product owner, I want the advice to stay inside the evidence rules.

**Acceptance criteria:**

1. THE demo `ifMissed` texts SHALL contain no digit and no currency word or symbol (€, EUR, Euro).
2. THE advice texts SHALL NOT state a norm value or a cost estimate.

---

### P7. Diary opens on the latest entry (brief A7)

#### REQ-P7.1 — Default view

**User story:** As an owner, I want to see my last entry when I open the diary, not an empty form.

**Acceptance criteria:**

1. WHEN the Diary screen opens and the project has entries, THE SYSTEM SHALL show the detail of the latest entry (by `createdAt`, ties by `entryId`) in the detail pane.
2. WHEN an entry is saved, THE SYSTEM SHALL select the saved entry in the detail pane.
3. WHEN a finding source deep-links to an entry, THE SYSTEM SHALL select that entry, as before.

#### REQ-P7.2 — New entry button

**User story:** As an owner, I want a clear button to start a new entry.

**Acceptance criteria:**

1. THE SYSTEM SHALL show a "New entry" button at the top of the Diary screen whenever entries exist.
2. WHEN the owner presses "New entry", THE SYSTEM SHALL open the entry form in the detail pane.
3. WHEN the owner cancels the form, THE SYSTEM SHALL return to the detail of the previously selected entry.

#### REQ-P7.3 — Empty diary

**Acceptance criteria:**

1. IF the project has no entries, THEN THE SYSTEM SHALL open the entry form directly and hide the "New entry" button.

---

### P8. Ghost map (brief B1)

#### REQ-P8.1 — Markers on areas

**User story:** As an owner, I want to see where the ghosts are on the plan.

**Acceptance criteria:**

1. THE SYSTEM SHALL show one ghost marker on every area that has at least one finding, on the Plan screen and in the map at the top of the Ghosts screen.
2. THE marker SHALL show the count of findings in the area and SHALL be coloured by the worst severity in that area (`cover-up-soon` coral, `covered` amber, `info` ghost-light blue).
3. THE marker SHALL also carry a text count and an accessible name ("2 ghosts in Bathroom, worst: covered"), so that colour is not the only signal.
4. THE system SHALL assign each finding to one area with the same priority order as the existing "affected area" (plan source, then check area, then diary entry area). A finding with no derivable area SHALL be listed under "Not tied to an area", and SHALL be counted.
5. THE marker hit area SHALL be at least 44 × 44 px at every zoom level.

#### REQ-P8.2 — Interaction

**User story:** As an owner, I want to click a ghost and read its findings.

**Acceptance criteria:**

1. WHEN the owner activates a marker on the Plan screen, THE SYSTEM SHALL select the area and list its findings in the area panel, each linking to the finding in the Ghosts screen.
2. WHEN the owner activates a marker on the Ghosts screen, THE SYSTEM SHALL filter the findings list to that area and show a "Showing: <area> ✕" chip that clears the filter.
3. WHEN the owner opens a plan source of a finding, THE SYSTEM SHALL open the Plan screen on the right sheet with that area highlighted.
4. THE marker SHALL be reachable and operable by keyboard (Tab, Enter, Space).

#### REQ-P8.3 — Summary line

**User story:** As an owner, I want one sentence that tells me how bad it is.

**Acceptance criteria:**

1. THE Ghosts screen SHALL start with a summary line: number of ghosts, how many already covered, how many about to be covered, how many to clarify. Example: "4 ghosts: 2 already covered, 0 about to be covered, 2 to clarify."
2. THE numbers SHALL add up: ghosts = covered + about to be covered + to clarify.
3. IF there are no findings, THEN THE SYSTEM SHALL say so ("No ghosts found. That is not proof there are none: only the recorded checks were compared.").

#### REQ-P8.4 — Haunting pulse and reduced motion

**Acceptance criteria:**

1. THE marker SHALL pulse slowly (period of at least 3 s, subtle scale and glow).
2. WHERE the user prefers reduced motion (`prefers-reduced-motion: reduce`), THE SYSTEM SHALL NOT animate markers.

---

### P9. Tamper test (brief B2)

#### REQ-P9.1 — Rewrite history in a copy

**User story:** As an owner, I want to see the hash chain catch a rewrite, so that I believe it.

**Acceptance criteria:**

1. THE Settings screen SHALL offer "Try to rewrite history".
2. WHEN the owner starts it, THE SYSTEM SHALL copy the diary, change exactly one word in `workPerformed` of one old entry in the copy, and run `verifyChain` on the copy.
3. THE SYSTEM SHALL pick the entry deterministically: the oldest entry that has a later entry and a word of at least five letters.
4. THE SYSTEM SHALL NOT write to storage, state of the project, or the export, at any step. The stored project SHALL be bit-identical before and after.

#### REQ-P9.2 — Explanation and undo

**Acceptance criteria:**

1. THE SYSTEM SHALL show which word was changed (before → after), in which entry (date, id), and the result of `verifyChain`.
2. FOR each entry that fails, THE SYSTEM SHALL show the stored hash and the recomputed hash, both shortened, and the reason in one sentence.
3. THE SYSTEM SHALL explain in plain language why the change cannot be hidden: the entry would have to be rehashed, which breaks the link to every later entry, and any hash printed in a report or kept in an earlier export would no longer match.
4. WHEN the owner presses "Undo", THE SYSTEM SHALL discard the copy and the result and show the normal Settings screen.
5. IF the project has no suitable entry, THEN THE SYSTEM SHALL disable the action and say why.

#### REQ-P9.3 — Chain mark per entry

**Acceptance criteria:**

1. THE Diary list SHALL show a chain mark on every entry: "Sealed" when the entry verifies and its link is intact, "Broken" otherwise. The mark SHALL have a text label, not only a colour.
2. THE marks SHALL come from the verification result already held by the app (on load, and "Verify now").

#### REQ-P9.4 — Hashes in the entry detail

**Acceptance criteria:**

1. THE entry detail SHALL show the entry hash and the previous hash, shortened (first 8 and last 6 characters), with the full value in the element's title.
2. EACH hash SHALL have a copy button that copies the full hash.
3. IF the clipboard is not available, THEN THE SYSTEM SHALL show the full hash as selectable text and say that copying is not available.

---

### P10. Evidence report (brief B3)

#### REQ-P10.1 — Content

**User story:** As an owner, I want a document I can hand to a contractor, an expert or a lawyer.

**Acceptance criteria:**

1. THE report SHALL start with: project name, date range of the diary, number of entries (and corrections), number of photos, chain status, and the full hash of the last entry.
2. THE report SHALL then list every finding with severity, title, description, its sources (labelled, with ids) and its advice.
3. THE report SHALL then show the diary as a table with one row per entry: date, author, personnel, work, deliveries, problems, plan areas, photo thumbnails with file name and capture date, weather line, chain mark and short hash.
4. THE report SHALL run `verifyChain` when it is generated and show that result, not a cached one.
5. WHERE a check carries a norm reference, THE report SHALL name document, edition, issuer and review date, and SHALL NOT state any value.
6. THE report SHALL state that it lists what is recorded in the diary and is not an expert opinion.

#### REQ-P10.2 — Print layout

**Acceptance criteria:**

1. THE report SHALL print on A4 with a light paper style (dark ink on white), independent of the app's dark theme.
2. THE report SHALL not split a diary row or a finding across pages.
3. THE report SHALL hide the app shell (navigation, buttons) when printing.

#### REQ-P10.3 — Entry points

**Acceptance criteria:**

1. THE Ghosts screen and the Settings screen SHALL each have an "Evidence report (PDF)" button.
2. WHEN the owner presses the button, THE SYSTEM SHALL build the report, wait until the photo thumbnails have loaded, and open the browser print dialog. The owner saves as PDF there.
3. IF a photo blob is missing, THEN THE report SHALL show the file name with "photo file not available" in place of the thumbnail and SHALL still be produced.

#### REQ-P10.4 — Demo credits

**Acceptance criteria:**

1. WHEN the project is the demo, THE report SHALL end with a credits note: the demo photos are sample data from Wikimedia Commons under Creative Commons licences, with author and licence per source file.
2. THE credits data SHALL cover every photo of the demo (a test checks this).

---

### P11. First screen (brief B4)

#### REQ-P11.1 — Landing content

**User story:** As a judge or a new owner, I want to understand the product in ten seconds.

**Acceptance criteria:**

1. WHEN no project is loaded, THE SYSTEM SHALL show a landing screen with the promise "Find the defects in a house before they are buried in it".
2. THE landing SHALL show three steps: "Write the day down", "The diary is sealed", "The ghost hunt compares plan, diary, photos and checklist".
3. THE landing SHALL show a line that this is a module of Veridom, with a link to https://veridom.space (opens in a new tab, `rel="noopener"`).
4. THE landing SHALL show the ghost mark logo.

#### REQ-P11.2 — Actions

**Acceptance criteria:**

1. THE landing SHALL offer "Load demo project" as the primary action and "Start an empty project" as the secondary action.
2. WHEN the owner starts an empty project, THE SYSTEM SHALL ask for a project name and the site (label, latitude, longitude, prefilled with a default), create a project with no entries, no photos, no plan sheets and no checks, save it, and open the Diary.
3. THE empty project SHALL verify (empty chain) and SHALL produce no findings.
4. THE system SHALL validate the latitude (−90…90) and longitude (−180…180) and show an inline message otherwise.

#### REQ-P11.3 — Demo lands on Ghosts

**Acceptance criteria:**

1. WHEN the demo project has loaded, from the landing or from Settings, THE SYSTEM SHALL open the Ghosts screen.

---

### P12. Look (brief B5)

#### REQ-P12.1 — Blueprint-at-night theme

**User story:** As a judge, I want the app to feel like one designed product with a Kiroween mood, calm and not cartoonish.

**Acceptance criteria:**

1. THE SYSTEM SHALL define the theme as CSS custom properties in `src/ui/styles.css`: deep ink background, surfaces, a thin drafting grid, pale ghost-light accent, amber for *covered*, coral for *cover-up-soon*, spacing scale, radius, type scale.
2. THE SYSTEM SHALL show the thin drafting grid behind the plan sheet.
3. THE SYSTEM SHALL use a system serif stack for headings and the system sans stack for text.
4. THE SYSTEM SHALL use the spacing scale for all gaps and paddings in new and changed CSS.

#### REQ-P12.2 — Logo

**Acceptance criteria:**

1. THE SYSTEM SHALL show a small ghost mark, as inline SVG, in the navigation header, the mobile header, the landing, and as the ghost marker glyph.
2. THE logo SHALL have an accessible name where it stands alone and `aria-hidden` where it sits next to the product name.

#### REQ-P12.3 — Focus and contrast

**Acceptance criteria:**

1. THE SYSTEM SHALL show a visible focus ring on every focusable control (`:focus-visible`), at least 2 px wide, with contrast of at least 3:1 against its surroundings.
2. THE SYSTEM SHALL keep body text at a contrast ratio of at least 4.5:1 and large text and UI component borders at 3:1 against their backgrounds, for every text/background token pair listed in design §13.3.
3. A test SHALL compute these ratios from the tokens in `styles.css` and fail below the thresholds.

#### REQ-P12.4 — No downloads

**Acceptance criteria:**

1. THE SYSTEM SHALL NOT load web fonts, icon fonts or any other font file. Fonts come from the system stack.
2. THE SYSTEM SHALL NOT add a network request to an origin other than the app's own and Open-Meteo.

---

### P13. `veridom-evidence` MCP server (brief C1)

#### REQ-P13.1 — Transport and protocol

**User story:** As an agent, I want to read the project's evidence through standard tools.

**Acceptance criteria:**

1. THE server (`mcp/server.ts`) SHALL speak MCP over stdio: JSON-RPC 2.0 messages, UTF-8, one message per line (newline-delimited), on stdin and stdout. Diagnostics SHALL go to stderr only.
2. THE server SHALL have no dependency on an MCP SDK. It SHALL use only Node built-ins and the existing pure modules of the project.
3. THE server SHALL run with `npx vite-node mcp/server.ts <project.json>`.
4. THE server SHALL accept the project as an export file (`serializeForExport`) or as a bare project JSON such as `public/demo/project.json`.
5. IF the project file is missing, unreadable or not a project, THEN THE server SHALL print a one-line reason to stderr and exit with code 1 before reading stdin.

#### REQ-P13.2 — Lifecycle methods

**Acceptance criteria:**

1. WHEN the server receives `initialize`, THE SYSTEM SHALL answer with the negotiated protocol version, `capabilities: { tools: { listChanged: false } }`, `serverInfo` (name `veridom-evidence`, version) and short instructions.
2. THE server SHALL support protocol versions `2025-06-18`, `2025-03-26` and `2024-11-05`. IF the client asks for another version, THEN THE server SHALL answer with `2025-06-18`.
3. WHEN the server receives the notification `notifications/initialized` or any other notification, THE SYSTEM SHALL send no response.
4. WHEN the server receives `ping`, THE SYSTEM SHALL answer with an empty result.
5. WHEN the server receives `tools/list`, THE SYSTEM SHALL answer with the six tools of REQ-P13.3, each with name, description, JSON Schema `inputSchema` and `annotations.readOnlyHint = true`.
6. WHEN stdin closes, THE server SHALL exit with code 0.

#### REQ-P13.3 — Tools

**Acceptance criteria:**

1. THE server SHALL offer exactly these tools, with the schemas of design §14.5:
   - `project_summary`: counts, date range, chain status;
   - `verify_chain`: the result of `verifyChain`;
   - `run_ghost_hunt`: the findings with their sources and advice;
   - `get_diary_entry`: one entry (or the entries of one date) by id or date;
   - `list_checks`: the checklist with norm references (document, edition, issuer, reviewedAt, url; never values) and `ifMissed`;
   - `get_weather_history`: the Open-Meteo archive for a date and coordinates.
2. WHEN `tools/call` succeeds, THE SYSTEM SHALL return `content` with one text item (the JSON payload, pretty-printed), `structuredContent` with the same payload, and `isError: false`.
3. THE tools SHALL be built on the existing pure modules (`verifyChain`, `runGhostHunt`, `describeSource`, `parseImport`, the weather adapter) and SHALL NOT re-implement their logic.
4. EVERY source in the output of `run_ghost_hunt` SHALL carry its id (`entryId`, `photoId`, `checkId`, `sheetId`, `areaId`) and a label.
5. WHEN a requested entry or check does not exist, THE SYSTEM SHALL return an `isError: true` result whose text says that nothing was found ("no evidence"), and SHALL NOT return an empty success.

#### REQ-P13.4 — Read-only and offline

**Acceptance criteria:**

1. THE server SHALL NOT write any file and SHALL NOT change the project it holds. No tool takes a write capability.
2. ONLY `get_weather_history` SHALL use the network, and only Open-Meteo.
3. THE server SHALL re-read the project file when its modification time changes, so that a newly exported file is picked up without restart.

#### REQ-P13.5 — Errors

**Acceptance criteria:**

1. IF a line is not valid JSON, THEN THE server SHALL answer with error `-32700` and `id: null`.
2. IF a message is JSON but not a valid JSON-RPC request (batch arrays included), THEN THE server SHALL answer with `-32600` and `id: null`.
3. IF the method is unknown, THEN THE server SHALL answer with `-32601`.
4. IF `params` are invalid for a method (missing `protocolVersion`, missing tool name, unknown tool), THEN THE server SHALL answer with `-32602`.
5. IF tool arguments are invalid (wrong type, unknown property, bad date format), THEN THE server SHALL answer with a normal result with `isError: true` and a message that names the problem.
6. IF a tool throws unexpectedly, THEN THE server SHALL answer with `isError: true` and log the error to stderr. The server SHALL keep running.
7. THE server SHALL echo the request `id` (string or number) unchanged in the response.

#### REQ-P13.6 — Tests

**Acceptance criteria:**

1. THE protocol handler SHALL be a pure function over a message, a project provider and injected dependencies (hash function, weather fetcher), so that it is tested without stdio and without the network.
2. THE test suite SHALL cover initialize, version negotiation, ping, notifications, tools/list, every tool, every error code of REQ-P13.5, newline framing and arbitrary-input robustness (design §16, properties P20–P24).

---

### P14. `ghost-hunter` custom agent (brief C2)

#### REQ-P14.1 — Tool restriction

**User story:** As an owner, I want an agent that explains my evidence and cannot change anything.

**Acceptance criteria:**

1. THE file `.kiro/agents/ghost-hunter.json` SHALL list as `tools` only `fs_read` and `@veridom-evidence`.
2. THE agent SHALL NOT have `fs_write`, `shell`, `execute_bash`, `web_fetch`, `use_aws`, `subagent` or any other tool, and no hooks that write.
3. THE `allowedTools` SHALL contain `fs_read` and the five offline tools of the server, each as `@veridom-evidence/<tool>`. `get_weather_history` SHALL require approval, because it uses the network.
4. THE agent SHALL declare the `veridom-evidence` server in `mcpServers`, identical to the workspace registration of REQ-P15.1.

#### REQ-P14.2 — Prompt

**Acceptance criteria:**

1. THE prompt SHALL tell the agent to explain findings to the owner in plain language, with German construction terms explained in English.
2. THE prompt SHALL require the agent to cite, for every statement about the project, the ids the tools return (finding id, entry id, photo id, check id, area id).
3. THE prompt SHALL require the agent to say "no evidence" when a tool returns nothing, instead of guessing.
4. THE prompt SHALL forbid stating a norm value, a price or a cost estimate, and SHALL tell the agent that the owner decides.
5. THE prompt SHALL tell the agent to call `verify_chain` before relying on the diary and to report a failing chain first.

---

### P15. Registration (brief C3)

#### REQ-P15.1 — Workspace `mcp.json`

**Acceptance criteria:**

1. THE file `.kiro/settings/mcp.json` SHALL register `veridom-evidence` with `command: "npx"`, `args: ["vite-node", "mcp/server.ts", "public/demo/project.json"]`, so that Kiro (IDE and CLI) can use it in this workspace.
2. THE README SHALL explain how to point the server at an exported project file.
3. A test SHALL check that the registration is valid JSON, names an existing server file and project file, and equals the entry in the agent config.

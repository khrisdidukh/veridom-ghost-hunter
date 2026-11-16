# Design — Proof and Polish

Continues `.kiro/specs/ghost-hunter/design.md` (sections 1–9, properties P1–P7). Property ids here continue at P8. Requirement ids are `REQ-P<section>.<n>`.

## 1. Overview and decisions

New or changed modules (all pure logic is DOM-free and unit-tested in the node environment, as before):

| Area | Files |
|------|-------|
| Layout, theme | `index.html`, `src/ui/styles.css`, `src/ui/layout/{navItems.ts,icons.tsx,GhostMark.tsx}`, `src/ui/App.tsx` |
| Plan | `src/ui/plan/{fit.ts,useElementWidth.ts,PlanStage.tsx,planGeometry.ts,PdfPage.tsx,PlanScreen.tsx}` |
| Demo | `scripts/{demo-layout.mjs,plan-draw.mjs,generate-plans.mjs,generate-project.mjs,prepare-photos.mjs}` + `.d.mts` typings, `src/demo/{demoData.ts,credits.ts}` |
| Advice | `src/domain/types.ts`, `src/engine/rules/missing-evidence-before-coverup.ts`, `src/ui/ghosts/adviceView.ts` |
| Ghost map | `src/ui/ghosts/{ghostMap.ts,GhostMarker.tsx,GhostMap.tsx}`, `src/ui/router.tsx` |
| Tamper, marks | `src/diary/{tamper.ts,chainMarks.ts,shortHash.ts}`, `src/adapters/clipboard.ts`, Settings and Diary UI |
| Report | `src/report/buildReport.ts`, `src/ui/report/ReportView.tsx`, print CSS |
| Landing, diary | `src/domain/emptyProject.ts`, `src/ui/LandingScreen.tsx`, `src/ui/diary/{latestEntry.ts,DiaryScreen.tsx}` |
| MCP, agent | `mcp/{server,protocol,tools,schema,framing,projectProvider,version}.ts`, `.kiro/settings/mcp.json`, `.kiro/agents/ghost-hunter.json` |

Decisions:

- **D1. Narrow `work-without-evidence`.** An entry with a plan area and no photo is no longer a finding. Reason: the brief keeps four photo-less days (demolition, tiling, kitchen units, jointing) and requires exactly four ghosts; the README already defines the rule as "no photo and no plan area". Still reported: no photo and no area, and photo but no area. Tests T3.7 of the first spec are updated first. Alternative rejected: leaving the rule and accepting four extra `info` findings, which breaks REQ-P5.4.
- **D2. Empty project location.** `ProjectMeta.location` stays required (weather and the GPS rule use it). The "Start an empty project" form asks for it, prefilled with Vienna. No Settings editor (YAGNI; noted as a limitation).
- **D3. Advice is an additive field.** `Finding.advice` is new and optional. `whatToDoNow` and `whyCheaperNow` stay filled with the generic texts, so old consumers, exports and tests keep working.
- **D4. MCP imports `describeSource` from `src/ui/ghosts/findingView.ts`.** That file is pure and DOM-free. Moving it is churn without benefit.
- **D5. `.kiro/settings/mcp.json` uses only fields documented for the CLI** (`command`, `args`, `env`, `timeout`, `disabled`). No `autoApprove`; the agent's `allowedTools` handles approval.
- **Known limitation (not changed).** The missing-evidence rule counts any photo linked to the check's area and dated on or before the covering day as evidence. The demo is arranged around that (bathroom and living room have no photo before their covering work). A rule that matches photo subject to check is a follow-up.

## 2. Domain changes (`src/domain/types.ts`)

```ts
interface Advice { now: string; later: string }
interface Check   { /* existing */ ifMissed?: Advice }
interface Finding { /* existing */ advice?: Advice }
interface Area    { /* existing */ shortLabel?: string }
```

No change to `DiaryEntry`, so no hash changes except through new demo content. `serialize.ts` already writes the project verbatim; a test proves the new fields round-trip (REQ-P6.1 AC4).

## 3. Responsive layout (REQ-P1, P12)

- `index.html`: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
- Breakpoint 760 px, written as `@media (max-width: 759.98px)`. Wider is desktop.
- **One `<nav class="nav">`.** Desktop: vertical rail, 220 px, brand on top. Mobile: `position: fixed; inset: auto 0 0 0; display: grid; grid-template-columns: repeat(6, 1fr); height: calc(56px + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom)`. The brand block is hidden on mobile and replaced by a slim `.app-header` (logo, name, "Demo — sample data" badge) that is hidden on desktop.
- `.app-shell`: desktop `grid-template-columns: 220px 1fr; height: 100vh` (with `100dvh` override); mobile `grid-template-columns: minmax(0, 1fr)`. `.main-content { min-width: 0; padding-bottom: calc(72px + env(safe-area-inset-bottom)) }` on mobile.
- `src/ui/layout/navItems.ts` exports `NAV_ITEMS: { screen, label, shortLabel, icon }[]`, six items, `shortLabel` ≤ 8 characters: Diary, Plan, Ghosts, Evidence, Checks, Settings. `icons.tsx` has six hand-written 24×24 stroke icons (no library): book, floor-plan grid, ghost, camera, check-square, sliders. `aria-hidden`, `currentColor`, stroke 1.75.
- Multi-column containers each get a mobile override to one column: `.diary-layout`, `.plan-layout`, `.photo-gallery` (auto-fill minmax(140px, 1fr)), evidence grid, checklist rows, settings sections, report preview. Tables sit in `.table-scroll { overflow-x: auto }`. `img, canvas, svg { max-width: 100% }`. Long strings (`hash`, file names) use `overflow-wrap: anywhere`.
- Diary on mobile: `mobilePane: "list" | "detail"` state. Selecting an entry or pressing "New entry" sets `detail` and shows a "← All entries" button. Desktop ignores it.
- Tap targets: `.btn, .nav-item, .tab, input, select, textarea, .chip, .icon-button { min-height: 44px; min-width: 44px }`; checkbox and radio get a 44 px label wrapper. Adjacent controls: `gap: var(--sp-2)` (8 px).
- Tests (no browser): `tests/ui/layoutCss.test.ts` reads `styles.css` and asserts the media query, `env(safe-area-inset-bottom)`, the 44 px rule, the one-column override for each listed class, and that `220px` appears only outside the mobile block. `tests/ui/navItems.test.ts` checks six unique items and label lengths. Real-browser check is manual (§17).

## 4. Plan fit to width (REQ-P2)

`src/ui/plan/fit.ts` (pure):

```ts
const ZOOM_STEPS = [1, 1.5, 2, 3] as const;            // multiples of fit
fitScale(containerWidth, pageWidth): number            // floor(containerWidth)/pageWidth, clamp [0.1, 4]; 0 width -> last good value (caller) or 1
displayWidth(pageWidth, fit, zoom): number             // floor(pageWidth*fit*zoom); at zoom 1 equals floor(containerWidth)
needsHScroll(containerWidth, display): boolean         // display > floor(containerWidth)
stepZoom(zoom, dir: 1 | -1): number                    // next/previous of ZOOM_STEPS, saturating
renderScale(displayWidth, pageWidth, dpr): number      // ceil(displayWidth/pageWidth * min(dpr, 2) * 4) / 4  (quantised to 0.25)
```

- `useElementWidth(ref)` wraps `ResizeObserver` and returns the content-box width, coalesced with `requestAnimationFrame`.
- `PlanStage` (extracted from `PlanScreen`, also used by the Ghosts screen map) props: `sheet`, `pdfUrl`, `selectedAreaId`, `onSelectArea`, `ghosts: AreaGhosts[]`, `onMarker`, `compact?`. It owns zoom state and renders:
  `div.plan-viewport (overflow-x:auto; min-width:0; grid background)` → `div.plan-stage (position:relative; width:displayWidth; height:displayWidth*pageH/pageW)` → `canvas` (CSS width 100%) + `svg.plan-overlay` (viewBox in page units, width 100%) + `div.plan-markers` (HTML buttons positioned in %).
- `PdfPage` change: props become `renderScale` (canvas pixel density) and no longer set the CSS size. The canvas is `width: 100%`. It re-renders only when `renderScale` or `url` changes. The overlay never waits for the canvas (REQ-P2.3 AC2).
- Zoom controls: `−`, label ("Fit" or "150 %"), `+`, and "Fit". Disabled at the ends.
- Container width on the Plan screen changes when the area panel opens; the quantised render scale keeps re-renders rare.

## 5. Plan labels (REQ-P3)

`planGeometry.ts` gains:

```ts
bboxOf(polygon): { minX, minY, maxX, maxY }
labelAnchor(polygon): Point                    // centre of bbox
areaLabelText(area): string                    // shortLabel ?? label
labelFontSize(bboxWidth, text, scale): number  // returns page units
```

`labelFontSize`: `px = clamp(0.9 * bboxWidth * scale / (0.56 * text.length), 7, 12)`; return `px / scale`. The overlay draws `<text class="plan-area-label" text-anchor="middle" dominant-baseline="middle" font-size=…>` once per area. CSS: `fill: var(--paper-ink); paint-order: stroke; stroke: rgba(255,255,255,.7); stroke-width: calc(1.5px / var(--plan-scale))` (a thin halo; `--plan-scale` is set on the stage), `font-weight: 600`, `pointer-events: none`. Area polygons use a low-alpha fill and a 1 px non-scaling stroke (`vector-effect: non-scaling-stroke`). The selected area gets a 2 px ghost-light stroke and a stronger fill.

`Area.shortLabel` in the demo: Living room, Bedroom, Bathroom, Kitchen, Hallway; sheet A.02: "Sockets" and "Outlets".

## 6. Demo plan drawing (REQ-P4)

Single source: `scripts/demo-layout.mjs` (plain data + small pure helpers, typed by `scripts/demo-layout.d.mts`). Page 842 × 595 pt (A4 landscape), top-left origin as before. `PT_PER_M = 56.693` (1:50, 1 pt = 0.3528 mm). Frame: rectangle inset 20 pt.

**Building outline** (wall centre lines): x 60…780, y 70…438 (720 × 368 pt = 12.70 × 6.49 m). Outer wall 10 pt thick, inner wall 5 pt. North is up; the "north wall" is y = 70.

**Inner walls (centre lines):** `x=340, y 70→438` (living | rest), `x=530, y 70→280` (bedroom | bathroom), `x=650, y 70→280` (bathroom | kitchen), `y=280, x 340→780` (hallway north wall).

**Areas** (`rectDef = [x, y, w, h]`, inset so they touch no wall):

| Sheet | areaId | rectDef | shortLabel |
|-------|--------|---------|------------|
| A.01 | area-living | [66, 76, 268, 356] | Living room |
| A.01 | area-bedroom | [346, 76, 178, 198] | Bedroom |
| A.01 | area-bathroom | [536, 76, 108, 198] | Bathroom |
| A.01 | area-kitchen | [656, 76, 118, 198] | Kitchen |
| A.01 | area-hallway | [346, 286, 428, 146] | Hallway |
| A.02 | area-living-sockets | [66, 76, 268, 356] | Sockets |
| A.02 | area-bathroom-outlets | [536, 76, 108, 198] | Outlets |

Labels (long form) keep the existing pattern, e.g. "Ground floor — Bedroom". `fillColour` for the bedroom: `#8b5cf640`; hallway moves to `#a855f740` as before.

**Openings** (`{ id, wall: "h"|"v", at, from, to, hinge, swing }`, width 40 pt, `at` is the wall centre line):

| id | wall | at | from→to | swing into |
|----|------|----|---------|------------|
| d-entrance | h | 438 | 580→620 | hallway (up) |
| d-living | v | 340 | 340→380 (y) | living (left) |
| d-bedroom | h | 280 | 360→400 | bedroom (up) |
| d-bathroom | h | 280 | 560→600 | bathroom (up) |
| d-kitchen | h | 280 | 700→740 | kitchen (up) |

Windows (`{ id, wall, at, from, to }`): living north 120→220 (y=70), living west 180→260 (x=60), living south 120→220 (y=438), bedroom north 380→480, bathroom north 565→615, kitchen north 690→750, kitchen east 130→190 (x=780).

**Drawing order and style** (`scripts/plan-draw.mjs`, `buildSheetPdf(sheet) → { bytes, texts }`, using `pdf-lib`): paper white; outer and inner walls as filled rectangles in ink `#1b2433`; for each opening a paper-coloured rectangle erases the wall, then a door leaf line and a quarter-circle arc (`drawSvgPath`) or, for windows, three thin parallel lines. Dimension line at y = 462 from x = 60 to 780 with 45° end ticks and the text `12.70 m` centred (computed from geometry, two decimals). North arrow: circle r = 14 at (795, 45), arrow triangle pointing up, "N" above. Every text goes through one `drawText` wrapper that appends to `texts`. **No room name is ever drawn** (REQ-P3.2).

**Title block:** strip x 20…822, y 500…575, four cells: (1) "DEMO — sample plan, not a real site" + project name; (2) sheet title (large); (3) sheet number (large); (4) "Scale 1:50", "Date 2025-08-25". Sheet number and title come from `SHEETS`.

**A.02:** same walls and openings in grey `#8a94a3` (no door arcs, no window marks), socket symbols (circle r = 3.5 plus a 6 pt stem into the room) and a legend bottom-left ("Socket / Steckdose"). Sockets: `s-living-north` at (150, 76) on `area-living-sockets` (north edge), `s-bath-east-1` (644, 130), `s-bath-east-2` (644, 190) on `area-bathroom-outlets` (east edge).

**Validators** (pure, exported from `demo-layout.mjs`): `validateOpenings(walls, openings)`, `areasInsideOutline`, `areasDisjoint`, `areasClearOfWalls`, `socketsOnWall`. Each returns `{ ok, offenders: string[] }`; the test prints offenders (REQ-P4.4 AC4).

## 7. Demo data remap (REQ-P5)

### 7.1 Areas

As in §6. `src/demo/demoData.ts` mirrors `demo-layout.mjs` by hand (as today) with the drift test.

### 7.2 Checks (8)

Existing seven keep ids; `check-vapour-barrier-bedroom` is new (area-bedroom, covering "Drywall (Gipskarton)", description "Vapour barrier inspection", reference DIN 4108-3). Each gets `ifMissed` (§8.3). Matching keywords of the existing rule: covering keyword = first significant word of `coveringWork`, evidence keyword = first significant word of `description`.

### 7.3 Photos and diary days

Source files and ids (ordered by capture date, then table order). Capture time `T10:30:00.000Z`, GPS at the site, `capturedAtSource: "exif"`. New file names are `pNN-<subject>.jpg`; `photo-manifest.json` maps them to the `photos-src` files.

| Photo id | File name | Source file (CC) | Captured | Linked entry | Photo areaIds |
|----------|-----------|------------------|----------|--------------|---------------|
| demo-photo-01 | p01-electrical-rough-in.jpg | Electrical-wiring-rough-in | 2025-09-10 | demo-entry-04 | area-living-sockets |
| demo-photo-02…05 | p02…p05-underfloor-kitchen-1…4.jpg | underfloor_heating-system-01…04ASD | 2025-09-19 | demo-entry-08 | area-kitchen |
| demo-photo-06 | p06-window-membrane.jpg | Mansard-window-installation-vapor-barrier… | **2025-09-21** | demo-entry-11 (dated 09-24) | area-kitchen |
| demo-photo-07…10 | p07…p10-underfloor-hallway-1…4.jpg | underfloor_heating-system-05…08ASD | 2025-09-22 | demo-entry-09 | area-hallway |
| demo-photo-11 | p11-vapour-barrier.jpg | Dampfbremse | 2025-09-25 | demo-entry-12 | area-bedroom |
| demo-photo-12 | p12-vapour-barrier-taped.jpg | Dampfbremse_mit_Klebestreifen_Modellaufbau | 2025-09-25 | demo-entry-12 | area-bedroom |
| demo-photo-13, 14 | p13, p14-screed-kitchen-1, 2.jpg | liquid_screed-01, 02ASD | 2025-10-03 | demo-entry-15 | area-kitchen |
| demo-photo-15 | p15-screed-hallway-1.jpg | liquid_screed-03ASD | 2025-10-03 | demo-entry-15 | area-hallway |
| demo-photo-16 | p16-screed-hallway-2.jpg | Estrichverlegung_2 | 2025-10-03 | demo-entry-15 | area-hallway |
| demo-photo-17 | p17-screed-bathroom.jpg | Einbau_Anhydritestrich | 2025-10-06 | demo-entry-16 | area-bathroom |

The eight underfloor-heating images are interchangeable; a human may swap them after looking. All 17 source files are used once. Photos 06 is the ghost D photo: a roof window with membrane fits "window installed".

The 20 entries (`entryId = demo-entry-NN`, `createdAt = <date>T17:00:00.000Z`, author contractor unless noted, weather kept from the old entry of the same date; new dates 09-23 and 09-25 get sample values):

| NN | Date | Areas | Work performed (short) | Photos |
|----|------|-------|------------------------|--------|
| 00 | 09-01 | living | Demolition of old partition walls, debris removed (owner) | none |
| 01 | 09-03 | bathroom, kitchen | Stripped bathroom tiles, removed old kitchen units | none |
| 02 | 09-05 | hallway | no work; delivery of heating pipes and manifold | none |
| 03 | 09-08 | bathroom | Water supply and waste pipework laid in the floor | none |
| 04 | 09-10 | living-sockets | Electrical rough-in, conduit and back-boxes | 01 |
| 05 | 09-12 | bathroom | Underfloor heating loops laid and loop test completed | none |
| 06 | 09-15 | living-sockets | Steckdose (socket) moved from the north wall to the east wall per owner request | none |
| 07 | 09-17 | bathroom-outlets | Outlets installed on the east wall as drawn | none |
| 08 | 09-19 | kitchen | Underfloor heating pipes laid in the kitchen | 02–05 |
| 09 | 09-22 | hallway | Underfloor heating pipes laid in the hallway | 07–10 |
| 10 | 09-23 | living | Insulation batts fitted between the studs, inspected before boarding | none |
| 11 | 09-24 | kitchen | Kitchen window installed and fixed in the opening | 06 |
| 12 | 09-25 | bedroom | Vapour barrier (Dampfbremse) laid and taped at the joints, photographed before boarding | 11, 12 |
| 13 | 09-26 | living, bedroom | Drywall (Gipskarton) boarded in the living room and the bedroom | none |
| 14 | 10-01 | bathroom | Screed (Estrich) poured over the heating pipes | none |
| 15 | 10-03 | kitchen, hallway | Screed laid in the kitchen and the hallway | 13–16 |
| 16 | 10-06 | bathroom | Checked the bathroom floor while it cured, room kept ventilated | 17 |
| 17 | 10-09 | living | Drywall jointing and filling | none |
| 18 | 10-13 | kitchen | Kitchen base units fitted and levelled | none |
| 19 | 10-20 | bathroom | Wall tiling started | none |

### 7.4 Keyword hygiene (enforced by `tests/demo/demoStory.test.ts`)

The rule engine matches text. To keep exactly four ghosts:
- No living-room entry before NN 13 mentions "vapour", and no photo has `area-living` (ghost A).
- No bathroom entry up to NN 14 mentions "pressure", and no photo has `area-bathroom` on or before 10-01 (ghost C). The only bathroom photo is dated 10-06.
- No kitchen entry mentions "plaster", and no living entry mentions "window" (the owner-defined sealing-tape checks then find no covering work).
- No sockets entry mentions "drywall". No entry other than NN 06 contains a deviation marker ("moved", "changed", "instead of", "statt", …).
- Every photo date is within one day of its entry date, except photo 06 (three days). Every entry with a photo has an area.

### 7.5 Expected findings

| Ghost | findingId | Severity | Sources |
|-------|-----------|----------|---------|
| A | `missing-evidence-before-coverup:check-vapour-barrier:area-living` | covered | check-vapour-barrier, plan sheet-ground/area-living, demo-entry-13 |
| B | `plan-deviation:area-living-sockets:demo-entry-06` | info | plan sheet-electrical/area-living-sockets, demo-entry-06 |
| C | `missing-evidence-before-coverup:check-pipework-pressure:area-bathroom` | covered | check-pipework-pressure, plan sheet-ground/area-bathroom, demo-entry-14 |
| D | `source-contradiction:date:demo-entry-11:demo-photo-06` | info | demo-entry-11, demo-photo-06 |

Summary line: "4 ghosts: 2 already covered, 0 about to be covered, 2 to clarify."

### 7.6 Scripts and files

`generate-project.mjs` writes `project.json` and `photo-manifest.json` from the table; `prepare-photos.mjs` writes `public/demo/photos/pNN-*.jpg` with EXIF dates. The agent cannot delete files: a human removes the 30 old files from `public/demo/photos/` (`git rm`). `src/demo/credits.ts` lists author and licence for the 17 source files (from `CREDITS.md`).

## 8. `ifMissed` advice (REQ-P6)

### 8.1 Model

`Check.ifMissed?: { now: string; later: string }`. In the missing-evidence rule, after the finding object is built: `if (check.ifMissed) finding.advice = { now, later }` (copy). Nothing else changes (D3).

### 8.2 Display

`src/ui/ghosts/adviceView.ts`: `adviceBlocks(finding): { heading: string; text: string }[]`. With advice: `[{"What to do now", advice.now}, {"What it takes later", advice.later}]`. Without: `[{"What to do now", whatToDoNow}, {"Why it is cheaper now", whyCheaperNow}]` (current labels). The report uses the same function.

### 8.3 Demo texts (no digits, no prices, no values)

| Check | now | later |
|-------|-----|-------|
| pipework-pressure | Ask the plumber for the signed pressure-test record. If there is none, repeat the test before the tiles go on. | A leak under finished tiles means opening the floor. |
| vapour-barrier (living) | Ask the drywall crew whether a vapour barrier (Dampfbremse) sits behind the boards and ask for delivery notes or photos. If you can, open one small inspection hole in a corner and photograph it. | Moisture that condenses inside a closed wall shows up as damp and mould after a winter, and the fix means taking the boards off again. |
| insulation | Ask for the delivery note of the insulation and photograph any section that is still open. | Gaps and squashed insulation are found later only with a thermal camera or by opening the wall. |
| sealing-tape-living | Photograph the sealing tape around the window frame on all sides before anything covers it. | Missing tape shows up as draughts and damp reveals and can only be added after removing the finish at the frame. |
| junction-boxes | Photograph every junction box before the boards or plaster cover it and mark its place on the plan. | A hidden box that nobody can reach is a safety problem, and finding it means opening the wall. |
| underfloor-loop | Ask the heating contractor for the loop test record before the screed is poured. | A damaged loop under the screed means breaking up the floor. |
| window-sealing-kitchen | Ask the window fitter for a dated photo of the sealing tape on all sides of the frame. | Without tape the reveal has to be opened to add it, once it is plastered. |
| vapour-barrier-bedroom | Keep the two photos of the taped membrane with the diary entry. | If the photos are lost the membrane can only be checked by opening the wall. |

## 9. Ghost map (REQ-P8)

`src/ui/ghosts/ghostMap.ts` (pure):

```ts
affectedAreaId(project, finding): string | null     // same priority as affectedAreaLabel: plan -> check area -> first diary-entry area
ghostsByArea(project, findings): { byArea: AreaGhosts[]; unassigned: Finding[] }
  // AreaGhosts = { areaId, sheetId, count, worst: Severity, findingIds: string[] }, ordered by sheet then area order in the project
summarize(findings): { total, covered, coverUpSoon, info }
summaryLine(s): string
markerLabel(areaLabel, count, worst): string        // "2 ghosts in Bathroom, worst: covered"
markerAnchor(polygon): { xPct, yPct }               // top-right of bbox, minus 14 pt, as % of page size
```

`affectedAreaLabel` in `findingView.ts` is refactored to call `affectedAreaId`; its tests stay green.

`GhostMarker`: HTML `<button>` (hit area 44 × 44 px, centred on the anchor) containing the ghost glyph (24 px) and a count badge; colour from the severity token; `aria-label = markerLabel(...)`. Click callback `onMarker(areaId)`. CSS animation `haunt` (4.5 s ease-in-out infinite, scale 1 → 1.06 and glow); `@media (prefers-reduced-motion: reduce) { .ghost-marker, .ghost-marker * { animation: none } }`.

Router `Focus` gains `{ kind: "ghost-area"; areaId }` and `{ kind: "finding"; findingId }`. Plan screen: marker selects the area; `AreaPanel` shows "Ghosts here" (severity badge, title, link navigating with `{kind:"finding"}`). Ghosts screen: top block = summary line + `GhostMap` (`PlanStage compact`, sheet tabs that show ghost counts) + chip "Showing: <area> ✕"; the list below is filtered by `findingIds`. A finding's plan source navigates with the existing `{kind:"plan"}` focus; `PlanStage` highlights the area and, once, plays a 1.2 s outline pulse (not under reduced motion).

## 10. Tamper test (REQ-P9)

`src/diary/tamper.ts` (pure, no imports from `adapters/` or `ui/`; a test greps the file for that):

```ts
pickTarget(entries): { index: number; word: string } | null
  // oldest entry with index <= n-2 and a word of >= 5 letters in workPerformed (letters only, not a stopword); first such word
tamperCopy(entries): { copy: DiaryEntry[]; entryId: string; before: string; after: string; wordBefore: string; wordAfter: string } | null
  // structuredClone; replaces the word with "nothing" (or "something" if it already is "nothing"); never mutates the input
explain(original, copy, verification, hashFn): Promise<TamperFinding[]>
  // per tampered entry: { entryId, date, storedHash, recomputedHash, reason } (hashes via shortHash); per broken link: { entryId, expected, actual }
```

`verifyChain` compares each entry's recomputed hash to its stored hash and each `previousHash` to the preceding *stored* hash. Changing one entry's content therefore flags exactly that entry as tampered and no broken link (P15). The UI text explains the second half: whoever recomputes that hash breaks the next link, and so on to the end, and the last hash printed in a report or an earlier export would no longer match.

`shortHash(h) = h.slice(0, 8) + "…" + h.slice(-6)` (hashes shorter than 14 characters are returned as is). `chainMarks.ts`: `chainMarks(entries, verification): Map<entryId, "sealed" | "broken">`, "broken" for any id in `tamperedEntries` or `brokenLinks`. Clipboard: `src/adapters/clipboard.ts` implements `Clipboard { copy(text): Promise<boolean> }`, added to `AdapterContext`. Settings panel state: `idle | result(copy result) `; "Undo" returns to `idle`. The panel never calls `storage` or `setProject`.

## 11. Evidence report (REQ-P10)

`src/report/buildReport.ts` (pure): `buildReport({ project, findings, verification, now }): ReportModel`.

```ts
ReportModel {
  title, generatedAt, projectName, location, isDemo,
  period: { from: string | null; to: string | null },
  counts: { entries, corrections, photos, findings },
  chain: { ok, label, tamperedEntries, brokenLinks, lastEntryId: string | null, lastHash: string | null },
  findings: { findingId, severityLabel, title, description, sources: { id, label }[], advice: { heading, text }[] }[],
  diary: { entryId, date, author, personnel, work, deliveries, problems, areas: string[], photos: { photoId, fileName, captured }[], weather: string, mark, shortHash, correctionOf? }[],
  credits: { fileName, author, licence }[] | null,    // only when isDemo
  notes: string[]                                     // opinion disclaimer, norm note
}
```

Findings use the engine order; diary rows use chain order. `ReportView` renders the model into `section.report` with `img` thumbnails from object URLs (`PhotoThumb` loader). The Ghosts and Settings buttons call `openReport()` from `ReportContext`: build the model (running `verifyChain` then), render, await `Promise.all(img.decode())` with a 5 s timeout (missing blob: placeholder text), then `window.print()`.

Print CSS: `@page { size: A4; margin: 16mm }`; `@media print { body > *:not(.report-root) {display:none} .report { --c-text: var(--paper-ink); background: var(--paper) } tr, .report-finding { break-inside: avoid } thead { display: table-header-group } }`. On screen, the report is a full-screen light-paper overlay with "Print / Save as PDF" and "Close".

## 12. Landing, empty project, diary default (REQ-P7, P11)

- `LandingScreen` replaces `HomeScreen`. Content: `GhostMark` (48 px), `h1` "Veridom Ghost Hunter", promise line, ordered list of three steps (1 "Write the day down — typed or spoken, with photos.", 2 "The diary is sealed — each entry is chained to the one before; a correction is a new entry.", 3 "The ghost hunt compares plan, diary, photos and checklist and cites its sources."), buttons "Load demo project" (primary) and "Start an empty project" (secondary, opens an inline form), footer "A module of Veridom" linking to `https://veridom.space`.
- `createEmptyProject({ name, location, now, id }): Project` (pure): empty arrays, `isDemo: false`, `findings: []`, `engineConfig` defaults. `validateLocation({lat,lng})` returns messages.
- `loadDemo` callers (landing, Settings) call `navigate("ghosts")` after success.
- `latestEntry(entries)`: max by `createdAt`, ties by `entryId`; `undefined` for empty. `DiaryScreen` state: `mode: "view" | "new" | "correct"`, `selectedId` default `latestEntry.entryId`; `onSaved(entry)` selects the saved entry; "New entry" button at the top; empty diary starts in `new` without the button.

## 13. Theme tokens (REQ-P12)

### 13.1 Tokens (`:root`)

```
--c-bg #0a1220  --c-surface #111b2e  --c-surface-2 #182640  --c-border #3a4c6b
--c-grid rgba(138,170,214,.09)
--c-text #e8eef7  --c-text-dim #9db0c9
--c-ghost #bfe9ee (accent)  --c-ghost-soft rgba(191,233,238,.16)
--c-soon #f08a7a  --c-covered #e3a53b  --c-info #8fb0d8
--paper #fbfaf6  --paper-ink #1b2433
--sp-1 4px  --sp-2 8px  --sp-3 12px  --sp-4 16px  --sp-5 24px  --sp-6 32px
--radius 8px  --fs-0 15px  --fs-1 13px  --fs-2 18px  --fs-3 24px  --fs-4 32px
--font system-ui, -apple-system, "Segoe UI", Roboto, sans-serif
--font-display "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif
--focus 2px solid var(--c-ghost)
```

Headings use `--font-display`; plan viewport background is the grid: two `linear-gradient` lines every 24 px on `--c-bg`. The plan sheet itself stays paper-white with a soft shadow.

### 13.2 Logo

`GhostMark({ size, title? })`: viewBox 0 0 32 32; body path `M6 28V14a10 10 0 0 1 20 0v14l-3.3-2.6L19.3 28 16 25.4 12.7 28 9.3 25.4z`, fill `currentColor`, eyes two circles r 1.6 at (12.5, 14) and (19.5, 14) in `--c-bg`. `role="img"` plus `aria-label` when `title` is given, else `aria-hidden`.

### 13.3 Contrast pairs (tested)

Normal text 4.5:1: text/bg, text/surface, text/surface-2, text-dim/bg, text-dim/surface, ghost/bg, soon/surface, covered/surface, info/surface, paper-ink/paper. UI components 3:1: border/bg, ghost/surface (focus ring). `tests/ui/theme.test.ts` parses `:root`, computes WCAG relative luminance and fails below the threshold. If a hex fails, adjust lightness and keep the hue.

## 14. MCP server (REQ-P13)

### 14.1 Files

`mcp/server.ts` (stdio wiring only), `mcp/protocol.ts` (`createHandler(deps) → (line: string) => Promise<string | null>` and `handleMessage`), `mcp/tools.ts` (registry), `mcp/schema.ts` (`validateArgs`), `mcp/framing.ts` (`LineSplitter`), `mcp/projectProvider.ts`, `mcp/version.ts`. `vite-node` 3.0.5 is added as a pinned devDependency; `package.json` gets `"mcp": "vite-node mcp/server.ts public/demo/project.json"`; `tsconfig.json` includes `mcp`.

`deps = { getProject(): Promise<Project>, hash: Sha256, fetchWeather(date, lat, lng): Promise<Weather | null>, log(msg): void }`. The server wires `webCryptoSha256` and the existing `weatherAdapter`; tests wire `fakeSha256` and a stub.

### 14.2 Transport

stdin decoded with `StringDecoder("utf8")`, split on `\n` by `LineSplitter` (strips `\r`, ignores empty lines, keeps partial tail). Each response is `JSON.stringify(msg) + "\n"` on stdout (JSON.stringify never emits a raw newline). Nothing else goes to stdout. Requests are handled in arrival order. stdin `end` → exit 0.

### 14.3 Methods

| Method | Behaviour |
|--------|-----------|
| `initialize` | params need string `protocolVersion` (else -32602). Result `{ protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "veridom-evidence", version }, instructions }`. Version: echo if in `["2025-06-18","2025-03-26","2024-11-05"]`, else `2025-06-18`. |
| `notifications/*` (no `id`) | no response |
| `ping` | `{}` |
| `tools/list` | `{ tools: [...] }`, no cursor |
| `tools/call` | params `{ name: string, arguments?: object }`; unknown name → -32602; validate arguments; run; wrap |
| other | -32601 |

Request validity: object with `jsonrpc === "2.0"`, string `method`, `id` absent, string or number. Arrays (batches) and anything else → -32600 with `id: null`. Unparseable → -32700. Calls before `initialize` are served (lenient; documented). Tool result wrapper: `{ content: [{ type: "text", text: JSON.stringify(payload, null, 2) }], structuredContent: payload, isError: false }`; tool errors `{ content: [{type:"text", text: message}], isError: true }`.

### 14.4 Project provider

`createProjectProvider(path)`: reads and parses on first call and again when `statSync(path).mtimeMs` changes. `parseProjectFile(text)`: JSON; if it has `formatVersion` and `project`, use `parseImport`; else accept a bare `Project` with array fields `planSheets, entries, photos, checks`. Failure throws an `Error` with a one-line reason (startup prints it and exits 1).

### 14.5 Tool schemas

All `inputSchema` are `{ "type": "object", "properties": {...}, "additionalProperties": false }`. `validateArgs` supports `type`, `enum`, `pattern`, `minimum`, `maximum`, `required`, `additionalProperties:false`, and `oneOf` of `required` lists only.

| Tool | Arguments | Payload |
|------|-----------|---------|
| `project_summary` | none | `{ name, isDemo, location, counts: { entries, corrections, photos, planSheets, areas, checks }, dateRange: { first, last } \| null, chain: { ok, tamperedEntries: string[], brokenLinks: number }, lastEntryId, lastHash }` |
| `verify_chain` | none | `{ ok, tamperedEntries, brokenLinks: [{ entryId, expected, actual }], entriesChecked, lastHash }` |
| `run_ghost_hunt` | `severity?: "cover-up-soon"\|"covered"\|"info"`, `areaId?: string` | `{ total, bySeverity: {…}, findings: [{ findingId, ruleId, severity, title, description, sources: [{ kind, entryId?/photoId?/checkId?/sheetId?, areaId?, label }], whatToDoNow, whyCheaperNow, advice? }] }` (engine order; `areaId` filter uses `affectedAreaId`) |
| `get_diary_entry` | `entryId?: string`, `date?: string` pattern `^\d{4}-\d{2}-\d{2}$`; one of the two required | `{ entries: [{ …entry, chain: "sealed"\|"broken", supersededBy: string \| null }] }`; none found → `isError` "No diary entry … — no evidence" |
| `list_checks` | `areaId?: string` | `{ checks: [{ checkId, description, planAreaId, areaLabel, coveringWork, ownerDefined, reference: { document, edition, issuer, reviewedAt, url? } \| null, ifMissed: { now, later } \| null }] }` |
| `get_weather_history` | `date` (pattern as above), `latitude?` (−90…90), `longitude?` (−180…180); defaults to the project location | `{ date, latitude, longitude, weather: Weather, source: "open-meteo" }`; failure → `isError` "weather unavailable" |

`annotations`: `readOnlyHint: true` for all; `openWorldHint: true` only for `get_weather_history`.

## 15. Agent and registration (REQ-P14, P15)

`.kiro/settings/mcp.json`:

```json
{ "mcpServers": { "veridom-evidence": { "command": "npx", "args": ["vite-node", "mcp/server.ts", "public/demo/project.json"], "env": {}, "timeout": 30000, "disabled": false } } }
```

Run from the workspace root. To read an exported project, replace the last argument.

`.kiro/agents/ghost-hunter.json`: `name` "ghost-hunter"; `tools` `["fs_read", "@veridom-evidence"]`; `allowedTools` `["fs_read", "@veridom-evidence/project_summary", "@veridom-evidence/verify_chain", "@veridom-evidence/run_ghost_hunt", "@veridom-evidence/get_diary_entry", "@veridom-evidence/list_checks"]`; `mcpServers` identical to the registration; `resources` `["file://.kiro/steering/**/*.md", "file://README.md"]`; `welcomeMessage`; no hooks.

Prompt (inline, plain text): you are the ghost-hunter for Veridom, you read the evidence of one building project through the `veridom-evidence` tools and explain it to a private owner who is not an engineer. Rules: 1. Start with `verify_chain`; if it fails, say so first and name the entries. 2. Explain findings from `run_ghost_hunt` in plain language, German construction terms with a short English explanation. 3. Cite for every statement the ids the tools return (findingId, entryId, photoId, checkId, areaId, sheetId). 4. If a tool returns nothing or an error, say "no evidence" and what would count as evidence; never guess. 5. Never state a norm value, a price or a cost estimate; name documents only. 6. Use the advice texts of the checks as written; do not invent new advice presented as the checklist's. 7. You cannot change anything. The owner decides. 8. `get_weather_history` calls the network; use it only when asked.

## 16. Correctness properties (fast-check, 1000 runs unless noted)

- **P8 — Fit never overflows.** For container width `w ≥ 1`, page width `p > 0`: `displayWidth(p, fitScale(w, p), 1) ≤ floor(w)` and `needsHScroll` is false (REQ-P2.1).
- **P9 — Zoom.** `displayWidth` is non-decreasing over `ZOOM_STEPS`; `needsHScroll(w, displayWidth(p, fit, z)) === (z > 1)`; `stepZoom` stays inside the steps (REQ-P2.2).
- **P10 — Label size.** `px = labelFontSize(w, text, s) * s` is in [7, 12]; if the unclamped size is ≥ 7 then `0.56 * px * text.length ≤ 0.9 * w * s` (REQ-P3.1).
- **P11 — Opening validator is sound.** For random walls and openings, `validateOpenings` is ok iff every opening lies inside its wall's span and no two openings on one wall overlap. The real layout passes (REQ-P4.4).
- **P12 — Advice does not change findings.** For random projects with random `ifMissed` on checks: ids, severities, sources and order of `runGhostHunt(project)` equal those of the same project with `ifMissed` removed; `advice` is present iff the finding comes from a check with `ifMissed`, and equals it (REQ-P6.1).
- **P13 — Ghost map conserves findings.** `sum(byArea.count) + unassigned.length === findings.length`; each `worst` equals the maximum severity of its findings; the result does not depend on the order of the input findings after sorting by the engine order (REQ-P8.1).
- **P14 — Summary adds up.** `total === covered + coverUpSoon + info` and `total === findings.length` (REQ-P8.3).
- **P15 — Tamper is detected and contained.** For a random chain (≥ 2 entries, `fakeSha256`) and the target from `pickTarget`: `verifyChain(copy)` has `tamperedEntries == [target]` and no broken link; the input array is deep-equal to a snapshot taken before; `verifyChain(original).ok` (REQ-P9.1).
- **P16 — Chain marks.** Every entry has a mark; "broken" iff its id is in `tamperedEntries` or `brokenLinks` (REQ-P9.3).
- **P17 — Report is complete and deterministic.** Same input and `now` give a deep-equal model; `diary.length === entries.length`; every finding id appears once; `chain.lastHash` is the last entry's hash; no model string contains a norm value (only reference fields are used) (REQ-P10.1).
- **P18 — Latest entry.** `latestEntry` returns an element with the maximal `(createdAt, entryId)` regardless of array order (REQ-P7.1).
- **P19 — Empty project is clean.** `createEmptyProject` verifies, yields no findings, and round-trips through `serializeForExport` / `parseImport` (REQ-P11.2).
- **P20 — JSON-RPC totality.** For any string line: the handler never throws; it returns `null` or a string that parses to an object with `jsonrpc: "2.0"` and exactly one of `result` and `error`; the string has no `\n` (REQ-P13.5).
- **P21 — Id echo and notifications.** For any valid request with a string or integer id, `response.id` equals it; for any message without `id`, the result is `null` (REQ-P13.2, P13.5).
- **P22 — Framing.** Splitting the concatenation of N messages into arbitrary chunks (including cuts inside multibyte characters, via `StringDecoder`) yields the N messages in order (REQ-P13.1).
- **P23 — Tools are read-only and consistent.** With a deep-frozen project, random valid arguments for every tool never throw and always return JSON-serialisable payloads; `run_ghost_hunt` without filters has the same ids, sources and order as `runGhostHunt(project)`; every source id in the output exists in the project (REQ-P13.3, P13.4).
- **P24 — Argument validation.** Valid arguments pass; adding an unknown property, a wrong type or a malformed date makes `validateArgs` fail (REQ-P13.5).

Example-based tests (not properties): demo yields exactly the four findings of §7.5; demo photo table (each source once, every photo file in the manifest, no orphan file); demo advice has no digit and no currency (REQ-P6.5); layout invariants of §6; CSS rules (media query, reduced motion, print, 44 px); agent and registration files (REQ-P14, P15).

## 17. Test strategy and manual verification

- Everything above runs in `vitest` in the node environment. Pure logic is separate from React so that it can be tested; components stay thin.
- Fixtures: the demo project built by `buildDemoProject(webCryptoSha256)`; generators `fcProject()` from the first spec, extended with optional `ifMissed`.
- **Cannot be tested by file-only agents; a human checks** (`docs/audit-checklist-2.md`): at 390 px and 1440 px no horizontal page scroll, tab bar visible with safe-area padding, plan fits and zooms, labels readable, markers tappable, print preview of the report on A4, plan PDFs look like plans (open both), `npx vite-node mcp/server.ts public/demo/project.json` answers a piped `initialize` and `tools/list`, Kiro lists the six tools and the `ghost-hunter` agent.
- The human also runs `npm run demo:build`, removes stale photo files, and reports `tsc` and `vitest` output back, as in the first spec.

## 18. Error handling additions

| Scenario | Handling |
|----------|----------|
| `ResizeObserver` reports width 0 (hidden tab) | Keep the last non-zero fit; recompute on next report |
| Photo blob missing in the report | Placeholder text, report still produced |
| `window.print` unavailable | Report overlay stays open with a hint to use the browser menu |
| Clipboard unavailable | Show the full hash as selectable text and a hint |
| Tamper test with no suitable entry | Action disabled with a reason |
| Empty-project form invalid | Inline message, nothing saved |
| MCP project file unreadable at start | One line to stderr, exit 1 |
| MCP project file replaced with a broken file | Tool call returns `isError` with the reason; server keeps running with no stale data claimed |
| Open-Meteo failure in `get_weather_history` | `isError` "weather unavailable" |

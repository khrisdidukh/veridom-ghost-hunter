# Tasks — Ghost Hunter

Ordered implementation plan. Each task is small, references requirement IDs, and is test-first where sensible. Check boxes in order; do not skip ahead.

---

## Phase 0 — Project scaffolding

- [x] **T0.1** Initialise Vite + React 18 + TypeScript (strict) project. Add `vitest`, `@types/node`. Configure `tsconfig` with `strict: true`, `noUncheckedIndexedAccess: true`. Verify `npm run dev` and `npx vitest run` work with a placeholder test. *(tech.md)*
- [x] **T0.2** Create the directory structure per `structure.md`: `src/domain/`, `src/engine/`, `src/engine/rules/`, `src/diary/`, `src/adapters/`, `src/ui/`, `public/demo/`, `tests/`, `docs/`. Add `.gitkeep` files where needed. *(structure.md)*
- [x] **T0.3** Add `fast-check` and `fast-json-stable-stringify` (or a hand-rolled canonical stringify) as dependencies, pinned versions. *(tech.md, design §3.1)*

---

## Phase 1 — Domain model

- [x] **T1.1** Write `src/domain/types.ts` with all interfaces from design §2: `AuthorRole`, `NormReference`, `Point`, `Area`, `PlanSheet`, `PhotoMeta`, `Weather`, `DiaryEntry`, `Correction`, `Check`, `Severity`, `SourceRef`, `Finding`, `ChainVerification`, `ProjectMeta`, `Project`. Add `EntryInput` (the form data before hashing). *(design §2)*
- [x] **T1.2** Write `src/domain/constants.ts`: `GENESIS_HASH = "genesis"`, `SEVERITY_RANK`, `RULE_ORDER` array, default `dateThresholdDays = 1`, `gpsRadiusM = 500`. *(design §4.5)*
- [x] **T1.3** Write `tests/types.test-d.ts` (type-level test) asserting that a `Correction` is assignable to `DiaryEntry` and that `Finding.sources` is non-empty in a few constructed cases. *(design §2)*

---

## Phase 2 — Hash chain and diary (test-first)

- [ ] **T2.1** Write `src/diary/canonical.ts` with `canonicalContent(entry)` and `stableStringify(obj)`. Write tests in `tests/diary/canonical.test.ts`: (a) key order is alphabetical, (b) `hash` and `previousHash` are excluded, (c) re-parsing the output produces the same string (P5), (d) `undefined` fields are omitted. *(REQ-2.1 AC3, design §3.1, P5)*
- [ ] **T2.2** Write `src/diary/hash.ts` with the `Sha256` interface and `webCryptoSha256` implementation. Write a `fakeSha256` (synchronous `djb2`-based) for tests. *(REQ-2.1 AC1, design §3.2)*
- [ ] **T2.3** Write `src/diary/entryBuilder.ts` with `buildEntry(input, previousEntry, hashFn)`. Tests: first entry has `previousHash = "genesis"`, content hash is stable, `areaIds`/`photoIds` are sorted before hashing, correction entries set `correctionOf`. *(REQ-2.1 AC1–AC3, design §3.3)*
- [ ] **T2.4** Write `src/diary/verifyChain.ts` with `verifyChain(entries, hashFn)`. Tests: valid chain → `ok: true`; mutated field → tampered entry; broken link → reported; empty chain → `ok: true`; single entry with wrong genesis → broken. *(REQ-2.2 AC1–AC2, design §3.4)*
- [ ] **T2.5** Write `src/diary/corrections.ts` with `buildCorrection(original, input, chain, hashFn)`. Tests: original entry unchanged after correction, chain still verifies, correction has `correctionOf` set. *(REQ-2.3 AC1–AC2, design §3.5, P4)*
- [ ] **T2.6** Write `tests/property/chain-properties.test.ts` with fast-check property P1 (chain verifies iff untouched) and P4 (corrections never mutate originals). Use `fakeSha256`. Run 1000 iterations. *(REQ-2.1, REQ-2.2, REQ-2.3, design §8 P1/P4)*

---

## Phase 3 — Ghost engine (test-first)

- [x] **T3.1** Write `src/engine/types.ts` exporting the `GhostRule` interface `{ id, title, run(project): Finding[] }`. *(structure.md, design §4)*
- [x] **T3.2** Write `src/engine/runGhostHunt.ts` with `runGhostHunt(project)`. Import rules (stubs returning `[]` for now), concatenate, sort by severity → ruleId → source key. Tests: stable order, deterministic on shuffled inputs. *(REQ-6.5 AC1–AC3, design §4.5)*
- [x] **T3.3** Write `tests/engine/fixtures.ts` — a reusable valid `Project` builder for engine tests: generates plan sheets, areas, entries, photos, checks with consistent cross-references. *(design §8 test strategy)*
- [x] **T3.4** Write `src/engine/rules/plan-deviation.ts` implementing design §4.1. Tests: deviation detected when diary says "moved" vs plan; no finding when diary matches plan; severity `cover-up-soon` vs `covered` based on covering work; correction supersedes original. *(REQ-6.1 AC1–AC3)*
- [x] **T3.5** Write `src/engine/rules/missing-evidence-before-coverup.ts` implementing design §4.2. Tests: no evidence before covering work → finding; evidence exists (diary or photo before cover date) → no finding; covering work done → `covered`; scheduled → `cover-up-soon`; photo dated after cover → not valid evidence. *(REQ-6.2 AC1–AC2)*
- [x] **T3.6** Write `src/engine/rules/source-contradiction.ts` implementing design §4.3. Tests: EXIF date > threshold → finding; date within threshold → no finding; import-date photo → no date finding; GPS beyond radius → finding. *(REQ-6.3 AC1–AC3)*
- [x] **T3.7** Write `src/engine/rules/work-without-evidence.ts` implementing design §4.4. Tests: no photo + no area → finding; area but no photo → finding (info); both present → no finding; empty `workPerformed` → skip. *(REQ-6.4 AC1–AC3)*
- [x] **T3.8** Wire all four rules into `runGhostHunt`. Tests: full run on a mixed project produces findings in correct severity order. *(REQ-6.5)*
- [x] **T3.9** Write `tests/property/engine-properties.test.ts` with fast-check properties P2 (every finding cites existing sources), P3 (deterministic + order-stable on shuffled inputs), P7 (severity ordering respected). Use `fcProject()` arbitrary and `fakeSha256`. Run 1000 iterations. *(REQ-6.5, REQ-6.6 AC2–AC3, design §8 P2/P3/P7)*

---

## Phase 4 — Adapters (test-first with fakes)

- [ ] **T4.1** Define adapter interfaces in `src/adapters/interfaces.ts`: `Storage`, `ExifAdapter`, `WeatherAdapter`, `SpeechAdapter`. *(design §6)*
- [ ] **T4.2** Write `src/adapters/storage.ts` implementing `Storage` with IndexedDB (`veridom-ghost-hunter` DB, `project` + `photos` stores). Tests with a mocked `indexedDB` (fake-indexeddb or manual fake): save/load project round-trip, save/get photo blob, delete photo. *(REQ-3.1 AC1, design §6.1)*
- [ ] **T4.3** Write `src/adapters/exif.ts` implementing `ExifAdapter` with `exifr`. Tests: extract date and GPS from a JPEG buffer (bundled test image), missing EXIF returns `undefined`. *(REQ-3.1 AC2, REQ-3.2 AC1, design §6.2)*
- [ ] **T4.4** Write `src/adapters/weather.ts` implementing `WeatherAdapter` with Open-Meteo archive API. Tests: parse a fixture response into `Weather`; network error → `null`; parse error → `null`. *(REQ-8.1 AC1–AC3, design §6.3)*
- [ ] **T4.5** Write `src/adapters/speech.ts` implementing `SpeechAdapter` wrapping `SpeechRecognition`. Tests: `isAvailable()` returns false when API absent; start/stop calls delegate to the API. *(REQ-1.2 AC1–AC4, design §6.4)*

---

## Phase 5 — Diary UI

- [ ] **T5.1** Set up React app shell: `AdapterContext` providing real adapters, `ProjectContext` for the current project + verification status, and a simple router (`/diary`, `/plan`, `/ghosts`, `/evidence`, `/settings`). *(design §5.6)*
- [ ] **T5.2** Build the Diary screen list view: entries sorted newest-first, author badge, superseded/correction badges, chain warning badges. *(REQ-1.1, REQ-2.3 AC3, design §5.1)*
- [ ] **T5.3** Build the Diary entry form: date, personnel, work performed, deliveries, problems, note, area multi-select, photo attach, weather summary. On save: call `buildEntry`, persist via storage adapter, fire `diary-saved`. *(REQ-1.1 AC1–AC2, REQ-1.3, REQ-1.4 AC1–AC3)*
- [ ] **T5.4** Add the Correct button to existing entries: opens form pre-filled, sets `correctionOf`, saves as new entry via `buildCorrection`. Display original as superseded. *(REQ-2.3 AC1–AC3, design §5.1)*
- [ ] **T5.5** Add voice input: show button if `SpeechAdapter.isAvailable()`, live transcript, stop button, place final transcript into active field. Hide with hint if unavailable. *(REQ-1.2 AC1–AC4)*
- [ ] **T5.6** Integrate weather: on new entry, call `WeatherAdapter.fetch(date, lat, lng)`; display summary; on failure show "weather unavailable" and allow manual entry; label manual entries "manual entry". *(REQ-8.1 AC1–AC3, REQ-8.2 AC1–AC2)*

---

## Phase 6 — Plan UI

- [ ] **T6.1** Build the Plan screen: sheet selector, PDF rendering via `pdfjs-dist` with zoom/pan. Error card on render failure. *(REQ-4.1 AC1–AC3, design §5.2)*
- [ ] **T6.2** Overlay area polygons as SVG on the rendered page. Labels and fill colours from project JSON. Clicking highlights area and shows linked entries/photos side panel. Hint if no areas. *(REQ-4.2 AC1–AC3)*
- [ ] **T6.3** Display sheet metadata (sheet number, title) and ensure findings cite sheet + area. *(REQ-4.3 AC1–AC2)*

---

## Phase 7 — Photo import and EXIF UI

- [ ] **T7.1** Build photo import flow: file picker → `exifr` extraction → generate `photoId` → store blob in IndexedDB → create `PhotoMeta`. No network upload. *(REQ-3.1 AC1–AC3)*
- [ ] **T7.2** Photo display: capture date (ISO, Europe/Vienna), GPS in decimal degrees, assigned areas. If no EXIF date, use import timestamp and label "import date, not capture date". *(REQ-3.2 AC1–AC4)*
- [ ] **T7.3** Photo-to-area assignment: dropdown or polygon selection. Persist `areaIds` on `PhotoMeta`. *(REQ-3.2 AC3)*
- [ ] **T7.4** Photo references in diary entries: thumbnail, capture date, assigned area shown in the diary entry view. *(REQ-3.3 AC1–AC2)*

---

## Phase 8 — Findings UI

- [ ] **T8.1** Build the Ghosts screen: findings list sorted by severity then stable order. Severity badges, title, affected area, one-line summary. Click to expand: full description, sources, `whatToDoNow`, `whyCheaperNow`. *(REQ-7.1 AC1–AC3, REQ-7.3 AC1–AC3)*
- [ ] **T8.2** Source rendering: clickable references — plan → plan screen, diary → diary entry, photo → thumbnail modal. Missing-evidence findings show check name + area with "no evidence found" note. *(REQ-7.2 AC1–AC3)*
- [ ] **T8.3** Auto re-run: on `diary-saved` event, call `runGhostHunt` and refresh the Ghosts screen if open, or mark stale if not. Manual "Re-run" button. *(REQ-7.4 AC1–AC2)*

---

## Phase 9 — Checklist UI

- [ ] **T9.1** Build the checklist view: group checks by plan area, show covering work and norm reference (document, edition, issuer, review date, URL link). Owner-defined checks show "No norm reference — owner-defined check". *(REQ-5.1 AC1–AC3, REQ-5.2 AC1–AC3)*
- [ ] **T9.2** Add custom check form: generate `checkId`, select area, covering-work text, optional norm reference. Save to project JSON (via storage adapter). Include in subsequent ghost hunts. *(REQ-5.3 AC1–AC2)*

---

## Phase 10 — Export / import

- [ ] **T10.1** Write `src/diary/serialize.ts` (or `src/adapters/exportImport.ts`): `serializeForExport(project)` → JSON string (project metadata, plan sheets, full diary with hashes, photo metadata, checklist, last findings). `parseImport(json)` → `Project`. *(REQ-9.1 AC1, REQ-9.2 AC1)*
- [ ] **T10.2** Build ZIP export: collect all photo blobs from IndexedDB, create a ZIP named by `photoId`. Use a ZIP library (e.g. `fflate`) in the browser. *(REQ-9.1 AC2)*
- [ ] **T10.3** Export flow: run `verifyChain` first; abort with broken-entry list on failure. Otherwise produce JSON + photos ZIP. *(REQ-9.1 AC3, REQ-2.4 AC1–AC2)*
- [ ] **T10.4** Import flow: parse JSON, `verifyChain`; on failure warn and ask to proceed/abort. Load into IndexedDB. Extract photos from ZIP and store blobs. *(REQ-9.2 AC1–AC3)*
- [ ] **T10.5** Write `tests/property/round-trip-properties.test.ts` with P6 (round-trip export/import preserves data and chain verifies). 1000 iterations. *(REQ-9.3 AC1–AC2, design §8 P6)*

---

## Phase 11 — Demo project

- [ ] **T11.1** Create `public/demo/plan-ground-floor.pdf` and `public/demo/plan-electrical.pdf` — simple sample floor plans (can be generated or sourced royalty-free). *(REQ-10.1 AC1, design §9.1)*
- [ ] **T11.2** Create `public/demo/photos/` with ~30 JPEGs with EXIF metadata (dates matching diary days; some with GPS near Klosterneuburg; one with a date 3 days off for Ghost D). *(REQ-10.1 AC1, design §9.2)*
- [ ] **T11.3** Write `public/demo/project.json`: project meta (Klosterneuburg, `isDemo: true`), 2 plan sheets with 6–8 areas, ~20 diary entries with valid hash chain (compute hashes with the real builder), ~30 photo metas, 6–7 checks per design §9.3. *(REQ-10.1 AC1–AC2, REQ-10.2 AC1–AC3)*
- [ ] **T11.4** Verify the four planted ghosts: run `runGhostHunt` on the demo project in a test and assert exactly the four expected findings (A: missing-evidence vapour barrier, B: plan-deviation socket, C: missing-evidence pressure test, D: source-contradiction window photo date). Adjust demo data until the test passes. *(REQ-10.1 AC3, design §9.4, §9.6)*
- [ ] **T11.5** Build demo loading: "Load demo project" button on home screen when no project loaded. Fetch `/demo/project.json`, load photos from `/demo/photos/`, populate IndexedDB, render plans, run initial ghost hunt. Label "Demo — sample data" in the UI header. *(REQ-10.3 AC1–AC3, design §9.5)*

---

## Phase 12 — Polish and integration

- [ ] **T12.1** Add chain verification on load: after reading project from IndexedDB, run `verifyChain`, attach result to app state. Show modal warning if verification fails. *(REQ-2.2 AC1–AC2)*
- [ ] **T12.2** Evidence screen: cross-reference view per plan area (linked entries + photos grid), photo gallery with EXIF info. Read-only. *(design §5.4)*
- [ ] **T12.3** Settings screen: export, import, load demo, "Verify now" button with status. *(design §5.5)*
- [ ] **T12.4** Add design tokens (CSS custom properties) and apply the calm/slightly-eerie Kiroween theme. No UI kit. *(tech.md)*
- [ ] **T12.5** Error handling pass: verify every adapter call is wrapped (PDF render, EXIF, weather, speech, IndexedDB). Ensure no silent failures — every error surfaces to user + console. *(design §7.2–§7.3)*
- [ ] **T12.6** Run the full test suite (`npx vitest run`), fix any failures. Run a production build (`npm run build`) and verify it outputs a static `dist/`. *(tech.md)*

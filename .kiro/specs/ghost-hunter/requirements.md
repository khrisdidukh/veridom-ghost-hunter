# Requirements — Ghost Hunter

## Introduction

Veridom Ghost Hunter is a browser-based application for private homebuilders and renovators in Austria who are not construction professionals. It combines a digital construction diary (Bautagebuch) with a deterministic "ghost engine" that detects problems before they are covered up and become expensive to fix.

The application runs entirely in the browser with no backend. Project data is stored in IndexedDB and can be exported as a single JSON file plus a photos ZIP. The bundled demo project lets judges and users explore the full workflow without setting up data.

A *ghost* is any of: a deviation between what was built and the plan, a required check before cover-up with no evidence, a contradiction between sources (photo vs diary), or work recorded with no evidence at all. Every ghost is reported as a *finding* that cites its sources and recommends what to do now, while it is still cheap.

### Users

- **Owner** (primary): a private individual building a house or renovating an apartment. Creates diary entries, uploads photos, views findings, and decides what to act on.
- **Site manager / contractor** (secondary): can add diary entries and photos but cannot delete entries or alter the hash chain.

### Design principles

- **No claim without evidence.** Every finding lists its sources. "No evidence" is itself a finding, never silence.
- **Never assert a norm value.** Checklists name the document, edition, issuer, and review date; the application does not invent numbers.
- **The owner decides.** The application recommends what to check or fix now, and why; it never auto-corrects data.
- **Plain language.** The owner is not an engineer. German construction terms appear with an English explanation.
- **Deterministic engine.** The same project data always yields the same findings in the same order. No LLM at runtime.

---

## Glossary

| Term | Definition |
|------|------------|
| **Bautagebuch** | Construction diary. One append-only entry per site day recording who was present, what was done, weather, deliveries, problems, and linked photos. |
| **Diary entry** | A single dated record in the Bautagebuch. Immutable once saved; corrections are new entries that reference the original. |
| **Hash chain** | A sequence in which each diary entry stores the SHA-256 hash of the previous entry's content, making tampering visible. |
| **Correction** | A new diary entry that references a prior entry by ID. The original entry is never edited; the correction supersedes it logically. |
| **Ghost** | A detected problem: a plan deviation, a missing check before cover-up, a source contradiction, or work without evidence. |
| **Finding** | The structured output of a ghost rule. Contains an ID, a severity, a human-readable description, a list of sources, and a "what to do now" recommendation. |
| **Source** | A reference to project data that backs a finding: a plan sheet + area, a diary entry ID, a photo ID, or a checklist item. |
| **Plan sheet** | A single page of an architectural plan rendered from PDF. Identified by sheet number and title. |
| **Area** | A polygon on a plan sheet defining a room or zone (e.g., "Ground floor — Bathroom"). Areas are defined in the project JSON. |
| **Photo** | An image file stored locally. Carries EXIF metadata (date taken, GPS coordinates if present) extracted at import time. |
| **Check** | A single item in the cover-up checklist. Each check has a description, a target plan area, and a norm reference (document, edition, issuer, review date, optional URL). |
| **Cover-up** | Construction work that hides previous work, making inspection impossible without demolition (e.g., screed over pipes, drywall over insulation). |
| **Cover-up checklist** | The list of checks that must be performed and documented before the corresponding cover-up work proceeds. |
| **Norm reference** | Metadata about a building standard: `{ document, edition, issuer, reviewedAt, url? }`. The application never outputs a numeric value from the norm. |
| **Severity** | One of `cover-up-soon` (covering work is scheduled or started — fix now while cheap), `covered` (already covered — fixing costs more), or `info` (advisory, no urgency). |
| **EXIF** | Exchangeable Image File Format metadata embedded in photos: capture date, GPS coordinates, camera model, etc. |
| **Evidence** | A diary entry or photo that documents a check or a piece of work. Absence of evidence is itself a finding. |
| **Project** | The full data set: plan sheets, areas, diary entries, photos, checklist, and findings for a single build or renovation. |

---

## Requirements

### 1. Diary entries

#### REQ-1.1 — Typed diary entry

**User story:** As an owner, I want to type a diary entry for each site day so that I have a permanent record of what happened.

**Acceptance criteria:**

1. WHEN the owner opens the diary screen and selects a date, THE SYSTEM SHALL present a form with fields for: date (ISO 8601), personnel on site, work performed, deliveries, problems, and a free-text note.
2. WHEN the owner submits a typed diary entry, THE SYSTEM SHALL save it to IndexedDB with a generated entry ID, the creation timestamp, and the author role ("owner" or "contractor").
3. WHEN a diary entry is saved, THE SYSTEM SHALL mark it as immutable and prevent any field from being modified after save.

#### REQ-1.2 — Voice diary entry

**User story:** As an owner on site with dirty hands, I want to dictate my diary entry by voice so that I do not have to type.

**Acceptance criteria:**

1. WHEN the owner taps the voice-input button and the Web Speech API is available, THE SYSTEM SHALL start speech recognition and transcribe spoken text into the active diary-entry field.
2. IF the Web Speech API is not available in the current browser, THE SYSTEM SHALL hide the voice-input button and display a hint that typed input is available.
3. WHILE speech recognition is active, THE SYSTEM SHALL show a live transcript of recognised words and a stop button.
4. WHEN the owner stops speech recognition, THE SYSTEM SHALL place the final transcript into the active field for review before the entry is saved.

#### REQ-1.3 — Linking diary entries to plan areas and photos

**User story:** As an owner, I want each diary entry to reference the plan area and photos it concerns so that findings can connect diary, plan, and photo evidence.

**Acceptance criteria:**

1. WHEN the owner creates a diary entry, THE SYSTEM SHALL allow selecting one or more plan areas the entry concerns.
2. WHEN the owner creates a diary entry, THE SYSTEM SHALL allow attaching one or more photos by reference (photo ID).
3. WHEN a diary entry is saved, THE SYSTEM SHALL persist the selected plan area IDs and photo IDs as part of the entry.

#### REQ-1.4 — Contractor role constraints

**User story:** As an owner, I want my contractor to be able to add diary entries but never delete them so that the record stays complete and trustworthy.

**Acceptance criteria:**

1. WHEN a user with the "contractor" role creates a diary entry, THE SYSTEM SHALL save it with the same append-only immutability as an owner entry.
2. IF a user with the "contractor" role attempts to delete or modify an existing diary entry, THE SYSTEM SHALL refuse the operation.
3. THE SYSTEM SHALL record the author role on every diary entry so that the owner can see who added what.

---

### 2. Append-only hash chain and corrections

#### REQ-2.1 — Hash chain construction

**User story:** As an owner, I want diary entries to be cryptographically chained so that any later tampering is visible.

**Acceptance criteria:**

1. WHEN a diary entry is saved, THE SYSTEM SHALL compute the SHA-256 hash of the entry's canonical content (all fields except the hash itself and the previous-hash field) and store it as the entry's `hash`.
2. WHEN a diary entry is saved, THE SYSTEM SHALL store the `hash` of the immediately preceding entry as `previousHash`. For the first entry, `previousHash` SHALL be a fixed sentinel value (e.g., `"genesis"`).
3. WHEN a diary entry is saved, THE SYSTEM SHALL compute the hash over a deterministic serialisation (sorted keys, UTF-8) so that the same entry content always produces the same hash.

#### REQ-2.2 — Hash chain verification

**User story:** As an owner, I want the application to verify the hash chain on load so that I know immediately if anything was altered.

**Acceptance criteria:**

1. WHEN the project is loaded from IndexedDB, THE SYSTEM SHALL recompute every entry's hash and compare it to the stored `hash`, and compare every entry's `previousHash` to the prior entry's `hash`.
2. IF any recomputed hash does not match the stored hash, THE SYSTEM SHALL flag the entry as `tampered` and display a warning listing the affected entry IDs.
3. IF any `previousHash` does not match the preceding entry's `hash`, THE SYSTEM SHALL flag the chain as `broken` and display a warning at the break point.

#### REQ-2.3 — Correction entries

**User story:** As an owner who made a mistake in a diary entry, I want to add a correction that references the original so that the record stays honest and traceable.

**Acceptance criteria:**

1. WHEN the owner chooses to correct a diary entry, THE SYSTEM SHALL create a new diary entry with a `correctionOf` field set to the original entry's ID.
2. WHEN a correction entry is saved, THE SYSTEM SHALL include it in the hash chain like any other entry; the original entry remains unchanged.
3. WHEN the diary is displayed, THE SYSTEM SHALL show the correction linked to the original and indicate that the original is superseded.

#### REQ-2.4 — Verification on export

**User story:** As an owner preparing to share or archive my project, I want the hash chain verified at export so that the exported file is provably intact.

**Acceptance criteria:**

1. WHEN the owner exports the project, THE SYSTEM SHALL run the full hash chain verification before writing the export file.
2. IF the hash chain verification fails, THE SYSTEM SHALL abort the export and display the list of broken or tampered entries.

---

### 3. Photos and EXIF

#### REQ-3.1 — Photo import

**User story:** As an owner, I want to add photos to my project so that I have visual evidence of the work.

**Acceptance criteria:**

1. WHEN the owner selects one or more image files for import, THE SYSTEM SHALL read each file, generate a photo ID (UUID), and store the image blob in IndexedDB.
2. WHEN a photo is imported, THE SYSTEM SHALL extract EXIF metadata using the `exifr` library, including capture date and GPS coordinates if present.
3. THE SYSTEM SHALL NOT upload any photo to a remote server; all photo processing occurs locally in the browser.

#### REQ-3.2 — EXIF display and linking

**User story:** As an owner, I want each photo's date and location shown and linked to a plan area so that I can see where and when it was taken.

**Acceptance criteria:**

1. WHEN a photo is imported with EXIF capture date, THE SYSTEM SHALL store and display the capture date in ISO 8601, formatted for Europe/Vienna.
2. WHEN a photo is imported with EXIF GPS coordinates, THE SYSTEM SHALL store and display the coordinates in decimal degrees.
3. WHEN the owner views a photo, THE SYSTEM SHALL allow assigning the photo to one or more plan areas by polygon selection or dropdown.
4. IF a photo has no EXIF capture date, THE SYSTEM SHALL use the import timestamp and mark the date as "import date, not capture date".

#### REQ-3.3 — Photo references in diary entries

**User story:** As an owner, I want photos referenced from diary entries so that the ghost engine can cross-check photo dates against diary dates.

**Acceptance criteria:**

1. WHEN a photo is attached to a diary entry, THE SYSTEM SHALL store the photo ID in the entry's `photoIds` array.
2. WHEN a photo is displayed in a diary entry, THE SYSTEM SHALL show the photo thumbnail, capture date, and assigned plan area.

---

### 4. Plan sheets and areas

#### REQ-4.1 — PDF plan rendering

**User story:** As an owner, I want to view my architectural plan sheets in the browser so that I can see the rooms and areas being built.

**Acceptance criteria:**

1. WHEN the owner opens the plan screen, THE SYSTEM SHALL render each plan sheet from its source PDF using `pdfjs-dist`.
2. WHEN a plan sheet is displayed, THE SYSTEM SHALL show the sheet number, sheet title, and a zoom/pan control.
3. WHEN a plan sheet PDF cannot be rendered, THE SYSTEM SHALL display an error message identifying the sheet and the reason.

#### REQ-4.2 — Area polygons

**User story:** As an owner, I want rooms and zones drawn as polygons on the plan so that findings can point to a specific area.

**Acceptance criteria:**

1. WHEN a plan sheet is displayed, THE SYSTEM SHALL overlay area polygons defined in the project JSON, each with a label (e.g., "Ground floor — Bathroom") and a fill colour.
2. WHEN the owner clicks an area polygon, THE SYSTEM SHALL highlight it and list the diary entries and photos linked to that area.
3. WHEN the project JSON defines no areas for a sheet, THE SYSTEM SHALL display the sheet without overlays and show a hint that areas can be defined.

#### REQ-4.3 — Plan sheet metadata

**User story:** As an owner, I want each plan sheet identified by number and title so that findings can cite a precise sheet.

**Acceptance criteria:**

1. THE SYSTEM SHALL store each plan sheet with: `sheetId`, `sheetNumber`, `title`, `pdfFileName`, and a list of `areas`.
2. WHEN a finding references a plan sheet, THE SYSTEM SHALL cite the sheet number and title in the finding's source list.

---

### 5. Cover-up checklist with references

#### REQ-5.1 — Checklist structure

**User story:** As an owner, I want a checklist of things to check before they get covered up so that I do not miss a critical inspection.

**Acceptance criteria:**

1. THE SYSTEM SHALL load the cover-up checklist from the project JSON. Each check has: `checkId`, `description`, `planAreaId`, `coveringWork` (the work that will hide it), and `reference` (norm reference).
2. WHEN the checklist is displayed, THE SYSTEM SHALL group checks by plan area and show the covering work for each.
3. THE SYSTEM SHALL display each check's norm reference as: document name, edition, issuer, review date, and optional URL link.

#### REQ-5.2 — Norm references without values

**User story:** As an owner, I want the checklist to name the norm document but never invent a numeric value so that I am not misled by a fabricated number.

**Acceptance criteria:**

1. THE SYSTEM SHALL NOT output or display any numeric value from a building norm. Checks carry `reference: { document, edition, issuer, reviewedAt, url? }`.
2. WHEN a check's norm reference includes a URL, THE SYSTEM SHALL render it as a clickable link.
3. IF a check has no norm reference, THE SYSTEM SHALL display "No norm reference — owner-defined check".

#### REQ-5.3 — Checklist extensibility

**User story:** As an owner, I want to add my own checks to the checklist so that I can cover project-specific concerns.

**Acceptance criteria:**

1. WHEN the owner adds a custom check, THE SYSTEM SHALL save it to the project JSON with a generated `checkId`, the selected plan area, the covering-work description, and an optional norm reference.
2. WHEN a custom check is saved, THE SYSTEM SHALL include it in subsequent ghost hunts.

---

### 6. Ghost rules

The ghost engine consists of deterministic, pure TypeScript functions. Each rule lives in its own file under `src/engine/rules/` and exports `{ id, title, run(project): Finding[] }`. The `runGhostHunt()` function calls every rule and concatenates results in a stable order.

#### REQ-6.1 — Plan deviation rule

**User story:** As an owner, I want to know when something was built differently from the plan so that I can decide whether to accept or correct it.

**Acceptance criteria:**

1. WHEN a diary entry describes work on a plan area and the recorded work differs from the plan (e.g., socket moved to a different position), THE SYSTEM SHALL produce a finding of type `plan-deviation`.
2. WHEN a plan-deviation finding is produced, THE SYSTEM SHALL cite as sources: the plan sheet + area where the deviation appears, and the diary entry that records the differing work.
3. THE SYSTEM SHALL assign severity `cover-up-soon` if the covering work for the affected area is scheduled or started but not yet completed, and `covered` if the covering work is already recorded as done.

#### REQ-6.2 — Missing evidence before cover-up rule

**User story:** As an owner, I want to be warned when a required check has no evidence (no photo, no diary line) before the covering work starts so that I can inspect and document it in time.

**Acceptance criteria:**

1. WHEN a check in the cover-up checklist targets a plan area and no diary entry or photo documents that check before the covering work's recorded date, THE SYSTEM SHALL produce a finding of type `missing-evidence-before-coverup`.
2. WHEN a missing-evidence finding is produced, THE SYSTEM SHALL cite as sources: the check item (with its norm reference), the plan area, and the diary entry that records the covering work.
3. THE SYSTEM SHALL assign severity `cover-up-soon` if the covering work is scheduled or started but not completed, and `covered` if the covering work is already recorded as done.

#### REQ-6.3 — Source contradiction rule

**User story:** As an owner, I want to know when a photo contradicts a diary entry so that I can investigate which one is wrong.

**Acceptance criteria:**

1. WHEN a photo attached to a diary entry has an EXIF capture date that differs from the diary entry's date by more than a configurable threshold (default 1 day), THE SYSTEM SHALL produce a finding of type `source-contradiction`.
2. WHEN a photo's EXIF GPS coordinates place it outside the plan area it is linked to by more than a configurable radius (default 500 m), THE SYSTEM SHALL produce a finding of type `source-contradiction`.
3. WHEN a source-contradiction finding is produced, THE SYSTEM SHALL cite both the diary entry and the photo as sources, and describe the specific contradiction (date mismatch or location mismatch).

#### REQ-6.4 — Work without evidence rule

**User story:** As an owner, I want to know when work is recorded in the diary with no photo and no linked plan area so that I can go back and document it.

**Acceptance criteria:**

1. WHEN a diary entry records work performed but has no attached photos and no linked plan area, THE SYSTEM SHALL produce a finding of type `work-without-evidence`.
2. WHEN a diary entry records work performed and has linked plan areas but no attached photos, THE SYSTEM SHALL produce a finding of type `work-without-evidence` with severity `info`.
3. WHEN a work-without-evidence finding is produced, THE SYSTEM SHALL cite the diary entry as the source and describe what is missing (no photo, no plan area, or both).

#### REQ-6.5 — Engine determinism and ordering

**User story:** As an owner, I want the ghost hunt to produce the same results every time I run it on the same data so that I can trust the findings are objective.

**Acceptance criteria:**

1. THE SYSTEM SHALL execute `runGhostHunt()` as a pure function over the project data; the same input SHALL always produce the same findings in the same order.
2. WHEN findings are produced, THE SYSTEM SHALL order them by severity (`cover-up-soon` first, then `covered`, then `info`), and within each severity by rule ID and then by source entry ID, to ensure a stable order.
3. THE SYSTEM SHALL NOT use any random, time-based, or network-derived value in the ghost engine.

#### REQ-6.6 — Finding structure

**User story:** As an owner, I want each finding to be a complete, self-contained record so that I can understand and act on it without looking elsewhere.

**Acceptance criteria:**

1. THE SYSTEM SHALL produce findings with the structure: `{ findingId, ruleId, type, severity, title, description, sources: SourceRef[], whatToDoNow, whyCheaperNow }`.
2. EVERY finding SHALL have `sources` with at least one item. A finding about missing evidence references the check and the plan area it applies to, and the diary days in which the covering work was recorded.
3. THE SYSTEM SHALL NOT produce a finding that cites a source that does not exist in the project data.

---

### 7. Findings view

#### REQ-7.1 — Findings list

**User story:** As an owner, I want to see all ghosts in one list, sorted by urgency, so that I know what to deal with first.

**Acceptance criteria:**

1. WHEN the owner opens the findings screen, THE SYSTEM SHALL display all findings sorted by severity (`cover-up-soon` first, then `covered`, then `info`), and within each severity by the stable order defined in REQ-6.5.
2. WHEN a finding is displayed, THE SYSTEM SHALL show: the finding title, severity badge, affected plan area, and a one-line summary.
3. WHEN the owner clicks a finding, THE SYSTEM SHALL expand it to show the full description, the list of sources, and the "what to do now" recommendation.

#### REQ-7.2 — Source display

**User story:** As an owner, I want each finding to show exactly where its evidence comes from so that I can verify the claim.

**Acceptance criteria:**

1. WHEN a finding's sources are displayed, THE SYSTEM SHALL render each source as a clickable reference: plan sheet + area (links to the plan view), diary entry ID (links to the diary entry), or photo ID (shows the photo thumbnail).
2. WHEN a finding is about missing evidence, THE SYSTEM SHALL display the missing-evidence source as the check name and the plan area, with a note that no diary entry or photo was found.
3. THE SYSTEM SHALL NOT display a finding with zero sources; if the engine produces one, it is a bug and SHALL be caught by tests.

#### REQ-7.3 — "What to do now" recommendation

**User story:** As an owner, I want each finding to tell me what to do now and why it is cheaper now than later so that I can make an informed decision.

**Acceptance criteria:**

1. WHEN a finding is displayed, THE SYSTEM SHALL show the `whatToDoNow` field: one sentence describing the recommended action.
2. WHEN a finding is displayed, THE SYSTEM SHALL show the `whyCheaperNow` field: one sentence explaining why fixing now costs less than fixing after cover-up.
3. THE SYSTEM SHALL phrase recommendations in plain language for a non-engineer, using German construction terms with English explanations where needed.

#### REQ-7.4 — Findings re-run on diary save

**User story:** As an owner, I want findings to update automatically when I save a new diary entry so that I always see the current state of ghosts.

**Acceptance criteria:**

1. WHEN a diary entry is saved, THE SYSTEM SHALL re-run `runGhostHunt()` over the updated project data.
2. WHEN the ghost hunt completes, THE SYSTEM SHALL refresh the findings screen with the new results if it is open, or mark findings as stale if it is not.

---

### 8. Weather per site day

#### REQ-8.1 — Weather fetch

**User story:** As an owner, I want the weather for each site day filled in automatically so that I do not have to type it and the diary is complete.

**Acceptance criteria:**

1. WHEN a diary entry is created for a date that has no weather data yet, THE SYSTEM SHALL fetch historical weather from the Open-Meteo API for the project's location and that date.
2. WHEN weather data is received, THE SYSTEM SHALL store it with the diary entry: temperature (min/max/avg), precipitation, and wind speed.
3. IF the Open-Meteo API is unavailable or returns an error, THE SYSTEM SHALL leave the weather field empty, mark it as "weather unavailable", and allow the owner to type weather manually.

#### REQ-8.2 — Weather display

**User story:** As an owner, I want to see the weather on each diary entry so that I have context for the work done that day.

**Acceptance criteria:**

1. WHEN a diary entry with weather data is displayed, THE SYSTEM SHALL show the temperature range, precipitation, and wind speed in a weather summary line.
2. WHEN a diary entry has manually entered weather, THE SYSTEM SHALL label it as "manual entry" to distinguish it from API-sourced data.

---

### 9. Export and import

#### REQ-9.1 — Export project

**User story:** As an owner, I want to export my entire project as a single file set so that I can archive it or share it with a professional.

**Acceptance criteria:**

1. WHEN the owner chooses to export, THE SYSTEM SHALL produce a JSON file containing: project metadata, plan sheets, areas, the full diary with hash chain, photo metadata (IDs, EXIF, plan-area links — not blobs), checklist, and the last ghost-hunt findings.
2. WHEN the owner chooses to export, THE SYSTEM SHALL produce a ZIP file containing all photo blobs, named by photo ID.
3. WHEN the export is generated, THE SYSTEM SHALL run hash chain verification first and abort with a warning if verification fails (per REQ-2.4).

#### REQ-9.2 — Import project

**User story:** As an owner, I want to import a previously exported project so that I can restore my data on a new device.

**Acceptance criteria:**

1. WHEN the owner selects a JSON file and a photos ZIP for import, THE SYSTEM SHALL parse the JSON, validate the hash chain, and load all data into IndexedDB.
2. IF the imported hash chain verification fails, THE SYSTEM SHALL warn the owner and ask whether to proceed or abort.
3. WHEN the photos ZIP is imported, THE SYSTEM SHALL extract each image by photo ID and link it to the imported photo metadata.

#### REQ-9.3 — Round-trip integrity

**User story:** As an owner, I want an exported and re-imported project to be identical so that I can trust the archive format.

**Acceptance criteria:**

1. WHEN a project is exported and re-imported, THE SYSTEM SHALL preserve all diary entries, hash values, photo metadata, plan areas, and checklist items without loss.
2. WHEN an imported project is re-exported, THE SYSTEM SHALL produce a byte-identical JSON serialisation (excluding export timestamp) to the original export.

---

### 10. Bundled demo project

#### REQ-10.1 — Demo content

**User story:** As a judge or new user, I want a bundled demo project so that I can explore the full workflow without setting up my own data.

**Acceptance criteria:**

1. THE SYSTEM SHALL bundle a demo project as static files in `public/demo/`: a project JSON, plan PDFs, and ~30 photos with EXIF metadata.
2. THE demo project SHALL contain ~20 diary days covering a small apartment renovation with realistic entries.
3. THE demo project SHALL contain planted, realistic ghosts: (a) a missing vapour-barrier photo before drywall installation, (b) a socket moved vs plan, (c) screed poured with no pipe pressure-test entry, (d) a window installed without sealing-tape photo.
4. THE SYSTEM SHALL clearly label the demo project as "Demo — sample data" in the UI so that users do not confuse it with real project data.

#### REQ-10.2 — Demo checklist and norm references

**User story:** As a judge, I want the demo project to include a realistic cover-up checklist with norm references so that I can see how the ghost engine works end-to-end.

**Acceptance criteria:**

1. THE demo project SHALL include a cover-up checklist with at least 6 checks covering typical renovation cover-up points: pipework pressure test, vapour barrier inspection, insulation check, sealing tape at windows, electrical junction boxes, and underfloor heating loop test.
2. THE demo checklist SHALL include at least 2 checks with norm references (document, edition, issuer, review date) and at least 1 owner-defined check with no norm reference.
3. THE demo project SHALL NOT include any numeric norm values; references name documents only.

#### REQ-10.3 — Demo loading

**User story:** As a new user, I want to load the demo project with one click so that I can try the application immediately.

**Acceptance criteria:**

1. WHEN the application starts with no project loaded, THE SYSTEM SHALL offer a "Load demo project" button on the home screen.
2. WHEN the owner clicks "Load demo project", THE SYSTEM SHALL load the bundled project JSON, render the plan sheets, and run the initial ghost hunt.
3. WHEN the demo project is loaded, THE SYSTEM SHALL pre-populate IndexedDB with all demo data so that the owner can interact with diary, photos, and findings as if the data were real.

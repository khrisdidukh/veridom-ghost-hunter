# Design — Ghost Hunter

## 1. Architecture overview

The application is a single-page React app that runs entirely in the browser. There is no backend server, no server-side state, and no network calls except the Open-Meteo historical weather API. All project data, photo blobs, and diary entries live in IndexedDB on the device.

```
┌────────────────────────────────────────────────────────────┐
│                       UI layer (React)                      │
│   Diary · Plan · Ghosts · Evidence · Settings (export/import)│
└──────┬──────────────────────────────────────┬─────────────┘
       │ reads / writes via hooks               │ events (diary-saved)
┌──────▼─────────────┐                ┌─────────▼────────────┐
│  Adapters (side     │                │  Ghost engine         │
│  effects only)      │                │  (pure TS functions)  │
│  storage · exif ·   │                │  rules/*.ts            │
│  weather · speech   │                │  runGhostHunt()       │
└──────┬─────────────┘                └─────────┬────────────┘
       │                                          │
┌──────▼──────────────────────────────────────────▼──────────┐
│              Domain model (src/domain/types.ts)              │
│   Project · PlanSheet · Area · DiaryEntry · Photo ·          │
│   Check · Finding · SourceRef                                │
└──────────────────────────────────────────────────────────────┘
```

### Layering rules

- **`src/domain/`** — TypeScript types and constants only. No logic, no side effects. Every other layer imports from here.
- **`src/engine/`** — pure functions. Input: `Project` (or a slice of it). Output: `Finding[]` or a verification result. No imports from `adapters/` or `ui/`. Deterministic: same input → same output, same order, always.
- **`src/diary/`** — hash-chain construction and verification, entry builder, correction creation. Pure functions except for the WebCrypto call, which is wrapped behind an injectable `Sha256` interface so tests can substitute a synchronous hash.
- **`src/adapters/`** — the only place side effects live: IndexedDB read/write, EXIF parsing, weather fetch, speech recognition. Each adapter exposes a small interface; the UI depends on the interface, not the implementation.
- **`src/ui/`** — React components and screens. Depends on domain types, engine results, and adapter interfaces. No direct WebCrypto, no direct `indexedDB`, no direct `fetch`.

### Data flow

1. User creates a diary entry in the UI.
2. UI calls the diary entry builder (pure) to produce a `DiaryEntry` with `hash` and `previousHash`.
3. The storage adapter persists the entry to IndexedDB and returns the updated `Project` snapshot.
4. A "diary-saved" event fires; the engine runs `runGhostHunt(project)` and the findings screen refreshes (or is marked stale).
5. On load, the storage adapter reads the project from IndexedDB and the diary module verifies the hash chain.

### Build and tooling

- **Vite** dev server and build. Build output is a static `dist/` folder deployable to any static host.
- **Vitest** for unit and property-based tests. The engine and hash-chain tests run in Node (jsdom or happy-dom environment only when DOM APIs are needed; pure-logic tests need no DOM).
- **fast-check** for property-based testing of the engine, hash chain, and serialisation.

---

## 2. Data model

All types live in `src/domain/types.ts`. Dates are ISO 8601 strings. IDs are UUIDv4 strings unless noted. Coordinates are decimal degrees (`number`). Polygons are arrays of `{ x, y }` points in PDF page space (pixels at a reference DPI, see §4.2).

```typescript
// ── Roles ────────────────────────────────────────────────
type AuthorRole = "owner" | "contractor";

// ── Norm reference (never carries a numeric value) ───────
interface NormReference {
  document: string;       // e.g. "ÖNORM B 2110"
  edition: string;         // e.g. "2023"
  issuer: string;          // e.g. "Austrian Standards International"
  reviewedAt: string;     // ISO 8601 date
  url?: string;            // optional link to the document page
}

// ── Plan ─────────────────────────────────────────────────
interface Point { x: number; y: number }

interface Area {
  areaId: string;
  label: string;           // e.g. "Ground floor — Bathroom"
  polygon: Point[];        // vertices in PDF page coordinates
  fillColour: string;      // CSS colour, e.g. "#3b82f640"
}

interface PlanSheet {
  sheetId: string;
  sheetNumber: string;     // e.g. "A.01"
  title: string;           // e.g. "Ground floor plan"
  pdfFileName: string;     // path relative to public/demo or import root
  areas: Area[];
}

// ── Photos ───────────────────────────────────────────────
interface PhotoMeta {
  photoId: string;
  fileName: string;        // original file name
  capturedAt?: string;     // ISO 8601 from EXIF; undefined if absent
  capturedAtSource: "exif" | "import";
  gps?: { lat: number; lng: number };
  areaIds: string[];       // assigned plan areas
  width: number;            // image pixel dimensions
  height: number;
  importedAt: string;      // ISO 8601 timestamp of import
}

// ── Weather ─────────────────────────────────────────────
interface Weather {
  temperatureMin: number;
  temperatureMax: number;
  temperatureAvg: number;
  precipitation: number;   // mm
  windSpeed: number;       // km/h
  source: "open-meteo" | "manual";
}

// ── Diary entries ────────────────────────────────────────
interface DiaryEntry {
  entryId: string;
  date: string;            // ISO 8601 date (the site day)
  createdAt: string;      // ISO 8601 timestamp (when the record was saved)
  author: AuthorRole;
  personnel: string;      // who was on site
  workPerformed: string;
  deliveries: string;
  problems: string;
  note: string;
  areaIds: string[];      // linked plan areas
  photoIds: string[];     // linked photos
  weather?: Weather;
  correctionOf?: string;  // entryId of the entry this corrects
  previousHash: string;    // hash of the preceding entry ("genesis" for first)
  hash: string;            // SHA-256 of this entry's canonical content
}

// A Correction is not a separate type — it is a DiaryEntry whose
// `correctionOf` field is set. The original entry is never mutated.
// `Correction` exists only as a documentation alias:
type Correction = DiaryEntry & { correctionOf: string };

// ── Cover-up checklist ───────────────────────────────────
interface Check {
  checkId: string;
  description: string;    // plain-language description of what to verify
  planAreaId: string;      // target plan area
  coveringWork: string;   // what work will hide it, e.g. "Screed pour"
  reference?: NormReference; // undefined ⇒ owner-defined check
}

// ── Findings ─────────────────────────────────────────────
type Severity = "cover-up-soon" | "covered" | "info";

type SourceRef =
  | { kind: "plan"; sheetId: string; areaId: string }
  | { kind: "diary"; entryId: string }
  | { kind: "photo"; photoId: string }
  | { kind: "check"; checkId: string };

interface Finding {
  findingId: string;      // deterministic: `${ruleId}:${stableKey}`
  ruleId: string;
  type: string;            // e.g. "plan-deviation"
  severity: Severity;
  title: string;           // one-line headline
  description: string;     // paragraph with evidence summary
  sources: SourceRef[];    // ≥ 1 item, every item exists in project
  whatToDoNow: string;    // one sentence
  whyCheaperNow: string;  // one sentence
}

// ── Chain verification result ────────────────────────────
interface ChainVerification {
  ok: boolean;
  tamperedEntries: string[]; // entryIds whose stored hash ≠ recomputed
  brokenLinks: { entryId: string; expected: string; actual: string }[];
}

// ── Project (the full data set) ──────────────────────────
interface ProjectMeta {
  projectId: string;
  name: string;
  location: { lat: number; lng: number; label: string }; // for weather + GPS checks
  isDemo: boolean;
  createdAt: string;
}

interface Project {
  meta: ProjectMeta;
  planSheets: PlanSheet[];
  entries: DiaryEntry[];         // ordered by createdAt ascending
  photos: PhotoMeta[];           // metadata only; blobs in separate store
  checks: Check[];
  findings: Finding[];           // last runGhostHunt() result, cached
}
```

### Why `Correction` is not a separate interface

REQ-2.3 requires that a correction is a new diary entry that references the original. Making it a type alias (`DiaryEntry & { correctionOf: string }`) keeps the hash chain uniform — every entry is hashed and chained identically, whether or not it corrects another entry. A separate type would force branching in the chain logic and invite bugs where corrections skip chaining.

---

## 3. Hash-chain algorithm

### 3.1 Canonical serialisation

The hash is computed over a deterministic JSON serialisation of the entry's *content* — all fields except `hash` and `previousHash`. This ensures the chain is self-referential: changing any content field of any entry invalidates its own hash and every subsequent entry's `previousHash` link.

```typescript
// src/diary/canonical.ts

function canonicalContent(entry: DiaryEntry): string {
  const { hash: _h, previousHash: _p, ...content } = entry;
  return stableStringify(content);
}
```

`stableStringify` produces a deterministic JSON string:
1. Recursively sort object keys alphabetically (Unicode code-point order).
2. No whitespace, no trailing newline.
3. Arrays keep their element order (order is meaningful for `areaIds`, `photoIds`).
4. `undefined` fields are omitted; `null` is preserved.
5. Numbers are serialised as-is (JS `JSON.stringify` is deterministic for finite numbers).
6. Strings are UTF-8 encoded.

This is equivalent to a hand-rolled canonical JSON; the widely available `fast-json-stable-stringify` package satisfies the same contract. Either is acceptable; the implementation must be pinned and tested.

### 3.2 SHA-256 via WebCrypto

```typescript
// src/diary/hash.ts
interface Sha256 {
  hash(data: string): Promise<string>; // returns hex digest
}

const webCryptoSha256: Sha256 = {
  async hash(data) {
    const buf = await crypto.subtle.digest("SHA-256",
      new TextEncoder().encode(data));
    return [...new Uint8Array(buf)]
      .map(b => b.toString(16).padStart(2, "0")).join("");
  }
};
```

The `Sha256` interface lets tests inject a synchronous fake hash (e.g. a simple counter or `djb2`) so property tests run without async overhead.

### 3.3 Building an entry

```typescript
// src/diary/entryBuilder.ts

async function buildEntry(
  input: EntryInput,
  previousEntry: DiaryEntry | null,
  hashFn: Sha256
): Promise<DiaryEntry> {
  const entryId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const previousHash = previousEntry?.hash ?? "genesis";

  const partial: Omit<DiaryEntry, "hash"> = {
    entryId,
    createdAt,
    author: input.author,
    date: input.date,
    personnel: input.personnel,
    workPerformed: input.workPerformed,
    deliveries: input.deliveries,
    problems: input.problems,
    note: input.note,
    areaIds: [...input.areaIds].sort(),
    photoIds: [...input.photoIds].sort(),
    weather: input.weather,
    correctionOf: input.correctionOf,
    previousHash,
  };

  const hash = await hashFn.hash(canonicalContent(partial as DiaryEntry));
  return { ...partial, hash } as DiaryEntry;
}
```

Edge cases:
- **First entry:** `previousEntry` is `null` → `previousHash = "genesis"`.
- **Correction:** identical to a normal entry; `correctionOf` is just another content field, included in the hash.
- **`areaIds` / `photoIds` sorted before hashing:** the order of links is not semantically meaningful, so sorting prevents the same set of links from producing different hashes.

### 3.4 Verification

```typescript
// src/diary/verifyChain.ts

async function verifyChain(
  entries: DiaryEntry[],
  hashFn: Sha256
): Promise<ChainVerification> {
  const tampered: string[] = [];
  const broken: { entryId: string; expected: string; actual: string }[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const recomputed = await hashFn.hash(canonicalContent(entry));
    if (recomputed !== entry.hash) tampered.push(entry.entryId);

    const expectedPrev = i === 0 ? "genesis" : entries[i - 1].hash;
    if (entry.previousHash !== expectedPrev) {
      broken.push({ entryId: entry.entryId, expected: expectedPrev, actual: entry.previousHash });
    }
  }
  return { ok: tampered.length === 0 && broken.length === 0, tamperedEntries: tampered, brokenLinks: broken };
}
```

Edge cases:
- **Empty chain:** returns `{ ok: true, ... }`.
- **Single entry with `previousHash !== "genesis"`:** `broken` has one item; `ok` is false.
- **Corrupted entry in the middle:** its own hash mismatches (tampered), and the *next* entry's `previousHash` no longer points to a valid hash, so the chain is also broken at that link. Both are reported.
- **Out-of-order entries (sorted by wrong key):** `verifyChain` expects entries in chain order (`createdAt` ascending, which equals insertion order). The storage adapter returns them sorted; verification does not re-sort.

### 3.5 Corrections

A correction is created by calling `buildEntry` with `correctionOf` set to the original entry's ID. The correction is appended to the chain like any entry. The original entry's `hash` and `previousHash` never change.

Display logic (UI) queries the set of `correctionOf` references to mark originals as superseded. The engine treats superseded entries as still-present evidence — a correction does not erase the original; it adds a newer statement. Rules that compare "what was built" prefer the correction when both exist (see §4.1).

---

## 4. Ghost rules

Each rule lives in `src/engine/rules/<ruleId>.ts` and exports:

```typescript
interface GhostRule {
  id: string;
  title: string;
  run(project: Project): Finding[];
}
```

`runGhostHunt()` imports all rules, calls each `run(project)`, concatenates results in a fixed rule order (`plan-deviation`, `missing-evidence-before-coverup`, `source-contradiction`, `work-without-evidence`), then sorts the combined list by severity (`cover-up-soon` < `covered` < `info`), and within each severity by `ruleId` then by the first diary-entry source ID (or check ID if no diary source). This yields a total, stable order.

### Finding ID stability

`findingId = ${ruleId}:${stableKey}` where `stableKey` is derived from the finding's sources (e.g. `areaId:entryId`). This makes IDs deterministic so that a re-run that produces the same finding yields the same ID, enabling the UI to diff old and new findings.

### 4.1 Plan deviation (`plan-deviation`)

**Purpose:** detect work recorded in the diary that differs from the plan for the same area.

**Inputs:**
- `project.planSheets[].areas` — the planned rooms/zones.
- `project.entries` — diary entries with `areaIds` and `workPerformed`.
- `project.entries` corrections: when an entry has a correction, the correction's `workPerformed` supersedes the original's.

**Algorithm:**

1. Build a map `latestWorkByArea: Map<areaId, DiaryEntry>` — for each area, the entry with the latest `createdAt` that mentions that area in `areaIds` and has non-empty `workPerformed`. If that entry is itself corrected, use the correction's `workPerformed` instead.
2. For each area that has a planned component description (stored in the project JSON as a free-text `plannedWork` field on the area — an optional extension of `Area`; if absent, the rule skips the area):
   a. Compare `latestWork.workPerformed` to `area.plannedWork` using a keyword/phrase overlap check: if the diary mentions a different position, material, or dimension keyword than the plan, flag a deviation. The comparison is heuristic text matching (not LLM): the rule looks for explicit "deviation markers" in the diary such as "moved", "changed", "statt" (German for "instead of"), "abweichend", or a mismatch between planned and actual component keywords.
   b. If a deviation is detected, produce a finding.
3. Severity:
   - Look up the check (if any) whose `planAreaId` matches this area and whose `coveringWork` is recorded as done → `covered`.
   - If the covering work is scheduled or started but not done → `cover-up-soon`.
   - If no covering work is relevant → `info`.

**Outputs:** findings of type `plan-deviation`.

**Sources:** `{ kind: "plan", sheetId, areaId }` and `{ kind: "diary", entryId }`.

**Edge cases:**
- Area has no `plannedWork` → skip (no baseline to compare).
- No diary entry mentions the area → no deviation finding (the *missing* work is a different rule's concern).
- Entry has a correction → use the correction; cite the correction entry as the source, not the original.
- Diary uses German term with English explanation (e.g. "Steckdose moved from north wall to east wall") → the rule matches on the English keyword "moved" plus the component.

### 4.2 Missing evidence before cover-up (`missing-evidence-before-coverup`)

**Purpose:** detect a required check that has no evidence (no diary entry, no photo) before the covering work is done.

**Inputs:**
- `project.checks` — the cover-up checklist.
- `project.entries` — diary entries (to find when covering work was recorded).
- `project.photos` — photos linked to the check's area.

**Algorithm:**

1. For each `check` in `project.checks`:
   a. Find the diary entry that records the `check.coveringWork` on `check.planAreaId`. Match: entry has `check.planAreaId` in `areaIds` and `workPerformed` contains the covering-work keyword (e.g. "screed", "drywall", "Estrich", "Gipskarton").
   b. If such a covering entry exists (covering work started or done):
      i. Look for *evidence of the check itself*: any diary entry whose `workPerformed` or `note` mentions the check's `description` keyword and whose `date` is on or before the covering entry's date, OR any photo linked to `check.planAreaId` with `capturedAt` on or before the covering date.
      ii. If no evidence is found → produce a finding.
   c. If the covering work is *scheduled* (a diary entry mentions it as planned but not done — keyword "geplant" / "scheduled" / "folgende Woche") but not started → also produce a finding with `cover-up-soon`.
2. Severity:
   - Covering work done → `covered`.
   - Covering work started or scheduled but not done → `cover-up-soon`.
   - Covering work not yet mentioned → no finding (too early).

**Outputs:** findings of type `missing-evidence-before-coverup`.

**Sources:** `{ kind: "check", checkId }`, `{ kind: "plan", sheetId, areaId }`, and `{ kind: "diary", entryId }` (the covering-work entry). Even though the evidence is *missing*, the finding cites the check and the covering-work entry — the "no evidence" is described in the finding text, not left as silence.

**Edge cases:**
- Check has no matching covering entry → no finding (the covering work hasn't happened yet).
- Multiple entries record covering work → use the earliest.
- Photo exists but is dated *after* the covering work → does not count as before-cover-up evidence; finding still produced.
- Check references a non-existent area → skip and log a data-integrity warning (the check should not exist, but the engine must not crash).

### 4.3 Source contradiction (`source-contradiction`)

**Purpose:** detect a photo whose EXIF date or GPS contradicts the diary entry it is linked to.

**Inputs:**
- `project.entries` with `photoIds`.
- `project.photos` with `capturedAt` and `gps`.

**Algorithm:**

1. For each diary entry `e` with at least one photo:
   a. For each `photoId` in `e.photoIds`:
      i. Look up the photo `p`.
      ii. **Date check:** if `p.capturedAt` exists and `p.capturedAtSource === "exif"`, compute `|date(p.capturedAt) − date(e.date)|` in days. If > `thresholdDays` (default 1), produce a finding describing the date mismatch.
      iii. **Location check:** if `p.gps` exists and the entry has a linked area with a known GPS (derived from the project location, since plan areas are polygons in PDF space, not geographic — the project's single `location` GPS is the proxy for all areas unless per-area GPS is defined), compute the haversine distance. If > `radiusM` (default 500), produce a finding. *(Note: plan areas are polygons in PDF page space and have no inherent GPS; the contradiction check on GPS is only meaningful when the project defines area-level GPS overrides, which is optional. In the common case, only the date check fires.)*
2. Severity: `info` (a contradiction is advisory — the owner must investigate which source is wrong).

**Outputs:** findings of type `source-contradiction`.

**Sources:** `{ kind: "diary", entryId }` and `{ kind: "photo", photoId }`.

**Edge cases:**
- Photo has no EXIF date (`capturedAtSource === "import"`) → skip date check (no contradiction possible; the date is not authoritative).
- Photo is linked to multiple diary entries → check against each.
- Threshold/radius are configurable in the project JSON (`engineConfig.dateThresholdDays`, `engineConfig.gpsRadiusM`).

### 4.4 Work without evidence (`work-without-evidence`)

**Purpose:** detect a diary entry that records work but has no photos and/or no linked plan area.

**Inputs:** `project.entries`.

**Algorithm:**

1. For each entry `e` where `workPerformed` is non-empty:
   a. `hasPhoto = e.photoIds.length > 0`
   b. `hasArea = e.areaIds.length > 0`
   c. If `!hasPhoto && !hasArea` → finding: "work recorded with no photo and no plan area", severity `info`.
   d. If `hasArea && !hasPhoto` → finding: "work recorded with no photo", severity `info`.
   e. If `!hasArea && hasPhoto` → finding: "work recorded with no plan area", severity `info`.
   f. If `hasPhoto && hasArea` → no finding.
2. Skip entries that are corrections of another entry (corrections inherit the original's evidence concern only if the correction itself lacks evidence — but to avoid noise, the rule checks the *effective* entry, which is the correction; the original is superseded).

**Outputs:** findings of type `work-without-evidence`.

**Sources:** `{ kind: "diary", entryId }`.

**Edge cases:**
- Entry with empty `workPerformed` (e.g. a weather-only or delivery-only day) → skip.
- Correction entry → evaluated on its own merits; if the correction adds the missing photo, no finding.

### 4.5 Engine ordering and determinism (`runGhostHunt`)

```typescript
// src/engine/runGhostHunt.ts

const RULE_ORDER = ["plan-deviation", "missing-evidence-before-coverup",
  "source-contradiction", "work-without-evidence"] as const;

const SEVERITY_RANK: Record<Severity, number> = {
  "cover-up-soon": 0, "covered": 1, "info": 2,
};

function runGhostHunt(project: Project): Finding[] {
  const byRule = RULE_ORDER.map(id => rules[id].run(project));
  return byRule.flat()
    .sort((a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      a.ruleId.localeCompare(b.ruleId) ||
      firstDiaryOrCheckId(a).localeCompare(firstDiaryOrCheckId(b))
    );
}
```

`runGhostHunt` is a pure function: it reads only `project`, uses no `Date.now()`, no `Math.random()`, no network. The same `project` object always yields the same `Finding[]` in the same order.

---

## 5. UI screens and navigation

The app is a single-page application with a left-hand navigation rail and a main content area. Four primary screens plus settings.

```
┌─────────┬──────────────────────────────────────────────┐
│  Nav    │            Main content                        │
│         │                                                │
│ ▣ Diary │                                                │
│ ▣ Plan  │                                                │
│ ▣ Ghosts│                                                │
│ ▣ Ev.   │                                                │
│ ⚙ Set.  │                                                │
└─────────┴────────────────────────────────────────────────┘
```

### 5.1 Diary screen

- **Left column:** list of diary entries (newest first), each showing date, author badge (owner/contractor), one-line work summary. Entries flagged `tampered` or `broken` show a red warning badge. Corrected entries show a "superseded" badge; corrections show "corrects #ID".
- **Right column (form):** the entry editor. Fields: date, personnel, work performed, deliveries, problems, note, area selector (multi-select from plan areas), photo attach (by photo ID / thumbnail picker), weather summary (auto-filled, editable).
- **Voice button:** shown if Web Speech API available; hidden with a hint if not. While active: live transcript and stop button.
- **Save:** builds the entry (hash chain), persists to IndexedDB, fires `diary-saved` event → re-run ghost hunt.
- **Correct button** (on an existing entry): opens the form pre-filled with the original's content, sets `correctionOf`, saves as a new entry.

### 5.2 Plan screen

- Sheet selector (tabs or dropdown) listing all `PlanSheet`s.
- PDF rendered via `pdfjs-dist` with zoom/pan.
- Area polygons overlaid as SVG on top of the rendered page. Each polygon has a label and fill colour.
- Clicking an area highlights it and shows a side panel listing linked diary entries and photos.
- If a sheet has no areas, show a hint.

### 5.3 Ghosts screen (findings)

- Findings list, sorted by severity then stable order (REQ-7.1).
- Each finding row: severity badge (red for `cover-up-soon`, amber for `covered`, grey for `info`), title, affected area, one-line summary.
- Click to expand: full description, sources (clickable: plan → plan screen; diary → diary entry; photo → thumbnail modal), `whatToDoNow`, `whyCheaperNow`.
- Stale indicator: if findings were not re-run since the last diary save, show "Findings may be stale — [Re-run]".
- A "Re-run ghost hunt" button for manual refresh.

### 5.4 Evidence screen

- A cross-reference view: for each plan area, show linked diary entries and photos in a grid. Useful for the owner to see coverage at a glance.
- Photo gallery with EXIF info (capture date, GPS, assigned areas).
- This screen is read-only; editing happens in Diary and Plan.

### 5.5 Settings

- Export project (JSON + photos ZIP).
- Import project (JSON + ZIP).
- Load demo project.
- Chain verification status (ok / tampered / broken) with a "Verify now" button.

### 5.6 Navigation and state

- React Router (or a simple state-based router) with four routes: `/diary`, `/plan`, `/ghosts`, `/evidence`, plus `/settings`.
- Global state: the current `Project` (loaded from IndexedDB on startup) and the last `ChainVerification`. Provided via React context.
- `diary-saved` is an in-memory event (a simple callback or a state bump); it triggers `runGhostHunt` and updates the findings context.

---

## 6. Adapters

### 6.1 IndexedDB storage (`src/adapters/storage.ts`)

Two object stores in a single database (`veridom-ghost-hunter`):
- `project` — the `Project` JSON (key: `meta.projectId`). Stored as a single record for simplicity.
- `photos` — photo blobs keyed by `photoId`. Store as `Blob` objects.

Interface:

```typescript
interface Storage {
  loadProject(): Promise<Project | null>;
  saveProject(project: Project): Promise<void>;
  getPhotoBlob(photoId: string): Promise<Blob | null>;
  putPhotoBlob(photoId: string, blob: Blob): Promise<void>;
  getAllPhotoIds(): Promise<string[]>;
  deletePhotoBlob(photoId: string): Promise<void>;
}
```

On load: read the project record, sort entries by `createdAt`, run `verifyChain`, attach the verification result to the app state.

### 6.2 EXIF (`src/adapters/exif.ts`)

Uses `exifr` to extract `DateTimeOriginal`, `GPSLatitude`, `GPSLongitude` from an image `File` or `Blob`.

```typescript
interface ExifAdapter {
  extract(blob: Blob): Promise<{ capturedAt?: string; gps?: { lat: number; lng: number } }>;
}
```

`capturedAt` is converted to ISO 8601. If EXIF date is absent, return `capturedAt: undefined` — the caller sets `capturedAtSource: "import"` and uses the import timestamp.

### 6.3 Open-Meteo weather (`src/adapters/weather.ts`)

```typescript
interface WeatherAdapter {
  fetch(date: string, lat: number, lng: number): Promise<Weather | null>;
}
```

Calls `https://archive-api.open-meteo.com/v1/archive` with `latitude`, `longitude`, `start_date`, `end_date` (same date), `daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,windspeed_10m_max`, `timezone=Europe/Vienna`.

- On success: map the response to `Weather` with `source: "open-meteo"`.
- On error (network, non-200, parse failure): return `null`. The UI leaves `weather` empty and marks it "weather unavailable", allowing manual entry (REQ-8.1 AC3).
- The adapter is the only place `fetch` is called. It is injectable so tests can mock it.

### 6.4 Web Speech (`src/adapters/speech.ts`)

```typescript
interface SpeechAdapter {
  isAvailable(): boolean;
  start(onTranscript: (text: string, isFinal: boolean) => void): void;
  stop(): void;
}
```

Wraps `window.SpeechRecognition` / `window.webkitSpeechRecognition`. Sets `lang` to `"de-AT"` by default (configurable). `isAvailable()` checks for the API. The UI uses it to show/hide the voice button (REQ-1.2 AC2). Live interim results call `onTranscript` with `isFinal: false`; final results with `isFinal: true`.

### 6.5 Adapter dependency injection

Each adapter interface is injected into the UI via a React context (`AdapterContext`). In production, the context provides the real implementations. In tests, a fake context provides in-memory or synchronous fakes. This keeps the UI decoupled from concrete side-effect APIs.

---

## 7. Error handling

### 7.1 Principle

The app must never crash on corrupt or partial data. Every adapter call and engine run is wrapped so that errors are caught, logged, and surfaced as user-readable messages. The engine (pure functions) should never throw on well-formed data; if it does, the bug is caught by tests.

### 7.2 Specific scenarios

| Scenario | Handling |
|----------|----------|
| IndexedDB unavailable (private mode, quota) | Show a banner: "Storage unavailable — changes will not be saved." The UI still works in-memory for the session. |
| PDF rendering fails for a sheet | Show an error card on the plan screen: "Could not render sheet A.01: <reason>." Other sheets still render. |
| EXIF extraction fails | Photo is still imported; `capturedAt` is `undefined`, `capturedAtSource: "import"`. No crash. |
| Open-Meteo fetch fails | Weather field left empty, marked "weather unavailable", manual entry allowed (REQ-8.1 AC3). |
| Web Speech unavailable | Voice button hidden, hint shown (REQ-1.2 AC2). |
| Hash chain verification fails on load | Show a modal warning listing tampered/broken entry IDs. Allow the user to proceed read-only or export for forensics. |
| Hash chain fails on export | Abort export, show list of broken entries (REQ-2.4). |
| Import JSON parse fails | Show "Could not read project file: <reason>" and abort. |
| Import hash chain fails | Warn and ask to proceed or abort (REQ-9.2 AC2). |
| Engine rule throws unexpectedly | `runGhostHunt` catches per-rule, logs the error, and returns findings from the rules that succeeded plus a synthetic `info` finding: "Rule X could not run: <error>." The app stays usable. |
| Finding cites a non-existent source | This is a bug; the property test catches it. At runtime, `runGhostHunt` validates every finding's sources against the project and drops invalid findings with a console warning. |

### 7.3 No silent failures

Every caught error is surfaced to the user (banner, modal, inline message) and to the console. The app never swallows an error without at least logging it.

---

## 8. Correctness properties (fast-check)

These properties are verified with `fast-check` property-based tests in `tests/property/`. Each property is a pure function over generated inputs; no DOM or network.

### P1 — Chain verifies iff untouched

**Generator:** a sequence of `EntryInput` objects (random content, 1–50 entries).

**Property:**
```
buildChain(inputs) → entries
verifyChain(entries) .ok === true

mutate any entry's content field → entries'
verifyChain(entries') .ok === false
```

*If the chain was built by `buildEntry` and not modified, verification always passes. If any content field of any entry is changed after building, verification fails.* This is the core integrity guarantee (REQ-2.1, REQ-2.2).

### P2 — Every finding cites existing sources

**Generator:** a random valid `Project` (plan sheets, entries with valid area/photo references, checks with valid area references, photos).

**Property:**
```
findings = runGhostHunt(project)
∀ f ∈ findings:
  f.sources.length ≥ 1
  ∀ s ∈ f.sources:
    s exists in project (plan area, diary entry, photo, or check by ID)
```

*No finding is ever produced with zero sources or with a source that does not exist in the project.* (REQ-6.6 AC2, AC3; evidence-rules.md.)

### P3 — Engine is deterministic and order-stable

**Generator:** a random valid `Project`.

**Property:**
```
f1 = runGhostHunt(project)
f2 = runGhostHunt(project)
f1 === f2  (deep equal, including order)

// shuffled input entries/photos/checks (same set, different array order)
shuffled = { ...project, entries: shuffle(project.entries), photos: shuffle(project.photos), checks: shuffle(project.checks) }
f3 = runGhostHunt(shuffled)
f3 === f1  (same findings, same order)
```

*The engine output does not depend on the order of input arrays or on call count.* (REQ-6.5.)

### P4 — Corrections never mutate originals

**Generator:** a chain with at least one entry `e`, then a correction `c` of `e`.

**Property:**
```
entriesBefore = [...chain]
c = buildCorrection(e, chain)
chain' = [...chain, c]
verifyChain(chain').ok === true
entriesBefore.every((entry, i) => entry === chain'[i])  // original entries unchanged
e.hash === chain'[0].hash  // specifically the corrected entry is unchanged
```

*Adding a correction does not change any existing entry's hash, content, or position, and the chain remains valid.* (REQ-2.3.)

### P5 — Canonical serialisation is stable

**Generator:** a random `DiaryEntry`.

**Property:**
```
canonicalContent(entry) === canonicalContent(JSON.parse(canonicalContent(entry)))
```

*Serialising and re-parsing produces the same string — the serialisation is idempotent and order-independent.* This underpins P1.

### P6 — Round-trip export/import preserves data

**Generator:** a random valid `Project`.

**Property:**
```
exported = serializeForExport(project)
reimported = parseImport(exported)
reimported.entries === project.entries  (hashes included)
reimported.photos === project.photos
reimported.checks === project.checks
verifyChain(reimported.entries).ok === true
```

*Export and re-import preserves all data including hashes, and the re-imported chain verifies.* (REQ-9.3.)

### P7 — Severity ordering is respected

**Generator:** a random valid `Project` that produces findings of multiple severities.

**Property:**
```
findings = runGhostHunt(project)
findings is sorted by severity rank (cover-up-soon < covered < info),
  then by ruleId, then by source key.
```

*The output order always follows the defined sort, regardless of which rules produce findings first.* (REQ-6.5 AC2.)

### Test strategy

- Generators use `fast-check` arbitraries with constraints that keep data realistic (dates in 2024–2025, 1–10 areas, 0–50 entries, 0–30 photos).
- A shared `fcProject()` arbitrary builds a valid `Project` with internally consistent references (entries only reference areas/photos that exist in the project).
- Each property runs 1000 iterations by default (fast-check default is 100; we bump it for integrity properties).
- Properties that need a hash function use a synchronous fake `Sha256` (e.g. `djb2` string hash) to avoid async in fast-check; the real WebCrypto path is tested separately with a few integration tests.

---

## 9. Demo data design

The demo project is a small apartment renovation in Klosterneuburg, Lower Austria (lat 48.305, lng 16.343). It is bundled as static files in `public/demo/` and loaded into IndexedDB on "Load demo project".

### 9.1 Project setup

- **Project:** "Demo — Klosterneuburg Apartment Renovation", `isDemo: true`.
- **Location:** Klosterneuburg (for weather + GPS contradiction checks).
- **Plan sheets:** 2 sheets from a sample floor plan PDF:
  - Sheet A.01 "Ground floor plan" with areas: Living room, Bathroom, Kitchen, Hallway.
  - Sheet A.02 "Electrical plan" with areas: Living room sockets, Bathroom outlets.
- **Areas:** 6–8 polygons drawn in PDF page coordinates.
- **~20 diary days** from Sept–Nov 2025, realistic entries (demolition, plumbing, electrical, screed, drywall, window installation).

### 9.2 Photos

- ~30 photos with EXIF metadata (capture dates matching diary days, some with GPS near Klosterneuburg).
- Stored as JPEGs in `public/demo/photos/`, referenced by `photoId` in the project JSON.
- Some photos intentionally have dates or GPS that create contradictions (see ghosts below).

### 9.3 Cover-up checklist (≥ 6 checks)

| Check | Area | Covering work | Norm ref |
|-------|------|---------------|----------|
| Pipework pressure test | Bathroom | Screed pour | ÖNORM B 2110, 2023, ASI |
| Vapour barrier inspection | Living room | Drywall (Gipskarton) | DIN 4108-2, 2022, DIN |
| Insulation check | Living room | Drywall | DIN 4108-2, 2022, DIN |
| Sealing tape at windows | Living room | Window frame cover | Owner-defined (no norm) |
| Electrical junction boxes | Living room sockets | Drywall / plaster | OVE E 8101, 2021, OVE |
| Underfloor heating loop test | Bathroom | Screed pour | ÖNORM B 2110, 2023, ASI |
| Window sealing tape | Kitchen | Plaster / reveal | Owner-defined (no norm) |

(≥ 2 with norm references, ≥ 1 owner-defined, no numeric norm values — REQ-10.2.)

### 9.4 Four planted ghosts

Each ghost is realistic and triggers a specific rule:

#### Ghost A — Missing vapour-barrier photo before drywall (missing-evidence-before-coverup)

- **Check:** "Vapour barrier inspection" for Living room, covering work = Drywall.
- **Diary:** Day 12 records drywall installation in the living room. No entry before day 12 mentions the vapour barrier or has a photo of it.
- **Expected finding:** `missing-evidence-before-coverup`, severity `covered` (drywall is done), sources: the check, the living room area, diary day 12.
- **Why it's a ghost:** The vapour barrier (Dampfsperre) is hidden behind drywall. If it wasn't installed or inspected, moisture will condense in the wall — a classic hidden defect.

#### Ghost B — Socket moved vs plan (plan-deviation)

- **Diary:** Day 8 records "Steckdose (socket) moved from north wall to east wall per owner request" in the living room.
- **Plan:** Sheet A.02 "Electrical plan" shows the socket on the north wall (`plannedWork` = "Socket on north wall").
- **Expected finding:** `plan-deviation`, severity `cover-up-soon` (drywall not yet done at day 8, or `info` if done), sources: electrical plan sheet + living room sockets area, diary day 8.
- **Why it's a ghost:** The electrical plan and the as-built differ. If the owner accepted the change, it's fine; if not, the wire is in the wrong wall.

#### Ghost C — Screed poured with no pipe pressure-test entry (missing-evidence-before-coverup)

- **Check:** "Pipework pressure test" for Bathroom, covering work = Screed pour.
- **Diary:** Day 15 records screed pour (Estrich) in the bathroom. No diary entry or photo documents a pressure test of the underfloor heating pipes before day 15.
- **Expected finding:** `missing-evidence-before-coverup`, severity `covered`, sources: the check, the bathroom area, diary day 15.
- **Why it's a ghost:** Screed covers the heating pipes. If a pipe was damaged during installation and not pressure-tested, a leak under the screed will cause damp and failure — expensive to fix after the screed cures.

#### Ghost D — Window installed without sealing-tape photo (source-contradiction or missing-evidence-before-coverup)

- **Check:** "Window sealing tape" for Kitchen, covering work = Plaster/reveal.
- **Diary:** Day 18 records window installation in the kitchen. A photo is linked to the entry but the photo's EXIF date is 3 days before the diary date (it was taken during a different visit).
- **Expected finding:** `source-contradiction` (date mismatch, > 1 day threshold), sources: diary day 18 + the photo. Additionally, the "Sealing tape at windows" check (if covering work not yet done) may produce a `missing-evidence-before-coverup` with `cover-up-soon`.
- **Why it's a ghost:** Sealing tape (Anschlussband) at the window frame prevents thermal bridges and water ingress. The photo evidence is contradictory, so the owner can't trust the work was done.

### 9.5 Demo loading flow (REQ-10.3)

1. App starts, IndexedDB is empty.
2. Home screen shows "Load demo project" button.
3. On click: fetch `/demo/project.json`, parse, load into IndexedDB (project record + photo blobs fetched from `/demo/photos/`).
4. Render plan sheets from bundled PDFs.
5. Run initial `runGhostHunt()`.
6. UI labels the project "Demo — sample data" in the header and settings.

### 9.6 Demo data integrity

- The demo diary has a valid hash chain (verified on load).
- All photo references in diary entries point to photos that exist in the demo set.
- All area references point to areas that exist on the plan sheets.
- The four ghosts are the *only* findings the engine produces for the demo (no accidental noise), so judges see exactly the intended results. This is validated by a test that asserts the demo project yields exactly those findings.

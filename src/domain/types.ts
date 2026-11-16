// ── Roles ────────────────────────────────────────────────
export type AuthorRole = "owner" | "contractor";

// ── Norm reference (never carries a numeric value) ───────
export interface NormReference {
  document: string; // e.g. "ÖNORM B 2110"
  edition: string; // e.g. "2023"
  issuer: string; // e.g. "Austrian Standards International"
  reviewedAt: string; // ISO 8601 date
  url?: string; // optional link to the document page
}

// ── Plan ─────────────────────────────────────────────────
export interface Point {
  x: number;
  y: number;
}

export interface Area {
  areaId: string;
  label: string; // e.g. "Ground floor — Bathroom"
  polygon: Point[]; // vertices in PDF page coordinates
  fillColour: string; // CSS colour, e.g. "#3b82f640"
  plannedWork?: string; // optional free-text description of planned work (design §4.1)
  shortLabel?: string; // text drawn on the plan overlay, e.g. "Bathroom" (proof-and-polish §5)
}

export interface PlanSheet {
  sheetId: string;
  sheetNumber: string; // e.g. "A.01"
  title: string; // e.g. "Ground floor plan"
  pdfFileName: string; // path relative to public/demo or import root
  areas: Area[];
}

// ── Photos ───────────────────────────────────────────────
export interface PhotoMeta {
  photoId: string;
  fileName: string; // original file name
  capturedAt?: string; // ISO 8601 from EXIF; undefined if absent
  capturedAtSource: "exif" | "import";
  gps?: { lat: number; lng: number };
  areaIds: string[]; // assigned plan areas
  width: number; // image pixel dimensions
  height: number;
  importedAt: string; // ISO 8601 timestamp of import
}

// ── Weather ─────────────────────────────────────────────
export interface Weather {
  temperatureMin: number;
  temperatureMax: number;
  temperatureAvg: number;
  precipitation: number; // mm
  windSpeed: number; // km/h
  source: "open-meteo" | "manual";
}

// ── Diary entries ────────────────────────────────────────
export interface DiaryEntry {
  entryId: string;
  date: string; // ISO 8601 date (the site day)
  createdAt: string; // ISO 8601 timestamp (when the record was saved)
  author: AuthorRole;
  personnel: string;
  workPerformed: string;
  deliveries: string;
  problems: string;
  note: string;
  areaIds: string[]; // linked plan areas
  photoIds: string[]; // linked photos
  weather?: Weather;
  correctionOf?: string; // entryId of the entry this corrects
  previousHash: string; // hash of the preceding entry ("genesis" for first)
  hash: string; // SHA-256 of this entry's canonical content
}

// A Correction is not a separate type — it is a DiaryEntry whose
// `correctionOf` field is set. The original entry is never mutated.
// `Correction` exists only as a documentation alias:
export type Correction = DiaryEntry & { correctionOf: string };

// ── Advice (written by a person, never generated) ────────
export interface Advice {
  now: string; // what to do now
  later: string; // what it takes later if nothing is done
}

// ── Cover-up checklist ───────────────────────────────────
export interface Check {
  checkId: string;
  description: string; // plain-language description of what to verify
  planAreaId: string; // target plan area
  coveringWork: string; // what work will hide it, e.g. "Screed pour"
  reference?: NormReference; // undefined ⇒ owner-defined check
  ifMissed?: Advice; // author-written advice if the evidence is missing
}

// ── Findings ─────────────────────────────────────────────
export type Severity = "cover-up-soon" | "covered" | "info";

export type SourceRef =
  | { kind: "plan"; sheetId: string; areaId: string }
  | { kind: "diary"; entryId: string }
  | { kind: "photo"; photoId: string }
  | { kind: "check"; checkId: string };

export interface Finding {
  findingId: string; // deterministic: `${ruleId}:${stableKey}`
  ruleId: string;
  type: string; // e.g. "plan-deviation"
  severity: Severity;
  title: string; // one-line headline
  description: string; // paragraph with evidence summary
  sources: SourceRef[]; // ≥ 1 item, every item exists in project
  whatToDoNow: string; // one sentence
  whyCheaperNow: string; // one sentence
  advice?: Advice; // copy of Check.ifMissed; additive, generic texts stay filled
}

// ── Chain verification result ────────────────────────────
export interface ChainVerification {
  ok: boolean;
  tamperedEntries: string[]; // entryIds whose stored hash ≠ recomputed
  brokenLinks: { entryId: string; expected: string; actual: string }[];
}

// ── Project (the full data set) ──────────────────────────
export interface ProjectMeta {
  projectId: string;
  name: string;
  location: { lat: number; lng: number; label: string }; // for weather + GPS checks
  isDemo: boolean;
  createdAt: string;
}

export interface Project {
  meta: ProjectMeta;
  planSheets: PlanSheet[];
  entries: DiaryEntry[]; // ordered by createdAt ascending
  photos: PhotoMeta[]; // metadata only; blobs in separate store
  checks: Check[];
  findings: Finding[]; // last runGhostHunt() result, cached
  engineConfig?: {
    dateThresholdDays: number;
    gpsRadiusM: number;
  };
}

// ── Entry input (form data before hashing) ────────────────
export interface EntryInput {
  date: string;
  author: AuthorRole;
  personnel: string;
  workPerformed: string;
  deliveries: string;
  problems: string;
  note: string;
  areaIds: string[];
  photoIds: string[];
  weather?: Weather;
  correctionOf?: string;
}

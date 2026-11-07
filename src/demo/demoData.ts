/**
 * Authoritative demo project data + builder (design §9).
 *
 * This is the single source of truth for the demo diary, checks, photos and
 * plan areas used by the app and by the T11.4 test. `buildDemoProject` chains
 * the diary entries into a valid hash chain using the injected `Sha256` so the
 * result verifies. The static `public/demo/project.json` shipped to the browser
 * is produced by `scripts/generate-project.mjs`, which mirrors this data and
 * precomputes the same hashes with Node's crypto; a guard test cross-checks the
 * two when the file is present.
 *
 * The four planted ghosts (A–D) are engineered here:
 *   A — missing vapour-barrier evidence before drywall (missing-evidence, living)
 *   B — socket moved vs plan                            (plan-deviation, sockets)
 *   C — screed poured with no pressure-test evidence    (missing-evidence, bath)
 *   D — kitchen window photo date contradicts the diary (source-contradiction)
 */
import type {
  Check,
  DiaryEntry,
  EntryInput,
  PhotoMeta,
  PlanSheet,
  Project,
  Weather,
} from "@/domain/types";
import type { Sha256 } from "@/diary/hash";
import { canonicalContent } from "@/diary/canonical";
import { GENESIS_HASH } from "@/domain/constants";

const LOCATION = { lat: 48.305, lng: 16.343, label: "Klosterneuburg" };
const SITE_GPS = { lat: 48.3052, lng: 16.3431 };

// ── Plan sheets / areas (mirror of scripts/demo-layout.mjs) ────────────────
function rect(x: number, y: number, w: number, h: number) {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

export const DEMO_PLAN_SHEETS: PlanSheet[] = [
  {
    sheetId: "sheet-ground",
    sheetNumber: "A.01",
    title: "Ground floor plan",
    pdfFileName: "demo/plan-ground-floor.pdf",
    areas: [
      { areaId: "area-living", label: "Ground floor — Living room", polygon: rect(70, 90, 320, 240), fillColour: "#3b82f640" },
      { areaId: "area-bathroom", label: "Ground floor — Bathroom", polygon: rect(410, 90, 180, 150), fillColour: "#22c55e40" },
      { areaId: "area-kitchen", label: "Ground floor — Kitchen", polygon: rect(610, 90, 180, 150), fillColour: "#f59e0b40" },
      { areaId: "area-hallway", label: "Ground floor — Hallway", polygon: rect(410, 260, 380, 70), fillColour: "#a855f740" },
    ],
  },
  {
    sheetId: "sheet-electrical",
    sheetNumber: "A.02",
    title: "Electrical plan",
    pdfFileName: "demo/plan-electrical.pdf",
    areas: [
      { areaId: "area-living-sockets", label: "Living room — sockets", polygon: rect(70, 90, 320, 240), fillColour: "#ef444440", plannedWork: "Socket on north wall" },
      { areaId: "area-bathroom-outlets", label: "Bathroom — outlets", polygon: rect(410, 90, 180, 150), fillColour: "#06b6d440", plannedWork: "Outlets on east wall" },
    ],
  },
];

// ── Photos ──────────────────────────────────────────────────────────────────
interface PhotoSpec {
  id: string;
  fileName: string;
  capturedAt: string; // YYYY-MM-DD
  areaIds: string[];
  gps?: { lat: number; lng: number };
}

export const DEMO_PHOTO_SPECS: PhotoSpec[] = [
  { id: "demo-photo-00", fileName: "day01-demolition.jpg", capturedAt: "2025-09-01", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-01", fileName: "day02-bathroom-strip.jpg", capturedAt: "2025-09-03", areaIds: [] },
  { id: "demo-photo-02", fileName: "day04-plumbing.jpg", capturedAt: "2025-09-08", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-03", fileName: "day05-electrical-roughin.jpg", capturedAt: "2025-09-10", areaIds: ["area-living-sockets"], gps: SITE_GPS },
  { id: "demo-photo-04", fileName: "day06-underfloor.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-05", fileName: "day07-socket-moved.jpg", capturedAt: "2025-09-15", areaIds: ["area-living-sockets"], gps: SITE_GPS },
  { id: "demo-photo-06", fileName: "day08-bathroom-outlets.jpg", capturedAt: "2025-09-17", areaIds: ["area-bathroom-outlets"], gps: SITE_GPS },
  { id: "demo-photo-07", fileName: "day09-insulation.jpg", capturedAt: "2025-09-19", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-08", fileName: "day11-window.jpg", capturedAt: "2025-09-21", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-09", fileName: "day12-drywall.jpg", capturedAt: "2025-09-26", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-10", fileName: "day13-screed-prep.jpg", capturedAt: "2025-09-29", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-11", fileName: "day14-screed.jpg", capturedAt: "2025-10-01", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-12", fileName: "day15-curing.jpg", capturedAt: "2025-10-03", areaIds: ["area-bathroom"], gps: SITE_GPS },
  { id: "demo-photo-13", fileName: "day16-jointing.jpg", capturedAt: "2025-10-06", areaIds: ["area-living"], gps: SITE_GPS },
  { id: "demo-photo-14", fileName: "day17-hallway.jpg", capturedAt: "2025-10-09", areaIds: ["area-hallway"], gps: SITE_GPS },
  { id: "demo-photo-15", fileName: "day18-kitchen-units.jpg", capturedAt: "2025-10-13", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-16", fileName: "day19-tiling.jpg", capturedAt: "2025-10-20", areaIds: ["area-bathroom"], gps: SITE_GPS },
  { id: "demo-photo-17", fileName: "day20-snagging.jpg", capturedAt: "2025-11-03", areaIds: ["area-living"], gps: SITE_GPS },

  // Extra "gallery" photos (≈30 total). These are NOT attached to any diary
  // entry, so they cannot trigger source-contradiction or work-without-evidence.
  // Their `areaIds` only ever point at areas with no FIRING missing-evidence
  // check (kitchen / hallway / sockets / outlets) or are empty, so they never
  // suppress or add a ghost. They enrich the Evidence gallery only.
  { id: "demo-photo-18", fileName: "gallery-electrical-02.jpg", capturedAt: "2025-09-10", areaIds: ["area-living-sockets"], gps: SITE_GPS },
  { id: "demo-photo-19", fileName: "gallery-outlets-02.jpg", capturedAt: "2025-09-17", areaIds: ["area-bathroom-outlets"], gps: SITE_GPS },
  { id: "demo-photo-20", fileName: "gallery-window-02.jpg", capturedAt: "2025-09-24", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-21", fileName: "gallery-kitchen-02.jpg", capturedAt: "2025-10-13", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-22", fileName: "gallery-hallway-02.jpg", capturedAt: "2025-10-09", areaIds: ["area-hallway"], gps: SITE_GPS },
  { id: "demo-photo-23", fileName: "gallery-underfloor-02.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-24", fileName: "gallery-underfloor-04.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-25", fileName: "gallery-underfloor-06.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-26", fileName: "gallery-underfloor-08.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-27", fileName: "gallery-screed-03.jpg", capturedAt: "2025-10-01", areaIds: [], gps: SITE_GPS },
  { id: "demo-photo-28", fileName: "gallery-sockets-03.jpg", capturedAt: "2025-09-15", areaIds: ["area-living-sockets"], gps: SITE_GPS },
  { id: "demo-photo-29", fileName: "gallery-hallway-03.jpg", capturedAt: "2025-09-22", areaIds: ["area-hallway"], gps: SITE_GPS },
];

export function demoPhotoMetas(): PhotoMeta[] {
  return DEMO_PHOTO_SPECS.map((p) => {
    const meta: PhotoMeta = {
      photoId: p.id,
      fileName: p.fileName,
      capturedAt: `${p.capturedAt}T10:30:00.000Z`,
      capturedAtSource: "exif",
      areaIds: [...p.areaIds],
      width: 1600,
      height: 1067,
      importedAt: `${p.capturedAt}T18:00:00.000Z`,
    };
    if (p.gps) meta.gps = p.gps;
    return meta;
  });
}

// ── Diary entries (raw inputs; hashes computed by buildDemoProject) ─────────
function w(tmin: number, tmax: number, tavg: number, precip: number, wind: number): Weather {
  return {
    temperatureMin: tmin,
    temperatureMax: tmax,
    temperatureAvg: tavg,
    precipitation: precip,
    windSpeed: wind,
    source: "open-meteo",
  };
}

/** A diary entry input plus the deterministic id/createdAt the demo pins. */
interface DemoEntrySpec {
  entryId: string;
  createdAt: string;
  input: EntryInput;
}

const RAW_ENTRIES: {
  date: string;
  author?: "owner" | "contractor";
  personnel?: string;
  workPerformed?: string;
  deliveries?: string;
  problems?: string;
  note?: string;
  areaIds?: string[];
  photoIds?: string[];
  weather?: Weather;
}[] = [
  { date: "2025-09-01", personnel: "Max Huber (owner), demolition crew", workPerformed: "Demolition of old partition walls and removal of debris in the living room.", deliveries: "Skip container delivered.", note: "Dusty but dry day.", areaIds: ["area-living"], photoIds: ["demo-photo-00"], weather: w(11, 19, 15, 0, 12) },
  { date: "2025-09-03", personnel: "Demolition crew", workPerformed: "Stripped bathroom tiles and removed old kitchen units.", areaIds: ["area-bathroom", "area-kitchen"], photoIds: ["demo-photo-01"], weather: w(10, 18, 14, 2, 15) },
  { date: "2025-09-05", personnel: "Owner", deliveries: "Underfloor heating pipes and manifold delivered.", note: "Materials stored in the hallway.", areaIds: ["area-hallway"], weather: w(9, 17, 13, 5, 20) },
  { date: "2025-09-08", author: "contractor", personnel: "Plumber (contractor)", workPerformed: "Laid water supply and waste pipework in the bathroom floor.", note: "Pipework routed to manifold position.", areaIds: ["area-bathroom"], photoIds: ["demo-photo-02"], weather: w(8, 16, 12, 0, 10) },
  { date: "2025-09-10", author: "contractor", personnel: "Electrician (contractor)", workPerformed: "Electrical rough-in: conduit and back-boxes installed in the living room.", note: "Cabling pulled to the consumer unit.", areaIds: ["area-living-sockets"], photoIds: ["demo-photo-03"], weather: w(9, 18, 13, 0, 8) },
  { date: "2025-09-12", author: "contractor", personnel: "Heating contractor", workPerformed: "Underfloor heating loops laid and loop test completed in the bathroom.", note: "Underfloor heating loop held tight during the test.", areaIds: ["area-bathroom"], photoIds: ["demo-photo-04"], weather: w(10, 17, 13, 1, 11) },
  { date: "2025-09-15", author: "contractor", personnel: "Electrician (contractor)", workPerformed: "Steckdose (socket) moved from the north wall to the east wall per owner request.", note: "Owner asked to relocate the socket for the new TV position.", areaIds: ["area-living-sockets"], photoIds: ["demo-photo-05"], weather: w(11, 20, 15, 0, 9) },
  { date: "2025-09-17", author: "contractor", personnel: "Electrician (contractor)", workPerformed: "Outlets installed on the east wall of the bathroom as drawn.", note: "Matches the electrical plan.", areaIds: ["area-bathroom-outlets"], photoIds: ["demo-photo-06"], weather: w(8, 15, 11, 3, 16) },
  { date: "2025-09-19", personnel: "Owner, dry-lining crew", workPerformed: "Insulation batts installed between studs in the living room.", note: "Insulation inspected before boarding.", areaIds: ["area-living"], photoIds: ["demo-photo-07"], weather: w(7, 14, 10, 6, 22) },
  { date: "2025-09-22", personnel: "Owner", deliveries: "New windows delivered for the kitchen.", note: "Stored in the hallway, protected.", areaIds: ["area-hallway"], weather: w(9, 16, 12, 1, 13) },
  { date: "2025-09-24", author: "contractor", personnel: "Window fitter (contractor)", workPerformed: "Kitchen window installed and fixed into the opening.", note: "Frame levelled and packed; sealing to follow.", areaIds: ["area-kitchen"], photoIds: ["demo-photo-08"], weather: w(10, 18, 14, 0, 7) },
  { date: "2025-09-26", author: "contractor", personnel: "Dry-lining crew", workPerformed: "Drywall (Gipskarton) boarded over the living-room stud wall.", note: "Boards fixed and ready for jointing.", areaIds: ["area-living"], photoIds: ["demo-photo-09"], weather: w(8, 15, 11, 2, 14) },
  { date: "2025-09-29", author: "contractor", personnel: "Screed contractor", workPerformed: "Edge insulation strip fitted around the bathroom perimeter ready for the pour.", areaIds: ["area-bathroom"], photoIds: ["demo-photo-10"], weather: w(7, 13, 10, 4, 18) },
  { date: "2025-10-01", author: "contractor", personnel: "Screed contractor", workPerformed: "Screed (Estrich) poured over the bathroom underfloor heating.", note: "Liquid screed poured and levelled.", areaIds: ["area-bathroom"], photoIds: ["demo-photo-11"], weather: w(6, 12, 9, 0, 10) },
  { date: "2025-10-03", personnel: "Owner", workPerformed: "Checked screed curing in the bathroom; kept the room ventilated.", areaIds: ["area-bathroom"], photoIds: ["demo-photo-12"], weather: w(5, 11, 8, 3, 12) },
  { date: "2025-10-06", author: "contractor", personnel: "Dry-lining crew", workPerformed: "Drywall jointing and filling in the living room.", note: "Two coats of filler applied.", areaIds: ["area-living"], photoIds: ["demo-photo-13"], weather: w(6, 13, 9, 1, 9) },
  { date: "2025-10-09", personnel: "Owner", workPerformed: "Levelled the hallway subfloor ready for flooring.", areaIds: ["area-hallway"], photoIds: ["demo-photo-14"], weather: w(5, 12, 8, 2, 11) },
  { date: "2025-10-13", personnel: "Owner, joiner", workPerformed: "Kitchen base units fitted and levelled.", areaIds: ["area-kitchen"], photoIds: ["demo-photo-15"], weather: w(4, 11, 7, 0, 8) },
  { date: "2025-10-20", author: "contractor", personnel: "Tiler (contractor)", workPerformed: "Wall tiling started in the bathroom.", areaIds: ["area-bathroom"], photoIds: ["demo-photo-16"], weather: w(3, 10, 6, 1, 13) },
  { date: "2025-11-03", personnel: "Owner", workPerformed: "Snagging walk-through of the living room; noted minor filler touch-ups.", note: "General progress review.", areaIds: ["area-living"], photoIds: ["demo-photo-17"], weather: w(2, 9, 5, 4, 20) },
];

function demoEntrySpecs(): DemoEntrySpec[] {
  return RAW_ENTRIES.map((r, n) => ({
    entryId: `demo-entry-${String(n).padStart(2, "0")}`,
    createdAt: `${r.date}T17:00:00.000Z`,
    input: {
      date: r.date,
      author: r.author ?? "owner",
      personnel: r.personnel ?? "",
      workPerformed: r.workPerformed ?? "",
      deliveries: r.deliveries ?? "",
      problems: r.problems ?? "",
      note: r.note ?? "",
      areaIds: r.areaIds ?? [],
      photoIds: r.photoIds ?? [],
      weather: r.weather,
    },
  }));
}

// ── Checks ──────────────────────────────────────────────────────────────────
const ASI = { document: "ÖNORM EN 806-4", edition: "2010-07-15", issuer: "Austrian Standards International", reviewedAt: "2026-11-07", url: "https://austrian-standards.at/en/shop/onorm-en-806-4-2010-07-15~p1817037" };
const DIN = { document: "DIN 4108-3", edition: "2024-03", issuer: "Deutsches Institut für Normung", reviewedAt: "2026-11-07", url: "https://www.dinmedia.de/de/norm/din-4108-3/373925063" };
const OVE = { document: "OVE E 8101", edition: "2025-10-01", issuer: "Österreichischer Verband für Elektrotechnik", reviewedAt: "2026-11-07", url: "https://www.ove.at/fileadmin/userdaten/docs/standardization/OVE-E8101_2025_Anwendungsbereich.pdf" };

export const DEMO_CHECKS: Check[] = [
  { checkId: "check-pipework-pressure", description: "Pressure test of pipework", planAreaId: "area-bathroom", coveringWork: "Screed pour", reference: ASI },
  { checkId: "check-vapour-barrier", description: "Vapour barrier inspection", planAreaId: "area-living", coveringWork: "Drywall (Gipskarton)", reference: DIN },
  { checkId: "check-insulation", description: "Insulation check", planAreaId: "area-living", coveringWork: "Drywall (Gipskarton)" },
  { checkId: "check-sealing-tape-living", description: "Sealing tape at windows", planAreaId: "area-living", coveringWork: "Window frame cover" },
  { checkId: "check-junction-boxes", description: "Electrical junction boxes", planAreaId: "area-living-sockets", coveringWork: "Drywall / plaster", reference: OVE },
  { checkId: "check-underfloor-loop", description: "Underfloor heating loop test", planAreaId: "area-bathroom", coveringWork: "Screed pour", reference: ASI },
  { checkId: "check-window-sealing-kitchen", description: "Window sealing tape", planAreaId: "area-kitchen", coveringWork: "Plaster / reveal" },
];

// ── Builder ───────────────────────────────────────────────────────────────
/**
 * Build the demo `Project` with a valid hash chain computed via `hashFn`.
 *
 * Entry ids and `createdAt` are pinned (not random/now) so the chain is stable
 * and matches the static `project.json`.
 */
export async function buildDemoProject(hashFn: Sha256): Promise<Project> {
  const specs = demoEntrySpecs();
  const entries: DiaryEntry[] = [];
  let previousHash = GENESIS_HASH;

  for (const spec of specs) {
    const partial: Omit<DiaryEntry, "hash"> = {
      entryId: spec.entryId,
      date: spec.input.date,
      createdAt: spec.createdAt,
      author: spec.input.author,
      personnel: spec.input.personnel,
      workPerformed: spec.input.workPerformed,
      deliveries: spec.input.deliveries,
      problems: spec.input.problems,
      note: spec.input.note,
      areaIds: [...spec.input.areaIds].sort(),
      photoIds: [...spec.input.photoIds].sort(),
      weather: spec.input.weather,
      correctionOf: spec.input.correctionOf,
      previousHash,
    };
    const hash = await hashFn.hash(canonicalContent(partial as DiaryEntry));
    const entry = { ...partial, hash } as DiaryEntry;
    entries.push(entry);
    previousHash = hash;
  }

  return {
    meta: {
      projectId: "demo-klosterneuburg",
      name: "Demo — Klosterneuburg Apartment Renovation",
      location: LOCATION,
      isDemo: true,
      createdAt: "2025-09-01T08:00:00.000Z",
    },
    planSheets: DEMO_PLAN_SHEETS,
    entries,
    photos: demoPhotoMetas(),
    checks: DEMO_CHECKS,
    findings: [],
    engineConfig: { dateThresholdDays: 1, gpsRadiusM: 500 },
  };
}

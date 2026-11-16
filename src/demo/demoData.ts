/**
 * Authoritative demo project data + builder (design §9; proof-and-polish §6, §7, §8).
 *
 * This is the single source of truth for the demo diary, checks, photos and
 * plan areas used by the app and by the demo tests. `buildDemoProject` chains
 * the diary entries into a valid hash chain using the injected `Sha256` so the
 * result verifies. The static `public/demo/project.json` shipped to the browser
 * is produced by `scripts/generate-project.mjs`, which mirrors this data and
 * precomputes the same hashes with Node's crypto; `tests/demo/project-json-matches`
 * cross-checks the two. The plan areas mirror `scripts/demo-layout.mjs` by hand,
 * guarded by `tests/demo/demoStory.test.ts`.
 *
 * The four planted ghosts (A–D) are engineered here:
 *   A — missing vapour-barrier evidence before drywall (missing-evidence, living)
 *   B — socket moved vs plan                            (plan-deviation, sockets)
 *   C — screed poured with no pressure-test evidence    (missing-evidence, bath)
 *   D — kitchen window photo date contradicts the diary (source-contradiction)
 *
 * The rule engine matches text, so entry wording is deliberate. Read design §7.4
 * before editing any sentence; `tests/demo/demoStory.test.ts` enforces it.
 */
import type {
  Check,
  DiaryEntry,
  EntryInput,
  NormReference,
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
      { areaId: "area-living", label: "Ground floor — Living room", shortLabel: "Living room", polygon: rect(66, 76, 268, 356), fillColour: "#3b82f640" },
      { areaId: "area-bedroom", label: "Ground floor — Bedroom", shortLabel: "Bedroom", polygon: rect(346, 76, 178, 198), fillColour: "#8b5cf640" },
      { areaId: "area-bathroom", label: "Ground floor — Bathroom", shortLabel: "Bathroom", polygon: rect(536, 76, 108, 198), fillColour: "#22c55e40" },
      { areaId: "area-kitchen", label: "Ground floor — Kitchen", shortLabel: "Kitchen", polygon: rect(656, 76, 118, 198), fillColour: "#f59e0b40" },
      { areaId: "area-hallway", label: "Ground floor — Hallway", shortLabel: "Hallway", polygon: rect(346, 286, 428, 146), fillColour: "#a855f740" },
    ],
  },
  {
    sheetId: "sheet-electrical",
    sheetNumber: "A.02",
    title: "Electrical plan",
    pdfFileName: "demo/plan-electrical.pdf",
    areas: [
      { areaId: "area-living-sockets", label: "Living room — sockets", shortLabel: "Sockets", polygon: rect(66, 76, 268, 356), fillColour: "#ef444440", plannedWork: "Socket on north wall" },
      { areaId: "area-bathroom-outlets", label: "Bathroom — outlets", shortLabel: "Outlets", polygon: rect(536, 76, 108, 198), fillColour: "#06b6d440", plannedWork: "Outlets on east wall" },
    ],
  },
];

// ── Photos (design §7.3) ────────────────────────────────────────────────────
// Seventeen photos, one per Creative Commons source file in public/demo/photos-src,
// each used once. `src` is the source file; `fileName` the output name written by
// scripts/prepare-photos.mjs. Capture time is always T10:30:00.000Z.
//
// The missing-evidence rule counts ANY photo on the check's area dated on or
// before the covering day as evidence. So no photo carries area-living (ghost A),
// and the only bathroom photo is dated after the screed day (ghost C).
export interface PhotoSpec {
  id: string;
  /** File in public/demo/photos-src. */
  src: string;
  /** Output file in public/demo/photos. */
  fileName: string;
  capturedAt: string; // YYYY-MM-DD
  areaIds: string[];
  gps?: { lat: number; lng: number };
}

const UF = "Dornbirn-Ebnit-underfloor_heating-system-";

export const DEMO_PHOTO_SPECS: PhotoSpec[] = [
  { id: "demo-photo-01", src: "Electrical-wiring-rough-in.jpg", fileName: "p01-electrical-rough-in.jpg", capturedAt: "2025-09-10", areaIds: ["area-living-sockets"], gps: SITE_GPS },
  { id: "demo-photo-02", src: `${UF}01ASD.jpg`, fileName: "p02-underfloor-kitchen-1.jpg", capturedAt: "2025-09-19", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-03", src: `${UF}02ASD.jpg`, fileName: "p03-underfloor-kitchen-2.jpg", capturedAt: "2025-09-19", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-04", src: `${UF}03ASD.jpg`, fileName: "p04-underfloor-kitchen-3.jpg", capturedAt: "2025-09-19", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-05", src: `${UF}04ASD.jpg`, fileName: "p05-underfloor-kitchen-4.jpg", capturedAt: "2025-09-19", areaIds: ["area-kitchen"], gps: SITE_GPS },
  // Ghost D: the entry is dated 2025-09-24, the photo was taken three days earlier.
  { id: "demo-photo-06", src: "Mansard-window-installation-vapor-barrier-before-finishing.jpg", fileName: "p06-window-membrane.jpg", capturedAt: "2025-09-21", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-07", src: `${UF}05ASD.jpg`, fileName: "p07-underfloor-hallway-1.jpg", capturedAt: "2025-09-22", areaIds: ["area-hallway"], gps: SITE_GPS },
  { id: "demo-photo-08", src: `${UF}06ASD.jpg`, fileName: "p08-underfloor-hallway-2.jpg", capturedAt: "2025-09-22", areaIds: ["area-hallway"], gps: SITE_GPS },
  { id: "demo-photo-09", src: `${UF}07ASD.jpg`, fileName: "p09-underfloor-hallway-3.jpg", capturedAt: "2025-09-22", areaIds: ["area-hallway"], gps: SITE_GPS },
  { id: "demo-photo-10", src: `${UF}08ASD.jpg`, fileName: "p10-underfloor-hallway-4.jpg", capturedAt: "2025-09-22", areaIds: ["area-hallway"], gps: SITE_GPS },
  { id: "demo-photo-11", src: "Dampfbremse.jpg", fileName: "p11-vapour-barrier.jpg", capturedAt: "2025-09-25", areaIds: ["area-bedroom"], gps: SITE_GPS },
  { id: "demo-photo-12", src: "Dampfbremse_mit_Klebestreifen_Modellaufbau.jpg", fileName: "p12-vapour-barrier-taped.jpg", capturedAt: "2025-09-25", areaIds: ["area-bedroom"], gps: SITE_GPS },
  { id: "demo-photo-13", src: "Dornbirn-liquid_screed-01ASD.jpg", fileName: "p13-screed-kitchen-1.jpg", capturedAt: "2025-10-03", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-14", src: "Dornbirn-liquid_screed-02ASD.jpg", fileName: "p14-screed-kitchen-2.jpg", capturedAt: "2025-10-03", areaIds: ["area-kitchen"], gps: SITE_GPS },
  { id: "demo-photo-15", src: "Dornbirn-liquid_screed-03ASD.jpg", fileName: "p15-screed-hallway-1.jpg", capturedAt: "2025-10-03", areaIds: ["area-hallway"], gps: SITE_GPS },
  { id: "demo-photo-16", src: "Estrichverlegung_2.jpg", fileName: "p16-screed-hallway-2.jpg", capturedAt: "2025-10-03", areaIds: ["area-hallway"], gps: SITE_GPS },
  { id: "demo-photo-17", src: "Einbau_Anhydritestrich.jpg", fileName: "p17-screed-bathroom.jpg", capturedAt: "2025-10-06", areaIds: ["area-bathroom"], gps: SITE_GPS },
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

/** The manifest `scripts/prepare-photos.mjs` reads: which source becomes which output, stamped when. */
export function demoPhotoManifest(): { src: string; fileName: string; capturedAt: string }[] {
  return DEMO_PHOTO_SPECS.map((p) => ({
    src: p.src,
    fileName: p.fileName,
    capturedAt: `${p.capturedAt}T10:30:00.000Z`,
  }));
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

// Entry numbers (demo-entry-NN) follow array order. Authors are contractors
// except entry 00. Weather for 09-23 and 09-25 is sample data; the other days
// keep the values of the earlier demo.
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
  // 00
  { date: "2025-09-01", author: "owner", personnel: "Max Huber (owner), demolition crew", workPerformed: "Demolition of old partition walls, debris cleared.", deliveries: "Skip container delivered.", note: "Dusty but dry day.", areaIds: ["area-living"], weather: w(11, 19, 15, 0, 12) },
  // 01
  { date: "2025-09-03", personnel: "Demolition crew", workPerformed: "Stripped bathroom tiles, took out old kitchen units.", areaIds: ["area-bathroom", "area-kitchen"], weather: w(10, 18, 14, 2, 15) },
  // 02: delivery only, no work performed
  { date: "2025-09-05", personnel: "Site manager (contractor)", deliveries: "Underfloor heating pipes and manifold delivered.", note: "Materials stored in the hallway.", areaIds: ["area-hallway"], weather: w(9, 17, 13, 5, 20) },
  // 03
  { date: "2025-09-08", personnel: "Plumber (contractor)", workPerformed: "Water supply and waste pipework laid in the bathroom floor.", note: "Pipework routed to manifold position.", areaIds: ["area-bathroom"], weather: w(8, 16, 12, 0, 10) },
  // 04
  { date: "2025-09-10", personnel: "Electrician (contractor)", workPerformed: "Electrical rough-in: conduit and back-boxes installed in the living room.", note: "Cabling pulled to the consumer unit.", areaIds: ["area-living-sockets"], photoIds: ["demo-photo-01"], weather: w(9, 18, 13, 0, 8) },
  // 05
  { date: "2025-09-12", personnel: "Heating contractor", workPerformed: "Underfloor heating loops laid and loop test completed in the bathroom.", note: "Underfloor heating loop held tight during the test.", areaIds: ["area-bathroom"], weather: w(10, 17, 13, 1, 11) },
  // 06: ghost B
  { date: "2025-09-15", personnel: "Electrician (contractor)", workPerformed: "Steckdose (socket) moved from the north wall to the east wall per owner request.", note: "Owner asked to relocate the socket for the new TV position.", areaIds: ["area-living-sockets"], weather: w(11, 20, 15, 0, 9) },
  // 07
  { date: "2025-09-17", personnel: "Electrician (contractor)", workPerformed: "Outlets installed on the east wall of the bathroom as drawn.", note: "Matches the electrical plan.", areaIds: ["area-bathroom-outlets"], weather: w(8, 15, 11, 3, 16) },
  // 08
  { date: "2025-09-19", personnel: "Heating contractor", workPerformed: "Underfloor heating pipes laid in the kitchen.", areaIds: ["area-kitchen"], photoIds: ["demo-photo-02", "demo-photo-03", "demo-photo-04", "demo-photo-05"], weather: w(7, 14, 10, 6, 22) },
  // 09
  { date: "2025-09-22", personnel: "Heating contractor", workPerformed: "Underfloor heating pipes laid in the hallway.", areaIds: ["area-hallway"], photoIds: ["demo-photo-07", "demo-photo-08", "demo-photo-09", "demo-photo-10"], weather: w(9, 16, 12, 1, 13) },
  // 10: insulation evidence for the living room (check "Insulation check")
  { date: "2025-09-23", personnel: "Dry-lining crew", workPerformed: "Insulation batts fitted between the studs, inspected before boarding.", areaIds: ["area-living"], weather: w(8, 15, 11, 1, 12) },
  // 11: ghost D (the photo is dated three days earlier)
  { date: "2025-09-24", personnel: "Window fitter (contractor)", workPerformed: "Kitchen window installed and fixed in the opening.", note: "Frame levelled and packed; sealing to follow.", areaIds: ["area-kitchen"], photoIds: ["demo-photo-06"], weather: w(10, 18, 14, 0, 7) },
  // 12: bedroom, the satisfied contrast to ghost A
  { date: "2025-09-25", personnel: "Dry-lining crew", workPerformed: "Vapour barrier (Dampfbremse) laid and taped at the joints, photographed before boarding.", areaIds: ["area-bedroom"], photoIds: ["demo-photo-11", "demo-photo-12"], weather: w(9, 16, 12, 0, 10) },
  // 13: ghost A (drywall in the living room, no vapour-barrier evidence before it)
  { date: "2025-09-26", personnel: "Dry-lining crew", workPerformed: "Drywall (Gipskarton) boarded in the living room and the bedroom.", note: "Boards fixed and ready for jointing.", areaIds: ["area-living", "area-bedroom"], weather: w(8, 15, 11, 2, 14) },
  // 14: ghost C (screed over the heating pipes, no pressure-test evidence)
  { date: "2025-10-01", personnel: "Screed contractor", workPerformed: "Screed (Estrich) poured over the heating pipes.", note: "Liquid screed poured and levelled.", areaIds: ["area-bathroom"], weather: w(6, 12, 9, 0, 10) },
  // 15
  { date: "2025-10-03", personnel: "Screed contractor", workPerformed: "Screed laid in the kitchen and the hallway.", areaIds: ["area-kitchen", "area-hallway"], photoIds: ["demo-photo-13", "demo-photo-14", "demo-photo-15", "demo-photo-16"], weather: w(5, 11, 8, 3, 12) },
  // 16
  { date: "2025-10-06", personnel: "Screed contractor", workPerformed: "Checked the bathroom floor while it cured, room kept ventilated.", areaIds: ["area-bathroom"], photoIds: ["demo-photo-17"], weather: w(6, 13, 9, 1, 9) },
  // 17
  { date: "2025-10-09", personnel: "Dry-lining crew", workPerformed: "Drywall jointing and filling.", note: "Two coats of filler applied.", areaIds: ["area-living"], weather: w(5, 12, 8, 2, 11) },
  // 18
  { date: "2025-10-13", personnel: "Joiner (contractor)", workPerformed: "Kitchen base units fitted and levelled.", areaIds: ["area-kitchen"], weather: w(4, 11, 7, 0, 8) },
  // 19
  { date: "2025-10-20", personnel: "Tiler (contractor)", workPerformed: "Wall tiling started.", areaIds: ["area-bathroom"], weather: w(3, 10, 6, 1, 13) },
];

function demoEntrySpecs(): DemoEntrySpec[] {
  return RAW_ENTRIES.map((r, n) => ({
    entryId: `demo-entry-${String(n).padStart(2, "0")}`,
    createdAt: `${r.date}T17:00:00.000Z`,
    input: {
      date: r.date,
      author: r.author ?? "contractor",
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

// ── Checks (design §7.2, §8.3) ───────────────────────────────────────────────
// Norm references name the document only; no value is ever stated.
const ASI: NormReference = { document: "ÖNORM EN 806-4", edition: "2010-07-15", issuer: "Austrian Standards International", reviewedAt: "2026-11-07", url: "https://austrian-standards.at/en/shop/onorm-en-806-4-2010-07-15~p1817037" };
const DIN: NormReference = { document: "DIN 4108-3", edition: "2024-03", issuer: "Deutsches Institut für Normung", reviewedAt: "2026-11-07", url: "https://www.dinmedia.de/de/norm/din-4108-3/373925063" };
const OVE: NormReference = { document: "OVE E 8101", edition: "2025-10-01", issuer: "Österreichischer Verband für Elektrotechnik", reviewedAt: "2026-11-07", url: "https://www.ove.at/fileadmin/userdaten/docs/standardization/OVE-E8101_2025_Anwendungsbereich.pdf" };

// The advice is written by a person, not generated. No digits, prices or values.
export const DEMO_CHECKS: Check[] = [
  {
    checkId: "check-pipework-pressure",
    description: "Pressure test of pipework",
    planAreaId: "area-bathroom",
    coveringWork: "Screed pour",
    reference: ASI,
    ifMissed: {
      now: "Ask the plumber for the signed pressure-test record. If there is none, repeat the test before the tiles go on.",
      later: "A leak under finished tiles means opening the floor.",
    },
  },
  {
    checkId: "check-vapour-barrier",
    description: "Vapour barrier inspection",
    planAreaId: "area-living",
    coveringWork: "Drywall (Gipskarton)",
    reference: DIN,
    ifMissed: {
      now: "Ask the drywall crew whether a vapour barrier (Dampfbremse) sits behind the boards and ask for delivery notes or photos. If you can, open one small inspection hole in a corner and photograph it.",
      later: "Moisture that condenses inside a closed wall shows up as damp and mould after a winter, and the fix means taking the boards off again.",
    },
  },
  {
    checkId: "check-insulation",
    description: "Insulation check",
    planAreaId: "area-living",
    coveringWork: "Drywall (Gipskarton)",
    ifMissed: {
      now: "Ask for the delivery note of the insulation and photograph any section that is still open.",
      later: "Gaps and squashed insulation are found later only with a thermal camera or by opening the wall.",
    },
  },
  {
    checkId: "check-sealing-tape-living",
    description: "Sealing tape at windows",
    planAreaId: "area-living",
    coveringWork: "Window frame cover",
    ifMissed: {
      now: "Photograph the sealing tape around the window frame on all sides before anything covers it.",
      later: "Missing tape shows up as draughts and damp reveals and can only be added after removing the finish at the frame.",
    },
  },
  {
    checkId: "check-junction-boxes",
    description: "Electrical junction boxes",
    planAreaId: "area-living-sockets",
    coveringWork: "Drywall / plaster",
    reference: OVE,
    ifMissed: {
      now: "Photograph every junction box before the boards or plaster cover it and mark its place on the plan.",
      later: "A hidden box that nobody can reach is a safety problem, and finding it means opening the wall.",
    },
  },
  {
    checkId: "check-underfloor-loop",
    description: "Underfloor heating loop test",
    planAreaId: "area-bathroom",
    coveringWork: "Screed pour",
    reference: ASI,
    ifMissed: {
      now: "Ask the heating contractor for the loop test record before the screed is poured.",
      later: "A damaged loop under the screed means breaking up the floor.",
    },
  },
  {
    checkId: "check-window-sealing-kitchen",
    description: "Window sealing tape",
    planAreaId: "area-kitchen",
    coveringWork: "Plaster / reveal",
    ifMissed: {
      now: "Ask the window fitter for a dated photo of the sealing tape on all sides of the frame.",
      later: "Without tape the reveal has to be opened to add it, once it is plastered.",
    },
  },
  // The satisfied contrast to ghost A: the barrier is recorded and photographed before the boards.
  {
    checkId: "check-vapour-barrier-bedroom",
    description: "Vapour barrier inspection",
    planAreaId: "area-bedroom",
    coveringWork: "Drywall (Gipskarton)",
    reference: DIN,
    ifMissed: {
      now: "Keep the two photos of the taped membrane with the diary entry.",
      later: "If the photos are lost the membrane can only be checked by opening the wall.",
    },
  },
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

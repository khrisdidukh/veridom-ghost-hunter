/**
 * Generate public/demo/project.json and public/demo/photo-manifest.json.
 *
 *   node scripts/generate-project.mjs
 *
 * Produces a Klosterneuburg apartment-renovation demo with:
 *   - 2 plan sheets / 7 areas (from scripts/demo-layout.mjs),
 *   - 20 diary days (Sept–Oct 2025) with a VALID SHA-256 hash chain,
 *   - 17 photos, one per Creative-Commons source file (design §7.3),
 *   - 8 cover-up checks with author-written `ifMissed` advice (design §8.3),
 *   - exactly four planted ghosts (A–D), verified by tests/demo/demo-ghosts.test.ts.
 *
 * This file MIRRORS src/demo/demoData.ts by hand. tests/demo/project-json-matches
 * fails when the two drift. Entry wording is deliberate: the rule engine matches
 * text, see design §7.4 and tests/demo/demoStory.test.ts before editing a sentence.
 *
 * The hash chain is built here with Node's crypto so the static JSON ships with
 * genuine hashes. The canonical serialisation matches src/diary/canonical.ts
 * (fast-json-stable-stringify: recursively sorted keys, undefined omitted) and
 * the hash matches src/diary/hash.ts (SHA-256 hex). verifyChain() therefore
 * passes on load.
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planSheetsForJson } from "./demo-layout.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DEMO = resolve(__dirname, "../public/demo");

const GENESIS_HASH = "genesis";
const LOCATION = { lat: 48.305, lng: 16.343, label: "Klosterneuburg" };
const SITE_GPS = { lat: 48.3052, lng: 16.3431 };

// ── Canonical serialisation (mirrors src/diary/canonical.ts) ──────────────
function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v === undefined ? null : v)).join(",")}]`;
  }
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
    .join(",")}}`;
}

function sha256Hex(data) {
  return createHash("sha256").update(data, "utf8").digest("hex");
}

/** Canonical content of an entry = all fields except hash & previousHash. */
function canonicalContent(entry) {
  const { hash: _h, previousHash: _p, ...content } = entry;
  return stableStringify(content);
}

// ── Photos (design §7.3) ──────────────────────────────────────────────────
// One photo per source file in public/demo/photos-src, each used once. `src` is
// the source, `fileName` the output written by prepare-photos.mjs.
//
// The missing-evidence rule counts ANY photo on the check's area dated on or
// before the covering day as evidence. So no photo carries area-living (ghost A)
// and the only bathroom photo is dated after the screed day (ghost C).
const UF = "Dornbirn-Ebnit-underfloor_heating-system-";
const PHOTO_SPECS = [
  ["demo-photo-01", "Electrical-wiring-rough-in.jpg", "p01-electrical-rough-in.jpg", "2025-09-10", "area-living-sockets"],
  ["demo-photo-02", `${UF}01ASD.jpg`, "p02-underfloor-kitchen-1.jpg", "2025-09-19", "area-kitchen"],
  ["demo-photo-03", `${UF}02ASD.jpg`, "p03-underfloor-kitchen-2.jpg", "2025-09-19", "area-kitchen"],
  ["demo-photo-04", `${UF}03ASD.jpg`, "p04-underfloor-kitchen-3.jpg", "2025-09-19", "area-kitchen"],
  ["demo-photo-05", `${UF}04ASD.jpg`, "p05-underfloor-kitchen-4.jpg", "2025-09-19", "area-kitchen"],
  // Ghost D: the entry is dated 2025-09-24, the photo was taken three days earlier.
  ["demo-photo-06", "Mansard-window-installation-vapor-barrier-before-finishing.jpg", "p06-window-membrane.jpg", "2025-09-21", "area-kitchen"],
  ["demo-photo-07", `${UF}05ASD.jpg`, "p07-underfloor-hallway-1.jpg", "2025-09-22", "area-hallway"],
  ["demo-photo-08", `${UF}06ASD.jpg`, "p08-underfloor-hallway-2.jpg", "2025-09-22", "area-hallway"],
  ["demo-photo-09", `${UF}07ASD.jpg`, "p09-underfloor-hallway-3.jpg", "2025-09-22", "area-hallway"],
  ["demo-photo-10", `${UF}08ASD.jpg`, "p10-underfloor-hallway-4.jpg", "2025-09-22", "area-hallway"],
  ["demo-photo-11", "Dampfbremse.jpg", "p11-vapour-barrier.jpg", "2025-09-25", "area-bedroom"],
  ["demo-photo-12", "Dampfbremse_mit_Klebestreifen_Modellaufbau.jpg", "p12-vapour-barrier-taped.jpg", "2025-09-25", "area-bedroom"],
  ["demo-photo-13", "Dornbirn-liquid_screed-01ASD.jpg", "p13-screed-kitchen-1.jpg", "2025-10-03", "area-kitchen"],
  ["demo-photo-14", "Dornbirn-liquid_screed-02ASD.jpg", "p14-screed-kitchen-2.jpg", "2025-10-03", "area-kitchen"],
  ["demo-photo-15", "Dornbirn-liquid_screed-03ASD.jpg", "p15-screed-hallway-1.jpg", "2025-10-03", "area-hallway"],
  ["demo-photo-16", "Estrichverlegung_2.jpg", "p16-screed-hallway-2.jpg", "2025-10-03", "area-hallway"],
  ["demo-photo-17", "Einbau_Anhydritestrich.jpg", "p17-screed-bathroom.jpg", "2025-10-06", "area-bathroom"],
];

const photos = PHOTO_SPECS.map(([photoId, , fileName, day, areaId]) => ({
  photoId,
  fileName,
  capturedAt: `${day}T10:30:00.000Z`,
  capturedAtSource: "exif",
  gps: SITE_GPS,
  areaIds: [areaId],
  width: 1600,
  height: 1067,
  importedAt: `${day}T18:00:00.000Z`,
}));

// The photo → source-image manifest (consumed by prepare-photos.mjs).
const photoManifest = PHOTO_SPECS.map(([, src, fileName, day]) => ({
  src,
  fileName,
  capturedAt: `${day}T10:30:00.000Z`,
}));

// ── Diary ─────────────────────────────────────────────────────────────────
function weather(tmin, tmax, tavg, precip, wind) {
  return {
    temperatureMin: tmin,
    temperatureMax: tmax,
    temperatureAvg: tavg,
    precipitation: precip,
    windSpeed: wind,
    source: "open-meteo",
  };
}

// Entry numbers (demo-entry-NN) follow array order. Authors are contractors
// except entry 00. Weather for 09-23 and 09-25 is sample data.
const RAW_ENTRIES = [
  // 00
  { date: "2025-09-01", author: "owner", personnel: "Max Huber (owner), demolition crew", workPerformed: "Demolition of old partition walls, debris cleared.", deliveries: "Skip container delivered.", note: "Dusty but dry day.", areaIds: ["area-living"], weather: weather(11, 19, 15, 0, 12) },
  // 01
  { date: "2025-09-03", personnel: "Demolition crew", workPerformed: "Stripped bathroom tiles, took out old kitchen units.", areaIds: ["area-bathroom", "area-kitchen"], weather: weather(10, 18, 14, 2, 15) },
  // 02: delivery only, no work performed
  { date: "2025-09-05", personnel: "Site manager (contractor)", deliveries: "Underfloor heating pipes and manifold delivered.", note: "Materials stored in the hallway.", areaIds: ["area-hallway"], weather: weather(9, 17, 13, 5, 20) },
  // 03
  { date: "2025-09-08", personnel: "Plumber (contractor)", workPerformed: "Water supply and waste pipework laid in the bathroom floor.", note: "Pipework routed to manifold position.", areaIds: ["area-bathroom"], weather: weather(8, 16, 12, 0, 10) },
  // 04
  { date: "2025-09-10", personnel: "Electrician (contractor)", workPerformed: "Electrical rough-in: conduit and back-boxes installed in the living room.", note: "Cabling pulled to the consumer unit.", areaIds: ["area-living-sockets"], photoIds: ["demo-photo-01"], weather: weather(9, 18, 13, 0, 8) },
  // 05
  { date: "2025-09-12", personnel: "Heating contractor", workPerformed: "Underfloor heating loops laid and loop test completed in the bathroom.", note: "Underfloor heating loop held tight during the test.", areaIds: ["area-bathroom"], weather: weather(10, 17, 13, 1, 11) },
  // 06: ghost B
  { date: "2025-09-15", personnel: "Electrician (contractor)", workPerformed: "Steckdose (socket) moved from the north wall to the east wall per owner request.", note: "Owner asked to relocate the socket for the new TV position.", areaIds: ["area-living-sockets"], weather: weather(11, 20, 15, 0, 9) },
  // 07
  { date: "2025-09-17", personnel: "Electrician (contractor)", workPerformed: "Outlets installed on the east wall of the bathroom as drawn.", note: "Matches the electrical plan.", areaIds: ["area-bathroom-outlets"], weather: weather(8, 15, 11, 3, 16) },
  // 08
  { date: "2025-09-19", personnel: "Heating contractor", workPerformed: "Underfloor heating pipes laid in the kitchen.", areaIds: ["area-kitchen"], photoIds: ["demo-photo-02", "demo-photo-03", "demo-photo-04", "demo-photo-05"], weather: weather(7, 14, 10, 6, 22) },
  // 09
  { date: "2025-09-22", personnel: "Heating contractor", workPerformed: "Underfloor heating pipes laid in the hallway.", areaIds: ["area-hallway"], photoIds: ["demo-photo-07", "demo-photo-08", "demo-photo-09", "demo-photo-10"], weather: weather(9, 16, 12, 1, 13) },
  // 10: insulation evidence for the living room (check "Insulation check")
  { date: "2025-09-23", personnel: "Dry-lining crew", workPerformed: "Insulation batts fitted between the studs, inspected before boarding.", areaIds: ["area-living"], weather: weather(8, 15, 11, 1, 12) },
  // 11: ghost D (the photo is dated three days earlier)
  { date: "2025-09-24", personnel: "Window fitter (contractor)", workPerformed: "Kitchen window installed and fixed in the opening.", note: "Frame levelled and packed; sealing to follow.", areaIds: ["area-kitchen"], photoIds: ["demo-photo-06"], weather: weather(10, 18, 14, 0, 7) },
  // 12: bedroom, the satisfied contrast to ghost A
  { date: "2025-09-25", personnel: "Dry-lining crew", workPerformed: "Vapour barrier (Dampfbremse) laid and taped at the joints, photographed before boarding.", areaIds: ["area-bedroom"], photoIds: ["demo-photo-11", "demo-photo-12"], weather: weather(9, 16, 12, 0, 10) },
  // 13: ghost A (drywall in the living room, no vapour-barrier evidence before it)
  { date: "2025-09-26", personnel: "Dry-lining crew", workPerformed: "Drywall (Gipskarton) boarded in the living room and the bedroom.", note: "Boards fixed and ready for jointing.", areaIds: ["area-living", "area-bedroom"], weather: weather(8, 15, 11, 2, 14) },
  // 14: ghost C (screed over the heating pipes, no pressure-test evidence)
  { date: "2025-10-01", personnel: "Screed contractor", workPerformed: "Screed (Estrich) poured over the heating pipes.", note: "Liquid screed poured and levelled.", areaIds: ["area-bathroom"], weather: weather(6, 12, 9, 0, 10) },
  // 15
  { date: "2025-10-03", personnel: "Screed contractor", workPerformed: "Screed laid in the kitchen and the hallway.", areaIds: ["area-kitchen", "area-hallway"], photoIds: ["demo-photo-13", "demo-photo-14", "demo-photo-15", "demo-photo-16"], weather: weather(5, 11, 8, 3, 12) },
  // 16
  { date: "2025-10-06", personnel: "Screed contractor", workPerformed: "Checked the bathroom floor while it cured, room kept ventilated.", areaIds: ["area-bathroom"], photoIds: ["demo-photo-17"], weather: weather(6, 13, 9, 1, 9) },
  // 17
  { date: "2025-10-09", personnel: "Dry-lining crew", workPerformed: "Drywall jointing and filling.", note: "Two coats of filler applied.", areaIds: ["area-living"], weather: weather(5, 12, 8, 2, 11) },
  // 18
  { date: "2025-10-13", personnel: "Joiner (contractor)", workPerformed: "Kitchen base units fitted and levelled.", areaIds: ["area-kitchen"], weather: weather(4, 11, 7, 0, 8) },
  // 19
  { date: "2025-10-20", personnel: "Tiler (contractor)", workPerformed: "Wall tiling started.", areaIds: ["area-bathroom"], weather: weather(3, 10, 6, 1, 13) },
];

const entries = [];
for (const [n, r] of RAW_ENTRIES.entries()) {
  const previousHash = entries.length === 0 ? GENESIS_HASH : entries[entries.length - 1].hash;
  const partial = {
    entryId: `demo-entry-${String(n).padStart(2, "0")}`,
    date: r.date,
    createdAt: `${r.date}T17:00:00.000Z`,
    author: r.author ?? "contractor",
    personnel: r.personnel ?? "",
    workPerformed: r.workPerformed ?? "",
    deliveries: r.deliveries ?? "",
    problems: r.problems ?? "",
    note: r.note ?? "",
    areaIds: [...(r.areaIds ?? [])].sort(),
    photoIds: [...(r.photoIds ?? [])].sort(),
    previousHash,
  };
  if (r.weather) partial.weather = r.weather;
  entries.push({ ...partial, hash: sha256Hex(canonicalContent(partial)) });
}

// ── Cover-up checklist (8 checks; ≥2 norm refs, ≥1 owner-defined, no numbers) ─
const ASI = {
  document: "ÖNORM EN 806-4",
  edition: "2010-07-15",
  issuer: "Austrian Standards International",
  reviewedAt: "2026-11-07",
  url: "https://austrian-standards.at/en/shop/onorm-en-806-4-2010-07-15~p1817037",
};
const DIN = {
  document: "DIN 4108-3",
  edition: "2024-03",
  issuer: "Deutsches Institut für Normung",
  reviewedAt: "2026-11-07",
  url: "https://www.dinmedia.de/de/norm/din-4108-3/373925063",
};
const OVE = {
  document: "OVE E 8101",
  edition: "2025-10-01",
  issuer: "Österreichischer Verband für Elektrotechnik",
  reviewedAt: "2026-11-07",
  url: "https://www.ove.at/fileadmin/userdaten/docs/standardization/OVE-E8101_2025_Anwendungsbereich.pdf",
};

// The advice is written by a person, not generated. No digits, prices or values.
const checks = [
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

// ── Assemble the project ────────────────────────────────────────────────────
const project = {
  meta: {
    projectId: "demo-klosterneuburg",
    name: "Demo — Klosterneuburg Apartment Renovation",
    location: LOCATION,
    isDemo: true,
    createdAt: "2025-09-01T08:00:00.000Z",
  },
  planSheets: planSheetsForJson(),
  entries,
  photos,
  checks,
  findings: [],
  engineConfig: {
    dateThresholdDays: 1,
    gpsRadiusM: 500,
  },
};

async function main() {
  await mkdir(PUBLIC_DEMO, { recursive: true });
  await writeFile(
    resolve(PUBLIC_DEMO, "project.json"),
    JSON.stringify(project, null, 2) + "\n",
  );
  await writeFile(
    resolve(PUBLIC_DEMO, "photo-manifest.json"),
    JSON.stringify(photoManifest, null, 2) + "\n",
  );
  console.log(
    `wrote project.json: ${entries.length} entries, ${photos.length} photos, ${checks.length} checks`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

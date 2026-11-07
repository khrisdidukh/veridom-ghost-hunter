/**
 * T11.3 — Generate public/demo/project.json for the demo project.
 *
 *   node scripts/generate-project.mjs
 *
 * Produces a Klosterneuburg apartment-renovation demo with:
 *   - 2 plan sheets / 6 areas (from scripts/demo-layout.mjs),
 *   - ~20 diary days (Sept–Nov 2025) with a VALID SHA-256 hash chain,
 *   - ~30 photo metas referencing the Creative-Commons source images,
 *   - 7 cover-up checks (≥2 with norm references, ≥1 owner-defined, no numbers),
 *   - exactly four planted ghosts (A–D) — verified by tests/demo/demo-ghosts.test.ts.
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

// ── Canonical serialisation (mirrors src/diary/canonical.ts) ──────────────
// fast-json-stable-stringify: sort object keys recursively, omit undefined,
// keep array order, no whitespace.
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

// ── Photo registry ────────────────────────────────────────────────────────
// Each photo meta maps to a Creative-Commons source image in photos-src.
// prepare-photos.mjs copies `src` → public/demo/photos/<fileName> and stamps
// EXIF DateTimeOriginal = capturedAt. Multiple metas may reuse one source file
// under distinct output file names.
//
// IMPORTANT (photo.areaIds vs the missing-evidence rule):
// The missing-evidence-before-coverup rule treats ANY photo whose `areaIds`
// includes the covered area and whose capture date is on/before the cover-up as
// "evidence of the check" — regardless of what the photo shows. So photos that
// would otherwise sit on area-living before the drywall (Ghost A) or on
// area-bathroom on/before the screed (Ghost C) MUST NOT carry that areaId, or
// the planted ghost would be silently suppressed. Those photos are given
// `areaIds: []`. They are still linked to their diary entry via
// `entry.photoIds` (which is what work-without-evidence inspects), so no noise
// is introduced. Photos on other areas, or on the covered area AFTER the
// cover-up, keep their areaId for a realistic Evidence view.
const photos = [];
function addPhoto({ id, src, fileName, capturedAt, areaIds, gps }) {
  const meta = {
    photoId: id,
    fileName,
    capturedAtSource: "exif",
    areaIds,
    width: 1600,
    height: 1067,
    importedAt: `${capturedAt}T18:00:00.000Z`,
  };
  if (capturedAt) meta.capturedAt = `${capturedAt}T10:30:00.000Z`;
  if (gps) meta.gps = gps;
  photos.push({ meta, src });
  return id;
}

// Klosterneuburg GPS for photos that carry location (all within 500 m → no
// GPS contradiction).
const SITE_GPS = { lat: 48.3052, lng: 16.3431 };

// ── Diary builder ───────────────────────────────────────────────────────────
const entries = [];
let seq = 0;

/**
 * Append a diary entry. Hashes are chained deterministically.
 * entryId and createdAt are derived from the sequence so the JSON is stable.
 */
function addEntry({
  date,
  author = "owner",
  personnel = "",
  workPerformed = "",
  deliveries = "",
  problems = "",
  note = "",
  areaIds = [],
  photoIds = [],
  weather,
}) {
  const n = seq++;
  const entryId = `demo-entry-${String(n).padStart(2, "0")}`;
  const createdAt = `${date}T17:00:00.000Z`;
  const previousHash = entries.length === 0 ? GENESIS_HASH : entries[entries.length - 1].hash;

  const partial = {
    entryId,
    date,
    createdAt,
    author,
    personnel,
    workPerformed,
    deliveries,
    problems,
    note,
    areaIds: [...areaIds].sort(),
    photoIds: [...photoIds].sort(),
    previousHash,
  };
  if (weather) partial.weather = weather;

  const hash = sha256Hex(canonicalContent(partial));
  entries.push({ ...partial, hash });
  return entryId;
}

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

// ── The 20 diary days ─────────────────────────────────────────────────────
// Area ids come from demo-layout.mjs:
//   area-living, area-bathroom, area-kitchen, area-hallway,
//   area-living-sockets, area-bathroom-outlets

// Day 1 — demolition (living room). Photo linked, no ghost.
addEntry({
  date: "2025-09-01",
  personnel: "Max Huber (owner), demolition crew",
  workPerformed: "Demolition of old partition walls and removal of debris in the living room.",
  deliveries: "Skip container delivered.",
  note: "Dusty but dry day.",
  areaIds: ["area-living"],
  photoIds: [addPhoto({ id: "demo-photo-00", src: "Electrical-wiring-rough-in.jpg", fileName: "day01-demolition.jpg", capturedAt: "2025-09-01", areaIds: [], gps: SITE_GPS })],
  weather: weather(11, 19, 15, 0, 12),
});

// Day 2 — demolition (bathroom + kitchen).
addEntry({
  date: "2025-09-03",
  personnel: "Demolition crew",
  workPerformed: "Stripped bathroom tiles and removed old kitchen units.",
  deliveries: "",
  note: "",
  areaIds: ["area-bathroom", "area-kitchen"],
  photoIds: [addPhoto({ id: "demo-photo-01", src: "Estrichverlegung_2.jpg", fileName: "day02-bathroom-strip.jpg", capturedAt: "2025-09-03", areaIds: [] })],
  weather: weather(10, 18, 14, 2, 15),
});

// Day 3 — delivery only (no work performed → no work-without-evidence).
addEntry({
  date: "2025-09-05",
  personnel: "Owner",
  deliveries: "Underfloor heating pipes and manifold delivered.",
  note: "Materials stored in the hallway.",
  areaIds: ["area-hallway"],
  weather: weather(9, 17, 13, 5, 20),
});

// Day 4 — plumbing rough-in (bathroom). Documents pipework laid.
addEntry({
  date: "2025-09-08",
  personnel: "Plumber (contractor)",
  author: "contractor",
  workPerformed: "Laid water supply and waste pipework in the bathroom floor.",
  note: "Pipework routed to manifold position.",
  areaIds: ["area-bathroom"],
  photoIds: [addPhoto({ id: "demo-photo-02", src: "Dornbirn-Ebnit-underfloor_heating-system-01ASD.jpg", fileName: "day04-plumbing.jpg", capturedAt: "2025-09-08", areaIds: [], gps: SITE_GPS })],
  weather: weather(8, 16, 12, 0, 10),
});

// Day 5 — electrical rough-in (living room sockets). Mentions "electrical"
// BEFORE the socket move + drywall → suppresses the "Electrical junction
// boxes" check (keyword "electrical").
addEntry({
  date: "2025-09-10",
  personnel: "Electrician (contractor)",
  author: "contractor",
  workPerformed: "Electrical rough-in: conduit and back-boxes installed in the living room.",
  note: "Cabling pulled to the consumer unit.",
  areaIds: ["area-living-sockets"],
  photoIds: [addPhoto({ id: "demo-photo-03", src: "Electrical-wiring-rough-in.jpg", fileName: "day05-electrical-roughin.jpg", capturedAt: "2025-09-10", areaIds: ["area-living-sockets"], gps: SITE_GPS })],
  weather: weather(9, 18, 13, 0, 8),
});

// Day 6 — underfloor heating loop laid (bathroom). Mentions "underfloor"
// BEFORE the screed → suppresses the "Underfloor heating loop test" check.
// Deliberately avoids the word "pressure" so it does NOT count as evidence for
// the "Pressure test of pipework" check (that is Ghost C, which must fire).
addEntry({
  date: "2025-09-12",
  personnel: "Heating contractor",
  author: "contractor",
  workPerformed: "Underfloor heating loops laid and loop test completed in the bathroom.",
  note: "Underfloor heating loop held tight during the test.",
  areaIds: ["area-bathroom"],
  photoIds: [addPhoto({ id: "demo-photo-04", src: "Dornbirn-Ebnit-underfloor_heating-system-03ASD.jpg", fileName: "day06-underfloor.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS })],
  weather: weather(10, 17, 13, 1, 11),
});

// Day 7 — GHOST B: socket moved vs plan (living room sockets).
// Contains deviation marker "moved". No covering keyword here, so plan-deviation
// severity resolves to "info" (no covering work recorded for this area).
addEntry({
  date: "2025-09-15",
  personnel: "Electrician (contractor)",
  author: "contractor",
  workPerformed: "Steckdose (socket) moved from the north wall to the east wall per owner request.",
  note: "Owner asked to relocate the socket for the new TV position.",
  areaIds: ["area-living-sockets"],
  photoIds: [addPhoto({ id: "demo-photo-05", src: "Electrical-wiring-rough-in.jpg", fileName: "day07-socket-moved.jpg", capturedAt: "2025-09-15", areaIds: ["area-living-sockets"], gps: SITE_GPS })],
  weather: weather(11, 20, 15, 0, 9),
});

// Day 8 — bathroom outlets installed per plan (no deviation marker → no finding
// for area-bathroom-outlets).
addEntry({
  date: "2025-09-17",
  personnel: "Electrician (contractor)",
  author: "contractor",
  workPerformed: "Outlets installed on the east wall of the bathroom as drawn.",
  note: "Matches the electrical plan.",
  areaIds: ["area-bathroom-outlets"],
  photoIds: [addPhoto({ id: "demo-photo-06", src: "Electrical-wiring-rough-in.jpg", fileName: "day08-bathroom-outlets.jpg", capturedAt: "2025-09-17", areaIds: ["area-bathroom-outlets"], gps: SITE_GPS })],
  weather: weather(8, 15, 11, 3, 16),
});

// Day 9 — insulation installed (living room). Mentions "insulation" BEFORE
// drywall → suppresses the "Insulation check" check (keyword "insulation").
addEntry({
  date: "2025-09-19",
  personnel: "Owner, dry-lining crew",
  workPerformed: "Insulation batts installed between studs in the living room.",
  note: "Insulation inspected before boarding.",
  areaIds: ["area-living"],
  photoIds: [addPhoto({ id: "demo-photo-07", src: "Dampfbremse.jpg", fileName: "day09-insulation.jpg", capturedAt: "2025-09-19", areaIds: [], gps: SITE_GPS })],
  weather: weather(7, 14, 10, 6, 22),
});

// Day 10 — window delivery + weather (no work performed).
addEntry({
  date: "2025-09-22",
  personnel: "Owner",
  deliveries: "New windows delivered for the kitchen.",
  note: "Stored in the hallway, protected.",
  areaIds: ["area-hallway"],
  weather: weather(9, 16, 12, 1, 13),
});

// Day 11 — kitchen window installation. GHOST D source: the photo linked here
// is dated 3 days earlier than the entry (set in project.json + EXIF), so
// source-contradiction fires. NB: no "plaster" keyword in the kitchen → the
// "Window sealing tape" (kitchen, Plaster/reveal) check finds no covering entry.
addEntry({
  date: "2025-09-24",
  personnel: "Window fitter (contractor)",
  author: "contractor",
  workPerformed: "Kitchen window installed and fixed into the opening.",
  note: "Frame levelled and packed; sealing to follow.",
  areaIds: ["area-kitchen"],
  photoIds: [addPhoto({ id: "demo-photo-08", src: "Mansard-window-installation-vapor-barrier-before-finishing.jpg", fileName: "day11-window.jpg", capturedAt: "2025-09-21", areaIds: ["area-kitchen"], gps: SITE_GPS })],
  weather: weather(10, 18, 14, 0, 7),
});

// Day 12 — GHOST A: drywall installed in the living room with NO prior
// vapour-barrier evidence (keyword "vapour") → missing-evidence (covered).
addEntry({
  date: "2025-09-26",
  personnel: "Dry-lining crew",
  author: "contractor",
  workPerformed: "Drywall (Gipskarton) boarded over the living-room stud wall.",
  note: "Boards fixed and ready for jointing.",
  areaIds: ["area-living"],
  photoIds: [addPhoto({ id: "demo-photo-09", src: "Dampfbremse_mit_Klebestreifen_Modellaufbau.jpg", fileName: "day12-drywall.jpg", capturedAt: "2025-09-26", areaIds: [], gps: SITE_GPS })],
  weather: weather(8, 15, 11, 2, 14),
});

// Day 13 — screed prep (bathroom): edge insulation strip. Does NOT mention
// "pipework" (so pressure-test evidence stays absent) nor "screed".
addEntry({
  date: "2025-09-29",
  personnel: "Screed contractor",
  author: "contractor",
  workPerformed: "Edge insulation strip fitted around the bathroom perimeter ready for the pour.",
  note: "",
  areaIds: ["area-bathroom"],
  photoIds: [addPhoto({ id: "demo-photo-10", src: "Dornbirn-Ebnit-underfloor_heating-system-05ASD.jpg", fileName: "day13-screed-prep.jpg", capturedAt: "2025-09-29", areaIds: [], gps: SITE_GPS })],
  weather: weather(7, 13, 10, 4, 18),
});

// Day 14 — GHOST C: screed (Estrich) poured in the bathroom with NO prior
// pipework pressure-test evidence (keyword "pipework") → missing-evidence
// (covered). The underfloor loop test (day 6) and pipework laid (day 4) exist,
// but neither documents a pressure TEST of the pipework.
addEntry({
  date: "2025-10-01",
  personnel: "Screed contractor",
  author: "contractor",
  workPerformed: "Screed (Estrich) poured over the bathroom underfloor heating.",
  note: "Liquid screed poured and levelled.",
  areaIds: ["area-bathroom"],
  photoIds: [addPhoto({ id: "demo-photo-11", src: "Dornbirn-liquid_screed-01ASD.jpg", fileName: "day14-screed.jpg", capturedAt: "2025-10-01", areaIds: [], gps: SITE_GPS })],
  weather: weather(6, 12, 9, 0, 10),
});

// Day 15 — screed curing (bathroom), weather note. No new covering work.
addEntry({
  date: "2025-10-03",
  personnel: "Owner",
  workPerformed: "Checked screed curing in the bathroom; kept the room ventilated.",
  note: "",
  areaIds: ["area-bathroom"],
  photoIds: [addPhoto({ id: "demo-photo-12", src: "Dornbirn-liquid_screed-02ASD.jpg", fileName: "day15-curing.jpg", capturedAt: "2025-10-03", areaIds: ["area-bathroom"], gps: SITE_GPS })],
  weather: weather(5, 11, 8, 3, 12),
});

// Day 16 — drywall jointing (living room). Mentions "drywall" but after the
// cover entry (day 12); the vapour check already uses the earliest covering
// entry, so this adds no new finding.
addEntry({
  date: "2025-10-06",
  personnel: "Dry-lining crew",
  author: "contractor",
  workPerformed: "Drywall jointing and filling in the living room.",
  note: "Two coats of filler applied.",
  areaIds: ["area-living"],
  photoIds: [addPhoto({ id: "demo-photo-13", src: "Dampfbremse_mit_Klebestreifen_Modellaufbau.jpg", fileName: "day16-jointing.jpg", capturedAt: "2025-10-06", areaIds: ["area-living"], gps: SITE_GPS })],
  weather: weather(6, 13, 9, 1, 9),
});

// Day 17 — hallway flooring prep.
addEntry({
  date: "2025-10-09",
  personnel: "Owner",
  workPerformed: "Levelled the hallway subfloor ready for flooring.",
  note: "",
  areaIds: ["area-hallway"],
  photoIds: [addPhoto({ id: "demo-photo-14", src: "Einbau_Anhydritestrich.jpg", fileName: "day17-hallway.jpg", capturedAt: "2025-10-09", areaIds: ["area-hallway"], gps: SITE_GPS })],
  weather: weather(5, 12, 8, 2, 11),
});

// Day 18 — kitchen units fitted.
addEntry({
  date: "2025-10-13",
  personnel: "Owner, joiner",
  workPerformed: "Kitchen base units fitted and levelled.",
  note: "",
  areaIds: ["area-kitchen"],
  photoIds: [addPhoto({ id: "demo-photo-15", src: "Estrichverlegung_2.jpg", fileName: "day18-kitchen-units.jpg", capturedAt: "2025-10-13", areaIds: ["area-kitchen"], gps: SITE_GPS })],
  weather: weather(4, 11, 7, 0, 8),
});

// Day 19 — bathroom tiling.
addEntry({
  date: "2025-10-20",
  personnel: "Tiler (contractor)",
  author: "contractor",
  workPerformed: "Wall tiling started in the bathroom.",
  note: "",
  areaIds: ["area-bathroom"],
  photoIds: [addPhoto({ id: "demo-photo-16", src: "Dornbirn-Ebnit-underfloor_heating-system-07ASD.jpg", fileName: "day19-tiling.jpg", capturedAt: "2025-10-20", areaIds: ["area-bathroom"], gps: SITE_GPS })],
  weather: weather(3, 10, 6, 1, 13),
});

// Day 20 — snagging walk-through (living room). Documented with a photo.
addEntry({
  date: "2025-11-03",
  personnel: "Owner",
  workPerformed: "Snagging walk-through of the living room; noted minor filler touch-ups.",
  note: "General progress review.",
  areaIds: ["area-living"],
  photoIds: [addPhoto({ id: "demo-photo-17", src: "Dampfbremse.jpg", fileName: "day20-snagging.jpg", capturedAt: "2025-11-03", areaIds: ["area-living"], gps: SITE_GPS })],
  weather: weather(2, 9, 5, 4, 20),
});

// ── Extra gallery photos (≈30 total) ───────────────────────────────────────
// NOT attached to any diary entry (so no source-contradiction / no
// work-without-evidence). areaIds only point at areas with no FIRING
// missing-evidence check (kitchen / hallway / sockets / outlets) or are empty,
// so they never alter the four planted ghosts. They enrich the gallery only.
addPhoto({ id: "demo-photo-18", src: "Electrical-wiring-rough-in.jpg", fileName: "gallery-electrical-02.jpg", capturedAt: "2025-09-10", areaIds: ["area-living-sockets"], gps: SITE_GPS });
addPhoto({ id: "demo-photo-19", src: "Electrical-wiring-rough-in.jpg", fileName: "gallery-outlets-02.jpg", capturedAt: "2025-09-17", areaIds: ["area-bathroom-outlets"], gps: SITE_GPS });
addPhoto({ id: "demo-photo-20", src: "Mansard-window-installation-vapor-barrier-before-finishing.jpg", fileName: "gallery-window-02.jpg", capturedAt: "2025-09-24", areaIds: ["area-kitchen"], gps: SITE_GPS });
addPhoto({ id: "demo-photo-21", src: "Estrichverlegung_2.jpg", fileName: "gallery-kitchen-02.jpg", capturedAt: "2025-10-13", areaIds: ["area-kitchen"], gps: SITE_GPS });
addPhoto({ id: "demo-photo-22", src: "Einbau_Anhydritestrich.jpg", fileName: "gallery-hallway-02.jpg", capturedAt: "2025-10-09", areaIds: ["area-hallway"], gps: SITE_GPS });
addPhoto({ id: "demo-photo-23", src: "Dornbirn-Ebnit-underfloor_heating-system-02ASD.jpg", fileName: "gallery-underfloor-02.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS });
addPhoto({ id: "demo-photo-24", src: "Dornbirn-Ebnit-underfloor_heating-system-04ASD.jpg", fileName: "gallery-underfloor-04.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS });
addPhoto({ id: "demo-photo-25", src: "Dornbirn-Ebnit-underfloor_heating-system-06ASD.jpg", fileName: "gallery-underfloor-06.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS });
addPhoto({ id: "demo-photo-26", src: "Dornbirn-Ebnit-underfloor_heating-system-08ASD.jpg", fileName: "gallery-underfloor-08.jpg", capturedAt: "2025-09-12", areaIds: [], gps: SITE_GPS });
addPhoto({ id: "demo-photo-27", src: "Dornbirn-liquid_screed-03ASD.jpg", fileName: "gallery-screed-03.jpg", capturedAt: "2025-10-01", areaIds: [], gps: SITE_GPS });
addPhoto({ id: "demo-photo-28", src: "Electrical-wiring-rough-in.jpg", fileName: "gallery-sockets-03.jpg", capturedAt: "2025-09-15", areaIds: ["area-living-sockets"], gps: SITE_GPS });
addPhoto({ id: "demo-photo-29", src: "Einbau_Anhydritestrich.jpg", fileName: "gallery-hallway-03.jpg", capturedAt: "2025-09-22", areaIds: ["area-hallway"], gps: SITE_GPS });

// ── Cover-up checklist (7 checks; ≥2 norm refs, ≥1 owner-defined, no numbers) ─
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

const checks = [
  {
    checkId: "check-pipework-pressure",
    description: "Pressure test of pipework",
    planAreaId: "area-bathroom",
    coveringWork: "Screed pour",
    reference: ASI,
  },
  {
    checkId: "check-vapour-barrier",
    description: "Vapour barrier inspection",
    planAreaId: "area-living",
    coveringWork: "Drywall (Gipskarton)",
    reference: DIN,
  },
  {
    checkId: "check-insulation",
    description: "Insulation check",
    planAreaId: "area-living",
    coveringWork: "Drywall (Gipskarton)",
  },
  {
    checkId: "check-sealing-tape-living",
    description: "Sealing tape at windows",
    planAreaId: "area-living",
    coveringWork: "Window frame cover",
    // owner-defined: no norm reference
  },
  {
    checkId: "check-junction-boxes",
    description: "Electrical junction boxes",
    planAreaId: "area-living-sockets",
    coveringWork: "Drywall / plaster",
    reference: OVE,
  },
  {
    checkId: "check-underfloor-loop",
    description: "Underfloor heating loop test",
    planAreaId: "area-bathroom",
    coveringWork: "Screed pour",
    reference: ASI,
  },
  {
    checkId: "check-window-sealing-kitchen",
    description: "Window sealing tape",
    planAreaId: "area-kitchen",
    coveringWork: "Plaster / reveal",
    // owner-defined: no norm reference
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
  photos: photos.map((p) => p.meta),
  checks,
  findings: [],
  engineConfig: {
    dateThresholdDays: 1,
    gpsRadiusM: 500,
  },
};

// The photo → source-image manifest (consumed by prepare-photos.mjs).
const photoManifest = photos.map((p) => ({
  src: p.src,
  fileName: p.meta.fileName,
  capturedAt: p.meta.capturedAt ?? null,
}));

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

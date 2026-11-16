import { describe, it, expect, beforeAll } from "vitest";
import { buildDemoProject, DEMO_PHOTO_SPECS, DEMO_PLAN_SHEETS } from "@/demo/demoData";
import { webCryptoSha256 } from "@/diary/hash";
import type { DiaryEntry, Project } from "@/domain/types";
import { planSheetsForJson } from "../../scripts/demo-layout.mjs";

/**
 * Demo story (REQ-P5.1–P5.3, P6.4, P6.5; design §7.3, §7.4).
 *
 * The rule engine matches text, so the demo data has to be written with care.
 * These tests keep the keyword hygiene that makes exactly four ghosts, and keep
 * every photo where its subject belongs.
 */

let project: Project;

beforeAll(async () => {
  project = await buildDemoProject(webCryptoSha256);
});

/** Design §7.3: [photoId, fileName, source file, capture day, entry, areaIds]. */
const PHOTO_TABLE: [string, string, string, string, string, string[]][] = [
  ["demo-photo-01", "p01-electrical-rough-in.jpg", "Electrical-wiring-rough-in.jpg", "2025-09-10", "demo-entry-04", ["area-living-sockets"]],
  ["demo-photo-02", "p02-underfloor-kitchen-1.jpg", "Dornbirn-Ebnit-underfloor_heating-system-01ASD.jpg", "2025-09-19", "demo-entry-08", ["area-kitchen"]],
  ["demo-photo-03", "p03-underfloor-kitchen-2.jpg", "Dornbirn-Ebnit-underfloor_heating-system-02ASD.jpg", "2025-09-19", "demo-entry-08", ["area-kitchen"]],
  ["demo-photo-04", "p04-underfloor-kitchen-3.jpg", "Dornbirn-Ebnit-underfloor_heating-system-03ASD.jpg", "2025-09-19", "demo-entry-08", ["area-kitchen"]],
  ["demo-photo-05", "p05-underfloor-kitchen-4.jpg", "Dornbirn-Ebnit-underfloor_heating-system-04ASD.jpg", "2025-09-19", "demo-entry-08", ["area-kitchen"]],
  ["demo-photo-06", "p06-window-membrane.jpg", "Mansard-window-installation-vapor-barrier-before-finishing.jpg", "2025-09-21", "demo-entry-11", ["area-kitchen"]],
  ["demo-photo-07", "p07-underfloor-hallway-1.jpg", "Dornbirn-Ebnit-underfloor_heating-system-05ASD.jpg", "2025-09-22", "demo-entry-09", ["area-hallway"]],
  ["demo-photo-08", "p08-underfloor-hallway-2.jpg", "Dornbirn-Ebnit-underfloor_heating-system-06ASD.jpg", "2025-09-22", "demo-entry-09", ["area-hallway"]],
  ["demo-photo-09", "p09-underfloor-hallway-3.jpg", "Dornbirn-Ebnit-underfloor_heating-system-07ASD.jpg", "2025-09-22", "demo-entry-09", ["area-hallway"]],
  ["demo-photo-10", "p10-underfloor-hallway-4.jpg", "Dornbirn-Ebnit-underfloor_heating-system-08ASD.jpg", "2025-09-22", "demo-entry-09", ["area-hallway"]],
  ["demo-photo-11", "p11-vapour-barrier.jpg", "Dampfbremse.jpg", "2025-09-25", "demo-entry-12", ["area-bedroom"]],
  ["demo-photo-12", "p12-vapour-barrier-taped.jpg", "Dampfbremse_mit_Klebestreifen_Modellaufbau.jpg", "2025-09-25", "demo-entry-12", ["area-bedroom"]],
  ["demo-photo-13", "p13-screed-kitchen-1.jpg", "Dornbirn-liquid_screed-01ASD.jpg", "2025-10-03", "demo-entry-15", ["area-kitchen"]],
  ["demo-photo-14", "p14-screed-kitchen-2.jpg", "Dornbirn-liquid_screed-02ASD.jpg", "2025-10-03", "demo-entry-15", ["area-kitchen"]],
  ["demo-photo-15", "p15-screed-hallway-1.jpg", "Dornbirn-liquid_screed-03ASD.jpg", "2025-10-03", "demo-entry-15", ["area-hallway"]],
  ["demo-photo-16", "p16-screed-hallway-2.jpg", "Estrichverlegung_2.jpg", "2025-10-03", "demo-entry-15", ["area-hallway"]],
  ["demo-photo-17", "p17-screed-bathroom.jpg", "Einbau_Anhydritestrich.jpg", "2025-10-06", "demo-entry-16", ["area-bathroom"]],
];

/** Same markers as src/engine/rules/plan-deviation.ts. The rule matches substrings. */
const DEVIATION_MARKERS = [
  "moved", "verschoben", "changed", "geändert", "statt", "abweichend", "deviation",
  "relocated", "modified", "angepasst", "instead of", "as built",
];

const fullText = (e: DiaryEntry) =>
  [e.workPerformed, e.deliveries, e.problems, e.note].join(" ").toLowerCase();

const num = (e: DiaryEntry) => Number(e.entryId.slice("demo-entry-".length));

const dayDiff = (a: string, b: string) =>
  Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;

describe("Photos: each source once, where its subject matches (REQ-P5.1)", () => {
  it("matches the table of design §7.3 exactly", () => {
    expect(project.photos).toHaveLength(PHOTO_TABLE.length);
    for (const [photoId, fileName, src, day, entryId, areaIds] of PHOTO_TABLE) {
      const meta = project.photos.find((p) => p.photoId === photoId);
      expect(meta, photoId).toBeDefined();
      expect(meta!.fileName).toBe(fileName);
      expect(meta!.capturedAt).toBe(`${day}T10:30:00.000Z`);
      expect(meta!.capturedAtSource).toBe("exif");
      expect(meta!.areaIds).toEqual(areaIds);
      expect(DEMO_PHOTO_SPECS.find((s) => s.id === photoId)?.src).toBe(src);
      const linked = project.entries.filter((e) => e.photoIds.includes(photoId));
      expect(linked.map((e) => e.entryId), photoId).toEqual([entryId]);
    }
  });

  it("uses each Creative Commons source file exactly once", () => {
    const srcs = DEMO_PHOTO_SPECS.map((s) => s.src);
    expect(srcs).toHaveLength(17);
    expect(new Set(srcs).size).toBe(17);
  });

  it("uses unique photo ids and unique output file names", () => {
    expect(new Set(project.photos.map((p) => p.photoId)).size).toBe(17);
    expect(new Set(project.photos.map((p) => p.fileName)).size).toBe(17);
  });

  it("keeps every photo within one day of its entry, except the window photo (three days)", () => {
    for (const e of project.entries) {
      for (const photoId of e.photoIds) {
        const p = project.photos.find((x) => x.photoId === photoId)!;
        const diff = dayDiff(p.capturedAt!.slice(0, 10), e.date);
        if (photoId === "demo-photo-06") expect(diff).toBe(3);
        else expect(diff, `${photoId} vs ${e.entryId}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("gives every entry with a photo a plan area", () => {
    for (const e of project.entries) {
      if (e.photoIds.length > 0) expect(e.areaIds.length, e.entryId).toBeGreaterThan(0);
    }
  });

  it("only references areas and photos that exist", () => {
    const areaIds = new Set(project.planSheets.flatMap((s) => s.areas.map((a) => a.areaId)));
    const photoIds = new Set(project.photos.map((p) => p.photoId));
    for (const e of project.entries) {
      for (const a of e.areaIds) expect(areaIds.has(a), `${e.entryId} → ${a}`).toBe(true);
      for (const p of e.photoIds) expect(photoIds.has(p), `${e.entryId} → ${p}`).toBe(true);
    }
    for (const p of project.photos) {
      for (const a of p.areaIds) expect(areaIds.has(a), `${p.photoId} → ${a}`).toBe(true);
    }
    for (const c of project.checks) expect(areaIds.has(c.planAreaId), c.checkId).toBe(true);
  });
});

describe("Diary days (design §7.3)", () => {
  it("has 20 entries numbered 00–19 in date order, with a valid createdAt order", () => {
    expect(project.entries.map((e) => e.entryId)).toEqual(
      Array.from({ length: 20 }, (_, i) => `demo-entry-${String(i).padStart(2, "0")}`),
    );
    const dates = project.entries.map((e) => e.date);
    expect([...dates].sort()).toEqual(dates);
    expect(new Set(dates).size).toBe(20);
  });

  it("keeps the four photo-less work days with their plan area (REQ-P5.3)", () => {
    for (const n of [0, 1, 17, 18, 19]) {
      const e = project.entries[n]!;
      expect(e.photoIds, e.entryId).toEqual([]);
      expect(e.areaIds.length, e.entryId).toBeGreaterThan(0);
      expect(e.workPerformed.length, e.entryId).toBeGreaterThan(0);
    }
  });

  it("puts the socket move on entry 06 and nowhere else", () => {
    const e06 = project.entries[6]!;
    expect(e06.areaIds).toEqual(["area-living-sockets"]);
    expect(fullText(e06)).toContain("moved");
  });
});

describe("Keyword hygiene keeps exactly four ghosts (design §7.4)", () => {
  it("ghost A: nothing about a vapour barrier in the living room up to the drywall day, and no living-room photo", () => {
    for (const e of project.entries) {
      if (e.areaIds.includes("area-living") && num(e) <= 13) {
        expect(fullText(e), e.entryId).not.toContain("vapour");
      }
    }
    expect(project.photos.filter((p) => p.areaIds.includes("area-living"))).toEqual([]);
  });

  it("ghost C: nothing about a pressure test in the bathroom up to the screed day, and no earlier bathroom photo", () => {
    for (const e of project.entries) {
      if (e.areaIds.includes("area-bathroom") && num(e) <= 14) {
        expect(fullText(e), e.entryId).not.toContain("pressure");
      }
    }
    const early = project.photos.filter(
      (p) => p.areaIds.includes("area-bathroom") && p.capturedAt!.slice(0, 10) <= "2025-10-01",
    );
    expect(early).toEqual([]);
    const bathroomPhotos = project.photos.filter((p) => p.areaIds.includes("area-bathroom"));
    expect(bathroomPhotos.map((p) => p.capturedAt!.slice(0, 10))).toEqual(["2025-10-06"]);
  });

  it("owner-defined sealing-tape checks find no covering work", () => {
    for (const e of project.entries) {
      if (e.areaIds.includes("area-kitchen")) expect(fullText(e), e.entryId).not.toContain("plaster");
      if (e.areaIds.includes("area-living")) expect(fullText(e), e.entryId).not.toContain("window");
    }
  });

  it("no sockets entry mentions drywall", () => {
    for (const e of project.entries) {
      if (e.areaIds.includes("area-living-sockets")) expect(fullText(e), e.entryId).not.toContain("drywall");
    }
  });

  it("no entry other than 06 contains a deviation marker", () => {
    for (const e of project.entries) {
      if (e.entryId === "demo-entry-06") continue;
      const text = fullText(e);
      const hit = DEVIATION_MARKERS.find((m) => text.includes(m));
      expect(hit, `${e.entryId} contains "${hit}"`).toBeUndefined();
    }
  });

  it("no entry text announces work as scheduled (all covering work reads as done)", () => {
    const scheduled = ["scheduled", "planned", "geplant", "folgende woche", "next week", "nächste woche", "demnächst", "upcoming"];
    for (const e of project.entries) {
      const text = fullText(e);
      const hit = scheduled.find((m) => text.includes(m));
      expect(hit, `${e.entryId} contains "${hit}"`).toBeUndefined();
    }
  });
});

describe("Advice texts (REQ-P6.4, P6.5)", () => {
  it("every check has ifMissed text without digits or currency", () => {
    expect(project.checks).toHaveLength(8);
    for (const c of project.checks) {
      expect(c.ifMissed, c.checkId).toBeDefined();
      for (const text of [c.ifMissed!.now, c.ifMissed!.later]) {
        expect(text.trim().length, c.checkId).toBeGreaterThan(0);
        expect(text, c.checkId).not.toMatch(/\d/);
        expect(text, c.checkId).not.toMatch(/€|\bEUR\b|\bEuros?\b/i);
      }
    }
  });

  it("the pipework pressure test advice follows REQ-P6.4 AC2", () => {
    const c = project.checks.find((k) => k.checkId === "check-pipework-pressure")!;
    expect(c.ifMissed!.now).toMatch(/plumber/);
    expect(c.ifMissed!.now).toMatch(/signed pressure-test record/);
    expect(c.ifMissed!.now).toMatch(/before the tiles go on/);
    expect(c.ifMissed!.later).toMatch(/opening the floor/);
  });

  it("norm references name documents only", () => {
    for (const c of project.checks) {
      if (!c.reference) continue;
      expect(Object.keys(c.reference).sort()).toEqual(["document", "edition", "issuer", "reviewedAt", "url"].sort());
    }
  });
});

describe("Plan areas mirror scripts/demo-layout.mjs", () => {
  it("demoData sheets equal the layout's JSON sheets", () => {
    expect(DEMO_PLAN_SHEETS).toEqual(planSheetsForJson());
  });
});

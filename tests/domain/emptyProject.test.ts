import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  createEmptyProject,
  validateLocation,
  DEFAULT_LOCATION,
} from "@/domain/emptyProject";
import { verifyChain } from "@/diary/verifyChain";
import { fakeSha256 } from "@/diary/hash";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { serializeForExport, parseImport } from "@/diary/serialize";
import {
  DEFAULT_DATE_THRESHOLD_DAYS,
  DEFAULT_GPS_RADIUS_M,
} from "@/domain/constants";

const NOW = "2025-11-16T20:00:00.000Z";

function make(name = "My house", lat = 48.2, lng = 16.37) {
  return createEmptyProject({
    name,
    location: { lat, lng, label: "Vienna" },
    now: NOW,
    id: "proj-1",
  });
}

describe("createEmptyProject", () => {
  it("has no entries, photos, plan sheets, checks or findings", () => {
    const p = make();
    expect(p.entries).toEqual([]);
    expect(p.photos).toEqual([]);
    expect(p.planSheets).toEqual([]);
    expect(p.checks).toEqual([]);
    expect(p.findings).toEqual([]);
  });

  it("is not a demo and carries the given meta", () => {
    const p = make("Haus Muster");
    expect(p.meta).toEqual({
      projectId: "proj-1",
      name: "Haus Muster",
      location: { lat: 48.2, lng: 16.37, label: "Vienna" },
      isDemo: false,
      createdAt: NOW,
    });
  });

  it("uses the default engine config", () => {
    expect(make().engineConfig).toEqual({
      dateThresholdDays: DEFAULT_DATE_THRESHOLD_DAYS,
      gpsRadiusM: DEFAULT_GPS_RADIUS_M,
    });
  });

  it("trims the project name", () => {
    expect(make("  Haus  ").meta.name).toBe("Haus");
  });

  it("does not share arrays between two projects", () => {
    const a = make();
    const b = make();
    expect(a.entries).not.toBe(b.entries);
  });

  it("exposes a default location inside the valid range", () => {
    expect(validateLocation(DEFAULT_LOCATION)).toEqual([]);
  });
});

describe("P19 — empty project is clean", () => {
  const arbName = fc.string({ minLength: 1, maxLength: 40 });
  const arbLat = fc.double({ min: -90, max: 90, noNaN: true });
  const arbLng = fc.double({ min: -180, max: 180, noNaN: true });

  it("verifies, yields no findings and round-trips through export/import", async () => {
    await fc.assert(
      fc.asyncProperty(arbName, arbLat, arbLng, async (name, lat, lng) => {
        const p = createEmptyProject({
          name,
          location: { lat, lng, label: "Site" },
          now: NOW,
          id: "p",
        });
        const v = await verifyChain(p.entries, fakeSha256);
        expect(v.ok).toBe(true);
        expect(runGhostHunt(p)).toEqual([]);
        const back = parseImport(serializeForExport(p, NOW));
        expect(back).toEqual(JSON.parse(JSON.stringify(p)));
      }),
      { numRuns: 1000 },
    );
  });
});

describe("validateLocation", () => {
  it("accepts the range limits", () => {
    expect(validateLocation({ lat: -90, lng: -180 })).toEqual([]);
    expect(validateLocation({ lat: 90, lng: 180 })).toEqual([]);
  });

  it("rejects a latitude outside -90…90", () => {
    const msgs = validateLocation({ lat: 90.1, lng: 0 });
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/latitude/i);
    expect(validateLocation({ lat: -91, lng: 0 })[0]).toMatch(/latitude/i);
  });

  it("rejects a longitude outside -180…180", () => {
    const msgs = validateLocation({ lat: 0, lng: 180.5 });
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/longitude/i);
  });

  it("reports both problems", () => {
    expect(validateLocation({ lat: 100, lng: 200 })).toHaveLength(2);
  });

  it("rejects NaN and infinity", () => {
    expect(validateLocation({ lat: NaN, lng: 0 })).toHaveLength(1);
    expect(validateLocation({ lat: 0, lng: Infinity })).toHaveLength(1);
  });

  it("is empty iff both values are in range", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -200, max: 200, noNaN: true }),
        fc.double({ min: -400, max: 400, noNaN: true }),
        (lat, lng) => {
          const inRange = Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
          return (validateLocation({ lat, lng }).length === 0) === inRange;
        },
      ),
    );
  });
});

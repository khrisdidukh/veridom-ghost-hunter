import { describe, it, expect } from "vitest";
import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_CREDITS, DEMO_CREDITS_NOTE } from "@/demo/credits";
import { DEMO_PHOTO_SPECS } from "@/demo/demoData";

/** REQ-P10.4 AC2: the credits cover every photo of the demo. */
const SRC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../public/demo/photos-src");

describe("Demo credits", () => {
  it("has 17 rows with author, licence and a Commons link", () => {
    expect(DEMO_CREDITS).toHaveLength(17);
    for (const c of DEMO_CREDITS) {
      expect(c.author.trim().length, c.fileName).toBeGreaterThan(0);
      expect(c.licence, c.fileName).toMatch(/^CC BY-SA \d\.\d$/);
      expect(c.url, c.fileName).toBe(`https://commons.wikimedia.org/wiki/File:${c.fileName}`);
    }
  });

  it("covers every source file used by a demo photo, once", () => {
    const credited = DEMO_CREDITS.map((c) => c.fileName);
    expect(new Set(credited).size).toBe(credited.length);
    expect([...credited].sort()).toEqual(DEMO_PHOTO_SPECS.map((s) => s.src).sort());
  });

  it("covers every file in public/demo/photos-src", () => {
    const onDisk = readdirSync(SRC_DIR).filter((f) => f.toLowerCase().endsWith(".jpg")).sort();
    expect(DEMO_CREDITS.map((c) => c.fileName).sort()).toEqual(onDisk);
  });

  it("says the photos are sample data", () => {
    expect(DEMO_CREDITS_NOTE).toMatch(/sample data/);
  });
});

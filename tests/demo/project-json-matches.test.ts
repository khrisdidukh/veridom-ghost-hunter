import { describe, it, expect } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDemoProject, demoPhotoManifest } from "@/demo/demoData";
import { webCryptoSha256 } from "@/diary/hash";
import type { Project } from "@/domain/types";

/**
 * Drift guards for the generated demo assets (REQ-P5.5):
 *
 * - `public/demo/project.json` (scripts/generate-project.mjs) must match the
 *   authoritative builder in src/demo/demoData.ts: entries with hashes, photos,
 *   checks (with ifMissed), sheets.
 * - `public/demo/photo-manifest.json` must match the photo table.
 * - `public/demo/photos/` holds exactly the manifest's files: no stale file of
 *   the 30-photo version, and none missing.
 *
 * Regenerate with `npm run demo:build`, then `git rm` stale photo files.
 */
const __dirname = dirname(fileURLToPath(import.meta.url));
const DEMO_DIR = resolve(__dirname, "../../public/demo");
const PROJECT_JSON = resolve(DEMO_DIR, "project.json");
const MANIFEST_JSON = resolve(DEMO_DIR, "photo-manifest.json");
const PHOTOS_DIR = resolve(DEMO_DIR, "photos");
const SRC_DIR = resolve(__dirname, "../../demo-src/photos-src");

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return null;
  }
}

describe("Generated project.json matches the authoritative demo builder", () => {
  it("meta, entries, photos, checks and sheets agree (or file absent → skipped)", async () => {
    const onDisk = await readJson<Project>(PROJECT_JSON);
    if (!onDisk) {
      // Assets not generated in this environment; correctness is covered by
      // tests/demo/demo-ghosts.test.ts against the in-memory builder.
      expect(onDisk).toBeNull();
      return;
    }
    const built = await buildDemoProject(webCryptoSha256);

    expect(onDisk.meta).toEqual(built.meta);
    expect(onDisk.entries).toEqual(built.entries);
    expect(onDisk.photos).toEqual(built.photos);
    expect(onDisk.checks).toEqual(built.checks);
    expect(onDisk.planSheets).toEqual(built.planSheets);
    expect(onDisk.engineConfig).toEqual(built.engineConfig);
  });
});

describe("photo-manifest.json matches the photo table", () => {
  it("lists the 17 photos with source, output name and capture time", async () => {
    const manifest = await readJson<unknown[]>(MANIFEST_JSON);
    expect(manifest).not.toBeNull();
    expect(manifest).toEqual(demoPhotoManifest());
    expect(manifest).toHaveLength(17);
  });

  it("names a source file that exists for every row", () => {
    for (const row of demoPhotoManifest()) {
      expect(existsSync(resolve(SRC_DIR, row.src)), row.src).toBe(true);
    }
  });
});

describe("public/demo/photos holds exactly the manifest's files", () => {
  const files = () =>
    existsSync(PHOTOS_DIR)
      ? readdirSync(PHOTOS_DIR).filter((f) => !f.startsWith("."))
      : [];

  it("has no orphan file (stale files from the 30-photo version)", () => {
    const expected = new Set(demoPhotoManifest().map((r) => r.fileName));
    const orphans = files().filter((f) => !expected.has(f));
    expect(orphans).toEqual([]);
  });

  it("has every file of the manifest (run npm run demo:photos)", () => {
    const present = new Set(files());
    const missing = demoPhotoManifest()
      .map((r) => r.fileName)
      .filter((f) => !present.has(f));
    expect(missing).toEqual([]);
  });
});

import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDemoProject } from "@/demo/demoData";
import { webCryptoSha256 } from "@/diary/hash";
import type { Project } from "@/domain/types";

/**
 * Drift guard: the static `public/demo/project.json` (produced by
 * scripts/generate-project.mjs) must match the authoritative builder in
 * src/demo/demoData.ts — same entries (with hashes), photos, checks, sheets.
 *
 * If the file has not been generated yet (`npm run demo:project`), the test is
 * skipped rather than failed: the demo-ghosts test already covers correctness
 * from the in-memory builder. When the file IS present, any mismatch between
 * the generator and the TS data is caught here.
 */
const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_JSON = resolve(__dirname, "../../public/demo/project.json");

async function readProjectJson(): Promise<Project | null> {
  try {
    const raw = await readFile(PROJECT_JSON, "utf8");
    return JSON.parse(raw) as Project;
  } catch {
    return null;
  }
}

describe("Generated project.json matches the authoritative demo builder", () => {
  it("entries, photos, checks and sheets agree (or file absent → skipped)", async () => {
    const onDisk = await readProjectJson();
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

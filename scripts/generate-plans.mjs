/**
 * Generate the two demo plan PDFs.
 *
 *   node scripts/generate-plans.mjs
 *
 * Writes:
 *   public/demo/plan-ground-floor.pdf   (sheet A.01)
 *   public/demo/plan-electrical.pdf     (sheet A.02)
 *
 * The drawing itself lives in `plan-draw.mjs`; the geometry in
 * `demo-layout.mjs`, which the project.json generator also reads.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SHEETS } from "./demo-layout.mjs";
import { buildSheetPdf } from "./plan-draw.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DEMO = resolve(__dirname, "../public/demo");

async function main() {
  await mkdir(PUBLIC_DEMO, { recursive: true });
  for (const sheet of SHEETS) {
    const { bytes } = await buildSheetPdf(sheet);
    const outPath = resolve(PUBLIC_DEMO, sheet.pdfFileName.replace(/^demo\//, ""));
    await writeFile(outPath, bytes);
    console.log(`wrote ${outPath} (${bytes.length} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

/**
 * T11.1 — Generate the two demo plan PDFs programmatically with pdf-lib 1.17.1.
 *
 *   node scripts/generate-plans.mjs
 *
 * Writes:
 *   public/demo/plan-ground-floor.pdf   (sheet A.01)
 *   public/demo/plan-electrical.pdf     (sheet A.02)
 *
 * The room rectangles are drawn from `scripts/demo-layout.mjs`, the same source
 * the project.json generator reads, so the polygons in the JSON line up exactly
 * with what is drawn on the page. pdf-lib's coordinate origin is bottom-left, so
 * we flip the top-left-origin layout coordinates when drawing.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { PAGE_HEIGHT, PAGE_WIDTH, SHEETS } from "./demo-layout.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DEMO = resolve(__dirname, "../public/demo");

/** Parse a "#rrggbbaa" or "#rrggbb" CSS colour into pdf-lib rgb + opacity. */
function parseColour(css) {
  const hex = css.replace("#", "");
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const a = hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
  return { color: rgb(r, g, b), opacity: a };
}

async function drawSheet(doc, font, sheet) {
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

  // Title block (top-left origin values converted to bottom-left for pdf-lib).
  page.drawText(`${sheet.sheetNumber}  ${sheet.title}`, {
    x: 40,
    y: PAGE_HEIGHT - 50,
    size: 20,
    font,
    color: rgb(0.1, 0.1, 0.12),
  });
  page.drawText("Veridom Ghost Hunter — demo sample plan (not a real site)", {
    x: 40,
    y: PAGE_HEIGHT - 70,
    size: 10,
    font,
    color: rgb(0.45, 0.45, 0.5),
  });

  // Outer building outline.
  page.drawRectangle({
    x: 50,
    y: 50,
    width: PAGE_WIDTH - 100,
    height: PAGE_HEIGHT - 150,
    borderColor: rgb(0.2, 0.2, 0.25),
    borderWidth: 2,
  });

  // Rooms.
  for (const area of sheet.areas) {
    const [x, topY, w, h] = area.rectDef;
    // Flip y: layout is top-left origin; pdf-lib is bottom-left origin.
    const pdfY = PAGE_HEIGHT - topY - h;
    const { color, opacity } = parseColour(area.fillColour);

    page.drawRectangle({
      x,
      y: pdfY,
      width: w,
      height: h,
      color,
      opacity,
      borderColor: rgb(0.25, 0.25, 0.3),
      borderWidth: 1.5,
    });

    page.drawText(area.label, {
      x: x + 8,
      y: pdfY + h - 18,
      size: 11,
      font,
      color: rgb(0.1, 0.1, 0.12),
    });
    if (area.plannedWork) {
      page.drawText(area.plannedWork, {
        x: x + 8,
        y: pdfY + h - 34,
        size: 9,
        font,
        color: rgb(0.3, 0.3, 0.35),
      });
    }
  }
}

async function buildSheetPdf(sheet) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${sheet.sheetNumber} ${sheet.title}`);
  doc.setProducer("Veridom Ghost Hunter demo generator");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  await drawSheet(doc, font, sheet);
  return doc.save();
}

async function main() {
  await mkdir(PUBLIC_DEMO, { recursive: true });
  for (const sheet of SHEETS) {
    const bytes = await buildSheetPdf(sheet);
    const outName = sheet.pdfFileName.replace(/^demo\//, "");
    const outPath = resolve(PUBLIC_DEMO, outName);
    await writeFile(outPath, bytes);
    console.log(`wrote ${outPath} (${bytes.length} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

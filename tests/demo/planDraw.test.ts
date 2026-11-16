import { describe, it, expect, beforeAll } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  DIMENSION,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  SHEETS,
  SOCKET_LEGEND,
  TITLE_BLOCK,
} from "../../scripts/demo-layout.mjs";
import type { LayoutSheet } from "../../scripts/demo-layout.mjs";
import { buildSheetPdf } from "../../scripts/plan-draw.mjs";

const built = new Map<string, { bytes: Uint8Array; texts: string[] }>();

beforeAll(async () => {
  for (const sheet of SHEETS) {
    built.set(sheet.sheetNumber, await buildSheetPdf(sheet));
  }
});

function get(sheet: LayoutSheet) {
  const b = built.get(sheet.sheetNumber);
  if (!b) throw new Error(`not built: ${sheet.sheetNumber}`);
  return b;
}

describe.each(SHEETS.map((s) => [s.sheetNumber, s] as const))(
  "buildSheetPdf %s",
  (_number, sheet) => {
    it("returns an A4 landscape PDF", async () => {
      const { bytes } = get(sheet);
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBe(1);
      const size = doc.getPage(0).getSize();
      expect([size.width, size.height]).toEqual([PAGE_WIDTH, PAGE_HEIGHT]);
    });

    it("has a title block with number, title, scale, date and the demo notice (REQ-P4.2)", () => {
      const { texts } = get(sheet);
      expect(texts).toContain(sheet.sheetNumber);
      expect(texts).toContain(sheet.title);
      expect(texts).toContain("DEMO — sample plan, not a real site");
      expect(texts).toContain(TITLE_BLOCK.notice);
      expect(texts).toContain(TITLE_BLOCK.projectName);
      expect(texts).toContain("Scale 1:50");
      expect(texts).toContain(TITLE_BLOCK.date);
    });

    it("draws no room name or area label (REQ-P3.2 AC1)", () => {
      const { texts } = get(sheet);
      const names = SHEETS.flatMap((s) =>
        s.areas.flatMap((a) => [a.label, a.shortLabel, a.plannedWork ?? ""]),
      ).filter((n) => n !== "");
      for (const t of texts) {
        expect(names, `text "${t}"`).not.toContain(t);
        expect(t).not.toMatch(/living|bedroom|bathroom|kitchen|hallway/i);
      }
    });

    it("is deterministic in its texts", async () => {
      const again = await buildSheetPdf(sheet);
      expect(again.texts).toEqual(get(sheet).texts);
    });
  },
);

describe("allowed texts only (REQ-P3.2 AC2)", () => {
  const common = [
    TITLE_BLOCK.notice,
    TITLE_BLOCK.projectName,
    TITLE_BLOCK.scale,
    TITLE_BLOCK.date,
    "N",
  ];
  const sorted = (a: string[]) => [...a].sort();

  it("A.01: title block, scale, dimension, north mark", () => {
    const sheet = SHEETS[0] as LayoutSheet;
    expect(sorted(get(sheet).texts)).toEqual(
      sorted([...common, sheet.sheetNumber, sheet.title, DIMENSION.label]),
    );
  });

  it("A.02: title block, scale, north mark, socket legend (REQ-P4.3)", () => {
    const sheet = SHEETS[1] as LayoutSheet;
    const { texts } = get(sheet);
    expect(texts).toContain(SOCKET_LEGEND);
    expect(sorted(texts)).toEqual(
      sorted([...common, sheet.sheetNumber, sheet.title, SOCKET_LEGEND]),
    );
  });

  it("the dimension text is computed from the geometry", () => {
    expect(get(SHEETS[0] as LayoutSheet).texts).toContain("12.70 m");
  });
});

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  FIT_BUTTON_LABEL,
  ZOOM_STEPS,
  displayWidth,
  fitScale,
  needsHScroll,
  renderScale,
  stepZoom,
  zoomLabel,
} from "../../src/ui/plan/fit";

/**
 * Container/page pairs whose fit ratio lies inside the clamp range
 * [0.1, 4], and whose width is large enough that 150 % is visibly wider.
 */
const sizes = fc
  .record({
    page: fc.integer({ min: 100, max: 2000 }),
    ratio: fc.double({ min: 0.12, max: 3.9, noNaN: true }),
  })
  .map(({ page, ratio }) => ({ page, width: page * ratio }));

describe("fitScale", () => {
  it("is floor(container) / page", () => {
    expect(fitScale(421.9, 842)).toBeCloseTo(421 / 842, 12);
  });

  it("clamps to [0.1, 4]", () => {
    expect(fitScale(10, 1000)).toBe(0.1);
    expect(fitScale(5000, 100)).toBe(4);
  });

  it("returns 1 for an unusable container or page width", () => {
    expect(fitScale(0, 842)).toBe(1);
    expect(fitScale(-5, 842)).toBe(1);
    expect(fitScale(Number.NaN, 842)).toBe(1);
    expect(fitScale(500, 0)).toBe(1);
  });
});

describe("displayWidth", () => {
  it("equals floor(container) at zoom 1", () => {
    expect(displayWidth(842, fitScale(390, 842), 1)).toBe(390);
    expect(displayWidth(842, fitScale(1043.7, 842), 1)).toBe(1043);
  });

  it("multiplies the fitted width by the zoom", () => {
    expect(displayWidth(842, fitScale(400, 842), 2)).toBe(800);
  });
});

describe("P8 — fit never overflows (REQ-P2.1)", () => {
  it("displayWidth at zoom 1 is <= floor(container) and needs no scroll", () => {
    fc.assert(
      fc.property(sizes, ({ page, width }) => {
        const fit = fitScale(width, page);
        const shown = displayWidth(page, fit, 1);
        expect(shown).toBeLessThanOrEqual(Math.floor(width));
        expect(shown).toBe(Math.floor(width));
        expect(needsHScroll(width, shown)).toBe(false);
      }),
      { numRuns: 1000 },
    );
  });
});

describe("P9 — zoom (REQ-P2.2)", () => {
  it("displayWidth is non-decreasing over the zoom steps", () => {
    fc.assert(
      fc.property(sizes, ({ page, width }) => {
        const fit = fitScale(width, page);
        const widths = ZOOM_STEPS.map((z) => displayWidth(page, fit, z));
        for (let i = 1; i < widths.length; i++) {
          expect(widths[i]!).toBeGreaterThanOrEqual(widths[i - 1]!);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it("scrolls horizontally exactly when zoom is above Fit", () => {
    fc.assert(
      fc.property(
        sizes,
        fc.constantFrom(...ZOOM_STEPS),
        ({ page, width }, zoom) => {
          const fit = fitScale(width, page);
          expect(needsHScroll(width, displayWidth(page, fit, zoom))).toBe(
            zoom > 1,
          );
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("stepZoom stays inside the steps and saturates at the ends", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ZOOM_STEPS),
        fc.constantFrom<1 | -1>(1, -1),
        (zoom, dir) => {
          expect(ZOOM_STEPS).toContain(stepZoom(zoom, dir));
        },
      ),
      { numRuns: 1000 },
    );
    expect(stepZoom(1, -1)).toBe(1);
    expect(stepZoom(3, 1)).toBe(3);
  });

  it("stepZoom moves one step", () => {
    expect(stepZoom(1, 1)).toBe(1.5);
    expect(stepZoom(1.5, 1)).toBe(2);
    expect(stepZoom(2, 1)).toBe(3);
    expect(stepZoom(3, -1)).toBe(2);
    expect(stepZoom(1.5, -1)).toBe(1);
  });

  it("stepZoom snaps an unknown zoom to the nearest step first", () => {
    expect(stepZoom(1.9, 1)).toBe(3);
    expect(stepZoom(1.9, -1)).toBe(1.5);
  });

  it("zoom steps are the four of REQ-P2.2", () => {
    expect([...ZOOM_STEPS]).toEqual([1, 1.5, 2, 3]);
  });

  it("names the reset button differently from the zoom label", () => {
    expect(FIT_BUTTON_LABEL).toBe("Fit width");
    expect(FIT_BUTTON_LABEL).not.toBe(zoomLabel(1));
  });

  it("labels Fit and percentages", () => {
    expect(zoomLabel(1)).toBe("Fit");
    expect(zoomLabel(1.5)).toBe("150 %");
    expect(zoomLabel(2)).toBe("200 %");
    expect(zoomLabel(3)).toBe("300 %");
  });
});

describe("renderScale quantisation (REQ-P2.2 AC4)", () => {
  it("is a multiple of 0.25 and never below the exact scale", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 50, max: 4000 }),
        fc.integer({ min: 100, max: 2000 }),
        fc.double({ min: 0.5, max: 4, noNaN: true }),
        (shown, page, dpr) => {
          const s = renderScale(shown, page, dpr);
          expect(s * 4).toBeCloseTo(Math.round(s * 4), 9);
          const exact = (shown / page) * Math.min(dpr, 2);
          expect(s).toBeGreaterThanOrEqual(exact - 1e-9);
          expect(s).toBeLessThan(exact + 0.25 + 1e-9);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("caps the device pixel ratio at 2", () => {
    expect(renderScale(842, 842, 3)).toBe(2);
    expect(renderScale(842, 842, 2)).toBe(2);
    expect(renderScale(842, 842, 1)).toBe(1);
  });

  it("rounds up to the next quarter", () => {
    expect(renderScale(500, 842, 1)).toBe(0.75);
    expect(renderScale(390, 842, 2)).toBe(1);
  });

  it("keeps re-renders rare: nearby widths share one scale", () => {
    expect(renderScale(700, 842, 1)).toBe(renderScale(705, 842, 1));
  });

  it("falls back to 1 for unusable inputs", () => {
    expect(renderScale(500, 0, 1)).toBe(1);
    expect(renderScale(500, 842, 0)).toBe(0.75);
  });
});

/**
 * Pure sizing helpers for the Plan stage (REQ-P2, design §4).
 *
 * Zoom is expressed as a multiple of the "fit" scale, the scale at which the
 * sheet is exactly as wide as its container. No React, no DOM.
 */

/** Zoom steps as multiples of fit: Fit, 150 %, 200 %, 300 %. */
export const ZOOM_STEPS = [1, 1.5, 2, 3] as const;

const MIN_FIT = 0.1;
const MAX_FIT = 4;
const MAX_DPR = 2;
/** Guards against float error such as 842 * (390 / 842) = 389.99999999999994. */
const EPS = 1e-9;

function usable(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

/**
 * Scale that makes a page of `pageWidth` as wide as `containerWidth`
 * (whole pixels), clamped to [0.1, 4]. Returns 1 when either width is
 * unusable; a caller that has a previous good value keeps it instead.
 */
export function fitScale(containerWidth: number, pageWidth: number): number {
  if (!usable(containerWidth) || !usable(pageWidth)) return 1;
  const fit = Math.floor(containerWidth) / pageWidth;
  return Math.min(MAX_FIT, Math.max(MIN_FIT, fit));
}

/** Displayed (CSS) width in whole pixels. At zoom 1 it equals the container. */
export function displayWidth(
  pageWidth: number,
  fit: number,
  zoom: number,
): number {
  return Math.floor(pageWidth * fit * zoom + EPS);
}

/** True when the displayed sheet is wider than its container. */
export function needsHScroll(
  containerWidth: number,
  display: number,
): boolean {
  return display > Math.floor(containerWidth);
}

/** Next (`1`) or previous (`-1`) zoom step. Saturates at both ends. */
export function stepZoom(zoom: number, dir: 1 | -1): number {
  let index = ZOOM_STEPS.findIndex((z) => z === zoom);
  if (index < 0) {
    // Not a known step: start from the nearest one.
    index = 0;
    let best = Infinity;
    ZOOM_STEPS.forEach((z, i) => {
      const d = Math.abs(z - zoom);
      if (d < best) {
        best = d;
        index = i;
      }
    });
  }
  const next = Math.min(ZOOM_STEPS.length - 1, Math.max(0, index + dir));
  return ZOOM_STEPS[next] as number;
}

/** Label for the zoom control: "Fit" or e.g. "150 %". */
export function zoomLabel(zoom: number): string {
  return zoom === 1 ? "Fit" : `${Math.round(zoom * 100)} %`;
}

/** Text of the reset button; differs from the "Fit" zoom label. */
export const FIT_BUTTON_LABEL = "Fit width";

/**
 * Canvas pixel density for the PDF render: displayed size times the device
 * pixel ratio (capped at 2), rounded up to a multiple of 0.25 so that small
 * width changes do not trigger a new render.
 */
export function renderScale(
  displayedWidth: number,
  pageWidth: number,
  dpr: number,
): number {
  if (!usable(pageWidth) || !usable(displayedWidth)) return 1;
  const ratio = usable(dpr) ? Math.min(dpr, MAX_DPR) : 1;
  return Math.ceil((displayedWidth / pageWidth) * ratio * 4 - EPS) / 4;
}

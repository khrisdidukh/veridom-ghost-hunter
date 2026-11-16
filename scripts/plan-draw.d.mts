import type { LayoutSheet } from "./demo-layout.mjs";

/**
 * Draw one demo plan sheet. `texts` lists every string written to the page, in
 * drawing order.
 */
export function buildSheetPdf(
  sheet: LayoutSheet,
): Promise<{ bytes: Uint8Array; texts: string[] }>;

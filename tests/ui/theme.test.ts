import { describe, it, expect } from "vitest";
import { flatRules, hasSelector, readCss, rootTokens } from "./cssHelpers";

/** Tokens required by design §13.1. */
const REQUIRED_TOKENS = [
  "--c-bg",
  "--c-surface",
  "--c-surface-2",
  "--c-border",
  "--c-grid",
  "--c-text",
  "--c-text-dim",
  "--c-ghost",
  "--c-ghost-soft",
  "--c-soon",
  "--c-covered",
  "--c-info",
  "--paper",
  "--paper-ink",
  "--sp-1",
  "--sp-2",
  "--sp-3",
  "--sp-4",
  "--sp-5",
  "--sp-6",
  "--radius",
  "--fs-0",
  "--fs-1",
  "--fs-2",
  "--fs-3",
  "--fs-4",
  "--font",
  "--font-display",
  "--focus",
];

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`not a #rrggbb colour: ${hex}`);
  const n = parseInt(m[1] as string, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const css = readCss();
const tokens = rootTokens(css);
const token = (name: string): string => {
  const v = tokens.get(name);
  if (!v) throw new Error(`missing token ${name}`);
  return v;
};

describe("theme tokens (REQ-P12.1, design §13.1)", () => {
  it.each(REQUIRED_TOKENS)("defines %s in :root", (name) => {
    expect(tokens.has(name)).toBe(true);
  });

  it("display font is a serif stack and no stylesheet rule names Inter", () => {
    const display = token("--font-display");
    expect(display).toMatch(/serif/);
    expect(css).not.toMatch(/\bInter\b/);
  });

  it("headings use the display font", () => {
    const rule = flatRules(css).find(
      (r) => hasSelector(r, "h1") && /font-family:\s*var\(--font-display\)/.test(r.body),
    );
    expect(rule).toBeDefined();
  });
});

describe("contrast (REQ-P12.4, design §13.3)", () => {
  const textPairs: [string, string][] = [
    ["--c-text", "--c-bg"],
    ["--c-text", "--c-surface"],
    ["--c-text", "--c-surface-2"],
    ["--c-text-dim", "--c-bg"],
    ["--c-text-dim", "--c-surface"],
    ["--c-ghost", "--c-bg"],
    ["--c-soon", "--c-surface"],
    ["--c-covered", "--c-surface"],
    ["--c-info", "--c-surface"],
    ["--paper-ink", "--paper"],
  ];
  it.each(textPairs)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  const uiPairs: [string, string][] = [
    ["--c-border", "--c-bg"],
    ["--c-ghost", "--c-surface"],
  ];
  it.each(uiPairs)("%s on %s is at least 3:1", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(3);
  });
});

describe("focus ring and plan grid (REQ-P12.3)", () => {
  it("has a :focus-visible rule using the focus token", () => {
    const rule = flatRules(css).find(
      (r) => hasSelector(r, ":focus-visible") && /var\(--focus\)/.test(r.body),
    );
    expect(rule).toBeDefined();
  });

  it("the plan viewport draws the grid background", () => {
    const rule = flatRules(css).find((r) => hasSelector(r, ".plan-viewport"));
    expect(rule).toBeDefined();
    expect(rule?.body).toMatch(/linear-gradient/);
    expect(rule?.body).toMatch(/var\(--c-grid\)/);
    expect(rule?.body).toMatch(/24px/);
  });
});

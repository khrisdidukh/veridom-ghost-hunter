import { describe, it, expect } from "vitest";
import { atRuleBody, flatRules, hasSelector, readCss } from "./cssHelpers";

/**
 * Ghost marker CSS (REQ-P8.1 AC5, REQ-P8.4, design §9). The stylesheet is read
 * as text; no browser is involved.
 */
const css = readCss();
const rules = flatRules(css);

function rule(sel: string) {
  return rules.find((r) => hasSelector(r, sel));
}

describe("ghost marker size (REQ-P8.1 AC5)", () => {
  it("is at least 44 x 44 px", () => {
    const body = rule(".ghost-marker")?.body ?? "";
    const w = /(?:^|;|\s)width:\s*(\d+)px/.exec(body);
    const h = /(?:^|;|\s)height:\s*(\d+)px/.exec(body);
    expect(Number(w?.[1])).toBeGreaterThanOrEqual(44);
    expect(Number(h?.[1])).toBeGreaterThanOrEqual(44);
  });

  it("takes pointer events although the marker layer does not", () => {
    expect(rule(".plan-markers")?.body).toMatch(/pointer-events:\s*none/);
    expect(rule(".ghost-marker")?.body).toMatch(/pointer-events:\s*auto/);
  });
});

describe("haunt animation (REQ-P8.4)", () => {
  it("defines the haunt keyframes", () => {
    expect(css).toMatch(/@keyframes\s+haunt\b/);
  });

  it("runs slowly: a period of at least 3 s, repeating", () => {
    const body = rule(".ghost-marker__disc")?.body ?? "";
    const m = /animation:\s*haunt\s+([\d.]+)s\b[^;]*infinite/.exec(body);
    expect(m).not.toBeNull();
    expect(Number(m?.[1])).toBeGreaterThanOrEqual(3);
  });

  it("is switched off for reduced motion", () => {
    const block = atRuleBody(css, "@media (prefers-reduced-motion: reduce)");
    expect(block).not.toBeNull();
    const inner = flatRules(block ?? "");
    const marker = inner.find(
      (r) => hasSelector(r, ".ghost-marker") || hasSelector(r, ".ghost-marker *"),
    );
    expect(marker?.body).toMatch(/animation:\s*none/);
    const pulse = inner.find((r) => hasSelector(r, ".plan-area--pulse"));
    expect(pulse?.body).toMatch(/animation:\s*none/);
  });
});

describe("area pulse on navigation (design §9)", () => {
  it("plays once for 1.2 s", () => {
    const body = rule(".plan-area--pulse")?.body ?? "";
    expect(body).toMatch(/animation:\s*area-pulse\s+1\.2s\b/);
    expect(body).not.toMatch(/infinite/);
    expect(css).toMatch(/@keyframes\s+area-pulse\b/);
  });
});

describe("severity colours", () => {
  it.each([
    ["cover-up-soon", "--c-soon"],
    ["covered", "--c-covered"],
    ["info", "--c-info"],
  ])("%s uses %s", (severity, token) => {
    const body = rule(`.ghost-marker--${severity}`)?.body ?? "";
    expect(body).toContain(`var(${token})`);
  });
});

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MOBILE_QUERY,
  atRuleBody,
  flatRules,
  hasSelector,
  readCss,
  withoutAtRule,
} from "./cssHelpers";

const css = readCss();
const mobile = atRuleBody(css, MOBILE_QUERY);
const desktopOnly = withoutAtRule(css, MOBILE_QUERY);

const mobileRules = flatRules(mobile ?? "");
const baseRules = flatRules(desktopOnly);

function mobileRule(sel: string) {
  return mobileRules.find((r) => hasSelector(r, sel));
}

describe("mobile layout (REQ-P1.1, P1.2, design §3)", () => {
  it("has one mobile block at 760 px", () => {
    expect(mobile).not.toBeNull();
    expect(css.split(MOBILE_QUERY).length - 1).toBe(1);
  });

  it("pads the tab bar and the content by the bottom safe-area inset", () => {
    const nav = mobileRule(".nav");
    expect(nav?.body).toMatch(/env\(safe-area-inset-bottom\)/);
    expect(nav?.body).toMatch(/position:\s*fixed/);
    const main = mobileRule(".main-content");
    expect(main?.body).toMatch(/padding-bottom:[^;]*env\(safe-area-inset-bottom\)/);
  });

  it("shows the mobile header only on mobile", () => {
    const base = baseRules.find((r) => hasSelector(r, ".app-header"));
    expect(base?.body).toMatch(/display:\s*none/);
    const m = mobileRule(".app-header");
    expect(m?.body).toMatch(/display:\s*(flex|grid)/);
  });

  it("hides the brand block and swaps the label for the short label", () => {
    expect(mobileRule(".nav__brand")?.body).toMatch(/display:\s*none/);
    expect(mobileRule(".nav-item__label")?.body).toMatch(/display:\s*none/);
    expect(mobileRule(".nav-item__short")?.body).toMatch(/display:\s*block/);
  });

  it("uses six equal tab-bar columns", () => {
    expect(mobileRule(".nav")?.body).toMatch(
      /grid-template-columns:\s*repeat\(6,\s*1fr\)/,
    );
  });

  it.each([".diary-layout", ".plan-layout", ".coverage-grid"])(
    "%s collapses to one column",
    (cls) => {
      const rule = mobileRule(cls);
      expect(rule, cls).toBeDefined();
      expect(rule?.body).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    },
  );

  it("photo galleries use narrower tiles on mobile", () => {
    const rule = mobileRule(".photo-gallery");
    expect(rule?.body).toMatch(/grid-template-columns:[^;]*140px/);
  });

  it("lets finding headers stack so titles use the full width (P1.2 AC4)", () => {
    const rule = mobileRule(".finding-card__head");
    expect(rule?.body).toMatch(/flex-direction:\s*column/);
  });

  it("gives the stacked finding title the full card width so it wraps", () => {
    const head = mobileRule(".finding-card__head");
    expect(head?.body).toMatch(/align-items:\s*stretch/);
    const title = mobileRule(".finding-card__title");
    expect(title, ".finding-card__title mobile rule").toBeDefined();
    expect(title?.body).toMatch(/width:\s*100%/);
    expect(title?.body).toMatch(/align-self:\s*stretch/);
  });

  it("uses 220px only outside the mobile block", () => {
    expect(mobile).not.toMatch(/220px/);
    expect(desktopOnly).toMatch(/220px/);
  });

  it("scrolls wide content inside its own container", () => {
    const rule = baseRules.find((r) => hasSelector(r, ".table-scroll"));
    expect(rule?.body).toMatch(/overflow-x:\s*auto/);
    const media = baseRules.find(
      (r) => hasSelector(r, "img") && hasSelector(r, "canvas"),
    );
    expect(media?.body).toMatch(/max-width:\s*100%/);
  });

  it("shows the diary back control only on mobile and switches panes", () => {
    const base = baseRules.find((r) => hasSelector(r, ".diary-back"));
    expect(base?.body).toMatch(/display:\s*none/);
    expect(mobileRule(".diary-back")?.body).toMatch(/display:\s*inline-flex/);
    expect(mobileRule(".diary-layout--pane-list .diary-detail-col")?.body).toMatch(
      /display:\s*none/,
    );
    expect(mobileRule(".diary-layout--pane-detail .diary-list-col")?.body).toMatch(
      /display:\s*none/,
    );
  });
});

describe("tap targets (REQ-P1.3)", () => {
  const rule = baseRules.find(
    (r) => hasSelector(r, ".btn") && /min-height:\s*44px/.test(r.body),
  );

  it("has a 44 px minimum height and width rule for controls", () => {
    expect(rule).toBeDefined();
    expect(rule?.body).toMatch(/min-width:\s*44px/);
  });

  it.each([
    ".btn",
    ".button",
    ".nav-item",
    ".chip",
    ".icon-button",
    ".source-link",
    "select",
    "textarea",
  ])("covers %s", (sel) => {
    expect(rule && hasSelector(rule, sel)).toBe(true);
  });

  it("gives checkbox and radio labels a 44 px row", () => {
    const label = baseRules.find((r) =>
      r.selector.includes('input[type="checkbox"]'),
    );
    expect(label?.body).toMatch(/min-height:\s*44px/);
  });
});

describe("evidence report print CSS (REQ-P10.2, design §11)", () => {
  const print = atRuleBody(css, "@media print") ?? "";
  const printRules = flatRules(print);
  const printRule = (sel: string) =>
    printRules.find((r) => hasSelector(r, sel));

  it("prints on A4 with a 16 mm margin", () => {
    expect(css).toMatch(/@page\s*\{[^}]*size:\s*A4/);
    expect(css).toMatch(/@page\s*\{[^}]*margin:\s*16mm/);
  });

  it("has one print block", () => {
    expect(print.length).toBeGreaterThan(0);
    expect(css.split("@media print").length - 1).toBe(1);
  });

  it("hides the app shell and the toolbar when printing", () => {
    expect(printRule("body > *:not(.report-root)")?.body).toMatch(
      /display:\s*none/,
    );
    expect(printRule(".report-toolbar")?.body).toMatch(/display:\s*none/);
  });

  it("lets the report flow over several pages", () => {
    expect(printRule(".report-root")?.body).toMatch(/position:\s*static/);
    expect(printRule(".report-root")?.body).toMatch(/overflow:\s*visible/);
    const page = printRules.find((r) => hasSelector(r, "html"));
    expect(page?.body).toMatch(/height:\s*auto/);
  });

  it("uses dark ink on white paper, independent of the dark theme", () => {
    const body = printRule(".report")?.body ?? "";
    expect(body).toMatch(/--c-text:\s*var\(--paper-ink\)/);
    expect(body).toMatch(/background:\s*var\(--paper\)/);
  });

  it("does not split a diary row or a finding across pages", () => {
    const rule = printRules.find(
      (r) => hasSelector(r, ".report tr") && hasSelector(r, ".report-finding"),
    );
    expect(rule?.body).toMatch(/break-inside:\s*avoid/);
  });

  it("repeats the table header on every page", () => {
    expect(printRule(".report thead")?.body).toMatch(
      /display:\s*table-header-group/,
    );
  });

  it("shows the report as a full-screen paper overlay on screen", () => {
    const rule = baseRules.find((r) => hasSelector(r, ".report-root"));
    expect(rule?.body).toMatch(/position:\s*fixed/);
    expect(rule?.body).toMatch(/overflow:\s*auto/);
    expect(rule?.body).toMatch(/background:\s*var\(--paper\)/);
  });
});

describe("evidence report tables (REQ-P10.2)", () => {
  const rule = (sel: string) => baseRules.find((r) => hasSelector(r, sel));
  const print = atRuleBody(css, "@media print") ?? "";
  const printRule = (sel: string) =>
    flatRules(print).find((r) => hasSelector(r, sel));

  it.each([".report-diary", ".report-checks"])(
    "%s uses a fixed table layout",
    (sel) => {
      expect(rule(sel)?.body).toMatch(/table-layout:\s*fixed/);
    },
  );

  it("keeps the diary date on one line", () => {
    expect(rule(".report-diary__date")?.body).toMatch(/white-space:\s*nowrap/);
  });

  it("sets column widths with a colgroup class per diary column", () => {
    for (const col of ["date", "who", "work", "extra", "areas", "photos", "weather", "chain"]) {
      expect(rule(`.report-col--${col}`)?.body, col).toMatch(/width:\s*\d+(\.\d+)?%/);
    }
  });

  it("shows the chain hash in a monospace font that may break", () => {
    const body = rule(".report-hash")?.body ?? "";
    expect(body).toMatch(/font-family:\s*ui-monospace/);
    expect(body).toMatch(/overflow-wrap:\s*anywhere|word-break:\s*break-all/);
  });

  it("makes report thumbnails about 18 mm wide", () => {
    expect(rule(".report-photo")?.body).toMatch(/width:\s*18mm/);
    expect(rule(".report-photo img")?.body).toMatch(/width:\s*18mm/);
  });

  it("uses a smaller table font when printing", () => {
    expect(printRule(".report-diary")?.body).toMatch(/font-size:\s*8pt/);
  });
});

describe("index.html viewport", () => {
  it("uses device width and the safe-area viewport-fit", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const html = readFileSync(resolve(here, "../../index.html"), "utf8");
    expect(html).toMatch(/name="viewport"[^>]*width=device-width/);
    expect(html).toMatch(/viewport-fit=cover/);
  });
});

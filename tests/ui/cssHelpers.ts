/**
 * Helpers for tests that inspect `src/ui/styles.css` as text (no browser).
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export const STYLES_PATH = resolve(here, "../../src/ui/styles.css");

/** The mobile media query of design §3 (narrower than 760 px). */
export const MOBILE_QUERY = "@media (max-width: 759.98px)";

export function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** The stylesheet text with comments removed. */
export function readCss(): string {
  return stripComments(readFileSync(STYLES_PATH, "utf8"));
}

/** Declarations of the first `:root { … }` rule as a name → value map. */
export function rootTokens(css: string): Map<string, string> {
  const m = /:root\s*\{([^}]*)\}/.exec(css);
  const tokens = new Map<string, string>();
  if (!m) return tokens;
  for (const decl of (m[1] ?? "").split(";")) {
    const idx = decl.indexOf(":");
    if (idx < 0) continue;
    const name = decl.slice(0, idx).trim();
    const value = decl.slice(idx + 1).trim();
    if (name.startsWith("--")) tokens.set(name, value);
  }
  return tokens;
}

/**
 * The body (text between the braces) of the first at-rule block that starts
 * with `header`, using brace matching. `null` if there is none.
 */
export function atRuleBody(css: string, header: string): string | null {
  const start = css.indexOf(header);
  if (start < 0) return null;
  const open = css.indexOf("{", start);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const ch = css[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return null;
}

/** `css` with the first block that starts with `header` removed. */
export function withoutAtRule(css: string, header: string): string {
  const start = css.indexOf(header);
  if (start < 0) return css;
  const body = atRuleBody(css, header);
  if (body === null) return css;
  const open = css.indexOf("{", start);
  return css.slice(0, start) + css.slice(open + 1 + body.length + 1);
}

export interface CssRule {
  selector: string;
  body: string;
}

/** Flat rules (no nesting) found in `css`. */
export function flatRules(css: string): CssRule[] {
  const rules: CssRule[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css)) !== null) {
    rules.push({ selector: (m[1] ?? "").trim(), body: (m[2] ?? "").trim() });
  }
  return rules;
}

/** True if `selector` (a comma list) contains `sel` as one whole entry. */
export function hasSelector(rule: CssRule, sel: string): boolean {
  return rule.selector.split(",").some((s) => s.trim() === sel);
}

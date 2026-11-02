import type { Finding, Project } from "@/domain/types";

/**
 * Interface implemented by every ghost-detection rule.
 *
 * Each rule lives in its own file under `src/engine/rules/` and exports
 * an object satisfying this interface.
 *
 * A rule is a pure function: it reads only `project`, uses no `Date.now()`,
 * `Math.random()`, or network. The same project always yields the same findings.
 */
export interface GhostRule {
  /** Stable identifier, matching the entry in RULE_ORDER. */
  id: string;
  /** Human-readable title for display. */
  title: string;
  /**
   * Run the rule against the project data.
   *
   * @returns an array of findings (possibly empty). Every finding must cite
   *          at least one source that exists in the project.
   */
  run(project: Project): Finding[];
}

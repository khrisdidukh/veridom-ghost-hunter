import type { Severity } from "./types";

/** Sentinel value for the previousHash of the first diary entry. */
export const GENESIS_HASH = "genesis";

/** Severity ranking for deterministic finding ordering. Lower = more urgent. */
export const SEVERITY_RANK: Record<Severity, number> = {
  "cover-up-soon": 0,
  covered: 1,
  info: 2,
};

/** Fixed order in which rules are executed by runGhostHunt. */
export const RULE_ORDER = [
  "plan-deviation",
  "missing-evidence-before-coverup",
  "source-contradiction",
  "work-without-evidence",
] as const;

/** Default threshold (in days) for the source-contradiction date check. */
export const DEFAULT_DATE_THRESHOLD_DAYS = 1;

/** Default radius (in metres) for the source-contradiction GPS check. */
export const DEFAULT_GPS_RADIUS_M = 500;

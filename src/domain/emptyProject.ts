/**
 * Empty project (REQ-P11.2, design §12). Pure: the id and the time are passed
 * in, so the result is deterministic and testable.
 */
import type { Project } from "./types";
import {
  DEFAULT_DATE_THRESHOLD_DAYS,
  DEFAULT_GPS_RADIUS_M,
} from "./constants";

export interface Location {
  lat: number;
  lng: number;
}

/** Prefill of the "Start an empty project" form: Vienna. */
export const DEFAULT_LOCATION = {
  lat: 48.2082,
  lng: 16.3738,
  label: "Vienna",
} as const;

export interface EmptyProjectInput {
  name: string;
  location: { lat: number; lng: number; label: string };
  /** ISO 8601 timestamp used as `createdAt`. */
  now: string;
  /** Project id (the caller supplies a UUID). */
  id: string;
}

export function createEmptyProject(input: EmptyProjectInput): Project {
  return {
    meta: {
      projectId: input.id,
      name: input.name.trim(),
      location: { ...input.location },
      isDemo: false,
      createdAt: input.now,
    },
    planSheets: [],
    entries: [],
    photos: [],
    checks: [],
    findings: [],
    engineConfig: {
      dateThresholdDays: DEFAULT_DATE_THRESHOLD_DAYS,
      gpsRadiusM: DEFAULT_GPS_RADIUS_M,
    },
  };
}

/** Messages for an invalid location; empty when latitude and longitude are fine. */
export function validateLocation(loc: Location): string[] {
  const messages: string[] = [];
  if (!Number.isFinite(loc.lat) || loc.lat < -90 || loc.lat > 90) {
    messages.push("Latitude must be a number between -90 and 90.");
  }
  if (!Number.isFinite(loc.lng) || loc.lng < -180 || loc.lng > 180) {
    messages.push("Longitude must be a number between -180 and 180.");
  }
  return messages;
}

import type {
  DiaryEntry,
  Finding,
  PhotoMeta,
  Project,
  SourceRef,
} from "@/domain/types";
import type { GhostRule } from "../types";
import {
  DEFAULT_DATE_THRESHOLD_DAYS,
  DEFAULT_GPS_RADIUS_M,
} from "@/domain/constants";

/**
 * Source contradiction rule (design §4.3).
 *
 * Detects a photo whose EXIF date or GPS contradicts the diary entry it is
 * linked to.
 *
 * Algorithm:
 * 1. For each diary entry with at least one photo:
 *    a. For each photoId in the entry:
 *       i. Look up the photo.
 *       ii. Date check: if photo.capturedAt exists and capturedAtSource === "exif",
 *          compute |date(capturedAt) − date(entry.date)| in days. If > thresholdDays,
 *          produce a finding.
 *       iii. Location check: if photo.gps exists and the project has a location,
 *          compute the haversine distance. If > radiusM, produce a finding.
 * 2. Severity: info (advisory — the owner must investigate).
 *
 * Edge cases:
 * - Photo with capturedAtSource === "import" → skip date check.
 * - Photo with no GPS → skip GPS check.
 * - Photo not found in project → skip (validated/dropped by runGhostHunt).
 */
export const sourceContradictionRule: GhostRule = {
  id: "source-contradiction",
  title: "Source contradiction",

  run(project: Project): Finding[] {
    const findings: Finding[] = [];

    const thresholdDays = project.engineConfig?.dateThresholdDays ?? DEFAULT_DATE_THRESHOLD_DAYS;
    const radiusM = project.engineConfig?.gpsRadiusM ?? DEFAULT_GPS_RADIUS_M;

    // Build photo lookup
    const photoById = new Map<string, PhotoMeta>();
    for (const photo of project.photos) {
      photoById.set(photo.photoId, photo);
    }

    for (const entry of project.entries) {
      if (entry.photoIds.length === 0) continue;

      for (const photoId of entry.photoIds) {
        const photo = photoById.get(photoId);
        if (!photo) continue; // skip non-existent photos

        // Date check
        const dateFinding = checkDate(entry, photo, thresholdDays);
        if (dateFinding) findings.push(dateFinding);

        // GPS check
        const gpsFinding = checkGps(entry, photo, project, radiusM);
        if (gpsFinding) findings.push(gpsFinding);
      }
    }

    return findings;
  },
};

/**
 * Check if the photo's EXIF capture date contradicts the diary entry date.
 * Returns a finding if the date difference exceeds the threshold, or null otherwise.
 */
function checkDate(
  entry: DiaryEntry,
  photo: PhotoMeta,
  thresholdDays: number,
): Finding | null {
  if (!photo.capturedAt) return null;
  if (photo.capturedAtSource !== "exif") return null;

  const photoDate = new Date(photo.capturedAt);
  const entryDate = new Date(entry.date);
  const diffMs = Math.abs(photoDate.getTime() - entryDate.getTime());
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  if (diffDays <= thresholdDays) return null;

  const sources: SourceRef[] = [
    { kind: "diary", entryId: entry.entryId },
    { kind: "photo", photoId: photo.photoId },
  ];

  return {
    findingId: `source-contradiction:date:${entry.entryId}:${photo.photoId}`,
    ruleId: "source-contradiction",
    type: "source-contradiction",
    severity: "info",
    title: "Photo date contradicts diary date",
    description: `The photo "${photo.fileName}" was taken on ${photo.capturedAt.split("T")[0]} (EXIF), but the diary entry dated ${entry.date} is ${Math.round(diffDays)} days apart. The photo may have been taken on a different day — investigate which source is correct.`,
    sources,
    whatToDoNow:
      "Check the photo's EXIF date and the diary date to determine which is correct.",
    whyCheaperNow:
      "A wrong date means the evidence may not match the work it claims to document; resolving this now prevents relying on false evidence.",
  };
}

/**
 * Check if the photo's GPS coordinates contradict the project location.
 * Returns a finding if the distance exceeds the radius, or null otherwise.
 *
 * Note: plan areas are polygons in PDF page space and have no inherent GPS.
 * The project's single location GPS is the proxy. This check is only meaningful
 * when the project defines a location.
 */
function checkGps(
  entry: DiaryEntry,
  photo: PhotoMeta,
  project: Project,
  radiusM: number,
): Finding | null {
  if (!photo.gps) return null;
  if (!project.meta.location) return null;

  const distance = haversine(
    photo.gps.lat,
    photo.gps.lng,
    project.meta.location.lat,
    project.meta.location.lng,
  );

  if (distance <= radiusM) return null;

  const sources: SourceRef[] = [
    { kind: "diary", entryId: entry.entryId },
    { kind: "photo", photoId: photo.photoId },
  ];

  return {
    findingId: `source-contradiction:gps:${entry.entryId}:${photo.photoId}`,
    ruleId: "source-contradiction",
    type: "source-contradiction",
    severity: "info",
    title: "Photo location contradicts project location",
    description: `The photo "${photo.fileName}" has GPS coordinates (${photo.gps.lat.toFixed(4)}, ${photo.gps.lng.toFixed(4)}) which are ${Math.round(distance)} m from the project location (${project.meta.location.label}). The photo may have been taken at a different site.`,
    sources,
    whatToDoNow:
      "Check the photo's GPS and the project location to determine if the photo belongs to this project.",
    whyCheaperNow:
      "A photo taken at the wrong site provides false evidence; resolving this now prevents relying on misattributed evidence.",
  };
}

/**
 * Haversine formula — great-circle distance between two GPS points in metres.
 */
function haversine(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000; // Earth radius in metres
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

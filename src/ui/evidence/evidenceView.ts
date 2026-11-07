/**
 * Pure helpers for the Evidence cross-reference view (T12.2, design §5.4).
 *
 * The Evidence screen shows, for each plan area, the diary entries and photos
 * linked to it — a coverage-at-a-glance view for the owner. These helpers are
 * DOM-free so they can be unit-tested in the node environment; the React
 * component renders their output.
 *
 * Ordering is deterministic so the view is stable: areas appear in plan
 * declaration order; within an area, entries are ordered by `date` then
 * `entryId`, and photos by `fileName` then `photoId`.
 */
import type { DiaryEntry, PhotoMeta, PlanSheet, Project } from "@/domain/types";

export interface AreaCoverage {
  sheet: PlanSheet;
  areaId: string;
  areaLabel: string;
  entries: DiaryEntry[];
  photos: PhotoMeta[];
}

function byEntry(a: DiaryEntry, b: DiaryEntry): number {
  return a.date.localeCompare(b.date) || a.entryId.localeCompare(b.entryId);
}

function byPhoto(a: PhotoMeta, b: PhotoMeta): number {
  return a.fileName.localeCompare(b.fileName) || a.photoId.localeCompare(b.photoId);
}

/**
 * Build the per-area coverage list: every area declared across the plan sheets,
 * paired with the diary entries and photos that reference it. Areas with no
 * links are still included (coverage is "none"), so the owner sees the gaps.
 */
export function areaCoverage(project: Project): AreaCoverage[] {
  return project.planSheets.flatMap((sheet) =>
    sheet.areas.map((area) => ({
      sheet,
      areaId: area.areaId,
      areaLabel: area.label,
      entries: project.entries
        .filter((e) => e.areaIds.includes(area.areaId))
        .sort(byEntry),
      photos: project.photos
        .filter((p) => p.areaIds.includes(area.areaId))
        .sort(byPhoto),
    })),
  );
}

/**
 * Photos that are not assigned to any plan area, ordered by file name. These
 * are surfaced separately so they are not lost from the evidence view.
 */
export function unassignedPhotos(project: Project): PhotoMeta[] {
  return project.photos
    .filter((p) => p.areaIds.length === 0)
    .sort(byPhoto);
}

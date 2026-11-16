import type { PlanSheet, Project } from "@/domain/types";

/**
 * The URL of a sheet's PDF. Demo sheets are served from `/demo`; for other
 * projects the stored file name is used as is.
 */
export function planPdfUrl(project: Project, sheet: PlanSheet): string {
  return project.meta.isDemo
    ? `${import.meta.env.BASE_URL}${sheet.pdfFileName.replace(/^\/?(demo\/)?/, "demo/")}`
    : sheet.pdfFileName;
}

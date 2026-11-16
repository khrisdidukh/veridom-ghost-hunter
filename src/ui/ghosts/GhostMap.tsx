/**
 * GhostMap (TP3.3, design §9): the plan sheets with one ghost marker per area
 * that has findings, at the top of the Ghosts screen. Sheet tabs show how many
 * ghosts each sheet holds. Activating a marker (or an area with ghosts) asks
 * the parent to filter the findings list to that area.
 */
import { useState } from "react";
import type { Project } from "@/domain/types";
import { PlanStage } from "../plan/PlanStage";
import { planPdfUrl } from "../plan/pdfUrl";
import type { AreaGhosts } from "./ghostMap";

export interface GhostMapProps {
  project: Project;
  ghosts: AreaGhosts[];
  selectedAreaId: string | null;
  onMarker(areaId: string): void;
}

export function GhostMap({
  project,
  ghosts,
  selectedAreaId,
  onMarker,
}: GhostMapProps) {
  const sheets = project.planSheets;
  const countOf = (sheetId: string) =>
    ghosts.filter((g) => g.sheetId === sheetId).reduce((n, g) => n + g.count, 0);

  // Start on the first sheet that has ghosts.
  const [sheetIndex, setSheetIndex] = useState(() => {
    const i = sheets.findIndex((s) => countOf(s.sheetId) > 0);
    return i >= 0 ? i : 0;
  });

  const sheet = sheets[sheetIndex];
  if (!sheet) return null;

  const withGhosts = new Set(ghosts.map((g) => g.areaId));

  return (
    <section className="ghost-map" aria-label="Ghost map">
      <div className="ghost-map__tabs">
        {sheets.map((s, i) => {
          const n = countOf(s.sheetId);
          return (
            <button
              key={s.sheetId}
              type="button"
              className={`nav-item${i === sheetIndex ? " nav-item--active" : ""}`}
              aria-current={i === sheetIndex ? "true" : undefined}
              onClick={() => setSheetIndex(i)}
            >
              {s.sheetNumber} — {s.title} ({n} {n === 1 ? "ghost" : "ghosts"})
            </button>
          );
        })}
      </div>
      <PlanStage
        key={sheet.sheetId}
        sheet={sheet}
        pdfUrl={planPdfUrl(project, sheet)}
        selectedAreaId={selectedAreaId}
        onSelectArea={(areaId) => {
          if (withGhosts.has(areaId)) onMarker(areaId);
        }}
        ghosts={ghosts}
        onMarker={onMarker}
        compact
      />
    </section>
  );
}

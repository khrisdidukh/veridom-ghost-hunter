/**
 * PlanScreen (T6.1, T6.2, T6.3).
 *
 * - Sheet selector (tabs) listing every PlanSheet, with sheet number + title
 *   (REQ-4.3).
 * - PDF rendering via `pdfjs-dist` with zoom controls; pan via scroll
 *   (REQ-4.1). A render failure shows an error card identifying the sheet.
 * - Area polygons overlaid as SVG, scaled to match the rendered page
 *   (REQ-4.2). Clicking an area highlights it and opens a side panel listing
 *   the linked diary entries and photos. A hint is shown when a sheet has no
 *   areas.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Area, PlanSheet } from "@/domain/types";
import { useProject } from "../ProjectContext";
import { useRouter } from "../router";
import { PlanStage } from "./PlanStage";
import { planPdfUrl } from "./pdfUrl";
import { PhotoThumb } from "../photos/PhotoThumb";
import { formatCaptureDate } from "../photos/photoMeta";
import { linkedToArea } from "./planGeometry";
import { ghostsByArea } from "../ghosts/ghostMap";
import { severityClass, severityLabel } from "../ghosts/findingView";

export function PlanScreen() {
  const { project } = useProject();
  const { focus, clearFocus } = useRouter();
  const [sheetIndex, setSheetIndex] = useState(0);
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [pulseAreaId, setPulseAreaId] = useState<string | null>(null);

  const sheets: PlanSheet[] = project?.planSheets ?? [];
  const sheet = sheets[sheetIndex];

  const ghosts = useMemo(
    () => (project ? ghostsByArea(project, project.findings).byArea : []),
    [project],
  );

  // When a finding source deep-links to a plan area (T8.2), switch to the sheet
  // that holds it, highlight the area and pulse its outline once, then consume
  // the focus.
  useEffect(() => {
    if (focus?.kind !== "plan") return;
    const idx = sheets.findIndex((s) => s.sheetId === focus.sheetId);
    if (idx >= 0) {
      setSheetIndex(idx);
      setSelectedAreaId(focus.areaId);
      setPulseAreaId(focus.areaId);
    }
    clearFocus();
  }, [focus, sheets, clearFocus]);

  const selectSheet = useCallback((index: number) => {
    setSheetIndex(index);
    setSelectedAreaId(null);
    setPulseAreaId(null);
  }, []);

  const selectArea = useCallback((areaId: string | null) => {
    setSelectedAreaId(areaId);
    setPulseAreaId(null);
  }, []);

  if (!project) return <p className="muted">No project loaded.</p>;
  if (sheets.length === 0 || !sheet) {
    return (
      <div>
        <h1>Plan</h1>
        <p className="muted">This project has no plan sheets.</p>
      </div>
    );
  }

  // The PDF URL: demo sheets are served from /demo; otherwise the stored name.
  const pdfUrl = planPdfUrl(project, sheet);

  return (
    <div>
      <h1>Plan</h1>

      <div className="plan-tabs">
        {sheets.map((s, i) => (
          <button
            key={s.sheetId}
            type="button"
            className={`nav-item${i === sheetIndex ? " nav-item--active" : ""}`}
            onClick={() => selectSheet(i)}
          >
            {s.sheetNumber} — {s.title}
          </button>
        ))}
      </div>

      <div
        className={`plan-layout${selectedAreaId ? " plan-layout--with-panel" : ""}`}
      >
        <div className="plan-main">
          <PlanStage
            key={sheet.sheetId}
            sheet={sheet}
            pdfUrl={pdfUrl}
            selectedAreaId={selectedAreaId}
            onSelectArea={selectArea}
            ghosts={ghosts}
            onMarker={selectArea}
            pulseAreaId={pulseAreaId}
          />
          {sheet.areas.length === 0 && (
            <p className="muted">
              No areas are defined for this sheet. Areas can be defined in the
              project data to let findings point to a specific room.
            </p>
          )}
        </div>

        {selectedAreaId && (
          <AreaPanel
            area={sheet.areas.find((a) => a.areaId === selectedAreaId) ?? null}
            onClose={() => selectArea(null)}
          />
        )}
      </div>
    </div>
  );
}

function AreaPanel({
  area,
  onClose,
}: {
  area: Area | null;
  onClose(): void;
}) {
  const { project } = useProject();
  const { navigate } = useRouter();
  const links = useMemo(
    () =>
      area && project
        ? linkedToArea(area.areaId, project.entries, project.photos)
        : { entries: [], photos: [] },
    [area, project],
  );
  const areaFindings = useMemo(() => {
    if (!area || !project) return [];
    const group = ghostsByArea(project, project.findings).byArea.find(
      (g) => g.areaId === area.areaId,
    );
    const ids = new Set(group?.findingIds ?? []);
    return project.findings.filter((f) => ids.has(f.findingId));
  }, [area, project]);

  if (!area) return null;

  return (
    <aside className="plan-panel">
      <div className="row">
        <h2>{area.label}</h2>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Close
        </button>
      </div>
      {area.plannedWork && (
        <p className="muted">Planned: {area.plannedWork}</p>
      )}

      <h3>Ghosts here</h3>
      {areaFindings.length === 0 ? (
        <p className="muted">No ghosts found in this area.</p>
      ) : (
        <ul className="ghosts-here">
          {areaFindings.map((f) => (
            <li key={f.findingId}>
              <span className={`badge severity-badge ${severityClass(f.severity)}`}>
                {severityLabel(f.severity)}
              </span>
              <button
                type="button"
                className="source-link"
                onClick={() =>
                  navigate("ghosts", { kind: "finding", findingId: f.findingId })
                }
              >
                {f.title}
              </button>
            </li>
          ))}
        </ul>
      )}

      <h3>Diary entries</h3>
      {links.entries.length === 0 ? (
        <p className="muted">No diary entries linked to this area.</p>
      ) : (
        <ul className="plan-link-list">
          {links.entries.map((e) => (
            <li key={e.entryId}>
              <strong>{e.date}</strong> —{" "}
              {e.workPerformed.trim() || "(no work recorded)"}
            </li>
          ))}
        </ul>
      )}

      <h3>Photos</h3>
      {links.photos.length === 0 ? (
        <p className="muted">No photos linked to this area.</p>
      ) : (
        <div className="photo-gallery">
          {links.photos.map((p) => (
            <div key={p.photoId} className="photo-card">
              <PhotoThumb photoId={p.photoId} alt={p.fileName} />
              <div className="photo-card__meta">
                <div className="photo-card__name">{p.fileName}</div>
                <div className="muted">{formatCaptureDate(p)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}

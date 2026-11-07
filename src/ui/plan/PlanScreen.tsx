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
import { PdfPage } from "./PdfPage";
import { PhotoThumb } from "../photos/PhotoThumb";
import { formatCaptureDate } from "../photos/photoMeta";
import {
  linkedToArea,
  polygonCentroid,
  polygonToSvgPoints,
} from "./planGeometry";

const MIN_SCALE = 0.5;
const MAX_SCALE = 3;
const SCALE_STEP = 0.25;

export function PlanScreen() {
  const { project } = useProject();
  const { focus, clearFocus } = useRouter();
  const [sheetIndex, setSheetIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  const sheets: PlanSheet[] = project?.planSheets ?? [];
  const sheet = sheets[sheetIndex];

  // When a finding source deep-links to a plan area (T8.2), switch to the sheet
  // that holds it and highlight the area, then consume the focus.
  useEffect(() => {
    if (focus?.kind !== "plan") return;
    const idx = sheets.findIndex((s) => s.sheetId === focus.sheetId);
    if (idx >= 0) {
      setSheetIndex(idx);
      setSelectedAreaId(focus.areaId);
      setRenderError(null);
    }
    clearFocus();
  }, [focus, sheets, clearFocus]);

  const onViewport = useCallback(
    (size: { width: number; height: number }) => setViewport(size),
    [],
  );
  const onError = useCallback((reason: string) => setRenderError(reason), []);

  const selectSheet = useCallback((index: number) => {
    setSheetIndex(index);
    setSelectedAreaId(null);
    setViewport(null);
    setRenderError(null);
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
  const pdfUrl = project.meta.isDemo
    ? `${import.meta.env.BASE_URL}${sheet.pdfFileName.replace(/^\/?(demo\/)?/, "demo/")}`
    : sheet.pdfFileName;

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

      <div className="plan-toolbar row">
        <strong>
          {sheet.sheetNumber} — {sheet.title}
        </strong>
        <span className="row">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setScale((s) => Math.max(MIN_SCALE, s - SCALE_STEP))}
            disabled={scale <= MIN_SCALE}
          >
            −
          </button>
          <span className="muted">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setScale((s) => Math.min(MAX_SCALE, s + SCALE_STEP))}
            disabled={scale >= MAX_SCALE}
          >
            +
          </button>
        </span>
      </div>

      <div className="plan-layout">
        <div className="plan-viewport">
          {renderError ? (
            <div className="plan-error-card">
              Could not render sheet {sheet.sheetNumber}: {renderError}
            </div>
          ) : (
            <div className="plan-stage">
              <PdfPage
                key={sheet.sheetId}
                url={pdfUrl}
                scale={scale}
                onViewport={onViewport}
                onError={onError}
              />
              {viewport && (
                <AreaOverlay
                  areas={sheet.areas}
                  viewport={viewport}
                  scale={scale}
                  selectedAreaId={selectedAreaId}
                  onSelect={setSelectedAreaId}
                />
              )}
            </div>
          )}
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
            onClose={() => setSelectedAreaId(null)}
          />
        )}
      </div>
    </div>
  );
}

function AreaOverlay({
  areas,
  viewport,
  scale,
  selectedAreaId,
  onSelect,
}: {
  areas: Area[];
  viewport: { width: number; height: number };
  scale: number;
  selectedAreaId: string | null;
  onSelect(areaId: string): void;
}) {
  return (
    <svg
      className="plan-overlay"
      width={viewport.width * scale}
      height={viewport.height * scale}
      viewBox={`0 0 ${viewport.width} ${viewport.height}`}
      preserveAspectRatio="none"
    >
      {areas.map((area) => {
        const centroid = polygonCentroid(area.polygon);
        const selected = area.areaId === selectedAreaId;
        return (
          <g key={area.areaId}>
            <polygon
              points={polygonToSvgPoints(area.polygon)}
              fill={area.fillColour}
              stroke={selected ? "#e6edf3" : "#7c9cbf"}
              strokeWidth={selected ? 2 : 1}
              className="plan-area"
              onClick={() => onSelect(area.areaId)}
            />
            <text
              x={centroid.x}
              y={centroid.y}
              className="plan-area-label"
              textAnchor="middle"
            >
              {area.label}
            </text>
          </g>
        );
      })}
    </svg>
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
  const links = useMemo(
    () =>
      area && project
        ? linkedToArea(area.areaId, project.entries, project.photos)
        : { entries: [], photos: [] },
    [area, project],
  );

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

/**
 * PlanStage (TP1.7, design §4 and §5).
 *
 * One plan sheet at a size that follows its container:
 *
 *   div.plan-viewport (measured; scrolls sideways above Fit)
 *     div.plan-stage  (width = fitted width x zoom, height from the page ratio)
 *       canvas        (PDF; CSS width 100%)
 *       svg.plan-overlay (viewBox in page units; areas and one label per area)
 *       div.plan-markers (ghost markers: HTML buttons positioned in %)
 *
 * The overlay is sized from the same numbers as the canvas, so it never waits
 * for the PDF to render. An unusable container width (0, for example in a
 * hidden tab) keeps the last good width.
 */
import { useCallback, useRef, useState, type CSSProperties } from "react";
import type { PlanSheet } from "@/domain/types";
import { PdfPage } from "./PdfPage";
import {
  FIT_BUTTON_LABEL,
  displayWidth,
  fitScale,
  renderScale,
  stepZoom,
  zoomLabel,
} from "./fit";
import { areaLabelText, bboxOf, labelAnchor, labelFontSize, polygonToSvgPoints } from "./planGeometry";
import { useElementWidth } from "./useElementWidth";
import { GhostMarker } from "../ghosts/GhostMarker";
import { markerAnchor } from "../ghosts/ghostMap";
import type { AreaGhosts } from "../ghosts/ghostMap";

export interface PlanStageProps {
  sheet: PlanSheet;
  pdfUrl: string;
  selectedAreaId: string | null;
  onSelectArea(areaId: string): void;
  /** Findings per area; one marker is drawn for each area of this sheet. */
  ghosts?: AreaGhosts[];
  /** Called when a ghost marker is activated. */
  onMarker?(areaId: string): void;
  /** Plays the one-off outline pulse on this area (not under reduced motion). */
  pulseAreaId?: string | null;
  /** Fit only: no zoom controls. Used by the map on the Ghosts screen. */
  compact?: boolean;
}

interface PageSize {
  width: number;
  height: number;
}

export function PlanStage({
  sheet,
  pdfUrl,
  selectedAreaId,
  onSelectArea,
  ghosts = [],
  onMarker,
  pulseAreaId = null,
  compact = false,
}: PlanStageProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const measured = useElementWidth(viewportRef);
  const lastGoodWidth = useRef(0);
  if (measured > 0) lastGoodWidth.current = measured;
  const containerWidth = measured > 0 ? measured : lastGoodWidth.current;

  const [pageSize, setPageSize] = useState<PageSize | null>(null);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const onViewport = useCallback((size: PageSize) => setPageSize(size), []);
  const onError = useCallback((reason: string) => setError(reason), []);

  const ready = pageSize !== null && containerWidth > 0;
  const fit = ready ? fitScale(containerWidth, pageSize.width) : 1;
  const shown = ready ? displayWidth(pageSize.width, fit, zoom) : 0;
  const screenScale = ready ? shown / pageSize.width : 1; // px per page unit
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const canvasScale = ready ? renderScale(shown, pageSize.width, dpr) : 1;

  // `--plan-scale` is a custom property, which CSSProperties does not list.
  const stageStyle = (
    ready
      ? {
          width: shown,
          height: Math.round((shown * pageSize.height) / pageSize.width),
          "--plan-scale": screenScale,
        }
      : { width: "100%", "--plan-scale": 1 }
  ) as unknown as CSSProperties;

  return (
    <div className={`plan-stage-wrap${compact ? " plan-stage-wrap--compact" : ""}`}>
      <div className="plan-toolbar row">
        <strong>
          {sheet.sheetNumber} — {sheet.title}
        </strong>
        {!compact && (
        <span className="row">
          <button
            type="button"
            className="btn btn--ghost"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => stepZoom(z, -1))}
            disabled={stepZoom(zoom, -1) === zoom}
          >
            −
          </button>
          <span className="muted" aria-live="polite">
            {zoomLabel(zoom)}
          </span>
          <button
            type="button"
            className="btn btn--ghost"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => stepZoom(z, 1))}
            disabled={stepZoom(zoom, 1) === zoom}
          >
            +
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setZoom(1)}
            disabled={zoom === 1}
          >
            {FIT_BUTTON_LABEL}
          </button>
        </span>
        )}
      </div>

      <div className="plan-viewport" ref={viewportRef}>
        {error ? (
          <div className="plan-error-card">
            Could not render sheet {sheet.sheetNumber}: {error}
          </div>
        ) : (
          <div className="plan-stage" style={stageStyle}>
            <PdfPage
              url={pdfUrl}
              renderScale={canvasScale}
              onViewport={onViewport}
              onError={onError}
            />
            {pageSize && (
              <svg
                className="plan-overlay"
                viewBox={`0 0 ${pageSize.width} ${pageSize.height}`}
                preserveAspectRatio="none"
              >
                {sheet.areas.map((area) => {
                  const selected = area.areaId === selectedAreaId;
                  const text = areaLabelText(area);
                  const anchor = labelAnchor(area.polygon);
                  const box = bboxOf(area.polygon);
                  return (
                    <g key={area.areaId}>
                      <polygon
                        points={polygonToSvgPoints(area.polygon)}
                        fill={area.fillColour}
                        className={`plan-area${selected ? " plan-area--selected" : ""}${
                          area.areaId === pulseAreaId ? " plan-area--pulse" : ""
                        }`}
                        onClick={() => onSelectArea(area.areaId)}
                      />
                      <text
                        x={anchor.x}
                        y={anchor.y}
                        className="plan-area-label"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={labelFontSize(
                          box.maxX - box.minX,
                          text,
                          screenScale,
                        )}
                      >
                        {text}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
            <div className="plan-markers">
              {pageSize &&
                ghosts
                  .filter((g) => g.sheetId === sheet.sheetId)
                  .map((g) => {
                    const area = sheet.areas.find((a) => a.areaId === g.areaId);
                    if (!area) return null;
                    const { xPct, yPct } = markerAnchor(
                      area.polygon,
                      pageSize.width,
                      pageSize.height,
                    );
                    return (
                      <GhostMarker
                        key={g.areaId}
                        areaLabel={area.shortLabel?.trim() || area.label}
                        count={g.count}
                        worst={g.worst}
                        xPct={xPct}
                        yPct={yPct}
                        selected={g.areaId === selectedAreaId}
                        onActivate={() => onMarker?.(g.areaId)}
                      />
                    );
                  })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

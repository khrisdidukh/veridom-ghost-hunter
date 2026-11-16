/**
 * GhostMarker (TP3.2, design §9): a ghost on a plan area.
 *
 * An HTML button, so it works with Tab, Enter and Space. The button is the
 * 44 x 44 px hit area, centred on the anchor given in percent of the page. The
 * count is drawn as text, and the accessible name spells out count, area and
 * worst severity, so colour is not the only signal.
 */
import type { Severity } from "@/domain/types";
import { GhostMark } from "../layout/GhostMark";
import { markerLabel } from "./ghostMap";

export interface GhostMarkerProps {
  areaLabel: string;
  count: number;
  worst: Severity;
  xPct: number;
  yPct: number;
  selected?: boolean;
  onActivate(): void;
}

export function GhostMarker({
  areaLabel,
  count,
  worst,
  xPct,
  yPct,
  selected = false,
  onActivate,
}: GhostMarkerProps) {
  return (
    <button
      type="button"
      className={`ghost-marker ghost-marker--${worst}${selected ? " ghost-marker--selected" : ""}`}
      style={{ left: `${xPct}%`, top: `${yPct}%` }}
      aria-label={markerLabel(areaLabel, count, worst)}
      aria-pressed={selected}
      onClick={onActivate}
    >
      <span className="ghost-marker__disc" aria-hidden="true">
        <GhostMark size={22} />
        <span className="ghost-marker__count">{count}</span>
      </span>
    </button>
  );
}

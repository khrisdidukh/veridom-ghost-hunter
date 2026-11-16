/**
 * GhostsScreen (T8.1, T8.2, T8.3).
 *
 * - Lists findings in the deterministic order produced by `runGhostHunt`
 *   (severity, then rule, then source key — REQ-7.1 AC1). The engine already
 *   returns them sorted, so the UI renders `project.findings` as-is.
 * - Each row shows a severity badge, title, affected plan area, and a one-line
 *   summary; clicking a row expands the full description, the clickable source
 *   list, and the what-to-do-now / why-cheaper-now guidance (REQ-7.1 AC2–AC3,
 *   REQ-7.3).
 * - Sources are clickable references: plan → Plan screen (focused on the
 *   area), diary → the diary entry, photo → a thumbnail modal. Missing-evidence
 *   check sources render the check name + area with a "no evidence found" note
 *   (REQ-7.2 AC1–AC2).
 * - A stale indicator appears when a diary save re-ran the hunt since this
 *   screen was last viewed; a manual "Re-run ghost hunt" button is always
 *   available (REQ-7.4 AC2).
 */
import { useEffect, useState } from "react";
import type { Finding, SourceRef } from "@/domain/types";
import { useProject } from "../ProjectContext";
import { useRouter } from "../router";
import type { Focus } from "../router";
import { PhotoThumb } from "../photos/PhotoThumb";
import {
  affectedAreaLabel,
  describeSources,
  severityClass,
  severityLabel,
} from "./findingView";
import type { SourceDescriptor } from "./findingView";
import { adviceBlocks } from "./adviceView";

export function GhostsScreen() {
  const { project, rerunGhostHunt, findingsStale, markFindingsFresh } =
    useProject();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [photoModal, setPhotoModal] = useState<{
    photoId: string;
    fileName: string;
  } | null>(null);

  // Viewing the screen clears the stale flag (REQ-7.4 AC2): the owner is now
  // looking at the current results.
  useEffect(() => {
    if (findingsStale) markFindingsFresh();
  }, [findingsStale, markFindingsFresh]);

  if (!project) {
    return <p className="muted">No project loaded.</p>;
  }

  const findings = project.findings;

  return (
    <div>
      <div className="row ghosts-header">
        <h1>Ghosts</h1>
        <button type="button" className="btn" onClick={rerunGhostHunt}>
          Re-run ghost hunt
        </button>
      </div>

      {findingsStale && (
        <div className="banner banner--warn">
          Findings may be stale — a diary entry changed since the last view.{" "}
          <button
            type="button"
            className="btn btn--ghost"
            onClick={rerunGhostHunt}
          >
            Re-run
          </button>
        </div>
      )}

      {findings.length === 0 ? (
        <p className="muted">
          No ghosts found. Every check with covering work has evidence, and no
          plan deviations or contradictions were detected.
        </p>
      ) : (
        <ul className="findings-list">
          {findings.map((f) => (
            <FindingRow
              key={f.findingId}
              finding={f}
              expanded={expanded === f.findingId}
              onToggle={() =>
                setExpanded((cur) => (cur === f.findingId ? null : f.findingId))
              }
              onOpenPhoto={(photoId, fileName) =>
                setPhotoModal({ photoId, fileName })
              }
            />
          ))}
        </ul>
      )}

      {photoModal && (
        <PhotoModal
          photoId={photoModal.photoId}
          fileName={photoModal.fileName}
          onClose={() => setPhotoModal(null)}
        />
      )}
    </div>
  );
}

function FindingRow({
  finding,
  expanded,
  onToggle,
  onOpenPhoto,
}: {
  finding: Finding;
  expanded: boolean;
  onToggle(): void;
  onOpenPhoto(photoId: string, fileName: string): void;
}) {
  const { project } = useProject();
  const area = project ? affectedAreaLabel(project, finding) : null;

  return (
    <li className="finding-card">
      <button
        type="button"
        className="finding-card__head"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        <span className={`badge severity-badge ${severityClass(finding.severity)}`}>
          {severityLabel(finding.severity)}
        </span>
        <span className="finding-card__title">
          <strong>{finding.title}</strong>
          <span className="muted finding-card__summary">
            {area ? `${area} — ` : ""}
            {finding.description.split(". ")[0]}
          </span>
        </span>
      </button>

      {expanded && (
        <div className="finding-card__body">
          <p>{finding.description}</p>

          <h3>Sources</h3>
          {project && (
            <SourceList
              sources={finding.sources}
              descriptors={describeSources(project, finding)}
              onOpenPhoto={onOpenPhoto}
            />
          )}

          <div className="finding-advice">
            {adviceBlocks(finding).map((b) => (
              <p key={b.heading}>
                <strong>{b.heading}:</strong> {b.text}
              </p>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

function SourceList({
  sources,
  descriptors,
  onOpenPhoto,
}: {
  sources: SourceRef[];
  descriptors: SourceDescriptor[];
  onOpenPhoto(photoId: string, fileName: string): void;
}) {
  const { navigate } = useRouter();

  const go = (descriptor: SourceDescriptor) => {
    const target = descriptor.target;
    if (!target) return;
    switch (target.screen) {
      case "plan":
        navigate("plan", {
          kind: "plan",
          sheetId: target.sheetId,
          areaId: target.areaId,
        } satisfies Focus);
        break;
      case "diary":
        navigate("diary", {
          kind: "diary",
          entryId: target.entryId,
        } satisfies Focus);
        break;
      case "photo":
        onOpenPhoto(target.photoId, descriptor.label.replace(/^Photo /, ""));
        break;
    }
  };

  return (
    <ul className="source-list">
      {descriptors.map((d, i) => (
        <li key={`${d.source.kind}:${i}`}>
          {d.target ? (
            <button
              type="button"
              className="source-link"
              onClick={() => go(d)}
            >
              {d.label}
            </button>
          ) : (
            <span className="source-link source-link--inert">{d.label}</span>
          )}
          {d.note && <span className="muted source-note"> {d.note}</span>}
        </li>
      ))}
      {sources.length === 0 && (
        /* Defensive: the engine never emits a sourceless finding (REQ-7.2 AC3,
           caught by property tests), but render a note rather than nothing. */
        <li className="muted">No sources — this should never happen.</li>
      )}
    </ul>
  );
}

function PhotoModal({
  photoId,
  fileName,
  onClose,
}: {
  photoId: string;
  fileName: string;
  onClose(): void;
}) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${fileName}`}
      onClick={onClose}
    >
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row modal__head">
          <strong>{fileName}</strong>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <PhotoThumb photoId={photoId} alt={fileName} className="photo-full" />
      </div>
    </div>
  );
}

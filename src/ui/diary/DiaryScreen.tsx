/**
 * DiaryScreen (T5.2, T5.3, T5.4).
 *
 * Two columns: the entry list (left) and the detail pane (right). The pane
 * opens on the latest entry (REQ-P7.1). "New entry" at the top opens the form
 * (REQ-P7.2); an empty diary opens the form directly (REQ-P7.3). "Correct"
 * on an entry opens the form in correction mode (REQ-2.3). The form itself
 * handles voice and weather.
 */
import { useCallback, useEffect, useState } from "react";
import type { Area, DiaryEntry, PhotoMeta } from "@/domain/types";
import { useProject } from "../ProjectContext";
import { useRouter } from "../router";
import { DiaryList } from "./DiaryList";
import { DiaryEntryForm } from "./DiaryEntryForm";
import { HashRow } from "./HashRow";
import { formatWeather } from "./formatWeather";
import { PhotoThumb } from "../photos/PhotoThumb";
import { formatCaptureDate } from "../photos/photoMeta";
import { latestEntry } from "./latestEntry";
import { initialPane, nextPane } from "./diaryPane";
import type { DiaryPane, PaneEvent } from "./diaryPane";

type Mode = "view" | "new" | "correct";

export function DiaryScreen() {
  const { project, verification } = useProject();
  const { focus, clearFocus } = useRouter();
  // The owner's explicit choice. `null` means "the latest entry" (REQ-P7.1),
  // which also makes a just-saved entry the selected one without reading
  // project state that has not re-rendered yet.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [correcting, setCorrecting] = useState<DiaryEntry | null>(null);
  const entries = project?.entries ?? [];
  const selected: DiaryEntry | null =
    (selectedId !== null
      ? entries.find((e) => e.entryId === selectedId)
      : undefined) ??
    latestEntry(entries) ??
    null;
  // Narrow screens show the list or the detail, one at a time. Desktop shows
  // both and ignores this state (CSS only).
  const [pane, setPane] = useState<DiaryPane>(() =>
    initialPane(project?.entries.length ?? 0),
  );
  const go = useCallback(
    (event: PaneEvent) => setPane((p) => nextPane(p, event)),
    [],
  );

  // When a finding source deep-links to a diary entry (T8.2), select it so the
  // read-only detail opens, then consume the focus.
  useEffect(() => {
    if (focus?.kind !== "diary" || !project) return;
    const entry = project.entries.find((e) => e.entryId === focus.entryId);
    if (entry) {
      setSelectedId(entry.entryId);
      setCorrecting(null);
      setMode("view");
      go("focus");
    }
    clearFocus();
  }, [focus, project, clearFocus, go]);

  const onSelect = useCallback(
    (entry: DiaryEntry) => {
      setSelectedId(entry.entryId);
      setCorrecting(null);
      setMode("view");
      go("select");
    },
    [go],
  );

  // After a save, show the saved entry: it is the latest one (REQ-P7.1 AC2).
  const onSaved = useCallback(() => {
    setCorrecting(null);
    setSelectedId(null);
    setMode("view");
    go("saved");
  }, [go]);

  if (!project) {
    return <p className="muted">No project loaded.</p>;
  }

  const hasEntries = project.entries.length > 0;

  return (
    <div className={`diary-layout diary-layout--pane-${pane}`}>
      <div className="diary-list-col">
        <div className="diary-list-head">
          <h1>Diary</h1>
          {hasEntries && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setCorrecting(null);
                setMode("new");
                go("new");
              }}
            >
              New entry
            </button>
          )}
        </div>
        <DiaryList
          entries={project.entries}
          verification={verification}
          selectedId={mode === "view" ? (selected?.entryId ?? null) : null}
          onSelect={onSelect}
        />
      </div>

      <div className="diary-detail-col">
        <button
          type="button"
          className="btn btn--ghost diary-back"
          onClick={() => go("back")}
        >
          ← All entries
        </button>
        {mode === "correct" && correcting ? (
          <DiaryEntryForm
            correcting={correcting}
            onSaved={onSaved}
            onCancel={() => {
              setCorrecting(null);
              setMode("view");
              go("cancel");
            }}
          />
        ) : mode === "new" && hasEntries ? (
          // Cancel returns to the entry that was selected before (REQ-P7.2 AC3).
          <DiaryEntryForm
            onSaved={onSaved}
            onCancel={() => {
              setMode("view");
              go("cancel");
            }}
          />
        ) : selected ? (
          <EntryDetail
            entry={selected}
            onCorrect={() => {
              setCorrecting(selected);
              setMode("correct");
              go("correct");
            }}
          />
        ) : (
          // Empty diary: open the form directly, no "New entry" button (REQ-P7.3).
          <DiaryEntryForm onSaved={onSaved} />
        )}
      </div>
    </div>
  );
}

function EntryDetail({
  entry,
  onCorrect,
}: {
  entry: DiaryEntry;
  onCorrect: () => void;
}) {
  const { project } = useProject();
  const areas: Area[] = project
    ? project.planSheets.flatMap((s) => s.areas)
    : [];
  const linkedPhotos: PhotoMeta[] = project
    ? project.photos.filter((p) => entry.photoIds.includes(p.photoId))
    : [];
  const areaLabel = (areaId: string) =>
    areas.find((a) => a.areaId === areaId)?.label ?? areaId;

  return (
    <div className="entry-form">
      <h2>Entry {entry.date}</h2>
      <Detail label="Personnel" value={entry.personnel} />
      <Detail label="Work performed" value={entry.workPerformed} />
      <Detail label="Deliveries" value={entry.deliveries} />
      <Detail label="Problems" value={entry.problems} />
      <Detail label="Note" value={entry.note} />
      {entry.areaIds.length > 0 && (
        <div className="field">
          <label>Plan areas</label>
          <span>{entry.areaIds.map(areaLabel).join(", ")}</span>
        </div>
      )}
      {entry.weather && (
        <p className="weather-line">{formatWeather(entry.weather)}</p>
      )}
      <HashRow label="Entry hash" hash={entry.hash} />
      <HashRow label="Previous hash" hash={entry.previousHash} />
      {linkedPhotos.length > 0 && (
        <div className="field">
          <label>Photos</label>
          <div className="photo-gallery">
            {linkedPhotos.map((photo) => (
              <div key={photo.photoId} className="photo-card">
                <PhotoThumb photoId={photo.photoId} alt={photo.fileName} />
                <div className="photo-card__meta">
                  <div className="photo-card__name">{photo.fileName}</div>
                  <div className="muted">{formatCaptureDate(photo)}</div>
                  <div className="muted">
                    {photo.areaIds.length > 0
                      ? photo.areaIds.map(areaLabel).join(", ")
                      : "no assigned area"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="row">
        <button type="button" className="btn" onClick={onCorrect}>
          Correct this entry
        </button>
      </div>
      <p className="muted">
        Entries are immutable. A correction is saved as a new, chained entry
        that references this one.
      </p>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      <span>{value.trim() || <span className="muted">—</span>}</span>
    </div>
  );
}

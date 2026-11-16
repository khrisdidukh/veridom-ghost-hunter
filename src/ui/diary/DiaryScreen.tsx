/**
 * DiaryScreen (T5.2, T5.3, T5.4).
 *
 * Two columns: the entry list (left) and the editor (right). Selecting an
 * entry shows a read-only detail with a "Correct" button that opens the form
 * in correction mode (REQ-2.3). The form itself handles new entries, voice,
 * and weather.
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
import { initialPane, nextPane } from "./diaryPane";
import type { DiaryPane, PaneEvent } from "./diaryPane";

export function DiaryScreen() {
  const { project, verification } = useProject();
  const { focus, clearFocus } = useRouter();
  const [selected, setSelected] = useState<DiaryEntry | null>(null);
  const [correcting, setCorrecting] = useState<DiaryEntry | null>(null);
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
      setSelected(entry);
      setCorrecting(null);
      go("focus");
    }
    clearFocus();
  }, [focus, project, clearFocus, go]);

  const onSelect = useCallback(
    (entry: DiaryEntry) => {
      setSelected(entry);
      setCorrecting(null);
      go("select");
    },
    [go],
  );

  const onSaved = useCallback(() => {
    setCorrecting(null);
    setSelected(null);
    go("saved");
  }, [go]);

  if (!project) {
    return <p className="muted">No project loaded.</p>;
  }

  return (
    <div className={`diary-layout diary-layout--pane-${pane}`}>
      <div className="diary-list-col">
        <h1>Diary</h1>
        <DiaryList
          entries={project.entries}
          verification={verification}
          selectedId={selected?.entryId ?? null}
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
        {correcting ? (
          <DiaryEntryForm
            correcting={correcting}
            onSaved={onSaved}
            onCancel={() => {
              setCorrecting(null);
              go("cancel");
            }}
          />
        ) : selected ? (
          <EntryDetail
            entry={selected}
            onCorrect={() => {
              setCorrecting(selected);
              go("correct");
            }}
            onNew={() => {
              setSelected(null);
              go("new");
            }}
          />
        ) : (
          <DiaryEntryForm onSaved={onSaved} />
        )}
      </div>
    </div>
  );
}

function EntryDetail({
  entry,
  onCorrect,
  onNew,
}: {
  entry: DiaryEntry;
  onCorrect: () => void;
  onNew: () => void;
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
        <button type="button" className="btn btn--ghost" onClick={onNew}>
          New entry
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

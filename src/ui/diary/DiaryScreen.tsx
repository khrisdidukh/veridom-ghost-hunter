/**
 * DiaryScreen (T5.2, T5.3, T5.4).
 *
 * Two columns: the entry list (left) and the editor (right). Selecting an
 * entry shows a read-only detail with a "Correct" button that opens the form
 * in correction mode (REQ-2.3). The form itself handles new entries, voice,
 * and weather.
 */
import { useCallback, useState } from "react";
import type { DiaryEntry } from "@/domain/types";
import { useProject } from "../ProjectContext";
import { DiaryList } from "./DiaryList";
import { DiaryEntryForm } from "./DiaryEntryForm";
import { formatWeather } from "./formatWeather";

export function DiaryScreen() {
  const { project, verification } = useProject();
  const [selected, setSelected] = useState<DiaryEntry | null>(null);
  const [correcting, setCorrecting] = useState<DiaryEntry | null>(null);

  const onSelect = useCallback((entry: DiaryEntry) => {
    setSelected(entry);
    setCorrecting(null);
  }, []);

  const onSaved = useCallback(() => {
    setCorrecting(null);
    setSelected(null);
  }, []);

  if (!project) {
    return <p className="muted">No project loaded.</p>;
  }

  return (
    <div className="diary-layout">
      <div>
        <h1>Diary</h1>
        <DiaryList
          entries={project.entries}
          verification={verification}
          selectedId={selected?.entryId ?? null}
          onSelect={onSelect}
        />
      </div>

      <div>
        {correcting ? (
          <DiaryEntryForm
            correcting={correcting}
            onSaved={onSaved}
            onCancel={() => setCorrecting(null)}
          />
        ) : selected ? (
          <EntryDetail
            entry={selected}
            onCorrect={() => setCorrecting(selected)}
            onNew={() => setSelected(null)}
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
  return (
    <div className="entry-form">
      <h2>Entry {entry.date}</h2>
      <Detail label="Personnel" value={entry.personnel} />
      <Detail label="Work performed" value={entry.workPerformed} />
      <Detail label="Deliveries" value={entry.deliveries} />
      <Detail label="Problems" value={entry.problems} />
      <Detail label="Note" value={entry.note} />
      {entry.weather && (
        <p className="weather-line">{formatWeather(entry.weather)}</p>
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

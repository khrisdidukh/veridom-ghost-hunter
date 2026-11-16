/**
 * DiaryList (T5.2).
 *
 * Lists diary entries newest-first. Each card shows the date, author badge,
 * and a one-line work summary. Corrected (superseded) entries and corrections
 * are badged; entries flagged tampered or in a broken chain link show a red
 * warning badge (REQ-2.2, REQ-2.3 AC3).
 */
import { useMemo } from "react";
import type { ChainVerification, DiaryEntry } from "@/domain/types";
import { chainMarks } from "@/diary/chainMarks";
import {
  AuthorBadge,
  BrokenBadge,
  ChainMarkBadge,
  CorrectionBadge,
  SupersededBadge,
  TamperedBadge,
} from "../components/Badges";

export interface DiaryListProps {
  entries: DiaryEntry[];
  verification: ChainVerification | null;
  selectedId: string | null;
  onSelect(entry: DiaryEntry): void;
}

export function DiaryList({
  entries,
  verification,
  selectedId,
  onSelect,
}: DiaryListProps) {
  // entryId -> true when this entry is corrected by a later entry.
  const supersededIds = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.correctionOf) set.add(e.correctionOf);
    }
    return set;
  }, [entries]);

  const tamperedIds = useMemo(
    () => new Set(verification?.tamperedEntries ?? []),
    [verification],
  );
  const brokenIds = useMemo(
    () => new Set((verification?.brokenLinks ?? []).map((b) => b.entryId)),
    [verification],
  );

  const marks = useMemo(
    () => (verification ? chainMarks(entries, verification) : null),
    [entries, verification],
  );

  // Newest first. Entries are stored createdAt-ascending; reverse a copy.
  const ordered = useMemo(() => [...entries].reverse(), [entries]);

  if (ordered.length === 0) {
    return <p className="muted">No diary entries yet. Add the first one →</p>;
  }

  return (
    <div className="entry-list">
      {ordered.map((entry) => {
        const summary =
          entry.workPerformed.trim() || entry.note.trim() || "(no work recorded)";
        return (
          <div
            key={entry.entryId}
            className={`entry-card${entry.entryId === selectedId ? " entry-card--selected" : ""}`}
            onClick={() => onSelect(entry)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") onSelect(entry);
            }}
          >
            <div className="entry-card__head">
              <span className="entry-card__date">{entry.date}</span>
              <span className="row">
                <AuthorBadge author={entry.author} />
                {entry.correctionOf && (
                  <CorrectionBadge originalId={entry.correctionOf} />
                )}
                {supersededIds.has(entry.entryId) && <SupersededBadge />}
                {marks?.get(entry.entryId) && (
                  <ChainMarkBadge mark={marks.get(entry.entryId)!} />
                )}
                {tamperedIds.has(entry.entryId) && <TamperedBadge />}
                {brokenIds.has(entry.entryId) && <BrokenBadge />}
              </span>
            </div>
            <div className="entry-card__summary">{summary}</div>
          </div>
        );
      })}
    </div>
  );
}

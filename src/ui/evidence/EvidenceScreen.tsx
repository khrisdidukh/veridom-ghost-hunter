/**
 * EvidenceScreen (T7.1–T7.3, T12.2).
 *
 * Hosts the photo import flow and the photo gallery (Phase 7), and the
 * per-area cross-reference view added in Phase 12 (T12.2, design §5.4):
 * for each plan area, the diary entries and photos linked to it, so the owner
 * can see evidence coverage at a glance. The screen is read-only — editing
 * happens in Diary and Plan; clicking a linked item deep-links there.
 */
import type { DiaryEntry, PhotoMeta } from "@/domain/types";
import { useProject } from "../ProjectContext";
import { useRouter } from "../router";
import { PhotoImport } from "../photos/PhotoImport";
import { PhotoGallery } from "../photos/PhotoGallery";
import { PhotoThumb } from "../photos/PhotoThumb";
import { formatCaptureDate } from "../photos/photoMeta";
import { areaCoverage, unassignedPhotos } from "./evidenceView";
import type { AreaCoverage } from "./evidenceView";

export function EvidenceScreen() {
  const { project } = useProject();
  if (!project) {
    return <p className="muted">No project loaded.</p>;
  }

  const coverage = areaCoverage(project);
  const orphans = unassignedPhotos(project);

  return (
    <div>
      <h1>Evidence</h1>

      <section className="evidence-section">
        <h2>Coverage by plan area</h2>
        <p className="muted">
          Which diary entries and photos back each area. Areas with no evidence
          are the gaps the ghost hunt watches for.
        </p>
        {coverage.length === 0 ? (
          <p className="muted">No plan areas defined.</p>
        ) : (
          <div className="coverage-grid">
            {coverage.map((c) => (
              <AreaCoverageCard key={`${c.sheet.sheetId}:${c.areaId}`} coverage={c} />
            ))}
          </div>
        )}
        {orphans.length > 0 && (
          <div className="coverage-card">
            <div className="coverage-card__head">
              <strong>Unassigned photos</strong>
              <span className="muted">no plan area</span>
            </div>
            <div className="coverage-card__photos">
              {orphans.map((p) => (
                <PhotoLink key={p.photoId} photo={p} />
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="evidence-section">
        <h2>Import photos</h2>
        <PhotoImport />
      </section>

      <section className="evidence-section">
        <h2>Photo gallery</h2>
        <PhotoGallery />
      </section>
    </div>
  );
}

function AreaCoverageCard({ coverage }: { coverage: AreaCoverage }) {
  const empty = coverage.entries.length === 0 && coverage.photos.length === 0;
  return (
    <div className="coverage-card">
      <div className="coverage-card__head">
        <strong>{coverage.areaLabel}</strong>
        <span className="muted">Plan {coverage.sheet.sheetNumber}</span>
      </div>

      {empty ? (
        <p className="muted">No linked entries or photos.</p>
      ) : (
        <>
          <div className="coverage-card__section">
            <span className="muted">
              Diary entries ({coverage.entries.length})
            </span>
            {coverage.entries.length > 0 && (
              <ul className="source-list">
                {coverage.entries.map((e) => (
                  <EntryLink key={e.entryId} entry={e} />
                ))}
              </ul>
            )}
          </div>

          {coverage.photos.length > 0 && (
            <div className="coverage-card__section">
              <span className="muted">
                Photos ({coverage.photos.length})
              </span>
              <div className="coverage-card__photos">
                {coverage.photos.map((p) => (
                  <PhotoLink key={p.photoId} photo={p} />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function EntryLink({ entry }: { entry: DiaryEntry }) {
  const { navigate } = useRouter();
  const summary = entry.workPerformed.trim() || "(no work recorded)";
  return (
    <li>
      <button
        type="button"
        className="source-link"
        onClick={() =>
          navigate("diary", { kind: "diary", entryId: entry.entryId })
        }
      >
        {entry.date}
      </button>{" "}
      <span className="muted">— {summary}</span>
    </li>
  );
}

function PhotoLink({ photo }: { photo: PhotoMeta }) {
  return (
    <figure className="coverage-photo">
      <PhotoThumb photoId={photo.photoId} alt={photo.fileName} />
      <figcaption className="muted">
        {photo.fileName}
        <br />
        {formatCaptureDate(photo)}
      </figcaption>
    </figure>
  );
}

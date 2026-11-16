/**
 * ReportView (REQ-P10, design §11).
 *
 * Renders a `ReportModel` as a light-paper A4 document. All text goes through
 * React, so it is shown as plain text. Photo thumbnails load from storage; each
 * one tells the parent when it has loaded or failed, so printing can wait for
 * them (REQ-P10.3 AC2). A missing photo blob shows the file name and "photo
 * file not available" and does not stop the report (AC3).
 */
import { useEffect, useState } from "react";
import type { ReportModel, ReportPhoto as ReportPhotoData } from "@/report/buildReport";
import { useProject } from "../ProjectContext";

type PhotoState = "loading" | "missing" | { url: string };

function ReportPhoto({
  photo,
  settleKey,
  onSettled,
}: {
  photo: ReportPhotoData;
  settleKey: string;
  onSettled(key: string): void;
}) {
  const { getPhotoBlob } = useProject();
  const [state, setState] = useState<PhotoState>("loading");

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const blob = await getPhotoBlob(photo.photoId);
        if (cancelled) return;
        if (!blob) {
          setState("missing");
          onSettled(settleKey);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setState({ url: objectUrl });
      } catch (err) {
        console.warn(`Report: could not load photo ${photo.photoId}`, err);
        if (cancelled) return;
        setState("missing");
        onSettled(settleKey);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photo.photoId, getPhotoBlob, settleKey, onSettled]);

  return (
    <figure className="report-photo">
      {typeof state === "object" ? (
        <img
          src={state.url}
          alt={photo.fileName}
          onLoad={() => onSettled(settleKey)}
          onError={() => {
            setState("missing");
            onSettled(settleKey);
          }}
        />
      ) : (
        <div className="report-photo__missing">
          {state === "missing" ? "photo file not available" : "loading…"}
        </div>
      )}
      <figcaption>
        {photo.fileName}
        <br />
        {photo.captured}
      </figcaption>
    </figure>
  );
}

export function ReportView({
  model,
  onPhotoSettled,
}: {
  model: ReportModel;
  onPhotoSettled(key: string): void;
}) {
  const { chain, counts, period } = model;
  return (
    <section className="report" aria-label={model.title}>
      <h1>
        {model.title}: {model.projectName}
      </h1>
      {model.isDemo && <p><strong>Demo — sample data</strong></p>}

      <dl className="report-facts">
        <dt>Site</dt>
        <dd>{model.location}</dd>
        <dt>Diary period</dt>
        <dd>
          {period.from && period.to ? `${period.from} to ${period.to}` : "no entries"}
        </dd>
        <dt>Entries</dt>
        <dd>
          {counts.entries} ({counts.corrections}{" "}
          {counts.corrections === 1 ? "correction" : "corrections"})
        </dd>
        <dt>Photos</dt>
        <dd>{counts.photos}</dd>
        <dt>Findings</dt>
        <dd>{counts.findings}</dd>
        <dt>Report created</dt>
        <dd>{model.generatedAt}</dd>
        <dt>Last entry</dt>
        <dd>{chain.lastEntryId ?? "none"}</dd>
        <dt>Last hash</dt>
        <dd>{chain.lastHash ? <code>{chain.lastHash}</code> : "none"}</dd>
      </dl>

      <p className={`report-chain${chain.ok ? "" : " report-chain--broken"}`}>
        Hash chain, checked when this report was created: {chain.label}
      </p>
      {!chain.ok && (
        <ul>
          {chain.tamperedEntries.map((id) => (
            <li key={`t-${id}`}>Entry {id} does not match its stored hash.</li>
          ))}
          {chain.brokenLinks.map((id) => (
            <li key={`b-${id}`}>
              Entry {id} does not link to the entry before it.
            </li>
          ))}
        </ul>
      )}

      <h2>Findings</h2>
      {model.findings.length === 0 ? (
        <p>
          No findings. That is not proof that there are none: only the recorded
          checks were compared.
        </p>
      ) : (
        model.findings.map((f) => (
          <article className="report-finding" key={f.findingId}>
            <span className="report-severity">{f.severityLabel}</span>
            <h3>{f.title}</h3>
            <p>{f.description}</p>
            <p>
              <strong>Sources</strong>
            </p>
            <ul>
              {f.sources.map((s, i) => (
                <li key={`${s.id}:${i}`}>
                  {s.label} (<code>{s.id}</code>)
                </li>
              ))}
            </ul>
            {f.advice.map((b) => (
              <p key={b.heading}>
                <strong>{b.heading}:</strong> {b.text}
              </p>
            ))}
            <p>
              Finding id: <code>{f.findingId}</code>
            </p>
          </article>
        ))
      )}

      <h2>Checklist and norm references</h2>
      {model.checks.length === 0 ? (
        <p>No checks in this project.</p>
      ) : (
        <div className="table-scroll">
          <table className="report-checks">
            <colgroup>
              <col className="report-col--check" />
              <col className="report-col--area" />
              <col className="report-col--covering" />
              <col className="report-col--norm" />
            </colgroup>
            <thead>
              <tr>
                <th>Check</th>
                <th>Area</th>
                <th>Covering work</th>
                <th>Norm reference</th>
              </tr>
            </thead>
            <tbody>
              {model.checks.map((c) => (
                <tr key={c.checkId}>
                  <td>{c.description}</td>
                  <td>{c.area}</td>
                  <td>{c.coveringWork}</td>
                  <td>
                    {c.reference
                      ? `${c.reference.document}, edition ${c.reference.edition}, ${c.reference.issuer}, reviewed ${c.reference.reviewedAt}`
                      : "No norm reference — owner-defined check"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Diary</h2>
      {model.diary.length === 0 ? (
        <p>No diary entries.</p>
      ) : (
        <div className="table-scroll">
          <table className="report-diary">
            <colgroup>
              <col className="report-col--date" />
              <col className="report-col--who" />
              <col className="report-col--work" />
              <col className="report-col--extra" />
              <col className="report-col--areas" />
              <col className="report-col--photos" />
              <col className="report-col--weather" />
              <col className="report-col--chain" />
            </colgroup>
            <thead>
              <tr>
                <th>Date</th>
                <th>Who</th>
                <th>Work</th>
                <th>Deliveries and problems</th>
                <th>Areas</th>
                <th>Photos</th>
                <th>Weather</th>
                <th>Chain</th>
              </tr>
            </thead>
            <tbody>
              {model.diary.map((r) => (
                <tr key={r.entryId}>
                  <td className="report-diary__date">{r.date}</td>
                  <td>
                    <div>{r.author}</div>
                    {r.personnel && <div>{r.personnel}</div>}
                  </td>
                  <td>
                    {r.work}
                    {r.correctionOf && (
                      <>
                        <br />
                        <em>Corrects entry {r.correctionOf}</em>
                      </>
                    )}
                  </td>
                  <td>
                    <div>Deliveries: {r.deliveries || "none"}</div>
                    <div>Problems: {r.problems || "none"}</div>
                  </td>
                  <td>{r.areas.join(", ")}</td>
                  <td>
                    <div className="report-photos">
                      {r.photos.map((p) => (
                        <ReportPhoto
                          key={p.photoId}
                          photo={p}
                          settleKey={`${r.entryId}:${p.photoId}`}
                          onSettled={onPhotoSettled}
                        />
                      ))}
                    </div>
                  </td>
                  <td>{r.weather}</td>
                  <td>
                    <strong>{r.mark === "sealed" ? "Sealed" : "Broken"}</strong>
                    <br />
                    <code className="report-hash">{r.shortHash}</code>
                    <br />
                    <span className="report-hash">{r.entryId}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {model.credits && (
        <>
          <h2>Photo credits</h2>
          {model.creditsNote && <p>{model.creditsNote}</p>}
          <ul>
            {model.credits.map((c) => (
              <li key={c.fileName}>
                {c.fileName}: {c.author}, {c.licence}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="report-notes">
        {model.notes.map((n) => (
          <p key={n}>{n}</p>
        ))}
      </div>
    </section>
  );
}

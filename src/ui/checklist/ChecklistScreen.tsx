/**
 * ChecklistScreen (T9.1, T9.2).
 *
 * - Lists the cover-up checklist grouped by plan area (REQ-5.1 AC2). For each
 *   check it shows the covering work and the norm reference (document,
 *   edition, issuer, review date, optional URL link — REQ-5.1 AC3, REQ-5.2
 *   AC2). Owner-defined checks (no reference) show "No norm reference —
 *   owner-defined check" (REQ-5.2 AC3).
 * - Never displays a numeric norm value; only the document metadata exists in
 *   the data model (REQ-5.2 AC1).
 * - A custom-check form lets the owner add a check with a generated id, a
 *   selected area, covering-work text, and an optional norm reference; it is
 *   persisted and included in the next ghost hunt (REQ-5.3 AC1–AC2).
 *
 * This screen is reached from Settings / nav in a later phase; for now it is
 * exported for wiring and used by the app where a checklist view is needed.
 */
import { useState } from "react";
import type { Area, Check, NormReference } from "@/domain/types";
import { useProject } from "../ProjectContext";
import {
  allAreas,
  groupChecksByArea,
} from "./checklistView";

export function ChecklistScreen() {
  const { project } = useProject();
  if (!project) return <p className="muted">No project loaded.</p>;

  const groups = groupChecksByArea(project);
  const areas = allAreas(project);

  return (
    <div>
      <h1>Cover-up checklist</h1>
      <p className="muted">
        Things to check and document before the covering work hides them. The
        app names the standard but never states a numeric value from it.
      </p>

      {groups.length === 0 ? (
        <p className="muted">No checks defined yet.</p>
      ) : (
        groups.map((group) => (
          <section key={group.areaId} className="checklist-group">
            <h2>{group.areaLabel}</h2>
            {group.checks.map((check) => (
              <CheckCard key={check.checkId} check={check} />
            ))}
          </section>
        ))
      )}

      <h2>Add a custom check</h2>
      <AddCheckForm areas={areas} />
    </div>
  );
}

function CheckCard({ check }: { check: Check }) {
  return (
    <div className="check-card">
      <div>
        <strong>{check.description}</strong>
      </div>
      <div className="check-card__covering">
        Covered by: {check.coveringWork}
      </div>
      <NormRefView reference={check.reference} />
    </div>
  );
}

function NormRefView({ reference }: { reference?: NormReference }) {
  // REQ-5.2 AC3: owner-defined checks say so explicitly.
  if (!reference) {
    return (
      <p className="norm-ref norm-ref--owner">
        No norm reference — owner-defined check
      </p>
    );
  }
  // REQ-5.1 AC3 / REQ-5.2 AC2: show the document metadata; link the URL if set.
  return (
    <p className="norm-ref">
      {reference.document}, edition {reference.edition} · {reference.issuer} ·
      reviewed {reference.reviewedAt}
      {reference.url && (
        <>
          {" · "}
          <a href={reference.url} target="_blank" rel="noreferrer">
            document
          </a>
        </>
      )}
    </p>
  );
}

function AddCheckForm({ areas }: { areas: Area[] }) {
  const { addCheck } = useProject();
  const [description, setDescription] = useState("");
  const [planAreaId, setPlanAreaId] = useState(areas[0]?.areaId ?? "");
  const [coveringWork, setCoveringWork] = useState("");
  const [useNorm, setUseNorm] = useState(false);
  const [document, setDocument] = useState("");
  const [edition, setEdition] = useState("");
  const [issuer, setIssuer] = useState("");
  const [reviewedAt, setReviewedAt] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const canSave =
    description.trim() !== "" &&
    planAreaId !== "" &&
    coveringWork.trim() !== "" &&
    (!useNorm ||
      (document.trim() !== "" &&
        edition.trim() !== "" &&
        issuer.trim() !== "" &&
        reviewedAt.trim() !== ""));

  const reset = () => {
    setDescription("");
    setCoveringWork("");
    setUseNorm(false);
    setDocument("");
    setEdition("");
    setIssuer("");
    setReviewedAt("");
    setUrl("");
  };

  const onSubmit = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    const check: Check = {
      checkId: crypto.randomUUID(),
      description: description.trim(),
      planAreaId,
      coveringWork: coveringWork.trim(),
    };
    if (useNorm) {
      const reference: NormReference = {
        document: document.trim(),
        edition: edition.trim(),
        issuer: issuer.trim(),
        reviewedAt: reviewedAt.trim(),
      };
      if (url.trim()) reference.url = url.trim();
      check.reference = reference;
    }
    try {
      await addCheck(check);
      reset();
    } finally {
      setSaving(false);
    }
  };

  if (areas.length === 0) {
    return (
      <p className="muted">
        Define at least one plan area before adding a check.
      </p>
    );
  }

  return (
    <div className="check-form">
      <div className="field">
        <label htmlFor="check-desc">What to verify</label>
        <input
          id="check-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Pipework pressure test"
        />
      </div>

      <div className="field">
        <label htmlFor="check-area">Plan area</label>
        <select
          id="check-area"
          value={planAreaId}
          onChange={(e) => setPlanAreaId(e.target.value)}
        >
          {areas.map((a) => (
            <option key={a.areaId} value={a.areaId}>
              {a.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="check-cover">Covering work (what will hide it)</label>
        <input
          id="check-cover"
          value={coveringWork}
          onChange={(e) => setCoveringWork(e.target.value)}
          placeholder="e.g. Screed pour"
        />
      </div>

      <label className="row">
        <input
          type="checkbox"
          checked={useNorm}
          onChange={(e) => setUseNorm(e.target.checked)}
        />
        This check references a building standard
      </label>

      {useNorm && (
        <>
          <div className="field">
            <label htmlFor="norm-doc">Document</label>
            <input
              id="norm-doc"
              value={document}
              onChange={(e) => setDocument(e.target.value)}
              placeholder="e.g. ÖNORM B 2110"
            />
          </div>
          <div className="field">
            <label htmlFor="norm-ed">Edition</label>
            <input
              id="norm-ed"
              value={edition}
              onChange={(e) => setEdition(e.target.value)}
              placeholder="e.g. 2023"
            />
          </div>
          <div className="field">
            <label htmlFor="norm-iss">Issuer</label>
            <input
              id="norm-iss"
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              placeholder="e.g. Austrian Standards International"
            />
          </div>
          <div className="field">
            <label htmlFor="norm-rev">Reviewed at (date)</label>
            <input
              id="norm-rev"
              type="date"
              value={reviewedAt}
              onChange={(e) => setReviewedAt(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="norm-url">Document URL (optional)</label>
            <input
              id="norm-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
            />
          </div>
          <p className="muted">
            Only the document metadata is stored — never a numeric value from
            the standard.
          </p>
        </>
      )}

      <div className="row">
        <button
          type="button"
          className="btn"
          disabled={!canSave || saving}
          onClick={() => void onSubmit()}
        >
          {saving ? "Saving…" : "Add check"}
        </button>
      </div>
    </div>
  );
}

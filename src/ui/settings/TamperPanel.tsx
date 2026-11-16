/**
 * "Try to rewrite history" (REQ-P9.1, P9.2, design §10).
 *
 * Changes one word in an in-memory copy of the diary and shows what
 * `verifyChain` says. The panel reads the project and never writes: it does
 * not call storage or `setProject`.
 */
import { useMemo, useState } from "react";
import { useProject } from "../ProjectContext";
import { webCryptoSha256 } from "@/diary/hash";
import { verifyChain } from "@/diary/verifyChain";
import { explain, pickTarget, tamperCopy } from "@/diary/tamper";
import type { TamperFinding, TamperResult } from "@/diary/tamper";
import type { ChainVerification } from "@/domain/types";

interface Outcome {
  tamper: TamperResult;
  date: string;
  verification: ChainVerification;
  findings: TamperFinding[];
}

export function TamperPanel() {
  const { project } = useProject();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const entries = project?.entries;
  const canRun = useMemo(
    () => (entries ? pickTarget(entries) !== null : false),
    [entries],
  );

  const run = async () => {
    if (!entries) return;
    setBusy(true);
    setError(null);
    try {
      const tamper = tamperCopy(entries);
      if (!tamper) return;
      const verification = await verifyChain(tamper.copy, webCryptoSha256);
      const findings = await explain(
        entries,
        tamper.copy,
        verification,
        webCryptoSha256,
      );
      const date = entries.find((e) => e.entryId === tamper.entryId)?.date ?? "";
      setOutcome({ tamper, date, verification, findings });
    } catch (err) {
      console.error("Tamper test failed:", err);
      setError(`The tamper test could not run: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="evidence-section tamper-panel">
      <h2>Try to rewrite history</h2>
      <p className="muted">
        Changes one word of an old diary entry in a copy held in memory, then
        checks the copy. Your stored project is not touched.
      </p>

      {error && <div className="banner banner--warn">{error}</div>}

      {!outcome && (
        <>
          <button
            type="button"
            className="btn"
            onClick={() => void run()}
            disabled={!project || !canRun || busy}
          >
            {busy ? "Checking…" : "Try to rewrite history"}
          </button>
          {project && !canRun && (
            <p className="muted">
              Not available: the diary needs an older entry with a word of at
              least five letters in its work description, followed by a later
              entry.
            </p>
          )}
        </>
      )}

      {outcome && (
        <div className="tamper-result">
          <p>
            In the entry of <strong>{outcome.date}</strong> (
            <code>{outcome.tamper.entryId}</code>) the word{" "}
            <strong>{outcome.tamper.wordBefore}</strong> became{" "}
            <strong>{outcome.tamper.wordAfter}</strong>.
          </p>
          <p className={outcome.verification.ok ? "muted" : "banner banner--warn"}>
            {outcome.verification.ok
              ? "The copy still verifies."
              : "The copy does not verify. The chain caught the change."}
          </p>
          <ul className="tamper-findings">
            {outcome.findings.map((f) => (
              <li key={`${f.kind}:${f.entryId}`}>
                {f.kind === "tampered" ? (
                  <>
                    <strong>Entry {f.date} fails.</strong> Stored hash{" "}
                    <code>{f.storedHash}</code>, recomputed hash{" "}
                    <code>{f.recomputedHash}</code>. {f.reason}
                  </>
                ) : (
                  <>
                    <strong>Link at {f.date} fails.</strong> Expected{" "}
                    <code>{f.expected}</code>, found <code>{f.actual}</code>.{" "}
                    {f.reason}
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="muted">
            Why it cannot be hidden: to make the entry verify again, its hash
            would have to be recalculated. That breaks the link stored in the
            next entry, which would need a new hash too, and so on to the end of
            the diary. A hash printed in a report or kept in an earlier export
            would then no longer match.
          </p>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setOutcome(null)}
          >
            Undo
          </button>
        </div>
      )}
    </section>
  );
}

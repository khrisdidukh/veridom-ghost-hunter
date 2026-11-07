/**
 * ChainWarningModal (T12.1, REQ-2.2 AC2–AC3).
 *
 * Shown on load when the hash-chain verification fails. It lists the tampered
 * entries and the broken links so the owner can see exactly what changed, then
 * lets them dismiss and continue (read-only forensics) or jump to Settings to
 * export for a professional.
 *
 * The modal is purely presentational: it receives the verification result and
 * callbacks. The decision to show it (first failing load) lives in the App
 * shell.
 */
import type { ChainVerification } from "@/domain/types";
import {
  affectedEntryIds,
  chainStatusLabel,
} from "./verificationView";

export function ChainWarningModal({
  verification,
  onDismiss,
  onOpenSettings,
}: {
  verification: ChainVerification;
  onDismiss(): void;
  onOpenSettings(): void;
}) {
  const ids = affectedEntryIds(verification);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Hash chain verification failed"
      onClick={onDismiss}
    >
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row modal__head">
          <strong>Hash chain verification failed</strong>
          <button type="button" className="btn btn--ghost" onClick={onDismiss}>
            Close
          </button>
        </div>

        <p>{chainStatusLabel(verification)}</p>
        <p className="muted">
          The diary is append-only and cryptographically chained. A mismatch
          means an entry's content or its link to the previous entry was altered
          after it was saved. The data is still readable, but it can no longer be
          proven intact.
        </p>

        {verification.tamperedEntries.length > 0 && (
          <>
            <h3>Altered entries</h3>
            <ul className="source-list">
              {verification.tamperedEntries.map((id) => (
                <li key={id} className="muted">
                  {id}
                </li>
              ))}
            </ul>
          </>
        )}

        {verification.brokenLinks.length > 0 && (
          <>
            <h3>Broken links</h3>
            <ul className="source-list">
              {verification.brokenLinks.map((link) => (
                <li key={link.entryId} className="muted">
                  {link.entryId}: expected previous hash{" "}
                  <code>{link.expected.slice(0, 12)}…</code>, found{" "}
                  <code>{link.actual.slice(0, 12)}…</code>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="muted">
          Affected entries: {ids.length}. You can continue to inspect the project
          read-only, or export it from Settings for a professional to review.
        </p>

        <div className="row">
          <button type="button" className="btn" onClick={onOpenSettings}>
            Open Settings
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onDismiss}
          >
            Continue read-only
          </button>
        </div>
      </div>
    </div>
  );
}

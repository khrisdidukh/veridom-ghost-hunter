/**
 * ReportContext (REQ-P10.3, design §11).
 *
 * `openReport()` verifies the hash chain, runs the ghost hunt on the current
 * project, builds the report model, shows it as a full-screen paper overlay,
 * waits until the photo thumbnails have loaded (or failed, or 5 s have passed)
 * and then opens the browser print dialog. The owner saves as PDF there.
 *
 * The overlay is rendered into `document.body` so the print CSS can hide the
 * app root and print only the report.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { buildReport, reportPhotoKeys } from "@/report/buildReport";
import type { ReportModel } from "@/report/buildReport";
import { verifyChain } from "@/diary/verifyChain";
import { webCryptoSha256 } from "@/diary/hash";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { useProject } from "../ProjectContext";
import { ReportView } from "./ReportView";

/** How long to wait for thumbnails before printing anyway. */
const PHOTO_WAIT_MS = 5000;

interface ReportContextValue {
  /** Build the report and open the print dialog. */
  openReport(): Promise<void>;
  /** True while the report is being built. */
  building: boolean;
  /** A message when the report could not be built, else null. */
  reportError: string | null;
}

const ReportContext = createContext<ReportContextValue | null>(null);

export function ReportProvider({ children }: { children: ReactNode }) {
  const { project } = useProject();
  const [model, setModel] = useState<ReportModel | null>(null);
  const [building, setBuilding] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const openReport = useCallback(async () => {
    if (!project) return;
    setBuilding(true);
    setReportError(null);
    try {
      // Verify now: the report shows this result, not a cached one (AC4).
      const verification = await verifyChain(project.entries, webCryptoSha256);
      const findings = runGhostHunt(project);
      setModel(
        buildReport({
          project,
          findings,
          verification,
          now: new Date().toISOString(),
        }),
      );
    } catch (err) {
      console.error("Could not build the evidence report", err);
      setReportError(`Could not build the evidence report: ${String(err)}`);
    } finally {
      setBuilding(false);
    }
  }, [project]);

  const value = useMemo<ReportContextValue>(
    () => ({ openReport, building, reportError }),
    [openReport, building, reportError],
  );

  return (
    <ReportContext.Provider value={value}>
      {children}
      {model &&
        createPortal(
          <ReportOverlay model={model} onClose={() => setModel(null)} />,
          document.body,
        )}
    </ReportContext.Provider>
  );
}

function ReportOverlay({
  model,
  onClose,
}: {
  model: ReportModel;
  onClose(): void;
}) {
  const keys = useMemo(() => reportPhotoKeys(model), [model]);
  const settled = useRef(new Set<string>());
  const printed = useRef(false);
  const [ready, setReady] = useState(keys.length === 0);
  const [hint, setHint] = useState<string | null>(null);

  const onPhotoSettled = useCallback(
    (key: string) => {
      settled.current.add(key);
      if (settled.current.size >= keys.length) setReady(true);
    },
    [keys],
  );

  // Do not wait for ever for a thumbnail.
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), PHOTO_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const print = useCallback(() => {
    if (typeof window.print !== "function") {
      setHint("Printing is not available here. Use the browser menu to print or save as PDF.");
      return;
    }
    window.print();
  }, []);

  // Open the print dialog once, when the thumbnails are in.
  useEffect(() => {
    if (!ready || printed.current) return;
    printed.current = true;
    print();
  }, [ready, print]);

  return (
    <div className="report-root" role="dialog" aria-modal="true" aria-label={model.title}>
      <div className="report-toolbar">
        <button type="button" className="btn" onClick={print} disabled={!ready}>
          Print / Save as PDF
        </button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Close
        </button>
        <span className="report-toolbar__hint" role="status">
          {hint ?? (ready ? "Choose “Save as PDF” in the print dialog." : "Loading photos…")}
        </span>
      </div>
      <ReportView model={model} onPhotoSettled={onPhotoSettled} />
    </div>
  );
}

/** Access the report context. Throws outside a ReportProvider. */
export function useReport(): ReportContextValue {
  const ctx = useContext(ReportContext);
  if (!ctx) throw new Error("useReport must be used within a ReportProvider");
  return ctx;
}

/** The "Evidence report (PDF)" button used on the Ghosts and Settings screens. */
export function ReportButton() {
  const { project } = useProject();
  const { openReport, building, reportError } = useReport();
  return (
    <div className="report-actions">
      <button
        type="button"
        className="btn"
        onClick={() => void openReport()}
        disabled={!project || building}
      >
        {building ? "Building report…" : "Evidence report (PDF)"}
      </button>
      {reportError && <span className="banner banner--warn">{reportError}</span>}
    </div>
  );
}

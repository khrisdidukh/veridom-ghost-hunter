/**
 * SettingsScreen (T12.3, design §5.5).
 *
 * The project's housekeeping screen:
 *  - Export the project (JSON + photos ZIP). Runs hash-chain verification
 *    first and aborts with the broken/tampered list on failure (REQ-2.4,
 *    REQ-9.1 AC3).
 *  - Import a project (JSON + photos ZIP). On a broken chain the user is asked
 *    whether to proceed or abort (REQ-9.2 AC2).
 *  - Load the bundled demo project (REQ-10.3).
 *  - "Verify now": re-run the hash-chain verification on demand and show the
 *    current status (design §5.5).
 *
 * All side effects (file download via object URL, file reads) are confined to
 * this component; the export/import mechanics live in the adapter. Every
 * failure path surfaces a message — no silent failures (design §7.3).
 */
import { useRef, useState } from "react";
import { useAdapters } from "../AdapterContext";
import { useProject } from "../ProjectContext";
import { useRouter } from "../router";
import { verifyChain } from "@/diary/verifyChain";
import { webCryptoSha256 } from "@/diary/hash";
import {
  exportProject,
  importProject,
  parseAndVerifyImport,
} from "@/adapters/exportImport";
import { ImportParseError } from "@/diary/serialize";
import type { ChainVerification } from "@/domain/types";
import {
  affectedEntryIds,
  chainStatusLabel,
} from "../components/verificationView";
import { TamperPanel } from "./TamperPanel";
import { ReportButton } from "../report/ReportContext";

/** Trigger a browser download of `data` (string or bytes) as `fileName`. */
function download(data: string | Uint8Array, fileName: string, mime: string) {
  const blob =
    typeof data === "string"
      ? new Blob([data], { type: mime })
      : new Blob([data.slice()], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function SettingsScreen() {
  const { storage } = useAdapters();
  const { project, verification, loadDemo, setProject, getPhotoBlob } =
    useProject();
  const { navigate } = useRouter();

  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<ChainVerification | null>(
    verification,
  );

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const pendingJson = useRef<string | null>(null);

  const onExport = async () => {
    if (!project) return;
    setBusy("export");
    setMessage(null);
    try {
      const result = await exportProject(project, { getPhotoBlob });
      if (!result.ok) {
        const ids = affectedEntryIds(result.verification);
        setMessage(
          `Export aborted — the hash chain does not verify. Affected entries: ${ids.join(", ") || "(none listed)"}.`,
        );
        return;
      }
      const base = project.meta.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      download(result.json, `${base}.json`, "application/json");
      download(result.photosZip, `${base}-photos.zip`, "application/zip");
      setMessage("Export complete — project JSON and photos ZIP downloaded.");
    } catch (err) {
      setMessage(`Export failed: ${String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const onPickJson = () => jsonInputRef.current?.click();

  const onJsonChosen = async (file: File | undefined) => {
    if (!file) return;
    setBusy("import");
    setMessage(null);
    try {
      const json = await file.text();
      // Verify first so we can warn before asking for the ZIP (REQ-9.2 AC2).
      const { verification: v } = await parseAndVerifyImport(json);
      pendingJson.current = json;
      if (!v.ok) {
        const proceed = window.confirm(
          `The imported project's hash chain does not verify.\n${chainStatusLabel(v)}\n\nProceed anyway?`,
        );
        if (!proceed) {
          pendingJson.current = null;
          setMessage("Import aborted — hash chain did not verify.");
          return;
        }
      }
      setMessage("Project JSON read. Now choose the photos ZIP to finish.");
      zipInputRef.current?.click();
    } catch (err) {
      pendingJson.current = null;
      const msg =
        err instanceof ImportParseError ? err.message : String(err);
      setMessage(`Import failed: ${msg}`);
    } finally {
      setBusy(null);
      if (jsonInputRef.current) jsonInputRef.current.value = "";
    }
  };

  const onZipChosen = async (file: File | undefined) => {
    const json = pendingJson.current;
    if (!json) {
      // The user cancelled the ZIP picker; import cannot complete without it.
      setMessage("Import needs a photos ZIP. Start the import again.");
      return;
    }
    setBusy("import");
    try {
      const zipBytes = file
        ? new Uint8Array(await file.arrayBuffer())
        : new Uint8Array(0);
      const result = await importProject(json, zipBytes, storage, {
        force: true,
      });
      await setProject(result.project);
      setVerifyResult(result.verification);
      setMessage(
        result.verification.ok
          ? "Import complete — project loaded and chain verified."
          : "Import complete — loaded with a broken chain (proceed with caution).",
      );
    } catch (err) {
      setMessage(`Import failed: ${String(err)}`);
    } finally {
      pendingJson.current = null;
      setBusy(null);
      if (zipInputRef.current) zipInputRef.current.value = "";
    }
  };

  const onLoadDemo = async () => {
    setBusy("demo");
    setMessage(null);
    try {
      if (await loadDemo()) {
        navigate("ghosts");
      } else {
        setMessage("Could not load the demo project.");
      }
    } finally {
      setBusy(null);
    }
  };

  const onVerify = async () => {
    if (!project) return;
    setBusy("verify");
    try {
      const v = await verifyChain(project.entries, webCryptoSha256);
      setVerifyResult(v);
    } finally {
      setBusy(null);
    }
  };

  const status = verifyResult ?? verification;

  return (
    <div className="settings-screen">
      <h1>Settings</h1>
      {project?.meta.isDemo && (
        <p className="badge badge--superseded">Demo — sample data</p>
      )}

      {message && <div className="banner">{message}</div>}

      <section className="evidence-section">
        <h2>Hash chain</h2>
        {status ? (
          <p className={status.ok ? "muted" : "banner banner--warn"}>
            {chainStatusLabel(status)}
          </p>
        ) : (
          <p className="muted">Not yet verified.</p>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => void onVerify()}
          disabled={!project || busy !== null}
        >
          {busy === "verify" ? "Verifying…" : "Verify now"}
        </button>
      </section>

      <TamperPanel />

      <section className="evidence-section">
        <h2>Evidence report</h2>
        <p className="muted">
          A print-ready document for a contractor, an expert or a lawyer: chain
          status, findings with sources and advice, and the diary with photos.
          The chain is verified when the report is created. Choose “Save as
          PDF” in the print dialog.
        </p>
        <ReportButton />
      </section>

      <section className="evidence-section">
        <h2>Export project</h2>
        <p className="muted">
          Downloads the project JSON (diary with hashes, plan areas, photo
          metadata, checklist, findings) and a ZIP of the photo files. The chain
          is verified first; export aborts if it fails.
        </p>
        <button
          type="button"
          className="btn"
          onClick={() => void onExport()}
          disabled={!project || busy !== null}
        >
          {busy === "export" ? "Exporting…" : "Export project"}
        </button>
      </section>

      <section className="evidence-section">
        <h2>Import project</h2>
        <p className="muted">
          Choose the project JSON, then the photos ZIP. A broken chain prompts
          before loading.
        </p>
        <button
          type="button"
          className="btn"
          onClick={onPickJson}
          disabled={busy !== null}
        >
          {busy === "import" ? "Importing…" : "Import project…"}
        </button>
        <input
          ref={jsonInputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => void onJsonChosen(e.target.files?.[0])}
        />
        <input
          ref={zipInputRef}
          type="file"
          accept="application/zip,.zip"
          hidden
          onChange={(e) => void onZipChosen(e.target.files?.[0])}
        />
      </section>

      <section className="evidence-section">
        <h2>Demo project</h2>
        <p className="muted">
          Load the bundled Klosterneuburg demo. This replaces the current
          project.
        </p>
        <button
          type="button"
          className="btn"
          onClick={() => void onLoadDemo()}
          disabled={busy !== null}
        >
          {busy === "demo" ? "Loading…" : "Load demo project"}
        </button>
      </section>
    </div>
  );
}

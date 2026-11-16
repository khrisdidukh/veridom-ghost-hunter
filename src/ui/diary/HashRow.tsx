/**
 * One hash in short form with its full value in the title and a copy button
 * (REQ-P9.4). If copying is not available, the full hash is shown as
 * selectable text with a hint.
 */
import { useState } from "react";
import { useAdapters } from "../AdapterContext";
import { shortHash } from "@/diary/shortHash";

export function HashRow({ label, hash }: { label: string; hash: string }) {
  const { clipboard } = useAdapters();
  const [state, setState] = useState<"idle" | "copied" | "unavailable">("idle");

  const onCopy = async () => {
    const ok = await clipboard.copy(hash);
    setState(ok ? "copied" : "unavailable");
  };

  return (
    <div className="field hash-row">
      <label>{label}</label>
      <span className="row">
        <code className="hash-row__value" title={hash}>
          {shortHash(hash)}
        </code>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => void onCopy()}
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          {state === "copied" ? "Copied" : "Copy"}
        </button>
      </span>
      {state === "unavailable" && (
        <span className="muted hash-row__full">
          Copying is not available in this browser. Full value:{" "}
          <code className="hash-row__selectable">{hash}</code>
        </span>
      )}
    </div>
  );
}

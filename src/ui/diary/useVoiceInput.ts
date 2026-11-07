/**
 * useVoiceInput — wraps the SpeechAdapter for the diary form (REQ-1.2, T5.5).
 *
 * Exposes availability, a live interim transcript, and start/stop that target
 * a named field. Final results are appended to the field via `onFinal`; the
 * caller decides which field is active. The hook keeps no field state itself.
 */
import { useCallback, useRef, useState } from "react";
import { useAdapters } from "../AdapterContext";

export interface VoiceInput {
  available: boolean;
  listening: boolean;
  /** The current interim (non-final) transcript, shown live. */
  interim: string;
  /** Begin recognition; `onFinal` receives each finalised phrase. */
  start(onFinal: (text: string) => void): void;
  /** Stop recognition. */
  stop(): void;
}

export function useVoiceInput(): VoiceInput {
  const { speech } = useAdapters();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const onFinalRef = useRef<((text: string) => void) | null>(null);

  const start = useCallback(
    (onFinal: (text: string) => void) => {
      if (!speech.isAvailable()) return;
      onFinalRef.current = onFinal;
      setInterim("");
      setListening(true);
      speech.start((text, isFinal) => {
        if (isFinal) {
          onFinalRef.current?.(text);
          setInterim("");
        } else {
          setInterim(text);
        }
      });
    },
    [speech],
  );

  const stop = useCallback(() => {
    speech.stop();
    setListening(false);
    setInterim("");
    onFinalRef.current = null;
  }, [speech]);

  return {
    available: speech.isAvailable(),
    listening,
    interim,
    start,
    stop,
  };
}

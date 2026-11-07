/**
 * Web Speech adapter (design §6.4).
 *
 * Wraps `SpeechRecognition` / `webkitSpeechRecognition`. The recognition
 * factory is injectable so tests can supply a fake and exercise the
 * API-unavailable path without a DOM. Defaults to German (`de-AT`).
 *
 * `isAvailable()` is used by the UI to show or hide the voice button
 * (REQ-1.2 AC2). Interim results call `onTranscript` with `isFinal: false`;
 * final results with `isFinal: true`.
 */
import type { SpeechAdapter } from "./interfaces";

/** The subset of the SpeechRecognition API we use. */
export interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
}

/** Minimal shape of a recognition result event. */
export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

/** A factory that constructs a new recognition instance, or `null` if absent. */
export type RecognitionFactory = (() => RecognitionLike) | null;

const DEFAULT_LANG = "de-AT";

/**
 * Create a speech adapter backed by the given recognition factory.
 * Pass `null` to model a browser without the Web Speech API.
 */
export function createSpeechAdapter(
  factory: RecognitionFactory,
  lang: string = DEFAULT_LANG,
): SpeechAdapter {
  let active: RecognitionLike | null = null;

  return {
    isAvailable(): boolean {
      return factory !== null;
    },

    start(onTranscript: (text: string, isFinal: boolean) => void): void {
      if (!factory) return;
      const rec = factory();
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (!result) continue;
          const alt = result[0];
          if (!alt) continue;
          onTranscript(alt.transcript, result.isFinal);
        }
      };
      rec.onend = () => {
        active = null;
      };
      active = rec;
      rec.start();
    },

    stop(): void {
      active?.stop();
      active = null;
    },
  };
}

/** Resolve the browser's SpeechRecognition constructor, if any. */
function resolveBrowserFactory(): RecognitionFactory {
  if (typeof window === "undefined") return null;
  const Ctor =
    (window as unknown as { SpeechRecognition?: new () => RecognitionLike })
      .SpeechRecognition ??
    (
      window as unknown as {
        webkitSpeechRecognition?: new () => RecognitionLike;
      }
    ).webkitSpeechRecognition;
  if (!Ctor) return null;
  return () => new Ctor();
}

/** Production speech adapter wired to the browser's Web Speech API. */
export const speechAdapter: SpeechAdapter = createSpeechAdapter(
  resolveBrowserFactory(),
);

import { describe, it, expect } from "vitest";
import { createSpeechAdapter } from "@/adapters/speech";

/** A fake SpeechRecognition that records calls and lets tests fire events. */
class FakeRecognition {
  lang = "";
  interimResults = false;
  continuous = false;
  started = 0;
  stopped = 0;
  onresult: ((event: unknown) => void) | null = null;
  onend: (() => void) | null = null;

  start() {
    this.started++;
  }
  stop() {
    this.stopped++;
  }

  /** Helper for tests: simulate a recognition result event. */
  emit(transcript: string, isFinal: boolean) {
    this.onresult?.({
      results: [
        Object.assign([{ transcript }], { isFinal }),
      ],
      resultIndex: 0,
    });
  }
}

describe("SpeechAdapter", () => {
  it("isAvailable() is false when no recognition factory is provided", () => {
    const adapter = createSpeechAdapter(null);
    expect(adapter.isAvailable()).toBe(false);
  });

  it("isAvailable() is true when a recognition factory is provided", () => {
    const adapter = createSpeechAdapter(() => new FakeRecognition() as never);
    expect(adapter.isAvailable()).toBe(true);
  });

  it("start() constructs recognition, sets German lang, and starts it", () => {
    const rec = new FakeRecognition();
    const adapter = createSpeechAdapter(() => rec as never);
    adapter.start(() => {});
    expect(rec.started).toBe(1);
    expect(rec.lang).toBe("de-AT");
    expect(rec.interimResults).toBe(true);
  });

  it("delivers interim and final transcripts to the callback", () => {
    const rec = new FakeRecognition();
    const adapter = createSpeechAdapter(() => rec as never);
    const seen: Array<{ text: string; isFinal: boolean }> = [];
    adapter.start((text, isFinal) => seen.push({ text, isFinal }));

    rec.emit("fliesen", false);
    rec.emit("Fliesen verlegt", true);

    expect(seen).toEqual([
      { text: "fliesen", isFinal: false },
      { text: "Fliesen verlegt", isFinal: true },
    ]);
  });

  it("stop() stops the active recognition", () => {
    const rec = new FakeRecognition();
    const adapter = createSpeechAdapter(() => rec as never);
    adapter.start(() => {});
    adapter.stop();
    expect(rec.stopped).toBe(1);
  });

  it("start() is a no-op when recognition is unavailable", () => {
    const adapter = createSpeechAdapter(null);
    expect(() => adapter.start(() => {})).not.toThrow();
  });

  it("stop() before start() is a no-op", () => {
    const adapter = createSpeechAdapter(() => new FakeRecognition() as never);
    expect(() => adapter.stop()).not.toThrow();
  });
});

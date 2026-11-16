/**
 * Adapter interfaces (design §6).
 *
 * Adapters are the only place side effects live: IndexedDB read/write, EXIF
 * parsing, weather fetch, speech recognition. The UI depends on these
 * interfaces, not the concrete implementations, so tests can substitute
 * in-memory or synchronous fakes.
 */
import type { Project, Weather } from "@/domain/types";

/**
 * Persistent storage for the project JSON and photo blobs (design §6.1).
 *
 * Backed by IndexedDB in production. Two logical stores:
 * - `project` — the full `Project` JSON (single record, keyed by projectId).
 * - `photos` — photo blobs keyed by `photoId`.
 */
export interface Storage {
  /** Read the single project record, or `null` if none is stored. */
  loadProject(): Promise<Project | null>;
  /** Persist the project record (overwrites any existing record). */
  saveProject(project: Project): Promise<void>;
  /** Read a photo blob by id, or `null` if absent. */
  getPhotoBlob(photoId: string): Promise<Blob | null>;
  /** Store a photo blob under the given id (overwrites any existing blob). */
  putPhotoBlob(photoId: string, blob: Blob): Promise<void>;
  /** List all stored photo ids. */
  getAllPhotoIds(): Promise<string[]>;
  /** Remove a photo blob by id. No-op if absent. */
  deletePhotoBlob(photoId: string): Promise<void>;
}

/** EXIF metadata extracted from a photo (design §6.2). */
export interface ExifResult {
  /** Capture date in ISO 8601, or `undefined` if the photo has no EXIF date. */
  capturedAt?: string;
  /** GPS coordinates in decimal degrees, or `undefined` if absent. */
  gps?: { lat: number; lng: number };
}

/** Extracts EXIF capture date and GPS from an image blob (design §6.2). */
export interface ExifAdapter {
  extract(blob: Blob): Promise<ExifResult>;
}

/** Fetches historical weather for a site day (design §6.3). */
export interface WeatherAdapter {
  /**
   * Fetch historical daily weather for `date` at `(lat, lng)`.
   * Returns `null` on any error (network, non-200, parse failure) so the UI
   * can fall back to manual entry (REQ-8.1 AC3).
   */
  fetch(date: string, lat: number, lng: number): Promise<Weather | null>;
}

/** Wraps the Web Speech API for voice diary entry (design §6.4). */
export interface SpeechAdapter {
  /** Whether the Web Speech API is available in this browser. */
  isAvailable(): boolean;
  /**
   * Start recognition. Interim results call `onTranscript` with
   * `isFinal: false`; final results with `isFinal: true`.
   */
  start(onTranscript: (text: string, isFinal: boolean) => void): void;
  /** Stop recognition. */
  stop(): void;
}

/** Copies text to the system clipboard (REQ-P9.4). */
export interface Clipboard {
  /** Resolves `true` if the text was copied, `false` if copying is unavailable or failed. */
  copy(text: string): Promise<boolean>;
}

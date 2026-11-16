/**
 * AdapterContext (design §6.5).
 *
 * Bundles the side-effect adapters (storage, exif, weather, speech) behind a
 * single React context. The UI depends on these interfaces, not the concrete
 * implementations, so tests can supply fakes.
 */
import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type {
  Clipboard,
  ExifAdapter,
  SpeechAdapter,
  Storage,
  WeatherAdapter,
} from "@/adapters/interfaces";
import { IndexedDbStorage } from "@/adapters/storage";
import { exifAdapter } from "@/adapters/exif";
import { weatherAdapter } from "@/adapters/weather";
import { speechAdapter } from "@/adapters/speech";
import { clipboardAdapter } from "@/adapters/clipboard";

/** The full set of adapters the UI depends on. */
export interface Adapters {
  storage: Storage;
  exif: ExifAdapter;
  weather: WeatherAdapter;
  speech: SpeechAdapter;
  clipboard: Clipboard;
}

/** The production adapter bundle wired to real browser APIs. */
export const productionAdapters: Adapters = {
  storage: new IndexedDbStorage(),
  exif: exifAdapter,
  weather: weatherAdapter,
  speech: speechAdapter,
  clipboard: clipboardAdapter,
};

const AdapterContext = createContext<Adapters | null>(null);

export function AdapterProvider({
  adapters,
  children,
}: {
  adapters: Adapters;
  children: ReactNode;
}) {
  return (
    <AdapterContext.Provider value={adapters}>
      {children}
    </AdapterContext.Provider>
  );
}

/** Access the adapter bundle. Throws if used outside an AdapterProvider. */
export function useAdapters(): Adapters {
  const ctx = useContext(AdapterContext);
  if (!ctx) {
    throw new Error("useAdapters must be used within an AdapterProvider");
  }
  return ctx;
}

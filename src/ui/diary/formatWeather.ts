/** Format a Weather object into a one-line summary (REQ-8.2). */
import type { Weather } from "@/domain/types";

export function formatWeather(w: Weather): string {
  const temp = `${Math.round(w.temperatureMin)}–${Math.round(w.temperatureMax)}°C`;
  const label = w.source === "manual" ? " (manual entry)" : "";
  return `${temp}, ${w.precipitation} mm rain, wind ${Math.round(w.windSpeed)} km/h${label}`;
}

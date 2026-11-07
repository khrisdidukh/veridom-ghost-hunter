/**
 * Open-Meteo historical weather adapter (design §6.3).
 *
 * Calls the archive API for a single day at the project's location and maps
 * the daily response into a `Weather` object with `source: "open-meteo"`.
 *
 * The underlying `fetch` is injectable so tests use a fixture response and
 * never touch the network. On any failure (network error, non-200, parse
 * failure, or missing daily data) the adapter returns `null` so the UI can
 * fall back to manual weather entry (REQ-8.1 AC3). This is the only place in
 * the app where a network request is made.
 */
import type { WeatherAdapter } from "./interfaces";
import type { Weather } from "@/domain/types";

const ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";

/** Minimal fetch signature: enough for the GET request we make. */
export type FetchLike = (url: string) => Promise<Response>;

interface DailyResponse {
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    temperature_2m_mean?: number[];
    precipitation_sum?: number[];
    windspeed_10m_max?: number[];
  };
}

function buildUrl(date: string, lat: number, lng: number): string {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    start_date: date,
    end_date: date,
    daily:
      "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,windspeed_10m_max",
    timezone: "Europe/Vienna",
  });
  return `${ARCHIVE_URL}?${params.toString()}`;
}

function firstNumber(arr: number[] | undefined): number | undefined {
  if (!arr || arr.length === 0) return undefined;
  const v = arr[0];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/**
 * Create a weather adapter backed by the given fetch function.
 * Production code calls this with the global `fetch`; tests pass a fake.
 */
export function createWeatherAdapter(fetchFn: FetchLike): WeatherAdapter {
  return {
    async fetch(date: string, lat: number, lng: number): Promise<Weather | null> {
      let body: DailyResponse;
      try {
        const res = await fetchFn(buildUrl(date, lat, lng));
        if (!res.ok) return null;
        body = (await res.json()) as DailyResponse;
      } catch {
        return null;
      }

      const daily = body.daily;
      if (!daily) return null;

      const temperatureMax = firstNumber(daily.temperature_2m_max);
      const temperatureMin = firstNumber(daily.temperature_2m_min);
      const temperatureAvg = firstNumber(daily.temperature_2m_mean);
      const precipitation = firstNumber(daily.precipitation_sum);
      const windSpeed = firstNumber(daily.windspeed_10m_max);

      if (
        temperatureMax === undefined ||
        temperatureMin === undefined ||
        temperatureAvg === undefined ||
        precipitation === undefined ||
        windSpeed === undefined
      ) {
        return null;
      }

      return {
        temperatureMin,
        temperatureMax,
        temperatureAvg,
        precipitation,
        windSpeed,
        source: "open-meteo",
      };
    },
  };
}

/** Production weather adapter using the global `fetch`. */
export const weatherAdapter: WeatherAdapter = createWeatherAdapter((url) =>
  fetch(url),
);

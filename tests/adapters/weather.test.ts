import { describe, it, expect } from "vitest";
import { createWeatherAdapter } from "@/adapters/weather";

/** A realistic Open-Meteo archive API daily response fixture. */
const FIXTURE = {
  latitude: 48.3,
  longitude: 16.34,
  daily: {
    time: ["2025-09-15"],
    temperature_2m_max: [21.4],
    temperature_2m_min: [11.2],
    temperature_2m_mean: [16.1],
    precipitation_sum: [2.3],
    windspeed_10m_max: [18.7],
  },
};

function okResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as unknown as Response;
}

describe("WeatherAdapter", () => {
  it("maps a successful response into a Weather object", async () => {
    const adapter = createWeatherAdapter(async () => okResponse(FIXTURE));
    const w = await adapter.fetch("2025-09-15", 48.305, 16.343);
    expect(w).toEqual({
      temperatureMin: 11.2,
      temperatureMax: 21.4,
      temperatureAvg: 16.1,
      precipitation: 2.3,
      windSpeed: 18.7,
      source: "open-meteo",
    });
  });

  it("requests the archive endpoint with the date and coordinates", async () => {
    let requestedUrl = "";
    const adapter = createWeatherAdapter(async (url: string) => {
      requestedUrl = url;
      return okResponse(FIXTURE);
    });
    await adapter.fetch("2025-09-15", 48.305, 16.343);
    expect(requestedUrl).toContain("archive-api.open-meteo.com");
    expect(requestedUrl).toContain("start_date=2025-09-15");
    expect(requestedUrl).toContain("end_date=2025-09-15");
    expect(requestedUrl).toContain("latitude=48.305");
    expect(requestedUrl).toContain("longitude=16.343");
  });

  it("returns null on a non-200 response", async () => {
    const adapter = createWeatherAdapter(
      async () => ({ ok: false, status: 404, json: async () => ({}) }) as unknown as Response,
    );
    expect(await adapter.fetch("2025-09-15", 48.305, 16.343)).toBeNull();
  });

  it("returns null on a network error", async () => {
    const adapter = createWeatherAdapter(async () => {
      throw new Error("network down");
    });
    expect(await adapter.fetch("2025-09-15", 48.305, 16.343)).toBeNull();
  });

  it("returns null when the response body cannot be parsed", async () => {
    const adapter = createWeatherAdapter(
      async () =>
        ({
          ok: true,
          status: 200,
          json: async () => {
            throw new Error("bad json");
          },
        }) as unknown as Response,
    );
    expect(await adapter.fetch("2025-09-15", 48.305, 16.343)).toBeNull();
  });

  it("returns null when daily arrays are missing or empty", async () => {
    const adapter = createWeatherAdapter(async () =>
      okResponse({ latitude: 48.3, longitude: 16.34, daily: { time: [] } }),
    );
    expect(await adapter.fetch("2025-09-15", 48.305, 16.343)).toBeNull();
  });
});

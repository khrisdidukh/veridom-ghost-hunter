import { describe, it, expect } from "vitest";
import { formatWeather } from "@/ui/diary/formatWeather";
import type { Weather } from "@/domain/types";

describe("formatWeather", () => {
  const base: Weather = {
    temperatureMin: 4.2,
    temperatureMax: 11.8,
    temperatureAvg: 8,
    precipitation: 2.5,
    windSpeed: 17.4,
    source: "open-meteo",
  };

  it("formats an Open-Meteo summary without a manual label", () => {
    expect(formatWeather(base)).toBe("4–12°C, 2.5 mm rain, wind 17 km/h");
  });

  it("labels manually entered weather", () => {
    expect(formatWeather({ ...base, source: "manual" })).toBe(
      "4–12°C, 2.5 mm rain, wind 17 km/h (manual entry)",
    );
  });
});

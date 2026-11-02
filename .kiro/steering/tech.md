---
inclusion: always
---

# Tech

- **Frontend:** Vite + React 18 + TypeScript (strict). No UI kit; hand-written CSS with design tokens.
- **Runs in the browser, no backend required.** Data lives in IndexedDB on the device; export/import as a single JSON + photos ZIP. The demo project is bundled as static files.
- **Voice:** Web Speech API where available, typed input always available.
- **Integrity:** SHA-256 via WebCrypto. Each diary entry stores the hash of the previous entry (hash chain). Verification runs on load and on export.
- **Photos:** EXIF read with `exifr` (date, GPS if present). Photos are never uploaded anywhere.
- **Plans:** PDF sheets rendered with `pdfjs-dist`; rooms/areas are polygons defined per sheet in the project JSON.
- **Weather:** Open-Meteo historical API (free, no key) to fill the weather of each site day.
- **Ghost engine:** deterministic, pure TypeScript functions over the project data. No LLM at runtime, so results are reproducible and free to run.
- **Tests:** Vitest + fast-check property-based tests for the engine and the hash chain.
- **Hosting:** static build, deployable to any static host.

## Rules
- Pure functions for the engine; side effects only in adapters (storage, EXIF, weather, speech).
- No secrets in the repo. No network calls except Open-Meteo.
- Dates in ISO 8601, Europe/Vienna for display.

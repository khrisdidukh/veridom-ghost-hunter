/**
 * Demo project loader (T11.5, REQ-10.3).
 *
 * Fetches the bundled demo project from `public/demo/` and loads it into the
 * app: parses `project.json`, fetches each photo blob from `demo/photos/`, and
 * stores the blobs via the storage adapter. Returns the parsed `Project` so the
 * caller (ProjectContext) can persist it and run the initial ghost hunt.
 *
 * If `project.json` is unavailable (e.g. the demo assets were not generated),
 * it falls back to the in-memory builder so the demo button always works.
 *
 * All assets are static files served from the app's own origin — no third-party
 * network calls (the only allowed external call in the app is Open-Meteo).
 */
import type { Project } from "@/domain/types";
import type { Storage } from "@/adapters/interfaces";
import { buildDemoProject } from "@/demo/demoData";
import { webCryptoSha256 } from "@/diary/hash";

/** Base path for the bundled demo assets (served from public/). */
const DEMO_BASE = `${import.meta.env.BASE_URL}demo`;

/**
 * Load the demo project JSON and its photo blobs into storage.
 *
 * @param storage the storage adapter used to persist photo blobs
 * @param fetchFn injectable fetch (defaults to global `fetch`) for testing
 * @returns the parsed demo `Project`
 */
export async function loadDemoProject(
  storage: Storage,
  fetchFn: typeof fetch = fetch,
): Promise<Project> {
  let project: Project;
  try {
    const res = await fetchFn(`${DEMO_BASE}/project.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    project = (await res.json()) as Project;
  } catch {
    // Fallback: build the demo project in-memory from the authoritative data.
    project = await buildDemoProject(webCryptoSha256);
  }

  // Fetch and store each photo blob. A missing demo image is non-fatal: the
  // metadata still loads so the diary/findings work; the thumbnail just fails.
  for (const photo of project.photos) {
    try {
      const photoRes = await fetchFn(`${DEMO_BASE}/photos/${photo.fileName}`);
      if (!photoRes.ok) continue;
      const blob = await photoRes.blob();
      await storage.putPhotoBlob(photo.photoId, blob);
    } catch {
      // Skip this photo; keep loading the rest.
    }
  }

  return project;
}

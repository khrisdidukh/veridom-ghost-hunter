/**
 * ProjectContext (design §5.6).
 *
 * Holds the current `Project` loaded from storage, the last `ChainVerification`,
 * and the operations that mutate the project. All mutations go through here so
 * that the hash chain is maintained and the ghost hunt re-runs after every
 * diary save (REQ-7.4).
 *
 * Diary entries are append-only: `saveEntry` builds a new entry (or a
 * correction) via the pure diary builders, persists the updated project, then
 * re-runs `runGhostHunt` over the new data.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import type {
  ChainVerification,
  Check,
  DiaryEntry,
  EntryInput,
  PhotoMeta,
  Project,
} from "@/domain/types";
import { buildEntry } from "@/diary/entryBuilder";
import { buildCorrection } from "@/diary/corrections";
import { verifyChain } from "@/diary/verifyChain";
import { webCryptoSha256 } from "@/diary/hash";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { useAdapters } from "./AdapterContext";
import { loadDemoProject } from "./demoLoader";

export interface ProjectContextValue {
  /** The current project, or `null` while loading / before a project exists. */
  project: Project | null;
  /** The last hash-chain verification result, or `null` if not yet verified. */
  verification: ChainVerification | null;
  /** True while the initial project load is in progress. */
  loading: boolean;
  /** A non-fatal message to surface to the user (storage/engine problems). */
  error: string | null;
  /** Replace the whole project (e.g. after import or demo load) and persist it. */
  setProject(project: Project): Promise<void>;
  /**
   * Load the bundled demo project (REQ-10.3): fetch its JSON + photo blobs,
   * store them, run the initial ghost hunt, and make it the current project.
   * Resolves `true` when the demo is loaded, `false` when it failed (the
   * reason is in `error`).
   */
  loadDemo(): Promise<boolean>;
  /** Append a new diary entry from form input; re-runs the ghost hunt. */
  saveEntry(input: EntryInput): Promise<void>;
  /** Append a correction of an existing entry; re-runs the ghost hunt. */
  saveCorrection(original: DiaryEntry, input: EntryInput): Promise<void>;
  /** Re-run the ghost hunt over the current project without changing data. */
  rerunGhostHunt(): void;
  /**
   * True when a diary save re-ran the ghost hunt since the Ghosts screen was
   * last viewed, so the findings list may be showing stale results to the user
   * (REQ-7.4 AC2). Cleared by `markFindingsFresh` or a manual re-run.
   */
  findingsStale: boolean;
  /** Clear the stale flag (called when the Ghosts screen is viewed). */
  markFindingsFresh(): void;
  /**
   * Import a photo: store its blob and add `meta` to the project. Re-runs the
   * ghost hunt (photo dates/GPS feed the source-contradiction rule).
   */
  importPhoto(meta: PhotoMeta, blob: Blob): Promise<void>;
  /** Replace the assigned plan areas of a photo (T7.3). */
  assignPhotoAreas(photoId: string, areaIds: string[]): Promise<void>;
  /**
   * Append a custom cover-up check to the project and re-run the ghost hunt so
   * the new check is considered immediately (REQ-5.3 AC2).
   */
  addCheck(check: Check): Promise<void>;
  /** Read a photo blob by id (for thumbnails / full-size display). */
  getPhotoBlob(photoId: string): Promise<Blob | null>;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const { storage } = useAdapters();
  const [project, setProjectState] = useState<Project | null>(null);
  const [verification, setVerification] = useState<ChainVerification | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [findingsStale, setFindingsStale] = useState(false);

  // Load the project from storage once on mount and verify the chain.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await storage.loadProject();
        if (cancelled) return;
        if (loaded) {
          const v = await verifyChain(loaded.entries, webCryptoSha256);
          if (cancelled) return;
          setProjectState(loaded);
          setVerification(v);
        }
      } catch (err) {
        if (!cancelled) {
          setError(`Could not load project: ${String(err)}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [storage]);

  /** Persist a project, re-verify its chain, and update state. */
  const persist = useCallback(
    async (next: Project) => {
      try {
        await storage.saveProject(next);
      } catch (err) {
        setError(`Storage unavailable — changes may not be saved: ${String(err)}`);
      }
      const v = await verifyChain(next.entries, webCryptoSha256);
      setProjectState(next);
      setVerification(v);
    },
    [storage],
  );

  const setProject = useCallback(
    async (next: Project) => {
      await persist(next);
    },
    [persist],
  );

  const loadDemo = useCallback(async (): Promise<boolean> => {
    try {
      const demo = await loadDemoProject(storage);
      // Run the initial ghost hunt so the Ghosts screen is populated on load
      // (REQ-10.3 AC2).
      const findings = runGhostHunt(demo);
      await persist({ ...demo, findings });
      setFindingsStale(false);
      return true;
    } catch (err) {
      setError(`Could not load demo project: ${String(err)}`);
      return false;
    }
  }, [storage, persist]);

  /** Append `entry` to the project, re-run the ghost hunt, and persist. */
  const appendEntry = useCallback(
    async (base: Project, entry: DiaryEntry) => {
      const entries = [...base.entries, entry];
      const withEntry: Project = { ...base, entries };
      const findings = runGhostHunt(withEntry);
      await persist({ ...withEntry, findings });
      // diary-saved: the ghost hunt re-ran; the Ghosts screen (if not open)
      // should show a stale indicator until viewed/re-run (REQ-7.4 AC2).
      setFindingsStale(true);
    },
    [persist],
  );

  const saveEntry = useCallback(
    async (input: EntryInput) => {
      if (!project) return;
      const previous =
        project.entries.length > 0
          ? project.entries[project.entries.length - 1]!
          : null;
      const entry = await buildEntry(input, previous, webCryptoSha256);
      await appendEntry(project, entry);
    },
    [project, appendEntry],
  );

  const saveCorrection = useCallback(
    async (original: DiaryEntry, input: EntryInput) => {
      if (!project) return;
      const entry = await buildCorrection(
        original,
        input,
        project.entries,
        webCryptoSha256,
      );
      await appendEntry(project, entry);
    },
    [project, appendEntry],
  );

  const rerunGhostHunt = useCallback(() => {
    if (!project) return;
    const findings = runGhostHunt(project);
    setProjectState({ ...project, findings });
    setFindingsStale(false);
  }, [project]);

  const markFindingsFresh = useCallback(() => {
    setFindingsStale(false);
  }, []);

  const importPhoto = useCallback(
    async (meta: PhotoMeta, blob: Blob) => {
      if (!project) return;
      try {
        await storage.putPhotoBlob(meta.photoId, blob);
      } catch (err) {
        setError(
          `Storage unavailable — photo may not be saved: ${String(err)}`,
        );
      }
      const photos = [...project.photos, meta];
      const withPhoto: Project = { ...project, photos };
      const findings = runGhostHunt(withPhoto);
      await persist({ ...withPhoto, findings });
    },
    [project, storage, persist],
  );

  const assignPhotoAreas = useCallback(
    async (photoId: string, areaIds: string[]) => {
      if (!project) return;
      const photos = project.photos.map((p) =>
        p.photoId === photoId ? { ...p, areaIds: [...areaIds] } : p,
      );
      const withAreas: Project = { ...project, photos };
      const findings = runGhostHunt(withAreas);
      await persist({ ...withAreas, findings });
    },
    [project, persist],
  );

  const getPhotoBlob = useCallback(
    (photoId: string) => storage.getPhotoBlob(photoId),
    [storage],
  );

  const addCheck = useCallback(
    async (check: Check) => {
      if (!project) return;
      const checks = [...project.checks, check];
      const withCheck: Project = { ...project, checks };
      const findings = runGhostHunt(withCheck);
      await persist({ ...withCheck, findings });
      setFindingsStale(true);
    },
    [project, persist],
  );

  const value = useMemo<ProjectContextValue>(
    () => ({
      project,
      verification,
      loading,
      error,
      setProject,
      loadDemo,
      saveEntry,
      saveCorrection,
      rerunGhostHunt,
      findingsStale,
      markFindingsFresh,
      importPhoto,
      assignPhotoAreas,
      getPhotoBlob,
      addCheck,
    }),
    [
      project,
      verification,
      loading,
      error,
      setProject,
      loadDemo,
      saveEntry,
      saveCorrection,
      rerunGhostHunt,
      findingsStale,
      markFindingsFresh,
      importPhoto,
      assignPhotoAreas,
      getPhotoBlob,
      addCheck,
    ],
  );

  return (
    <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
  );
}

/** Access the project context. Throws if used outside a ProjectProvider. */
export function useProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) {
    throw new Error("useProject must be used within a ProjectProvider");
  }
  return ctx;
}

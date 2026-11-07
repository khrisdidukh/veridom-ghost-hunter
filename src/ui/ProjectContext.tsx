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
  DiaryEntry,
  EntryInput,
  Project,
} from "@/domain/types";
import { buildEntry } from "@/diary/entryBuilder";
import { buildCorrection } from "@/diary/corrections";
import { verifyChain } from "@/diary/verifyChain";
import { webCryptoSha256 } from "@/diary/hash";
import { runGhostHunt } from "@/engine/runGhostHunt";
import { useAdapters } from "./AdapterContext";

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
  /** Append a new diary entry from form input; re-runs the ghost hunt. */
  saveEntry(input: EntryInput): Promise<void>;
  /** Append a correction of an existing entry; re-runs the ghost hunt. */
  saveCorrection(original: DiaryEntry, input: EntryInput): Promise<void>;
  /** Re-run the ghost hunt over the current project without changing data. */
  rerunGhostHunt(): void;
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

  /** Append `entry` to the project, re-run the ghost hunt, and persist. */
  const appendEntry = useCallback(
    async (base: Project, entry: DiaryEntry) => {
      const entries = [...base.entries, entry];
      const withEntry: Project = { ...base, entries };
      const findings = runGhostHunt(withEntry);
      await persist({ ...withEntry, findings });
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
  }, [project]);

  const value = useMemo<ProjectContextValue>(
    () => ({
      project,
      verification,
      loading,
      error,
      setProject,
      saveEntry,
      saveCorrection,
      rerunGhostHunt,
    }),
    [
      project,
      verification,
      loading,
      error,
      setProject,
      saveEntry,
      saveCorrection,
      rerunGhostHunt,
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

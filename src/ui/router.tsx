/**
 * Minimal state-based router (design §5.6).
 *
 * The app has five screens. Rather than pull in a routing library, the current
 * screen is held in React state and exposed via a tiny context. This keeps the
 * app a single page with no URL dependency, which suits the offline,
 * no-backend design.
 */
import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type Screen =
  | "diary"
  | "plan"
  | "ghosts"
  | "evidence"
  | "checklist"
  | "settings";

/**
 * An optional deep-link target carried alongside a navigation. Lets a finding
 * source (T8.2) open a screen focused on a specific diary entry, plan area, or
 * photo. Consumers read `focus` once and clear it with `clearFocus()` so the
 * highlight does not persist across later navigations.
 */
export type Focus =
  | { kind: "diary"; entryId: string }
  | { kind: "plan"; sheetId: string; areaId: string }
  | { kind: "photo"; photoId: string }
  /** Ghosts screen, filtered to the findings of one area. */
  | { kind: "ghost-area"; areaId: string }
  /** Ghosts screen, with one finding opened. */
  | { kind: "finding"; findingId: string };

export interface RouterValue {
  screen: Screen;
  focus: Focus | null;
  navigate(screen: Screen, focus?: Focus): void;
  clearFocus(): void;
}

const RouterContext = createContext<RouterValue | null>(null);

export function RouterProvider({
  initial = "diary",
  children,
}: {
  initial?: Screen;
  children: ReactNode;
}) {
  const [screen, setScreen] = useState<Screen>(initial);
  const [focus, setFocus] = useState<Focus | null>(null);
  const value = useMemo<RouterValue>(
    () => ({
      screen,
      focus,
      navigate: (next: Screen, nextFocus?: Focus) => {
        setScreen(next);
        setFocus(nextFocus ?? null);
      },
      clearFocus: () => setFocus(null),
    }),
    [screen, focus],
  );
  return (
    <RouterContext.Provider value={value}>{children}</RouterContext.Provider>
  );
}

/** Access the router. Throws if used outside a RouterProvider. */
export function useRouter(): RouterValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error("useRouter must be used within a RouterProvider");
  }
  return ctx;
}

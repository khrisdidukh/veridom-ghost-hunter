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

export type Screen = "diary" | "plan" | "ghosts" | "evidence" | "settings";

export interface RouterValue {
  screen: Screen;
  navigate(screen: Screen): void;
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
  const value = useMemo<RouterValue>(
    () => ({ screen, navigate: setScreen }),
    [screen],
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

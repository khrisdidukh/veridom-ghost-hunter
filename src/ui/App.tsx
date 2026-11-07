/**
 * App shell (T5.1).
 *
 * A single-page app with a left nav rail and a main content area. The router
 * selects the active screen. Only the Diary screen is implemented in Phase 5;
 * the other screens are placeholders filled in later phases.
 *
 * Providers are composed here: AdapterProvider → ProjectProvider →
 * RouterProvider → shell.
 */
import type { Adapters } from "./AdapterContext";
import { AdapterProvider, productionAdapters } from "./AdapterContext";
import { ProjectProvider, useProject } from "./ProjectContext";
import { RouterProvider, useRouter } from "./router";
import type { Screen } from "./router";
import { DiaryScreen } from "./diary/DiaryScreen";
import { PlanScreen } from "./plan/PlanScreen";
import { EvidenceScreen } from "./evidence/EvidenceScreen";
import { GhostsScreen } from "./ghosts/GhostsScreen";
import { ChecklistScreen } from "./checklist/ChecklistScreen";

const NAV_ITEMS: { screen: Screen; label: string }[] = [
  { screen: "diary", label: "Diary" },
  { screen: "plan", label: "Plan" },
  { screen: "ghosts", label: "Ghosts" },
  { screen: "evidence", label: "Evidence" },
  { screen: "checklist", label: "Checklist" },
  { screen: "settings", label: "Settings" },
];

function NavRail() {
  const { screen, navigate } = useRouter();
  const { project } = useProject();
  return (
    <nav className="nav-rail">
      <div className="nav-rail__brand">
        Veridom Ghost Hunter
        {project?.meta.isDemo && <small>Demo — sample data</small>}
      </div>
      {NAV_ITEMS.map((item) => (
        <button
          key={item.screen}
          type="button"
          className={`nav-item${screen === item.screen ? " nav-item--active" : ""}`}
          onClick={() => navigate(item.screen)}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}

function PlaceholderScreen({ title }: { title: string }) {
  return (
    <div className="placeholder-screen">
      <h1>{title}</h1>
      <p>This screen is implemented in a later phase.</p>
    </div>
  );
}

function ScreenRouter() {
  const { screen } = useRouter();
  switch (screen) {
    case "diary":
      return <DiaryScreen />;
    case "plan":
      return <PlanScreen />;
    case "ghosts":
      return <GhostsScreen />;
    case "evidence":
      return <EvidenceScreen />;
    case "checklist":
      return <ChecklistScreen />;
    case "settings":
      return <PlaceholderScreen title="Settings" />;
  }
}

function Shell() {
  const { loading, error, verification } = useProject();
  return (
    <div className="app-shell">
      <NavRail />
      <main className="main-content">
        {error && <div className="banner banner--warn">{error}</div>}
        {verification && !verification.ok && (
          <div className="banner banner--warn">
            Hash chain verification failed. Some entries are tampered or the
            chain is broken — see the warning badges in the diary.
          </div>
        )}
        {loading ? <p className="muted">Loading…</p> : <ScreenRouter />}
      </main>
    </div>
  );
}

export function App({
  adapters = productionAdapters,
}: {
  adapters?: Adapters;
}) {
  return (
    <AdapterProvider adapters={adapters}>
      <ProjectProvider>
        <RouterProvider initial="diary">
          <Shell />
        </RouterProvider>
      </ProjectProvider>
    </AdapterProvider>
  );
}

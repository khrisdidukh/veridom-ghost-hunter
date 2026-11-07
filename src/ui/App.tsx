/**
 * App shell (T5.1, T12.1, T12.3).
 *
 * A single-page app with a left nav rail and a main content area. The router
 * selects the active screen. Providers are composed here:
 * AdapterProvider → ProjectProvider → RouterProvider → shell.
 *
 * On a failing hash-chain verification at load, a warning modal lists the
 * tampered/broken entries once (REQ-2.2 AC2–AC3); the owner can dismiss it and
 * continue read-only or jump to Settings.
 */
import type { Adapters } from "./AdapterContext";
import { useEffect, useState } from "react";
import { AdapterProvider, productionAdapters } from "./AdapterContext";
import { ProjectProvider, useProject } from "./ProjectContext";
import { RouterProvider, useRouter } from "./router";
import type { Screen } from "./router";
import { DiaryScreen } from "./diary/DiaryScreen";
import { PlanScreen } from "./plan/PlanScreen";
import { EvidenceScreen } from "./evidence/EvidenceScreen";
import { GhostsScreen } from "./ghosts/GhostsScreen";
import { ChecklistScreen } from "./checklist/ChecklistScreen";
import { SettingsScreen } from "./settings/SettingsScreen";
import { ChainWarningModal } from "./components/ChainWarningModal";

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

/**
 * Home screen shown when no project is loaded (REQ-10.3 AC1). Offers the
 * one-click demo load. Any load error surfaces via the Shell banner.
 */
function HomeScreen() {
  const { loadDemo } = useProject();
  const [busy, setBusy] = useState(false);

  const onLoadDemo = async () => {
    setBusy(true);
    try {
      await loadDemo();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="home-screen">
      <h1>Veridom Ghost Hunter</h1>
      <p className="muted">
        A construction diary that hunts for the ghosts in your walls — plan
        deviations, missing checks before cover-up, and contradictory evidence.
      </p>
      <p>
        No project is loaded yet. Load the bundled demo — a small Klosterneuburg
        apartment renovation with four planted ghosts — to explore the full
        workflow.
      </p>
      <button
        type="button"
        className="button button--primary"
        onClick={onLoadDemo}
        disabled={busy}
      >
        {busy ? "Loading demo…" : "Load demo project"}
      </button>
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
      return <SettingsScreen />;
  }
}

function Shell() {
  const { loading, error, verification, project } = useProject();
  const { navigate } = useRouter();
  // Show the chain-warning modal once per failing load. Dismiss is remembered
  // so re-verifying from Settings does not re-pop the modal.
  const [modalDismissed, setModalDismissed] = useState(false);
  useEffect(() => {
    // A fresh project load resets the dismissal so a newly loaded broken
    // project warns again.
    setModalDismissed(false);
  }, [project?.meta.projectId]);

  const showModal =
    !loading &&
    !!project &&
    !!verification &&
    !verification.ok &&
    !modalDismissed;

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
        {loading ? (
          <p className="muted">Loading…</p>
        ) : project ? (
          <ScreenRouter />
        ) : (
          <HomeScreen />
        )}
      </main>
      {showModal && verification && (
        <ChainWarningModal
          verification={verification}
          onDismiss={() => setModalDismissed(true)}
          onOpenSettings={() => {
            setModalDismissed(true);
            navigate("settings");
          }}
        />
      )}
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

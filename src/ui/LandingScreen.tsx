/**
 * LandingScreen (REQ-P11, design §12). Shown when no project is loaded.
 * Replaces the old HomeScreen. Two ways in: the bundled demo (primary) or an
 * empty project (secondary, with an inline form for name and site).
 */
import { useState } from "react";
import type { FormEvent } from "react";
import { useProject } from "./ProjectContext";
import { useRouter } from "./router";
import { GhostMark } from "./layout/GhostMark";
import {
  DEFAULT_LOCATION,
  createEmptyProject,
  validateLocation,
} from "@/domain/emptyProject";

const STEPS: { title: string; text: string }[] = [
  {
    title: "Write the day down",
    text: "Typed or spoken, with photos.",
  },
  {
    title: "The diary is sealed",
    text: "Each entry is chained to the one before; a correction is a new entry.",
  },
  {
    title: "The ghost hunt compares plan, diary, photos and checklist",
    text: "It cites its sources for every finding.",
  },
];

/** An empty field is not zero: it is invalid. */
function parseCoordinate(text: string): number {
  const t = text.trim();
  return t === "" ? NaN : Number(t);
}

export function LandingScreen() {
  const { loadDemo, setProject } = useProject();
  const { navigate } = useRouter();
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [label, setLabel] = useState<string>(DEFAULT_LOCATION.label);
  const [lat, setLat] = useState(String(DEFAULT_LOCATION.lat));
  const [lng, setLng] = useState(String(DEFAULT_LOCATION.lng));
  const [problems, setProblems] = useState<string[]>([]);

  const onLoadDemo = async () => {
    setBusy(true);
    try {
      // Land on the Ghosts screen once the demo is in (REQ-P11.3).
      if (await loadDemo()) navigate("ghosts");
    } finally {
      setBusy(false);
    }
  };

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    const latitude = parseCoordinate(lat);
    const longitude = parseCoordinate(lng);
    const messages = validateLocation({ lat: latitude, lng: longitude });
    if (name.trim() === "") messages.unshift("Enter a project name.");
    setProblems(messages);
    if (messages.length > 0) return;

    setBusy(true);
    try {
      await setProject(
        createEmptyProject({
          name,
          location: {
            lat: latitude,
            lng: longitude,
            label: label.trim() || DEFAULT_LOCATION.label,
          },
          now: new Date().toISOString(),
          id: crypto.randomUUID(),
        }),
      );
      navigate("diary");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="landing">
      <GhostMark size={48} />
      <h1>Veridom Ghost Hunter</h1>
      <p className="landing__promise">
        Find the defects in a house before they are buried in it.
      </p>

      <ol className="landing__steps">
        {STEPS.map((s) => (
          <li key={s.title}>
            <strong>{s.title}</strong>
            <span className="muted">{s.text}</span>
          </li>
        ))}
      </ol>

      <div className="row landing__actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void onLoadDemo()}
          disabled={busy}
        >
          {busy && !showForm ? "Loading demo…" : "Load demo project"}
        </button>
        {!showForm && (
          <button
            type="button"
            className="btn"
            onClick={() => setShowForm(true)}
            disabled={busy}
          >
            Start an empty project
          </button>
        )}
      </div>

      {showForm && (
        <form className="entry-form landing__form" onSubmit={(e) => void onCreate(e)} noValidate>
          <h2>New empty project</h2>
          <div className="field">
            <label htmlFor="project-name">Project name</label>
            <input
              id="project-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label htmlFor="site-label">Site</label>
            <input
              id="site-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label htmlFor="site-lat">Latitude</label>
            <input
              id="site-lat"
              type="text"
              inputMode="decimal"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="site-lng">Longitude</label>
            <input
              id="site-lng"
              type="text"
              inputMode="decimal"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
            />
          </div>
          <p className="muted">
            The site is used for the weather of each site day. Vienna is
            prefilled.
          </p>
          {problems.length > 0 && (
            <div className="banner banner--warn" role="alert">
              {problems.map((p) => (
                <div key={p}>{p}</div>
              ))}
            </div>
          )}
          <div className="row">
            <button type="submit" className="btn" disabled={busy}>
              Create project
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setShowForm(false);
                setProblems([]);
              }}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <p className="muted landing__footer">
        A module of{" "}
        <a href="https://veridom.space" target="_blank" rel="noopener">
          Veridom
        </a>
      </p>
    </div>
  );
}

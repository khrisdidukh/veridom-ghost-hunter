/**
 * DiaryEntryForm (T5.3, T5.4, T5.5, T5.6).
 *
 * The entry editor. In "new" mode it builds a fresh entry; in "correct" mode
 * it is pre-filled from an original entry and saved as a correction. On save
 * it delegates to ProjectContext, which runs the hash chain and re-runs the
 * ghost hunt (REQ-7.4).
 *
 * - Voice input (REQ-1.2): a mic button per text field, shown only when the
 *   Web Speech API is available; otherwise a hint is shown.
 * - Weather (REQ-8.1/8.2): fetched from Open-Meteo when the date changes; on
 *   failure the field is marked "weather unavailable" and manual entry is
 *   allowed, labelled "manual entry".
 */
import { useCallback, useEffect, useState } from "react";
import type {
  Area,
  DiaryEntry,
  EntryInput,
  PhotoMeta,
  Weather,
} from "@/domain/types";
import { useAdapters } from "../AdapterContext";
import { useProject } from "../ProjectContext";
import { useVoiceInput } from "./useVoiceInput";
import { formatWeather } from "./formatWeather";

type TextFieldKey =
  | "personnel"
  | "workPerformed"
  | "deliveries"
  | "problems"
  | "note";

interface FormState {
  date: string;
  personnel: string;
  workPerformed: string;
  deliveries: string;
  problems: string;
  note: string;
  areaIds: string[];
  photoIds: string[];
  weather?: Weather;
}

function emptyState(): FormState {
  return {
    date: new Date().toISOString().slice(0, 10),
    personnel: "",
    workPerformed: "",
    deliveries: "",
    problems: "",
    note: "",
    areaIds: [],
    photoIds: [],
  };
}

function stateFromEntry(entry: DiaryEntry): FormState {
  return {
    date: entry.date,
    personnel: entry.personnel,
    workPerformed: entry.workPerformed,
    deliveries: entry.deliveries,
    problems: entry.problems,
    note: entry.note,
    areaIds: [...entry.areaIds],
    photoIds: [...entry.photoIds],
    ...(entry.weather ? { weather: entry.weather } : {}),
  };
}

export interface DiaryEntryFormProps {
  /** When set, the form corrects this entry instead of creating a new one. */
  correcting?: DiaryEntry | null;
  /** Called after a successful save (new entry or correction). */
  onSaved?: () => void;
  /** Called when the user cancels. The Cancel button shows only when set. */
  onCancel?: () => void;
}

export function DiaryEntryForm({
  correcting,
  onSaved,
  onCancel,
}: DiaryEntryFormProps) {
  const { project, saveEntry, saveCorrection } = useProject();
  const { weather } = useAdapters();
  const voice = useVoiceInput();

  const [form, setForm] = useState<FormState>(() =>
    correcting ? stateFromEntry(correcting) : emptyState(),
  );
  const [activeField, setActiveField] = useState<TextFieldKey | null>(null);
  const [weatherState, setWeatherState] = useState<
    "idle" | "loading" | "ok" | "unavailable"
  >("idle");
  const [saving, setSaving] = useState(false);

  // Reset the form when switching into / out of correction mode.
  useEffect(() => {
    setForm(correcting ? stateFromEntry(correcting) : emptyState());
    setWeatherState(correcting?.weather ? "ok" : "idle");
  }, [correcting]);

  const areas: Area[] = project
    ? project.planSheets.flatMap((s) => s.areas)
    : [];
  const photos: PhotoMeta[] = project ? project.photos : [];

  const setTextField = useCallback((key: TextFieldKey, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
  }, []);

  // Fetch weather for the selected date (REQ-8.1). Only auto-fetches when the
  // form has no weather yet (so a correction keeps its original weather).
  const fetchWeather = useCallback(
    async (date: string) => {
      if (!project) return;
      setWeatherState("loading");
      const { lat, lng } = project.meta.location;
      const w = await weather.fetch(date, lat, lng);
      if (w) {
        setForm((f) => ({ ...f, weather: w }));
        setWeatherState("ok");
      } else {
        setWeatherState("unavailable");
      }
    },
    [project, weather],
  );

  const onDateChange = useCallback(
    (date: string) => {
      setForm((f) => ({ ...f, date }));
      void fetchWeather(date);
    },
    [fetchWeather],
  );

  const toggleArea = useCallback((areaId: string) => {
    setForm((f) => ({
      ...f,
      areaIds: f.areaIds.includes(areaId)
        ? f.areaIds.filter((id) => id !== areaId)
        : [...f.areaIds, areaId],
    }));
  }, []);

  const togglePhoto = useCallback((photoId: string) => {
    setForm((f) => ({
      ...f,
      photoIds: f.photoIds.includes(photoId)
        ? f.photoIds.filter((id) => id !== photoId)
        : [...f.photoIds, photoId],
    }));
  }, []);

  const startVoice = useCallback(
    (field: TextFieldKey) => {
      setActiveField(field);
      voice.start((text) => {
        setForm((f) => ({
          ...f,
          [field]: f[field] ? `${f[field]} ${text}` : text,
        }));
      });
    },
    [voice],
  );

  const stopVoice = useCallback(() => {
    voice.stop();
    setActiveField(null);
  }, [voice]);

  const onSubmit = useCallback(async () => {
    if (!project) return;
    setSaving(true);
    try {
      const input: EntryInput = {
        date: form.date,
        author: "owner",
        personnel: form.personnel,
        workPerformed: form.workPerformed,
        deliveries: form.deliveries,
        problems: form.problems,
        note: form.note,
        areaIds: form.areaIds,
        photoIds: form.photoIds,
        ...(form.weather ? { weather: form.weather } : {}),
      };
      if (correcting) {
        await saveCorrection(correcting, input);
      } else {
        await saveEntry(input);
      }
      setForm(emptyState());
      setWeatherState("idle");
      onSaved?.();
    } finally {
      setSaving(false);
    }
  }, [project, form, correcting, saveCorrection, saveEntry, onSaved]);

  const setManualWeather = useCallback(() => {
    setForm((f) => ({
      ...f,
      weather: {
        temperatureMin: 0,
        temperatureMax: 0,
        temperatureAvg: 0,
        precipitation: 0,
        windSpeed: 0,
        source: "manual",
      },
    }));
    setWeatherState("ok");
  }, []);

  const textFields: { key: TextFieldKey; label: string; area?: boolean }[] = [
    { key: "personnel", label: "Personnel on site" },
    { key: "workPerformed", label: "Work performed", area: true },
    { key: "deliveries", label: "Deliveries" },
    { key: "problems", label: "Problems", area: true },
    { key: "note", label: "Note", area: true },
  ];

  return (
    <div className="entry-form">
      <h2>{correcting ? `Correcting entry #${correcting.entryId.slice(0, 6)}` : "New diary entry"}</h2>

      {!voice.available && (
        <p className="muted">
          Voice input is not available in this browser — typed input is always
          available.
        </p>
      )}

      <div className="field">
        <label htmlFor="date">Date</label>
        <input
          id="date"
          type="date"
          value={form.date}
          onChange={(e) => onDateChange(e.target.value)}
        />
      </div>

      {textFields.map(({ key, label, area }) => {
        const isActive = activeField === key;
        return (
          <div
            key={key}
            className={`field${isActive ? " field--active" : ""}`}
          >
            <label htmlFor={key}>{label}</label>
            {area ? (
              <textarea
                id={key}
                value={form[key]}
                onChange={(e) => setTextField(key, e.target.value)}
              />
            ) : (
              <input
                id={key}
                type="text"
                value={form[key]}
                onChange={(e) => setTextField(key, e.target.value)}
              />
            )}
            {voice.available && (
              <div className="row">
                {isActive && voice.listening ? (
                  <>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={stopVoice}
                    >
                      ⏹ Stop
                    </button>
                    <span className="transcript">{voice.interim || "…"}</span>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => startVoice(key)}
                  >
                    🎤 Dictate
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      <div className="field">
        <label>Plan areas</label>
        {areas.length === 0 ? (
          <span className="muted">No plan areas defined.</span>
        ) : (
          <div className="row">
            {areas.map((a) => (
              <label key={a.areaId} className="row">
                <input
                  type="checkbox"
                  checked={form.areaIds.includes(a.areaId)}
                  onChange={() => toggleArea(a.areaId)}
                />
                {a.label}
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="field">
        <label>Photos</label>
        {photos.length === 0 ? (
          <span className="muted">No photos imported yet.</span>
        ) : (
          <div className="row">
            {photos.map((p) => (
              <label key={p.photoId} className="row">
                <input
                  type="checkbox"
                  checked={form.photoIds.includes(p.photoId)}
                  onChange={() => togglePhoto(p.photoId)}
                />
                {p.fileName}
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="field">
        <label>Weather</label>
        {weatherState === "loading" && (
          <span className="muted">Fetching weather…</span>
        )}
        {form.weather && (
          <span className="weather-line">{formatWeather(form.weather)}</span>
        )}
        {weatherState === "unavailable" && !form.weather && (
          <div className="row">
            <span className="muted">Weather unavailable.</span>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={setManualWeather}
            >
              Enter manually
            </button>
          </div>
        )}
      </div>

      <div className="row">
        <button
          type="button"
          className="btn"
          onClick={() => void onSubmit()}
          disabled={saving || !project}
        >
          {saving ? "Saving…" : correcting ? "Save correction" : "Save entry"}
        </button>
        {onCancel && (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => onCancel?.()}
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

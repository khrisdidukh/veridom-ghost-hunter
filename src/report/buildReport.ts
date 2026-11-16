/**
 * Evidence report model (REQ-P10, design §11).
 *
 * `buildReport` is pure: the same input and `now` give a deep-equal model. It
 * reads the project, the findings and a verification result that the caller has
 * just computed, so the report never shows a cached chain status (AC4). The
 * React view only renders the model.
 *
 * Norm references are copied field by field (document, edition, issuer,
 * review date, url). Nothing else of a check's reference reaches the report, so
 * the report cannot quote a norm value (REQ-P10.1 AC5).
 */
import type {
  ChainVerification,
  Finding,
  Project,
  SourceRef,
} from "@/domain/types";
import { chainMarks } from "@/diary/chainMarks";
import type { ChainMark } from "@/diary/chainMarks";
import { shortHash } from "@/diary/shortHash";
import { chainStatusLabel } from "@/ui/components/verificationView";
import { formatWeather } from "@/ui/diary/formatWeather";
import { adviceBlocks } from "@/ui/ghosts/adviceView";
import type { AdviceBlock } from "@/ui/ghosts/adviceView";
import {
  describeSource,
  findArea,
  severityLabel,
} from "@/ui/ghosts/findingView";
import { formatCaptureDate } from "@/ui/photos/photoMeta";
import { DEMO_CREDITS, DEMO_CREDITS_NOTE } from "@/demo/credits";

export interface ReportSource {
  /** The id the source points to (for a plan source: `sheetId/areaId`). */
  id: string;
  label: string;
}

export interface ReportFinding {
  findingId: string;
  severityLabel: string;
  title: string;
  description: string;
  sources: ReportSource[];
  advice: AdviceBlock[];
}

export interface ReportPhoto {
  photoId: string;
  fileName: string;
  captured: string;
}

export interface ReportRow {
  entryId: string;
  date: string;
  author: string;
  personnel: string;
  work: string;
  deliveries: string;
  problems: string;
  areas: string[];
  photos: ReportPhoto[];
  weather: string;
  mark: ChainMark;
  shortHash: string;
  correctionOf?: string;
}

export interface ReportCheck {
  checkId: string;
  description: string;
  area: string;
  coveringWork: string;
  /** Names the document only; `null` for an owner-defined check. */
  reference: {
    document: string;
    edition: string;
    issuer: string;
    reviewedAt: string;
    url?: string;
  } | null;
}

export interface ReportModel {
  title: string;
  generatedAt: string;
  projectName: string;
  location: string;
  isDemo: boolean;
  period: { from: string | null; to: string | null };
  counts: {
    entries: number;
    corrections: number;
    photos: number;
    findings: number;
  };
  chain: {
    ok: boolean;
    label: string;
    tamperedEntries: string[];
    /** Ids of the entries whose link to the previous entry is broken. */
    brokenLinks: string[];
    lastEntryId: string | null;
    /** Full hash of the last entry, not shortened. */
    lastHash: string | null;
  };
  findings: ReportFinding[];
  /** The checklist, with norm references by name only. */
  checks: ReportCheck[];
  diary: ReportRow[];
  /** Photo credits; only for the demo project. */
  credits: { fileName: string; author: string; licence: string }[] | null;
  creditsNote: string | null;
  notes: string[];
}

export interface BuildReportInput {
  project: Project;
  findings: readonly Finding[];
  verification: ChainVerification;
  /** ISO 8601 timestamp of the report; passed in so the function stays pure. */
  now: string;
}

const NOTES: readonly string[] = [
  "This report lists what is recorded in the diary, the plan, the photos and the checklist. It is not an expert opinion and does not decide whether any work is defective.",
  "Norm documents are named by document, edition, issuer and review date only. The report states no values from any norm.",
];

function sourceId(source: SourceRef): string {
  switch (source.kind) {
    case "plan":
      return `${source.sheetId}/${source.areaId}`;
    case "diary":
      return source.entryId;
    case "photo":
      return source.photoId;
    case "check":
      return source.checkId;
  }
}

function areaText(project: Project, areaId: string): string {
  return findArea(project, areaId)?.area.label ?? areaId;
}

export function buildReport(input: BuildReportInput): ReportModel {
  const { project, findings, verification, now } = input;
  const { entries } = project;
  const marks = chainMarks(entries, verification);

  const dates = entries.map((e) => e.date).sort();
  const last = entries.length > 0 ? entries[entries.length - 1]! : null;

  const diary: ReportRow[] = entries.map((e) => {
    const row: ReportRow = {
      entryId: e.entryId,
      date: e.date,
      author: e.author,
      personnel: e.personnel,
      work: e.workPerformed,
      deliveries: e.deliveries,
      problems: e.problems,
      areas: e.areaIds.map((id) => areaText(project, id)),
      photos: e.photoIds.map((photoId): ReportPhoto => {
        const photo = project.photos.find((p) => p.photoId === photoId);
        return photo
          ? {
              photoId,
              fileName: photo.fileName,
              captured: formatCaptureDate(photo),
            }
          : { photoId, fileName: photoId, captured: "photo not in project" };
      }),
      weather: e.weather ? formatWeather(e.weather) : "no weather recorded",
      mark: marks.get(e.entryId) ?? "sealed",
      shortHash: shortHash(e.hash),
    };
    if (e.correctionOf !== undefined) row.correctionOf = e.correctionOf;
    return row;
  });

  const reportFindings: ReportFinding[] = findings.map((f) => ({
    findingId: f.findingId,
    severityLabel: severityLabel(f.severity),
    title: f.title,
    description: f.description,
    sources: f.sources.map((s) => ({
      id: sourceId(s),
      label: describeSource(project, s).label,
    })),
    advice: adviceBlocks(f),
  }));

  const checks: ReportCheck[] = project.checks.map((c) => {
    const ref = c.reference;
    return {
      checkId: c.checkId,
      description: c.description,
      area: areaText(project, c.planAreaId),
      coveringWork: c.coveringWork,
      reference: ref
        ? {
            document: ref.document,
            edition: ref.edition,
            issuer: ref.issuer,
            reviewedAt: ref.reviewedAt,
            ...(ref.url !== undefined ? { url: ref.url } : {}),
          }
        : null,
    };
  });

  const { location } = project.meta;
  return {
    title: "Evidence report",
    generatedAt: now,
    projectName: project.meta.name,
    location: `${location.label} (${location.lat}, ${location.lng})`,
    isDemo: project.meta.isDemo,
    period: {
      from: dates.length > 0 ? dates[0]! : null,
      to: dates.length > 0 ? dates[dates.length - 1]! : null,
    },
    counts: {
      entries: entries.length,
      corrections: entries.filter((e) => e.correctionOf !== undefined).length,
      photos: project.photos.length,
      findings: findings.length,
    },
    chain: {
      ok: verification.ok,
      label: chainStatusLabel(verification),
      tamperedEntries: [...verification.tamperedEntries],
      brokenLinks: verification.brokenLinks.map((l) => l.entryId),
      lastEntryId: last ? last.entryId : null,
      lastHash: last ? last.hash : null,
    },
    findings: reportFindings,
    checks,
    diary,
    credits: project.meta.isDemo
      ? DEMO_CREDITS.map((c) => ({
          fileName: c.fileName,
          author: c.author,
          licence: c.licence,
        }))
      : null,
    creditsNote: project.meta.isDemo ? DEMO_CREDITS_NOTE : null,
    notes: [...NOTES],
  };
}

/**
 * One key per photo reference in the diary table, `entryId:photoId`. The view
 * waits until every key has loaded (or failed) before it opens the print
 * dialog (REQ-P10.3 AC2).
 */
export function reportPhotoKeys(model: ReportModel): string[] {
  const keys = new Set<string>();
  for (const row of model.diary) {
    for (const p of row.photos) keys.add(`${row.entryId}:${p.photoId}`);
  }
  return [...keys];
}

import type {
  Area,
  Check,
  DiaryEntry,
  PhotoMeta,
  PlanSheet,
  Project,
  NormReference,
} from "@/domain/types";

/**
 * Reusable builder for engine tests.
 *
 * Generates plan sheets, areas, entries, photos, and checks with
 * internally consistent cross-references (entries only reference
 * areas/photos that exist in the project).
 */

let counter = 0;
function nextId(prefix: string): string {
  counter++;
  return `${prefix}-${counter}`;
}

export function resetIds(): void {
  counter = 0;
}

// ── Norm references ──────────────────────────────────────

export const oenormB2110: NormReference = {
  document: "ÖNORM B 2110",
  edition: "2023",
  issuer: "Austrian Standards International",
  reviewedAt: "2025-01-01",
};

export const din4108_2: NormReference = {
  document: "DIN 4108-2",
  edition: "2022",
  issuer: "DIN",
  reviewedAt: "2025-01-01",
};

// ── Builders ──────────────────────────────────────────────

export function makeArea(overrides?: Partial<Area>): Area {
  return {
    areaId: nextId("area"),
    label: "Test Area",
    polygon: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ],
    fillColour: "#3b82f640",
    ...overrides,
  };
}

export function makePlanSheet(overrides?: Partial<PlanSheet>): PlanSheet {
  return {
    sheetId: nextId("sheet"),
    sheetNumber: "A.01",
    title: "Test Sheet",
    pdfFileName: "test.pdf",
    areas: [makeArea()],
    ...overrides,
  };
}

export function makeEntry(overrides?: Partial<DiaryEntry>): DiaryEntry {
  const id = nextId("entry");
  return {
    entryId: id,
    date: "2025-09-01",
    createdAt: `2025-09-01T08:00:00.000Z`,
    author: "owner",
    personnel: "Max Mustermann",
    workPerformed: "Demolition work",
    deliveries: "",
    problems: "",
    note: "",
    areaIds: [],
    photoIds: [],
    previousHash: "genesis",
    hash: `fake-${id}`,
    ...overrides,
  };
}

export function makePhoto(overrides?: Partial<PhotoMeta>): PhotoMeta {
  return {
    photoId: nextId("photo"),
    fileName: "test.jpg",
    capturedAt: "2025-09-01T10:00:00.000Z",
    capturedAtSource: "exif",
    gps: { lat: 48.305, lng: 16.343 },
    areaIds: [],
    width: 1920,
    height: 1080,
    importedAt: "2025-09-01T12:00:00.000Z",
    ...overrides,
  };
}

export function makeCheck(overrides?: Partial<Check>): Check {
  return {
    checkId: nextId("check"),
    description: "Pressure test",
    planAreaId: "area-1",
    coveringWork: "Screed pour",
    reference: oenormB2110,
    ...overrides,
  };
}

export function makeProject(overrides?: Partial<Project>): Project {
  const area = makeArea();
  const sheet = makePlanSheet({ areas: [area] });
  return {
    meta: {
      projectId: nextId("project"),
      name: "Test Project",
      location: { lat: 48.305, lng: 16.343, label: "Klosterneuburg" },
      isDemo: false,
      createdAt: "2025-01-01T00:00:00.000Z",
    },
    planSheets: [sheet],
    entries: [],
    photos: [],
    checks: [],
    findings: [],
    ...overrides,
  };
}

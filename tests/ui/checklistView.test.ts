import { describe, it, expect } from "vitest";
import {
  allAreas,
  hasNormReference,
  groupChecksByArea,
} from "@/ui/checklist/checklistView";
import type { Check, Project } from "@/domain/types";

function project(checks: Check[]): Project {
  return {
    meta: {
      projectId: "proj",
      name: "Test",
      location: { lat: 48.3, lng: 16.3, label: "Klosterneuburg" },
      isDemo: false,
      createdAt: "2025-09-01T00:00:00.000Z",
    },
    planSheets: [
      {
        sheetId: "s1",
        sheetNumber: "A.01",
        title: "Ground floor",
        pdfFileName: "plan.pdf",
        areas: [
          { areaId: "a1", label: "Living room", polygon: [], fillColour: "#111" },
          { areaId: "a2", label: "Bathroom", polygon: [], fillColour: "#222" },
        ],
      },
    ],
    entries: [],
    photos: [],
    checks,
    findings: [],
  };
}

const bathroomCheck: Check = {
  checkId: "c1",
  description: "Pipework pressure test",
  planAreaId: "a2",
  coveringWork: "Screed pour",
  reference: {
    document: "ÖNORM B 2110",
    edition: "2023",
    issuer: "Austrian Standards International",
    reviewedAt: "2025-01-15",
  },
};

const livingOwnerCheck: Check = {
  checkId: "c2",
  description: "Sealing tape at windows",
  planAreaId: "a1",
  coveringWork: "Window frame cover",
};

describe("allAreas", () => {
  it("flattens areas across sheets in declaration order", () => {
    expect(allAreas(project([])).map((a) => a.areaId)).toEqual(["a1", "a2"]);
  });
});

describe("hasNormReference", () => {
  it("is true for a check with a reference", () => {
    expect(hasNormReference(bathroomCheck)).toBe(true);
  });

  it("is false for an owner-defined check", () => {
    expect(hasNormReference(livingOwnerCheck)).toBe(false);
  });
});

describe("groupChecksByArea", () => {
  it("groups checks under their area, ordered by area declaration", () => {
    const groups = groupChecksByArea(project([bathroomCheck, livingOwnerCheck]));
    expect(groups.map((g) => g.areaLabel)).toEqual(["Living room", "Bathroom"]);
    expect(groups[0]!.checks.map((c) => c.checkId)).toEqual(["c2"]);
    expect(groups[1]!.checks.map((c) => c.checkId)).toEqual(["c1"]);
  });

  it("omits areas with no checks", () => {
    const groups = groupChecksByArea(project([bathroomCheck]));
    expect(groups.map((g) => g.areaLabel)).toEqual(["Bathroom"]);
  });

  it("collects checks with an unknown area into a trailing group", () => {
    const orphan: Check = {
      checkId: "c9",
      description: "Mystery check",
      planAreaId: "ghost-area",
      coveringWork: "Plaster",
    };
    const groups = groupChecksByArea(project([bathroomCheck, orphan]));
    expect(groups.map((g) => g.areaLabel)).toEqual(["Bathroom", "ghost-area"]);
    expect(groups[1]!.checks.map((c) => c.checkId)).toEqual(["c9"]);
  });

  it("returns an empty array when there are no checks", () => {
    expect(groupChecksByArea(project([]))).toEqual([]);
  });
});

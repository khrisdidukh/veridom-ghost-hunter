import { describe, it, expect } from "vitest";
import {
  severityLabel,
  severityClass,
  findArea,
  affectedAreaLabel,
  describeSource,
  describeSources,
} from "@/ui/ghosts/findingView";
import type { Finding, Project } from "@/domain/types";

function project(): Project {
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
      {
        sheetId: "s2",
        sheetNumber: "A.02",
        title: "Electrical",
        pdfFileName: "elec.pdf",
        areas: [
          { areaId: "a3", label: "Living room sockets", polygon: [], fillColour: "#333" },
        ],
      },
    ],
    entries: [
      {
        entryId: "e1",
        date: "2025-09-08",
        createdAt: "2025-09-08T08:00:00.000Z",
        author: "owner",
        personnel: "",
        workPerformed: "socket moved",
        deliveries: "",
        problems: "",
        note: "",
        areaIds: ["a3"],
        photoIds: [],
        previousHash: "genesis",
        hash: "h1",
      },
    ],
    photos: [
      {
        photoId: "p1",
        fileName: "window.jpg",
        capturedAtSource: "exif",
        capturedAt: "2025-09-15T10:00:00.000Z",
        areaIds: ["a2"],
        width: 100,
        height: 100,
        importedAt: "2025-09-18T10:00:00.000Z",
      },
    ],
    checks: [
      {
        checkId: "c1",
        description: "Pipework pressure test",
        planAreaId: "a2",
        coveringWork: "Screed pour",
      },
    ],
    findings: [],
  };
}

describe("severityLabel / severityClass", () => {
  it("labels each severity", () => {
    expect(severityLabel("cover-up-soon")).toBe("Cover-up soon");
    expect(severityLabel("covered")).toBe("Covered");
    expect(severityLabel("info")).toBe("Info");
  });

  it("maps each severity to a CSS modifier", () => {
    expect(severityClass("cover-up-soon")).toBe("severity--cover-up-soon");
    expect(severityClass("covered")).toBe("severity--covered");
    expect(severityClass("info")).toBe("severity--info");
  });
});

describe("findArea", () => {
  it("finds an area and its sheet across sheets", () => {
    const hit = findArea(project(), "a3");
    expect(hit?.sheet.sheetNumber).toBe("A.02");
    expect(hit?.area.label).toBe("Living room sockets");
  });

  it("returns null for an unknown area", () => {
    expect(findArea(project(), "nope")).toBeNull();
  });
});

describe("affectedAreaLabel", () => {
  it("prefers a plan source area", () => {
    const f: Finding = {
      findingId: "x",
      ruleId: "plan-deviation",
      type: "plan-deviation",
      severity: "info",
      title: "t",
      description: "d",
      sources: [
        { kind: "plan", sheetId: "s2", areaId: "a3" },
        { kind: "diary", entryId: "e1" },
      ],
      whatToDoNow: "",
      whyCheaperNow: "",
    };
    expect(affectedAreaLabel(project(), f)).toBe("Living room sockets");
  });

  it("falls back to a check source area", () => {
    const f: Finding = {
      findingId: "x",
      ruleId: "missing-evidence-before-coverup",
      type: "missing-evidence-before-coverup",
      severity: "covered",
      title: "t",
      description: "d",
      sources: [{ kind: "check", checkId: "c1" }],
      whatToDoNow: "",
      whyCheaperNow: "",
    };
    expect(affectedAreaLabel(project(), f)).toBe("Bathroom");
  });

  it("falls back to a diary entry's first area", () => {
    const f: Finding = {
      findingId: "x",
      ruleId: "work-without-evidence",
      type: "work-without-evidence",
      severity: "info",
      title: "t",
      description: "d",
      sources: [{ kind: "diary", entryId: "e1" }],
      whatToDoNow: "",
      whyCheaperNow: "",
    };
    expect(affectedAreaLabel(project(), f)).toBe("Living room sockets");
  });

  it("returns null when no area can be derived", () => {
    const f: Finding = {
      findingId: "x",
      ruleId: "source-contradiction",
      type: "source-contradiction",
      severity: "info",
      title: "t",
      description: "d",
      sources: [{ kind: "photo", photoId: "p1" }],
      whatToDoNow: "",
      whyCheaperNow: "",
    };
    expect(affectedAreaLabel(project(), f)).toBeNull();
  });
});

describe("describeSource", () => {
  const p = project();

  it("describes a plan source with sheet number + area label", () => {
    const d = describeSource(p, { kind: "plan", sheetId: "s2", areaId: "a3" });
    expect(d.label).toBe("Plan A.02 — Living room sockets");
    expect(d.target).toEqual({ screen: "plan", sheetId: "s2", areaId: "a3" });
  });

  it("describes a diary source with its date", () => {
    const d = describeSource(p, { kind: "diary", entryId: "e1" });
    expect(d.label).toBe("Diary 2025-09-08");
    expect(d.target).toEqual({ screen: "diary", entryId: "e1" });
  });

  it("describes a photo source with its file name", () => {
    const d = describeSource(p, { kind: "photo", photoId: "p1" });
    expect(d.label).toBe("Photo window.jpg");
    expect(d.target).toEqual({ screen: "photo", photoId: "p1" });
  });

  it("describes a check source with a no-evidence note (REQ-7.2 AC2)", () => {
    const d = describeSource(p, { kind: "check", checkId: "c1" });
    expect(d.label).toBe("Check: Pipework pressure test");
    expect(d.note).toContain("Bathroom");
    expect(d.note).toContain("No diary entry or photo");
    expect(d.target).toEqual({ screen: "plan", sheetId: "s1", areaId: "a2" });
  });

  it("returns a null target for an unresolved source", () => {
    const d = describeSource(p, { kind: "diary", entryId: "ghost" });
    expect(d.label).toBe("Diary entry (not found)");
    expect(d.target).toBeNull();
  });
});

describe("describeSources", () => {
  it("describes every source in order", () => {
    const f: Finding = {
      findingId: "x",
      ruleId: "missing-evidence-before-coverup",
      type: "missing-evidence-before-coverup",
      severity: "covered",
      title: "t",
      description: "d",
      sources: [
        { kind: "check", checkId: "c1" },
        { kind: "plan", sheetId: "s1", areaId: "a2" },
        { kind: "diary", entryId: "e1" },
      ],
      whatToDoNow: "",
      whyCheaperNow: "",
    };
    const ds = describeSources(project(), f);
    expect(ds.map((d) => d.source.kind)).toEqual(["check", "plan", "diary"]);
  });
});

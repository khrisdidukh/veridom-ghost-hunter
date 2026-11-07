import { describe, it, expect, beforeEach } from "vitest";
// Install a fake IndexedDB into the global scope before the adapter loads.
import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { IndexedDbStorage } from "@/adapters/storage";
import type { Project } from "@/domain/types";

function makeProject(overrides?: Partial<Project>): Project {
  return {
    meta: {
      projectId: "p-1",
      name: "Test project",
      location: { lat: 48.305, lng: 16.343, label: "Klosterneuburg" },
      isDemo: false,
      createdAt: "2025-09-01T08:00:00.000Z",
    },
    planSheets: [
      {
        sheetId: "s-1",
        sheetNumber: "A.01",
        title: "Ground floor plan",
        pdfFileName: "plan.pdf",
        areas: [
          {
            areaId: "a-1",
            label: "Bathroom",
            polygon: [
              { x: 0, y: 0 },
              { x: 10, y: 0 },
              { x: 10, y: 10 },
            ],
            fillColour: "#3b82f640",
          },
        ],
      },
    ],
    entries: [
      {
        entryId: "e-1",
        date: "2025-09-01",
        createdAt: "2025-09-01T08:00:00.000Z",
        author: "owner",
        personnel: "Max",
        workPerformed: "Demolition",
        deliveries: "",
        problems: "",
        note: "",
        areaIds: ["a-1"],
        photoIds: [],
        previousHash: "genesis",
        hash: "abc123",
      },
    ],
    photos: [],
    checks: [],
    findings: [],
    ...overrides,
  };
}

function makeBlob(text: string): Blob {
  return new Blob([text], { type: "image/jpeg" });
}

async function blobText(blob: Blob): Promise<string> {
  // fake-indexeddb returns a structured-clone of the blob; read it back.
  return new TextDecoder().decode(await blob.arrayBuffer());
}

describe("IndexedDbStorage", () => {
  let storage: IndexedDbStorage;

  beforeEach(async () => {
    // Fresh database per test.
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase("veridom-ghost-hunter");
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
    storage = new IndexedDbStorage();
  });

  it("returns null when no project is stored", async () => {
    expect(await storage.loadProject()).toBeNull();
  });

  it("round-trips a saved project", async () => {
    const project = makeProject();
    await storage.saveProject(project);
    const loaded = await storage.loadProject();
    expect(loaded).toEqual(project);
  });

  it("overwrites the project on a second save", async () => {
    await storage.saveProject(makeProject());
    const updated = makeProject({
      meta: {
        projectId: "p-1",
        name: "Renamed",
        location: { lat: 48.305, lng: 16.343, label: "Klosterneuburg" },
        isDemo: false,
        createdAt: "2025-09-01T08:00:00.000Z",
      },
    });
    await storage.saveProject(updated);
    const loaded = await storage.loadProject();
    expect(loaded?.meta.name).toBe("Renamed");
  });

  it("stores and retrieves a photo blob", async () => {
    await storage.putPhotoBlob("ph-1", makeBlob("hello"));
    const blob = await storage.getPhotoBlob("ph-1");
    expect(blob).not.toBeNull();
    expect(await blobText(blob!)).toBe("hello");
  });

  it("returns null for a missing photo blob", async () => {
    expect(await storage.getPhotoBlob("missing")).toBeNull();
  });

  it("lists all stored photo ids", async () => {
    await storage.putPhotoBlob("ph-1", makeBlob("a"));
    await storage.putPhotoBlob("ph-2", makeBlob("b"));
    const ids = await storage.getAllPhotoIds();
    expect([...ids].sort()).toEqual(["ph-1", "ph-2"]);
  });

  it("deletes a photo blob", async () => {
    await storage.putPhotoBlob("ph-1", makeBlob("a"));
    await storage.deletePhotoBlob("ph-1");
    expect(await storage.getPhotoBlob("ph-1")).toBeNull();
    expect(await storage.getAllPhotoIds()).toEqual([]);
  });

  it("delete of a missing photo is a no-op", async () => {
    await expect(storage.deletePhotoBlob("missing")).resolves.toBeUndefined();
  });
});

/**
 * IndexedDB-backed storage adapter (design §6.1).
 *
 * Single database `veridom-ghost-hunter` with two object stores:
 * - `project` — the full `Project` JSON, one record keyed by `meta.projectId`.
 * - `photos`  — photo blobs keyed by `photoId`.
 *
 * The project store holds a single logical project; `loadProject` returns the
 * first (and only) record. `saveProject` uses `put` so a re-save overwrites.
 */
import type { Storage } from "./interfaces";
import type { Project } from "@/domain/types";

const DB_NAME = "veridom-ghost-hunter";
const DB_VERSION = 1;
const PROJECT_STORE = "project";
const PHOTO_STORE = "photos";

/** Wrap an IDBRequest in a promise. */
function promisifyRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Wrap a transaction completion in a promise. */
function promisifyTx(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export class IndexedDbStorage implements Storage {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PROJECT_STORE)) {
          db.createObjectStore(PROJECT_STORE, { keyPath: "meta.projectId" });
        }
        if (!db.objectStoreNames.contains(PHOTO_STORE)) {
          db.createObjectStore(PHOTO_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        // If another connection (e.g. a test's deleteDatabase, or a schema
        // upgrade in a new tab) needs exclusive access, close this connection
        // so it does not block. Drop the cached promise so the next call
        // re-opens a fresh connection.
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  /** Close the cached connection, if any. Releases the IndexedDB handle. */
  close(): void {
    if (this.dbPromise) {
      const pending = this.dbPromise;
      this.dbPromise = null;
      void pending.then((db) => db.close()).catch(() => undefined);
    }
  }

  async loadProject(): Promise<Project | null> {
    const db = await this.openDb();
    const tx = db.transaction(PROJECT_STORE, "readonly");
    const store = tx.objectStore(PROJECT_STORE);
    const all = await promisifyRequest(store.getAll());
    await promisifyTx(tx);
    return all.length > 0 ? (all[0] as Project) : null;
  }

  async saveProject(project: Project): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction(PROJECT_STORE, "readwrite");
    const store = tx.objectStore(PROJECT_STORE);
    // Keep a single logical project: clear then put, so a renamed/overwritten
    // project never leaves a stale record behind.
    store.clear();
    store.put(project);
    await promisifyTx(tx);
  }

  async getPhotoBlob(photoId: string): Promise<Blob | null> {
    const db = await this.openDb();
    const tx = db.transaction(PHOTO_STORE, "readonly");
    const store = tx.objectStore(PHOTO_STORE);
    const result = await promisifyRequest(store.get(photoId));
    await promisifyTx(tx);
    return (result as Blob | undefined) ?? null;
  }

  async putPhotoBlob(photoId: string, blob: Blob): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction(PHOTO_STORE, "readwrite");
    tx.objectStore(PHOTO_STORE).put(blob, photoId);
    await promisifyTx(tx);
  }

  async getAllPhotoIds(): Promise<string[]> {
    const db = await this.openDb();
    const tx = db.transaction(PHOTO_STORE, "readonly");
    const store = tx.objectStore(PHOTO_STORE);
    const keys = await promisifyRequest(store.getAllKeys());
    await promisifyTx(tx);
    return keys.map((k) => String(k));
  }

  async deletePhotoBlob(photoId: string): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction(PHOTO_STORE, "readwrite");
    tx.objectStore(PHOTO_STORE).delete(photoId);
    await promisifyTx(tx);
  }
}

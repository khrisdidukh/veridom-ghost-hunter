/**
 * PhotoImport (T7.1).
 *
 * File picker → EXIF extraction (via the ExifAdapter) → image dimensions →
 * `buildPhotoMeta` → store blob + meta via ProjectContext. All processing is
 * local; no network upload (REQ-3.1 AC3). EXIF or dimension failures never
 * block import — the photo is still saved with a fallback date (REQ-3.2 AC4).
 */
import { useCallback, useRef, useState } from "react";
import { useAdapters } from "../AdapterContext";
import { useProject } from "../ProjectContext";
import { buildPhotoMeta } from "./photoMeta";

/** Read an image blob's pixel dimensions; returns 0×0 if it cannot load. */
function readDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 0, height: 0 });
    };
    img.src = url;
  });
}

export function PhotoImport() {
  const { exif } = useAdapters();
  const { importPhoto } = useProject();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const onFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      setBusy(true);
      const files = Array.from(fileList);
      let imported = 0;
      for (const file of files) {
        try {
          const exifResult = await exif.extract(file);
          const dims = await readDimensions(file);
          const meta = buildPhotoMeta({
            photoId: crypto.randomUUID(),
            fileName: file.name,
            exif: exifResult,
            width: dims.width,
            height: dims.height,
            importedAt: new Date().toISOString(),
          });
          await importPhoto(meta, file);
          imported += 1;
        } catch (err) {
          setStatus(`Could not import ${file.name}: ${String(err)}`);
        }
      }
      if (imported > 0) {
        setStatus(`Imported ${imported} photo${imported === 1 ? "" : "s"}.`);
      }
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    },
    [exif, importPhoto],
  );

  return (
    <div className="photo-import">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        disabled={busy}
        onChange={(e) => void onFiles(e.target.files)}
      />
      {busy && <span className="muted">Importing…</span>}
      {status && <span className="muted">{status}</span>}
      <p className="muted">
        Photos are processed and stored locally on this device. They are never
        uploaded anywhere.
      </p>
    </div>
  );
}

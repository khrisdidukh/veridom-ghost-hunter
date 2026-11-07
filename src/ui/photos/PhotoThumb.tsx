/**
 * PhotoThumb (T7.2, T7.4).
 *
 * Loads a photo blob from storage and renders it as an object URL. Used by the
 * photo gallery, the plan area side-panel, and the diary entry view. Object
 * URLs are revoked on unmount / change to avoid leaks.
 */
import { useEffect, useState } from "react";
import { useProject } from "../ProjectContext";

export interface PhotoThumbProps {
  photoId: string;
  alt: string;
  className?: string;
}

export function PhotoThumb({ photoId, alt, className }: PhotoThumbProps) {
  const { getPhotoBlob } = useProject();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const blob = await getPhotoBlob(photoId);
        if (cancelled || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch (err) {
        // A missing blob renders as the placeholder; never throws. Log so the
        // failure is visible in the console (design §7.3 — no silent failures).
        console.warn(`PhotoThumb: could not load blob ${photoId}`, err);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId, getPhotoBlob]);

  if (!url) {
    return <span className={`photo-thumb photo-thumb--empty ${className ?? ""}`}>no image</span>;
  }
  return <img className={`photo-thumb ${className ?? ""}`} src={url} alt={alt} />;
}

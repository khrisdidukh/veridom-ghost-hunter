/**
 * PhotoGallery (T7.2, T7.3).
 *
 * Shows each imported photo with its thumbnail, capture date (Europe/Vienna),
 * GPS in decimal degrees, and assigned plan areas. Each photo has an area
 * multi-select so the owner can assign it to one or more plan areas; the
 * assignment is persisted via ProjectContext.
 */
import type { Area, PhotoMeta } from "@/domain/types";
import { useProject } from "../ProjectContext";
import { PhotoThumb } from "./PhotoThumb";
import { formatCaptureDate, formatGps } from "./photoMeta";

export function PhotoGallery() {
  const { project, assignPhotoAreas } = useProject();
  if (!project) return null;

  const areas: Area[] = project.planSheets.flatMap((s) => s.areas);
  const photos = project.photos;

  if (photos.length === 0) {
    return <p className="muted">No photos imported yet.</p>;
  }

  return (
    <div className="photo-gallery">
      {photos.map((photo) => (
        <PhotoCard
          key={photo.photoId}
          photo={photo}
          areas={areas}
          onAssign={(areaIds) =>
            void assignPhotoAreas(photo.photoId, areaIds)
          }
        />
      ))}
    </div>
  );
}

function PhotoCard({
  photo,
  areas,
  onAssign,
}: {
  photo: PhotoMeta;
  areas: Area[];
  onAssign(areaIds: string[]): void;
}) {
  const labelFor = (areaId: string) =>
    areas.find((a) => a.areaId === areaId)?.label ?? areaId;

  const toggle = (areaId: string) => {
    const next = photo.areaIds.includes(areaId)
      ? photo.areaIds.filter((id) => id !== areaId)
      : [...photo.areaIds, areaId];
    onAssign(next);
  };

  return (
    <div className="photo-card">
      <PhotoThumb photoId={photo.photoId} alt={photo.fileName} />
      <div className="photo-card__meta">
        <div className="photo-card__name">{photo.fileName}</div>
        <div className="muted">{formatCaptureDate(photo)}</div>
        <div className="muted">{formatGps(photo.gps)}</div>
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
                    checked={photo.areaIds.includes(a.areaId)}
                    onChange={() => toggle(a.areaId)}
                  />
                  {a.label}
                </label>
              ))}
            </div>
          )}
          {photo.areaIds.length > 0 && (
            <span className="muted">
              Assigned: {photo.areaIds.map(labelFor).join(", ")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

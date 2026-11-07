/**
 * EvidenceScreen (T7.1–T7.3).
 *
 * Phase 7 hosts the photo import flow and the photo gallery here: import
 * photos, view their EXIF (capture date, GPS), and assign plan areas. The
 * per-area cross-reference grid is added in Phase 12 (T12.2).
 */
import { useProject } from "../ProjectContext";
import { PhotoImport } from "../photos/PhotoImport";
import { PhotoGallery } from "../photos/PhotoGallery";

export function EvidenceScreen() {
  const { project } = useProject();
  if (!project) {
    return <p className="muted">No project loaded.</p>;
  }
  return (
    <div>
      <h1>Evidence</h1>
      <section className="evidence-section">
        <h2>Import photos</h2>
        <PhotoImport />
      </section>
      <section className="evidence-section">
        <h2>Photo gallery</h2>
        <PhotoGallery />
      </section>
    </div>
  );
}

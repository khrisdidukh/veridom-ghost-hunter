/** Small badge components for the diary list (design §5.1). */
import type { AuthorRole } from "@/domain/types";

export function AuthorBadge({ author }: { author: AuthorRole }) {
  return (
    <span className={`badge badge--${author}`}>
      {author === "owner" ? "Owner" : "Contractor"}
    </span>
  );
}

export function SupersededBadge() {
  return <span className="badge badge--superseded">superseded</span>;
}

export function CorrectionBadge({ originalId }: { originalId: string }) {
  return (
    <span className="badge badge--correction">corrects #{originalId.slice(0, 6)}</span>
  );
}

export function TamperedBadge() {
  return <span className="badge badge--tampered">tampered</span>;
}

export function BrokenBadge() {
  return <span className="badge badge--broken">broken link</span>;
}

/**
 * Six hand-written 24×24 stroke icons for the navigation (REQ-P1.1, §3).
 * Decorative: `aria-hidden`, drawn in `currentColor`.
 */
import type { ReactNode } from "react";

export type IconName =
  | "book"
  | "plan"
  | "ghost"
  | "camera"
  | "check"
  | "sliders";

const PATHS: Record<IconName, ReactNode> = {
  book: (
    <>
      <path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
      <path d="M5 17a3 3 0 0 1 3-3h10" />
    </>
  ),
  plan: (
    <>
      <rect x="4" y="4" width="16" height="16" />
      <path d="M10 4v8H4M10 16v4M14 12h6" />
    </>
  ),
  ghost: (
    <>
      <path d="M6 20V11a6 6 0 0 1 12 0v9l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6z" />
      <circle cx="9.5" cy="11" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="11" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  check: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  sliders: (
    <>
      <path d="M5 7h14M5 17h14" />
      <circle cx="9" cy="7" r="2" />
      <circle cx="15" cy="17" r="2" />
    </>
  ),
};

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

/**
 * useElementWidth (design §4).
 *
 * Returns the content-box width of the referenced element, updated through a
 * `ResizeObserver` and coalesced with `requestAnimationFrame` so that a burst
 * of resize events causes one state update. Returns 0 until the first
 * measurement; callers keep their last non-zero fit when it reports 0
 * (a hidden tab, design §18).
 */
import { useEffect, useState, type RefObject } from "react";

function contentWidth(el: HTMLElement): number {
  const style = getComputedStyle(el);
  const pad =
    (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  return Math.max(0, el.clientWidth - pad);
}

export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    let frame = 0;
    let latest = contentWidth(el);
    const flush = () => {
      frame = 0;
      setWidth(latest);
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(flush);
    };

    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      latest = entry.contentRect.width;
      schedule();
    });
    observer.observe(el);
    setWidth(latest); // first measurement without waiting for the observer

    return () => {
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [ref]);

  return width;
}

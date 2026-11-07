/**
 * PdfPage (T6.1).
 *
 * Renders a single page of a PDF to a canvas using `pdfjs-dist` at a given
 * zoom scale. Reports the rendered page's intrinsic (scale-1) dimensions via
 * `onViewport` so the SVG area overlay can be sized to match.
 *
 * pdfjs is imported lazily so the heavy library (and its worker) only loads on
 * the plan screen, not in the test/node environment.
 */
import { useEffect, useRef, useState } from "react";

export interface PdfPageProps {
  /** URL of the PDF file (e.g. `/demo/plan-ground-floor.pdf`). */
  url: string;
  /** 1-based page number to render. */
  pageNumber?: number;
  /** Zoom scale (1 = native size). */
  scale: number;
  /** Called with the page's intrinsic width/height at scale 1. */
  onViewport?(size: { width: number; height: number }): void;
  /** Called when rendering fails, with a human-readable reason. */
  onError?(reason: string): void;
}

export function PdfPage({
  url,
  pageNumber = 1,
  scale,
  onViewport,
  onError,
}: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        // Wire the worker from the bundled module so Vite serves it.
        const worker = await import(
          "pdfjs-dist/build/pdf.worker.min.mjs?url"
        );
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

        const loadingTask = pdfjs.getDocument(url);
        const doc = await loadingTask.promise;
        if (cancelled) {
          void doc.destroy();
          return;
        }
        const page = await doc.getPage(pageNumber);
        if (cancelled) {
          void doc.destroy();
          return;
        }

        const base = page.getViewport({ scale: 1 });
        onViewport?.({ width: base.width, height: base.height });

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) {
          void doc.destroy();
          return;
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          void doc.destroy();
          throw new Error("2D canvas context unavailable");
        }
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        const task = page.render({ canvasContext: ctx, viewport });
        await task.promise;
        setFailed(null);
        cleanup = () => {
          task.cancel();
          void doc.destroy();
        };
      } catch (err) {
        if (cancelled) return;
        const reason = String(err instanceof Error ? err.message : err);
        setFailed(reason);
        onError?.(reason);
      }
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [url, pageNumber, scale, onViewport, onError]);

  if (failed) {
    return (
      <div className="plan-error-card">
        Could not render this sheet: {failed}
      </div>
    );
  }
  return <canvas ref={canvasRef} className="plan-canvas" />;
}

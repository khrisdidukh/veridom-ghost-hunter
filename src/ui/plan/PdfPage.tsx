/**
 * PdfPage (T6.1, TP1.7).
 *
 * Renders one page of a PDF into a canvas with `pdfjs-dist`. The canvas pixel
 * density comes from `renderScale`; its CSS width is 100% of the parent, so
 * the displayed size is set by the plan stage, not here. The page's intrinsic
 * (scale 1) size is reported through `onViewport` as soon as the page is
 * loaded, before the first render, so the overlay never waits for the canvas.
 *
 * The document loads when `url` changes. The page re-renders only when
 * `renderScale` changes.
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
  /** Canvas pixels per PDF point (see `renderScale` in fit.ts). */
  renderScale: number;
  /** Called with the page's intrinsic width/height at scale 1. */
  onViewport?(size: { width: number; height: number }): void;
  /** Called when loading or rendering fails, with a human-readable reason. */
  onError?(reason: string): void;
}

/** The part of a pdfjs page this component uses. */
interface LoadedPage {
  getViewport(params: { scale: number }): { width: number; height: number };
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
  }): { promise: Promise<unknown>; cancel(): void };
}

function reasonOf(err: unknown): string {
  return String(err instanceof Error ? err.message : err);
}

export function PdfPage({
  url,
  pageNumber = 1,
  renderScale,
  onViewport,
  onError,
}: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [page, setPage] = useState<LoadedPage | null>(null);

  // Callbacks go through refs so a new function identity never re-renders.
  const onViewportRef = useRef(onViewport);
  const onErrorRef = useRef(onError);
  onViewportRef.current = onViewport;
  onErrorRef.current = onError;

  // Load the document and page when the URL changes.
  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    setPage(null);

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        // Wire the worker from the bundled module so Vite serves it.
        const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

        const doc = await pdfjs.getDocument(url).promise;
        destroy = () => void doc.destroy();
        if (cancelled) {
          destroy();
          return;
        }
        const loaded = await doc.getPage(pageNumber);
        if (cancelled) return;

        const base = loaded.getViewport({ scale: 1 });
        onViewportRef.current?.({ width: base.width, height: base.height });
        setPage(loaded as unknown as LoadedPage);
      } catch (err) {
        if (!cancelled) onErrorRef.current?.(reasonOf(err));
      }
    })();

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [url, pageNumber]);

  // Draw the page whenever the loaded page or the render scale changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!page || !canvas) return;
    let cancelled = false;
    let task: { promise: Promise<unknown>; cancel(): void } | undefined;

    (async () => {
      try {
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("2D canvas context unavailable");
        const viewport = page.getViewport({ scale: renderScale });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        task = page.render({ canvasContext: ctx, viewport });
        await task.promise;
      } catch (err) {
        if (!cancelled) onErrorRef.current?.(reasonOf(err));
      }
    })();

    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [page, renderScale]);

  return <canvas ref={canvasRef} className="plan-canvas" />;
}

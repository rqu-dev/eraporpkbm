"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

function Paper({ pdf, number, width, height }: { pdf: PDFDocumentProxy; number: number; width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = canvas.current!;
    let active = true;
    let task: RenderTask | undefined;
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting || !active) return;
      observer.disconnect();
      try {
        const page = await pdf.getPage(number);
        if (!active) return;
        const viewport = page.getViewport({ scale: 4 / 3 * Math.min(window.devicePixelRatio || 1, 2) });
        element.width = Math.ceil(viewport.width);
        element.height = Math.ceil(viewport.height);
        task = page.render({ canvas: element, viewport });
        await task.promise;
      } catch {
        if (active) setFailed(true);
      }
    }, { rootMargin: "500px" });
    observer.observe(element);
    return () => { active = false; observer.disconnect(); task?.cancel(); };
  }, [pdf, number]);
  return <figure className="pdf-paper" style={{ width: `${width}pt` }}>
    <figcaption>Halaman {number} dari {pdf.numPages}</figcaption>
    {failed && <p role="alert">Halaman tidak dapat ditampilkan. Gunakan Unduh PDF.</p>}
    <canvas ref={canvas} aria-label={`Pratinjau halaman ${number}`} style={{ width: "100%", height: `${height}pt` }} />
  </figure>;
}

export function PdfPaperPreview({ query }: { query: string }) {
  const [document, setDocument] = useState<{ pdf: PDFDocumentProxy; width: number; height: number } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let loading: ReturnType<typeof import("pdfjs-dist").getDocument> | undefined;
    async function load() {
      setDocument(null);
      setError("");
      const url = `/api/pdf?${query}&display=preview`;
      let response = await fetch(url, { signal: controller.signal });
      for (let retry = 1; response.status === 429 && retry <= 3; retry++) {
        await new Promise(resolve => setTimeout(resolve, 800 * retry));
        response = await fetch(url, { signal: controller.signal });
      }
      if (!response.ok) throw new Error((await response.json()).error || "PDF tidak tersedia.");
      const [data, renderer] = await Promise.all([response.arrayBuffer(), import("pdfjs-dist")]);
      if (controller.signal.aborted) return;
      renderer.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      loading = renderer.getDocument({ data });
      const pdf = await loading.promise;
      const first = await pdf.getPage(1);
      const { width, height } = first.getViewport({ scale: 1 });
      if (!controller.signal.aborted) setDocument({ pdf, width, height });
    }
    void load().catch(err => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Gagal memuat PDF.");
    });
    return () => { controller.abort(); void loading?.destroy(); };
  }, [query, attempt]);

  return <div className="paper-preview pdf-preview no-print">
    {error ? <div className="pdf-preview-state pdf-preview-state-error" role="alert"><p>{error}</p><button type="button" className="button secondary tiny" onClick={() => setAttempt(n => n + 1)}>Coba lagi</button></div>
      : !document ? <div className="pdf-preview-state" role="status" aria-live="polite"><span className="pdf-preview-spinner" aria-hidden="true" /><p>Menyiapkan lembar cetak...</p></div>
      : Array.from({ length: document.pdf.numPages }, (_, i) => <Paper key={i} {...document} number={i + 1} />)}
  </div>;
}

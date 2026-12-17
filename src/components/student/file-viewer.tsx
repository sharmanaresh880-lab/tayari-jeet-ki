import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * View-only readers for study files. Students read slides, documents and PDFs inside the portal;
 * there is no download or "open in new tab" button for them.
 *
 * Note: nothing shown in a browser can be made fully copy-proof (a determined person can take
 * screenshots), but these readers remove every download and print control the portal and the
 * viewers offer.
 */

const block = (e: React.SyntheticEvent) => e.preventDefault();

/** Lets the reader fill the screen; our own button, because the viewer's own is covered. */
function useFullscreen() {
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void box.current?.requestFullscreen?.().catch(() => {});
  };
  return { box, full, toggle };
}

/**
 * PowerPoint, Word and Excel shown with Microsoft's free Office viewer.
 * Its toolbar has "Download a Copy" and "Print to PDF" in the bottom-right menu and a PowerPoint
 * link bottom-left; both corners are covered so students cannot reach them.
 */
export function OfficeViewer({ url, title }: { url: string; title: string }) {
  const { box, full, toggle } = useFullscreen();
  const [loaded, setLoaded] = useState(false);
  const src = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
  return <div ref={box} onContextMenu={block} className={`relative overflow-hidden rounded-md border border-border bg-black ${full ? 'h-screen w-screen' : 'h-[72vh] w-full'}`}>
    {!loaded && <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-white/80">Opening the slides… big files can take up to a minute.</p>}
    <iframe title={title} src={src} onLoad={() => setLoaded(true)} className="h-full w-full border-0" allow="fullscreen" referrerPolicy="no-referrer" />
    {/* Covers the viewer's menu (Download a Copy, Print to PDF) and its full-screen button. */}
    <div aria-hidden className="absolute bottom-0 right-0 h-9 w-32 bg-[#444]" />
    {/* Covers the PowerPoint/Word logo, which opens the file outside the portal. */}
    <div aria-hidden className="absolute bottom-0 left-0 h-9 w-14 bg-[#444]" />
    <button type="button" onClick={toggle} aria-label={full ? 'Exit full screen' : 'Full screen'}
      className="absolute bottom-1.5 right-2 flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-white hover:bg-white/15">
      {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}{full ? 'Exit' : 'Full screen'}
    </button>
  </div>;
}

type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy: () => Promise<void> };
type PdfPage = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void>; cancel: () => void } };

/** PDFs drawn page by page onto the page itself (no browser PDF toolbar, so no download or print button). */
export function PdfViewer({ url, title }: { url: string; title: string }) {
  const { box, full, toggle } = useFullscreen();
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false; let loaded: PdfDoc | null = null;
    void (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        loaded = await pdfjs.getDocument({ url, isEvalSupported: false }).promise as unknown as PdfDoc;
        if (cancelled) { void loaded.destroy(); return; }
        setDoc(loaded); setPage(1);
      } catch { if (!cancelled) setError('Could not open this PDF. Check your internet and try again.'); }
    })();
    return () => { cancelled = true; void loaded?.destroy(); };
  }, [url]);

  useEffect(() => {
    if (!doc || !canvas.current || !area.current) return;
    let task: { cancel: () => void } | null = null; let stop = false;
    void (async () => {
      const p = await doc.getPage(page);
      if (stop || !canvas.current || !area.current) return;
      const base = p.getViewport({ scale: 1 });
      const fit = (area.current.clientWidth - 16) / base.width;
      const scale = Math.max(0.3, fit * zoom);
      const ratio = window.devicePixelRatio || 1;
      const vp = p.getViewport({ scale: scale * ratio });
      const c = canvas.current; c.width = vp.width; c.height = vp.height;
      c.style.width = `${vp.width / ratio}px`; c.style.height = `${vp.height / ratio}px`;
      const r = p.render({ canvasContext: c.getContext('2d')!, viewport: vp }); task = r;
      await r.promise.catch(() => {});
    })();
    return () => { stop = true; task?.cancel(); };
  }, [doc, page, zoom, full]);

  const pages = doc?.numPages ?? 0;
  return <div ref={box} onContextMenu={block} className={`flex flex-col overflow-hidden rounded-md border border-border bg-muted ${full ? 'h-screen w-screen' : 'h-[72vh] w-full'}`}>
    <div className="flex flex-wrap items-center gap-1 border-b border-border bg-card px-2 py-1.5">
      <Button size="sm" variant="ghost" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft /></Button>
      <span className="min-w-20 text-center text-sm">{pages ? `Page ${page} / ${pages}` : 'Opening…'}</span>
      <Button size="sm" variant="ghost" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(p => p + 1)}><ChevronRight /></Button>
      <span className="mx-1 h-5 w-px bg-border" />
      <Button size="sm" variant="ghost" aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom(z => Math.round((z - 0.25) * 100) / 100)}><ZoomOut /></Button>
      <span className="w-12 text-center text-xs text-muted-foreground">{Math.round(zoom * 100)}%</span>
      <Button size="sm" variant="ghost" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(z => Math.round((z + 0.25) * 100) / 100)}><ZoomIn /></Button>
      <Button size="sm" variant="ghost" className="ml-auto" onClick={toggle}>{full ? <Minimize2 /> : <Maximize2 />}{full ? 'Exit' : 'Full screen'}</Button>
    </div>
    <div ref={area} className="flex-1 overflow-auto p-2 select-none">
      {error ? <p role="alert" className="p-4 text-destructive">{error}</p>
        : <canvas ref={canvas} aria-label={`${title}, page ${page}`} className="mx-auto block bg-white shadow" />}
    </div>
  </div>;
}

/** Images and videos without the save / download options browsers add. */
export function ImageViewer({ url, title }: { url: string; title: string }) {
  return <img src={url} alt={title} draggable={false} onContextMenu={block} className="mx-auto max-h-[72vh] select-none rounded-md" />;
}

export function VideoViewer({ url }: { url: string }) {
  return <video src={url} controls controlsList="nodownload noremoteplayback" disablePictureInPicture onContextMenu={block} className="max-h-[72vh] w-full rounded-md bg-black" />;
}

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

/**
 * A ZIP from the lab: lists the files inside and opens each one in the matching view-only reader.
 * PDFs, pictures, videos, audio and text open as they are; PowerPoint and Word files show their
 * slide / page text (the Office viewer needs a file with its own web address, which a file inside a ZIP lacks).
 */
export function ZipViewer({ url, title }: { url: string; title: string }) {
  type Item = { name: string; size: number; kind: string };
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const files = useRef<Map<string, Uint8Array>>(new Map());
  const [openName, setOpenName] = useState<string | null>(null);
  const [view, setView] = useState<{ url?: string; pages?: { page: number; text: string }[]; text?: string; error?: string } | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    let stop = false;
    void (async () => {
      try {
        const { readZipBytes } = await import('@/lib/lab-file-text');
        const res = await fetch(url); if (!res.ok) throw new Error('download');
        const map = await readZipBytes(await res.arrayBuffer(), n => !n.endsWith('/') && !n.startsWith('__MACOSX/') && !n.split('/').pop()!.startsWith('.'));
        if (stop) return;
        files.current = map;
        setItems([...map.entries()].map(([name, b]) => ({ name, size: b.byteLength, kind: zipEntryKind(name) })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));
      } catch { if (!stop) setError('Could not open this ZIP. Check your internet and try again.'); }
    })();
    return () => { stop = true; };
  }, [url]);

  useEffect(() => () => { if (view?.url) URL.revokeObjectURL(view.url); }, [view]);

  async function open(item: Item) {
    setOpenName(item.name); setPage(0); setView(null);
    const bytes = files.current.get(item.name)!;
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    try {
      if (item.kind === 'slides' || item.kind === 'word') {
        const { pptxPages, docxPages } = await import('@/lib/lab-file-text');
        const pages = item.kind === 'slides' ? await pptxPages(buf) : await docxPages(buf);
        setView(pages.length ? { pages } : { error: 'This file has no readable text.' });
      } else if (item.kind === 'text') setView({ text: new TextDecoder().decode(bytes).slice(0, 200000) });
      else if (['pdf', 'image', 'video', 'audio'].includes(item.kind)) setView({ url: URL.createObjectURL(new Blob([buf], { type: zipMime(item.name) })) });
      else setView({ error: 'This kind of file can’t be shown in the portal.' });
    } catch { setView({ error: 'Could not open this file. It may be damaged, or an older format (.ppt / .doc).' }); }
  }

  if (error) return <p role="alert" className="text-destructive">{error}</p>;
  if (!items) return <p role="status">Opening the ZIP…</p>;
  const current = items.find(i => i.name === openName);
  if (current) return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" onClick={() => { setOpenName(null); setView(null); }}><ChevronLeft />All files in {title}</Button>
      <span className="break-all text-sm font-medium">{current.name}</span>
    </div>
    {!view && <p role="status">Opening…</p>}
    {view?.error && <p className="text-muted-foreground">{view.error}</p>}
    {view?.url && current.kind === 'pdf' && <PdfViewer url={view.url} title={current.name} />}
    {view?.url && current.kind === 'image' && <ImageViewer url={view.url} title={current.name} />}
    {view?.url && current.kind === 'video' && <VideoViewer url={view.url} />}
    {view?.url && current.kind === 'audio' && <audio src={view.url} controls controlsList="nodownload" onContextMenu={block} className="w-full" />}
    {view?.text !== undefined && <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md border border-border p-3 text-sm">{view.text}</pre>}
    {view?.pages && <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Text of the {current.kind === 'slides' ? 'slides' : 'pages'} (pictures inside a ZIP can't be shown).</p>
      <article className="min-h-48 whitespace-pre-wrap break-words rounded-md border border-border bg-card p-4 text-[15px] leading-relaxed" onContextMenu={block}>{view.pages[page]?.text || '(No text on this one.)'}</article>
      <div className="flex items-center justify-center gap-2">
        <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft />Back</Button>
        <span className="text-sm">{current.kind === 'slides' ? 'Slide' : 'Page'} {page + 1} / {view.pages.length}</span>
        <Button size="sm" variant="outline" disabled={page >= view.pages.length - 1} onClick={() => setPage(p => p + 1)}>Next<ChevronRight /></Button>
      </div>
    </div>}
  </div>;
  return <div className="space-y-2">
    <p className="text-sm text-muted-foreground">{items.length} file{items.length === 1 ? '' : 's'} in this ZIP. Click one to open it.</p>
    {items.length === 0 && <p className="text-muted-foreground">This ZIP is empty.</p>}
    <ul className="divide-y divide-border rounded-lg border border-border">
      {items.map(i => <li key={i.name}><button type="button" onClick={() => void open(i)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-accent">
        <span className="min-w-0 break-all text-sm font-medium">{i.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{zipKindLabel[i.kind] ?? 'File'} · {(i.size / 1024 / 1024).toFixed(1)} MB</span>
      </button></li>)}
    </ul>
  </div>;
}

const zipKindLabel: Record<string, string> = { pdf: 'PDF', slides: 'Slides (text)', word: 'Word (text)', image: 'Image', video: 'Video', audio: 'Audio', text: 'Text', other: 'Can’t be shown' };
export function zipEntryKind(name: string): string {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'pptx') return 'slides';
  if (ext === 'docx') return 'word';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
  if (['mp4', 'webm'].includes(ext)) return 'video';
  if (['mp3', 'wav', 'ogg'].includes(ext)) return 'audio';
  if (['txt', 'csv'].includes(ext)) return 'text';
  return 'other';
}
function zipMime(name: string) {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  return ({ pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg' } as Record<string, string>)[ext] ?? 'application/octet-stream';
}

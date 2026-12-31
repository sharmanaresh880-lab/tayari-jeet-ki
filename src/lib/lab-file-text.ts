/**
 * Reads the text of a staff-uploaded study file in the browser, page by page, so practice questions
 * can be made from it the same way as from the built-in manuals.
 *  - PDF: each page's text (pdf.js)
 *  - PowerPoint (.pptx): each slide's text
 *  - Word (.docx): the document split into pages of about 2,500 characters
 * Older .ppt / .doc files are not readable here; staff can save them as .pptx / .docx or PDF.
 */
export type FileTextPage = { page: number; text: string };

export function readableKind(fileName: string): 'pdf' | 'pptx' | 'docx' | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  return ext === 'pdf' ? 'pdf' : ext === 'pptx' ? 'pptx' : ext === 'docx' ? 'docx' : null;
}

/** Minimal ZIP reader (Office files are ZIP archives) using the browser's built-in decompression. */
export async function readZip(data: ArrayBuffer, wanted: (name: string) => boolean): Promise<Map<string, string>> {
  const dec = new TextDecoder(); const out = new Map<string, string>();
  for (const [name, bytes] of await readZipBytes(data, wanted)) out.set(name, dec.decode(bytes));
  return out;
}

/** The same reader, giving each wanted file's raw bytes (for PDFs and Office files inside a ZIP). */
export async function readZipBytes(data: ArrayBuffer, wanted: (name: string) => boolean): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(data); const view = new DataView(data);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This file is damaged or not a real Office file.');
  const count = view.getUint16(eocd + 10, true); let p = view.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>(); const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true); const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true); const extraLen = view.getUint16(p + 30, true); const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true); const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!wanted(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + size);
    if (method === 0) { out.set(name, raw.slice()); continue; }
    if (method !== 8) continue;
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    out.set(name, new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  return out;
}

const decodeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d))).replace(/&amp;/g, '&');

/** Text of each paragraph in an Office XML part (<a:p>…<a:t> in slides, <w:p>…<w:t> in Word). */
export function xmlParagraphs(xml: string, ns: 'a' | 'w'): string[] {
  const paras = xml.split(new RegExp(`</${ns}:p>`));
  return paras.map(p => [...p.matchAll(new RegExp(`<${ns}:t(?:\\s[^>]*)?>([^<]*)</${ns}:t>`, 'g'))].map(m => decodeXml(m[1]!)).join('').replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Slide lines rarely end with a full stop; longer lines become sentences so questions can use them. */
export function slideText(lines: string[]): string {
  return lines.map(l => (l.split(' ').length >= 6 && !/[.!?:]$/.test(l) ? `${l}.` : l)).join('\n\n');
}

export async function pptxPages(data: ArrayBuffer): Promise<FileTextPage[]> {
  return slidePages(await readZip(data, n => /^ppt\/slides\/slide\d+\.xml$/.test(n)));
}

/** Slides' XML (by part name) to one page per slide, in slide order. */
export function slidePages(files: Map<string, string>): FileTextPage[] {
  return [...files.entries()].map(([name, xml]) => ({ n: Number(name.match(/slide(\d+)\.xml$/)?.[1] ?? 0), xml }))
    .sort((a, b) => a.n - b.n).map((s, i) => ({ page: i + 1, text: slideText(xmlParagraphs(s.xml, 'a')) }));
}

export async function docxPages(data: ArrayBuffer, pageChars = 2500): Promise<FileTextPage[]> {
  const files = await readZip(data, n => n === 'word/document.xml');
  const xml = files.get('word/document.xml'); if (!xml) throw new Error('This Word file has no readable text.');
  return wordPages(xml, pageChars);
}

/** A Word document's XML split into pages of about pageChars characters. */
export function wordPages(xml: string, pageChars = 2500): FileTextPage[] {
  const pages: FileTextPage[] = []; let current = '';
  for (const para of xmlParagraphs(xml, 'w')) {
    if (current && current.length + para.length > pageChars) { pages.push({ page: pages.length + 1, text: current }); current = ''; }
    current += (current ? '\n\n' : '') + para;
  }
  if (current) pages.push({ page: pages.length + 1, text: current });
  return pages;
}

export async function pdfPages(data: ArrayBuffer): Promise<FileTextPage[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const pages: FileTextPage[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      let text = '';
      for (const item of content.items as { str?: string; hasEOL?: boolean }[]) { text += (item.str ?? '') + (item.hasEOL ? '\n' : ' '); }
      pages.push({ page: n, text: text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() });
    }
  } finally { void doc.destroy(); }
  return pages;
}

/** Downloads (via a short signed link) and reads a lab file. */
export async function readLabFile(url: string, fileName: string): Promise<FileTextPage[]> {
  if (fileName.toLowerCase().endsWith('.zip')) return readZipOfFiles(url);
  const kind = readableKind(fileName);
  if (!kind) throw new Error('Only PDF, PowerPoint (.pptx) and Word (.docx) files can be used for questions.');
  const res = await fetch(url); if (!res.ok) throw new Error('Could not download the file. Check your internet and try again.');
  const data = await res.arrayBuffer();
  const pages = kind === 'pdf' ? await pdfPages(data) : kind === 'pptx' ? await pptxPages(data) : await docxPages(data);
  if (pages.map(p => p.text).join('').trim().length < 100) throw new Error('This file has too little readable text (it may be pictures only).');
  return pages;
}

/** A ZIP of study files (such as the printed assessments): reads every PDF, PowerPoint and Word file inside, in name order, as one run of pages. */
export async function readZipOfFiles(url: string): Promise<FileTextPage[]> {
  const res = await fetch(url); if (!res.ok) throw new Error('Could not download the file. Check your internet and try again.');
  const files = await readZipBytes(await res.arrayBuffer(), n => !n.startsWith('__MACOSX/') && readableKind(n) !== null);
  const pages: FileTextPage[] = [];
  for (const name of [...files.keys()].sort()) {
    const bytes = files.get(name)!; const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const kind = readableKind(name);
    const part = kind === 'pdf' ? await pdfPages(buf) : kind === 'pptx' ? await pptxPages(buf) : await docxPages(buf);
    for (const p of part) pages.push({ page: pages.length + 1, text: p.text });
  }
  if (pages.map(p => p.text).join('').trim().length < 100) throw new Error('The files in this ZIP have too little readable text.');
  return pages;
}

/** OneDrive / SharePoint links can be read (only their slide text is fetched, through the site's server). */
export function readableLink(url: string | null | undefined): boolean {
  try { const h = new URL(url ?? '').hostname; return h.endsWith('.sharepoint.com') || h === '1drv.ms' || h === 'onedrive.live.com'; } catch { return false; }
}

/** Turns the compressed text parts the server fetched from a linked file into pages. */
export async function linkedFilePages(entries: { name: string; method: number; data: string }[]): Promise<FileTextPage[]> {
  const files = new Map<string, string>();
  for (const e of entries) {
    const raw = Uint8Array.from(atob(e.data), c => c.charCodeAt(0));
    if (e.method === 0) { files.set(e.name, new TextDecoder().decode(raw)); continue; }
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    files.set(e.name, await new Response(stream).text());
  }
  const doc = files.get('word/document.xml');
  const pages = doc ? wordPages(doc) : slidePages(files);
  if (pages.map(p => p.text).join('').trim().length < 100) throw new Error('This linked file has too little readable text (it may be pictures only).');
  return pages;
}

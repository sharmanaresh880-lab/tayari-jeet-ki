import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/**
 * Reads the slide text of a PowerPoint (or the text of a Word file) that staff added as a OneDrive /
 * SharePoint "anyone with the link" share. Linked files can be huge (pictures and videos), so only the
 * small compressed text parts are fetched, using byte ranges. The browser unpacks and reads them.
 * The student must be able to see the link (row-level security decides).
 */
const allowedHost = (h: string) => h.endsWith('.sharepoint.com') || h === '1drv.ms' || h === 'onedrive.live.com';
const maxFetches = 35; // keeps well inside the hosting plan's limit on outgoing requests
const maxBytes = 30 * 1024 * 1024;

type Entry = { name: string; method: number; size: number; offset: number; nameLen: number };

/** Follows the share link to the file itself, keeping the cookies SharePoint hands out on the way. */
async function openShare(shareUrl: string, fetch: typeof globalThis.fetch): Promise<{ url: string; cookie: string; total: number }> {
  const jar = new Map<string, string>();
  let url = new URL(shareUrl); url.search = ''; url.searchParams.set('download', '1');
  for (let hop = 0; hop < 8; hop++) {
    if (!allowedHost(url.hostname)) throw new Error('This link points somewhere the site cannot read.');
    const res = await fetch(url.toString(), { redirect: 'manual', headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), range: 'bytes=0-0', 'user-agent': 'Mozilla/5.0 TayariJeetKi' } });
    const setCookies = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    for (const c of setCookies) { const [pair] = c.split(';'); const i = pair!.indexOf('='); if (i > 0) jar.set(pair!.slice(0, i).trim(), pair!.slice(i + 1).trim()); }
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) { await res.body?.cancel(); url = new URL(location, url); continue; }
    await res.body?.cancel();
    if (res.status === 401 || res.status === 403) throw new Error('This link needs a Microsoft sign-in. In OneDrive, share it as "Anyone with the link", or upload the file itself.');
    const total = Number(res.headers.get('content-range')?.split('/')[1] ?? res.headers.get('content-length') ?? 0);
    if (res.status !== 206 || !total) throw new Error('Could not open this link. Check that it is shared as "Anyone with the link".');
    return { url: url.toString(), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), total };
  }
  throw new Error('Could not open this link (too many redirects).');
}

export const readLinkedFile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ contentId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.from('lab_content').select('id, kind, url').eq('id', data.contentId).maybeSingle();
    if (error || !row || row.kind !== 'link' || !row.url) throw new Error('This link is not available to you.');
    let host = ''; try { host = new URL(row.url).hostname; } catch { /* invalid */ }
    if (!allowedHost(host)) throw new Error('Only OneDrive / SharePoint links can be read. Upload the file itself instead.');

    return { entries: await fetchLinkedTextParts(row.url) };
  });

/** Fetches only the compressed text parts (slides / Word document) of a linked file, using byte ranges. */
export async function fetchLinkedTextParts(shareUrl: string, fetch: typeof globalThis.fetch = globalThis.fetch): Promise<{ name: string; method: number; data: string }[]> {
  const share = await openShare(shareUrl, fetch);
  let fetches = 0;
  const range = async (from: number, to: number) => {
    if (++fetches > maxFetches) throw new Error('This file is laid out in too many pieces to read from a link. Upload it instead.');
    const res = await fetch(share.url, { headers: { cookie: share.cookie, range: `bytes=${from}-${to}` } });
    if (res.status !== 206) throw new Error('Could not read this link. Check that it is still shared.');
    return new Uint8Array(await res.arrayBuffer());
  };

  // End of the ZIP: the directory of parts.
  const tailStart = Math.max(0, share.total - 65536);
  const tail = await range(tailStart, share.total - 1);
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This linked file is not a PowerPoint (.pptx) or Word (.docx) file. For a PDF, upload the file itself.');
  const count = tv.getUint16(eocd + 10, true); const cdSize = tv.getUint32(eocd + 12, true); const cdOffset = tv.getUint32(eocd + 16, true);
  const cd = cdOffset >= tailStart ? tail.subarray(cdOffset - tailStart, cdOffset - tailStart + cdSize) : await range(cdOffset, cdOffset + cdSize - 1);
  const cv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const dec = new TextDecoder(); const entries: Entry[] = [];
  for (let p = 0, n = 0; n < count && p + 46 <= cd.length; n++) {
    const nameLen = cv.getUint16(p + 28, true); const extra = cv.getUint16(p + 30, true); const comment = cv.getUint16(p + 32, true);
    entries.push({ name: dec.decode(cd.subarray(p + 46, p + 46 + nameLen)), method: cv.getUint16(p + 10, true), size: cv.getUint32(p + 20, true), offset: cv.getUint32(p + 42, true), nameLen });
    p += 46 + nameLen + extra + comment;
  }
  let wanted = entries.filter(e => /^ppt\/slides\/slide\d+\.xml$/.test(e.name));
  if (!wanted.length) wanted = entries.filter(e => e.name === 'word/document.xml');
  if (!wanted.length) throw new Error('This linked file is not a PowerPoint (.pptx) or Word (.docx) file.');

  // Group nearby parts so the whole text needs only a few fetches.
  wanted.sort((a, b) => a.offset - b.offset);
  const span = (e: Entry) => [e.offset, e.offset + 30 + e.nameLen + 1024 + e.size] as const;
  let gap = 256 * 1024; let groups: { from: number; to: number; items: Entry[] }[] = [];
  for (;;) {
    groups = [];
    for (const e of wanted) {
      const [from, to] = span(e); const last = groups[groups.length - 1];
      if (last && from - last.to <= gap) { last.to = Math.max(last.to, to); last.items.push(e); } else groups.push({ from, to, items: [e] });
    }
    if (groups.length <= maxFetches - 3 || gap > maxBytes) break;
    gap *= 4;
  }
  if (groups.reduce((n, g) => n + (g.to - g.from), 0) > maxBytes) throw new Error('This file is laid out in too many pieces to read from a link. Upload it instead.');

  const out: { name: string; method: number; data: string }[] = [];
  for (const g of groups) {
    const bytes = await range(g.from, Math.min(g.to, share.total) - 1);
    const bv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (const e of g.items) {
      const at = e.offset - g.from;
      if (bv.getUint32(at, true) !== 0x04034b50) continue;
      const start = at + 30 + bv.getUint16(at + 26, true) + bv.getUint16(at + 28, true);
      const part = bytes.subarray(start, start + e.size);
      let bin = ''; for (let i = 0; i < part.length; i += 0x8000) bin += String.fromCharCode(...part.subarray(i, i + 0x8000));
      out.push({ name: e.name, method: e.method, data: btoa(bin) });
    }
  }
  if (!out.length) throw new Error('Could not read the text of this linked file.');
  return out;
}

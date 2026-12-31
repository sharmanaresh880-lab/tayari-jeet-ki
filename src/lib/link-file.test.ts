import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync, crc32 } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { fetchLinkedTextParts } from './link-file.functions';
import { linkedFilePages } from './lab-file-text';

function zip(files: [string, Buffer][]): Buffer {
  const local: Buffer[] = []; const central: Buffer[] = []; let offset = 0;
  for (const [name, data] of files) {
    const store = name.startsWith('ppt/media/'); const comp = store ? data : deflateRawSync(data); const nameBuf = Buffer.from(name); const crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(store ? 0 : 8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(store ? 0 : 8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    local.push(lh, nameBuf, comp); central.push(ch, nameBuf); offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}
const slide = (lines: string[]) => Buffer.from(`<p:sld><p:cSld><p:spTree>${lines.map(l => `<a:p><a:r><a:t>${l}</a:t></a:r></a:p>`).join('')}</p:spTree></p:cSld></p:sld>`);

test('reads only the slide text of a big linked PowerPoint, through redirects, cookies and byte ranges', async () => {
  const files: [string, Buffer][] = [];
  for (let i = 1; i <= 12; i++) files.push([`ppt/slides/slide${i}.xml`, slide([`Slide ${i}: the welding torch angle must be kept steady for a clean bead`, `Check the wire feed speed before every weld on slide ${i}`])]);
  for (let i = 1; i <= 6; i++) files.push([`ppt/media/video${i}.mp4`, randomBytes(3 * 1024 * 1024)]); // 18 MB of "video"
  const file = zip(files);
  let bytesSent = 0; const calls: string[] = [];
  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input); const h = new Headers(init?.headers); calls.push(url);
    if (url.includes('/:p:/')) return new Response(null, { status: 302, headers: { location: 'https://x.sharepoint.com/personal/u/Documents/welding.pptx?ga=1', 'set-cookie': 'FedAuth=abc; path=/' } });
    if (!h.get('cookie')?.includes('FedAuth=abc')) return new Response('no', { status: 403 });
    const m = /bytes=(-?\d+)-?(\d*)/.exec(h.get('range') ?? '')!;
    let from: number, to: number;
    if (m[1]!.startsWith('-')) { from = file.length + Number(m[1]); to = file.length - 1; } else { from = Number(m[1]); to = m[2] ? Math.min(Number(m[2]), file.length - 1) : file.length - 1; }
    const body = file.subarray(from, to + 1); bytesSent += body.length;
    return new Response(new Uint8Array(body), { status: 206, headers: { 'content-range': `bytes ${from}-${to}/${file.length}` } });
  }) as typeof fetch;
  const parts = await fetchLinkedTextParts('https://x.sharepoint.com/:p:/g/personal/u/abc123', fakeFetch);
  assert.equal(parts.length, 12);
  assert.ok(bytesSent < 300 * 1024, `fetched ${bytesSent} bytes of a ${file.length}-byte file`);
  assert.ok(calls.length < 10);
  const pages = await linkedFilePages(parts);
  assert.equal(pages.length, 12);
  assert.match(pages[0]!.text, /^Slide 1: the welding torch angle/);
  assert.match(pages[11]!.text, /slide 12\.$/);
});

test('refuses links outside OneDrive / SharePoint', async () => {
  await assert.rejects(fetchLinkedTextParts('https://x.sharepoint.com/:p:/g/a', (async () => new Response(null, { status: 302, headers: { location: 'https://evil.example.com/file' } })) as typeof fetch), /cannot read/);
});

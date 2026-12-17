import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync, crc32 } from 'node:zlib';
import { docxPages, pptxPages, readableKind, slideText, xmlParagraphs } from './lab-file-text';
import { createFreeQuestions } from './free-practice';

/** Builds a small real ZIP (like an Office file) in memory. */
function zip(files: Record<string, string>): ArrayBuffer {
  const local: Buffer[] = []; const central: Buffer[] = []; let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text); const comp = deflateRawSync(data); const nameBuf = Buffer.from(name); const crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    local.push(lh, nameBuf, comp); central.push(ch, nameBuf); offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...local, cd, end]); return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}
const slide = (lines: string[]) => `<p:sld><p:cSld><p:spTree>${lines.map(l => `<a:p><a:r><a:t>${l}</a:t></a:r></a:p>`).join('')}</p:spTree></p:cSld></p:sld>`;

test('reads slides in order and turns long slide lines into sentences', async () => {
  const data = zip({
    'ppt/slides/slide2.xml': slide(['Material handling', 'The gripper holds the part firmly while the robot moves it', 'Vacuum cups suit flat &amp; smooth parts']),
    'ppt/slides/slide10.xml': slide(['Safety first', 'Always check the work area before running the robot program']),
    'ppt/slides/slide1.xml': slide(['RASF Material handling']),
    'ppt/presentation.xml': '<x/>',
  });
  const pages = await pptxPages(data);
  assert.deepEqual(pages.map(p => p.page), [1, 2, 3]);
  assert.match(pages[1]!.text, /The gripper holds the part firmly while the robot moves it\./);
  assert.match(pages[1]!.text, /Vacuum cups suit flat & smooth parts\./);
  assert.match(pages[2]!.text, /^Safety first\n\nAlways check/);
});

test('reads Word paragraphs and splits them into pages', async () => {
  const para = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const body = Array.from({ length: 40 }, (_, i) => para(`Paragraph ${i + 1}: the teach pendant lets the operator jog the robot safely in manual mode.`)).join('');
  const pages = await docxPages(zip({ 'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>` }), 1000);
  assert.ok(pages.length >= 3);
  assert.match(pages[0]!.text, /^Paragraph 1: the teach pendant/);
});

test('helpers and question making from slide text', () => {
  assert.equal(readableKind('a.PPTX'), 'pptx'); assert.equal(readableKind('x.ppt'), null); assert.equal(readableKind('n.docx'), 'docx');
  assert.deepEqual(xmlParagraphs('<a:p><a:r><a:t>Hello</a:t></a:r><a:r><a:t> world</a:t></a:r></a:p><a:p></a:p>', 'a'), ['Hello world']);
  const text = slideText([
    'The end effector is the tool fitted to the robot flange for each job',
    'A pneumatic gripper uses compressed air to open and close its fingers',
    'Vacuum grippers lift flat sheets such as glass panels and cardboard boxes',
    'The conveyor tracking function lets the robot pick moving parts accurately',
    'Palletizing programs stack finished cartons in neat layers on a pallet',
  ]);
  const qs = createFreeQuestions([{ page: 1, text }, { page: 2, text }], 3, 'Q&A', 'English');
  assert.equal(qs.length, 3);
});

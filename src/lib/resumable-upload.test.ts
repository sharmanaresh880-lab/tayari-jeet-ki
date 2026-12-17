import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkBytes, uploadResumable, uploadProblem, UploadError } from './resumable-upload';

// A fake Supabase TUS server that drops the connection or returns 520 now and then.
function fakeServer(failures: Array<'drop' | 520>) {
  let stored = 0; let total = 0; const parts: number[] = []; let meta = '';
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const h = init.headers as Record<string, string>;
    if (init.method === 'POST') { total = Number(h['upload-length']); meta = h['upload-metadata']!; return new Response(null, { status: 201, headers: { location: '/storage/v1/upload/resumable/abc' } }); }
    if (init.method === 'HEAD') return new Response(null, { status: 200, headers: { 'upload-offset': String(stored) } });
    const fail = failures.shift();
    if (fail === 'drop') throw new TypeError('Failed to fetch');
    if (fail === 520) return new Response('error code: 520', { status: 520 });
    if (Number(h['upload-offset']) !== stored) return new Response('offset', { status: 409 });
    const size = (init.body as Blob).size; parts.push(size); stored += size;
    return new Response(null, { status: 204, headers: { 'upload-offset': String(stored) } });
  }) as unknown as typeof fetch;
  return { fetchImpl, get stored() { return stored; }, get total() { return total; }, parts, get meta() { return meta; } };
}

test('big file goes up in 6 MB parts and survives drops and HTTP 520', async () => {
  const file = new Blob([new Uint8Array(chunkBytes * 2 + 1234)]);
  const server = fakeServer([520, 'drop', undefined as never, 520]);
  const seen: number[] = [];
  await uploadResumable({ storageUrl: 'https://x.supabase.co', apiKey: 'k', accessToken: 't', bucket: 'lab-content', path: 'lab/a.pptx', file, fetchImpl: server.fetchImpl, retryDelaysMs: [0, 0, 0, 0, 0], onProgress: p => seen.push(p) });
  assert.equal(server.stored, file.size);
  assert.deepEqual(server.parts, [chunkBytes, chunkBytes, 1234]);
  assert.equal(seen.at(-1), 1);
  assert.ok(server.meta.includes('bucketName '));
});

test('gives up after repeated failures with a plain message', async () => {
  const server = fakeServer(Array(10).fill(520));
  await assert.rejects(uploadResumable({ storageUrl: 'https://x', apiKey: 'k', accessToken: 't', bucket: 'b', path: 'p', file: new Blob([new Uint8Array(10)]), fetchImpl: server.fetchImpl, retryDelaysMs: [0, 0] }),
    (e: unknown) => { assert.match(uploadProblem(e), /connection kept dropping/); return true; });
  assert.match(uploadProblem(new UploadError('The object exceeded the maximum allowed size', 413)), /50 MB/);
});

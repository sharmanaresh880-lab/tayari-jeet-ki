/**
 * Uploads a file to Supabase Storage in 6 MB parts (the TUS resumable protocol Supabase supports).
 * A dropped connection only repeats the part that failed, so big PPTs and PDFs get through
 * on slow or patchy networks where a single upload fails with errors like HTTP 520.
 */
export const chunkBytes = 6 * 1024 * 1024; // Supabase requires exactly 6 MB parts (the last may be smaller)

export type ResumableOptions = {
  storageUrl: string; // e.g. https://<project>.supabase.co
  apiKey: string;
  accessToken: string;
  bucket: string;
  path: string;
  file: Blob;
  contentType?: string;
  onProgress?: (fraction: number) => void;
  fetchImpl?: typeof fetch;
  retryDelaysMs?: number[];
};

function b64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Errors worth trying again: network drops, timeouts and 5xx / 429 from the server or Cloudflare. */
export function isRetryable(status: number | null) {
  return status === null || status === 408 || status === 409 || status === 423 || status === 429 || status >= 500;
}

export class UploadError extends Error {
  constructor(message: string, readonly status: number | null) { super(message); }
}

async function readError(res: Response) {
  const text = await res.text().catch(() => '');
  try { const j = JSON.parse(text) as { message?: string; error?: string }; return j.message || j.error || text; } catch { return text || `HTTP ${res.status}`; }
}

export async function uploadResumable(o: ResumableOptions): Promise<void> {
  const f = o.fetchImpl ?? fetch;
  const delays = o.retryDelaysMs ?? [1000, 2000, 4000, 8000, 15000];
  const endpoint = `${o.storageUrl.replace(/\/$/, '')}/storage/v1/upload/resumable`;
  const base = { authorization: `Bearer ${o.accessToken}`, apikey: o.apiKey, 'tus-resumable': '1.0.0' };

  async function withRetry<T>(step: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try { return await step(); } catch (e) {
        const status = e instanceof UploadError ? e.status : null;
        if (!isRetryable(status) || attempt >= delays.length) throw e;
        await sleep(delays[attempt]!);
      }
    }
  }

  // 1. Create the upload.
  const location = await withRetry(async () => {
    let res: Response;
    try {
      res = await f(endpoint, { method: 'POST', headers: {
        ...base, 'upload-length': String(o.file.size), 'x-upsert': 'false',
        'upload-metadata': [
          `bucketName ${b64(o.bucket)}`, `objectName ${b64(o.path)}`,
          `contentType ${b64(o.contentType || 'application/octet-stream')}`, `cacheControl ${b64('3600')}`,
        ].join(','),
      } });
    } catch { throw new UploadError('The connection dropped', null); }
    if (res.status !== 201) throw new UploadError(await readError(res), res.status);
    const loc = res.headers.get('location');
    if (!loc) throw new UploadError('The server did not start the upload', res.status);
    return new URL(loc, endpoint).toString();
  });

  // 2. Send the parts. After a failure, ask the server how much it already has and carry on from there.
  let offset = 0;
  o.onProgress?.(0);
  while (offset < o.file.size) {
    offset = await withRetry(async () => {
      const part = o.file.slice(offset, Math.min(offset + chunkBytes, o.file.size));
      let res: Response;
      try {
        res = await f(location, { method: 'PATCH', body: part, headers: {
          ...base, 'upload-offset': String(offset), 'content-type': 'application/offset+octet-stream',
        } });
      } catch {
        offset = await serverOffset() ?? offset;
        throw new UploadError('The connection dropped', null);
      }
      if (res.status === 409) { offset = await serverOffset() ?? offset; throw new UploadError('Resuming', 409); }
      if (res.status !== 204) {
        const err = new UploadError(await readError(res), res.status);
        if (isRetryable(res.status)) offset = await serverOffset() ?? offset;
        throw err;
      }
      return Number(res.headers.get('upload-offset') ?? offset + part.size);
    });
    o.onProgress?.(Math.min(1, offset / o.file.size));
  }

  async function serverOffset(): Promise<number | null> {
    try {
      const res = await f(location, { method: 'HEAD', headers: base });
      const v = res.headers.get('upload-offset');
      return res.ok && v !== null ? Number(v) : null;
    } catch { return null; }
  }
}

/** Short, plain reason for a failed upload. */
export function uploadProblem(e: unknown) {
  const status = e instanceof UploadError ? e.status : null;
  const msg = e instanceof Error ? e.message : '';
  if (status === 413 || /maximum allowed size|too large/i.test(msg)) return 'it is bigger than 50 MB. Add it as a OneDrive, Google Drive or YouTube link instead';
  if (status === 401 || status === 403) return 'you are not allowed to add files to this lab. Sign out and sign in again';
  if (/already exists/i.test(msg)) return 'a file with this name was just uploaded. Rename it and try again';
  if (isRetryable(status)) return 'the internet connection kept dropping. Check the connection and press "Add for students" again — it continues with the files that are left';
  return msg || 'unknown error';
}

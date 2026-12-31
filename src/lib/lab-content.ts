import { z } from 'zod';

/** Staff content: files (stored privately per lab), written notes and web links. */
export const contentKinds = ['file', 'note', 'link'] as const;
export type ContentKind = (typeof contentKinds)[number];

/** Free Supabase projects allow up to 50 MB per file. */
export const maxFileBytes = 50 * 1024 * 1024;
export const storageBucket = 'lab-content';

export const acceptedFiles = '.pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.gif,.webp,.mp4,.webm,.mp3,.zip';

export const contentInput = z.object({
  title: z.string().trim().min(1, 'Enter a title.').max(200, 'Title: at most 200 characters.'),
  topic: z.string().trim().max(120, 'Topic: at most 120 characters.').default(''),
  description: z.string().trim().max(2000, 'Description: at most 2000 characters.').default(''),
  body: z.string().max(100000, 'Note: at most 100,000 characters.').default(''),
  url: z.string().trim().max(2000).default(''),
});

export function checkContent(kind: ContentKind, value: z.input<typeof contentInput>) {
  const parsed = contentInput.safeParse(value);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the form.' } as const;
  if (kind === 'note' && parsed.data.body.trim().length < 2) return { error: 'Write the note text.' } as const;
  if (kind === 'link' && !/^https?:\/\/\S+\.\S+/i.test(parsed.data.url)) return { error: 'Enter a full web address starting with https://' } as const;
  return { data: parsed.data } as const;
}

export function checkFile(file: { name: string; size: number }) {
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > maxFileBytes) return `${file.name} is ${formatBytes(file.size)}. The limit is 50 MB per file. Compress it or split it into parts.`;
  return null;
}

/** lab id / random id - safe file name. The random part keeps two uploads of "notes.pdf" apart. */
export function storagePath(labId: string, fileName: string, id: string) {
  const safe = fileName.normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').slice(-120) || 'file';
  return `${labId}/${id}-${safe}`;
}

/** "Robot Safety Notes" from "robot_safety-notes.pdf" */
export function titleFromFileName(name: string) {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (base.charAt(0).toUpperCase() + base.slice(1)).slice(0, 200) || 'Untitled file';
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export type Preview = 'pdf' | 'office' | 'image' | 'video' | 'audio' | 'text' | 'zip' | 'download';
/** How a file opens in the portal; anything else is downloaded. */
export function previewKind(fileName: string, mime = ''): Preview {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (['ppt', 'pptx', 'doc', 'docx', 'xls', 'xlsx'].includes(ext)) return 'office'; // shown with the Office viewer
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext) || mime.startsWith('image/')) return 'image';
  if (['mp4', 'webm'].includes(ext) || mime.startsWith('video/')) return 'video';
  if (['mp3', 'wav', 'ogg'].includes(ext) || mime.startsWith('audio/')) return 'audio';
  if (['txt', 'csv'].includes(ext)) return 'text';
  if (ext === 'zip') return 'zip'; // opened in the portal: the files inside are listed and viewed one by one
  return 'download';
}

export function fileLabel(fileName: string) {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  return ({ pdf: 'PDF', ppt: 'Slides', pptx: 'Slides', doc: 'Word', docx: 'Word', xls: 'Excel', xlsx: 'Excel', csv: 'CSV', txt: 'Text', png: 'Image', jpg: 'Image', jpeg: 'Image', gif: 'Image', webp: 'Image', mp4: 'Video', webm: 'Video', mp3: 'Audio', zip: 'ZIP' } as Record<string, string>)[ext] ?? 'File';
}

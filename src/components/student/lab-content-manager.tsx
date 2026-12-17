import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, FileText, Link2, StickyNote, Pencil, Trash2, Eye, EyeOff, Plus, RefreshCw, Search, FolderOpen, ListChecks, Library } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { uploadProblem, uploadResumable } from '@/lib/resumable-upload';
import { supabasePublishableKey, supabaseUrl } from '@/integrations/supabase/env';
import { acceptedFiles, checkContent, checkFile, maxFileBytes, fileLabel, formatBytes, storageBucket, storagePath, titleFromFileName, type ContentKind } from '@/lib/lab-content';
import { ConfirmDelete } from './confirm-delete';
import { LabQuestionManager } from './lab-question-manager';
import { BookshelfManager } from './lab-bookshelf';
import { LabShareBox } from './share-links';
import type { StudyMaterial } from '@/lib/study-materials';

export type ContentRow = Database['public']['Tables']['lab_content']['Row'];

export const labContentKey = (labId: string) => ['student-records', 'lab-content', labId];

export function useLabContent(labId: string) {
  return useQuery({
    queryKey: labContentKey(labId),
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('lab_content').select().eq('lab_id', labId).order('created_at', { ascending: false }).limit(1000).abortSignal(signal);
      if (error) throw new Error('Unable to load lab content.');
      return data as ContentRow[];
    },
  });
}

const input = 'mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-[15px]';
const kindInfo: Record<ContentKind, { label: string; icon: typeof FileText; help: string }> = {
  file: { label: 'Upload files', icon: Upload, help: 'PDF, slides, Word, Excel, images, video or ZIP · pick several at once · files over 50 MB are added as a OneDrive, Google Drive or YouTube link' },
  note: { label: 'Write a note', icon: StickyNote, help: 'Type or paste notes, steps or a summary students can read' },
  link: { label: 'Add a link', icon: Link2, help: 'A YouTube video, website, OneDrive or Google Drive file' },
};

/** Staff and admin: add, edit, hide and delete their lab's study material and questions. */
export function LabContentManager({ labId, labName, shortName, manuals, initialSection = 'material' }: { labId: string; labName: string; shortName: string; manuals: StudyMaterial[]; initialSection?: 'material' | 'questions' | 'bookshelf' }) {
  const [section, setSection] = useState<'material' | 'questions' | 'bookshelf'>(initialSection);
  return <section className="study-library space-y-5 text-foreground">
    <div className="rounded-xl border border-border bg-card px-5 py-4">
      <h1 className="text-2xl font-bold tracking-tight">Manage Lab Content</h1>
      <p className="mt-1 text-muted-foreground">Add, change or delete material for <strong className="text-foreground">{labName}</strong>. Only this lab's students see it, and only this lab's staff can change it. Hide an item to take it away without deleting it.</p>
    </div>
    <LabShareBox lab={{ name: shortName }} />
    <div role="tablist" aria-label="What to manage" className="inline-grid grid-cols-3 gap-1 rounded-lg border border-border bg-card p-1">
      {([['material', 'Study material', FolderOpen], ['questions', 'Question bank', ListChecks], ['bookshelf', 'Built-in manuals (old)', Library]] as const).map(([value, label, Icon]) =>
        <button key={value} type="button" role="tab" aria-selected={section === value} onClick={() => setSection(value)}
          className={`flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors ${section === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}><Icon size={16} />{label}</button>)}
    </div>
    {section === 'material' && <MaterialManager key={labId} labId={labId} />}
    {section === 'questions' && <LabQuestionManager key={labId} labId={labId} />}
    {section === 'bookshelf' && <BookshelfManager key={labId} labId={labId} manuals={manuals} />}
  </section>;
}

function MaterialManager({ labId }: { labId: string }) {
  const client = useQueryClient();
  const content = useLabContent(labId);
  const [adding, setAdding] = useState<ContentKind | null>(null);
  const [editing, setEditing] = useState<ContentRow | null>(null);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: labContentKey(labId) });
  const topics = useMemo(() => [...new Set((content.data ?? []).map(c => c.topic).filter(Boolean))].sort(), [content.data]);
  const needle = search.trim().toLowerCase();
  const rows = (content.data ?? []).filter(c => !needle || [c.title, c.topic, c.description, c.file_name].some(v => v.toLowerCase().includes(needle)));

  async function toggleHidden(row: ContentRow) {
    setBusyId(row.id); setMessage('');
    const { error } = await supabase.from('lab_content').update({ hidden: !row.hidden, updated_at: new Date().toISOString() }).eq('id', row.id);
    setBusyId(null);
    setMessage(error ? `Could not change "${row.title}". Please try again.` : row.hidden ? `"${row.title}" is visible to students again.` : `"${row.title}" is now hidden from students.`);
    await refresh();
  }

  async function remove(row: ContentRow) {
    setBusyId(row.id); setMessage('');
    if (row.kind === 'file' && row.file_path) {
      const { error } = await supabase.storage.from(storageBucket).remove([row.file_path]);
      if (error) { setBusyId(null); setMessage(`Could not delete the file of "${row.title}". Please try again.`); return; }
    }
    const { error } = await supabase.from('lab_content').delete().eq('id', row.id);
    setBusyId(null);
    setMessage(error ? `Could not delete "${row.title}". Please try again.` : `"${row.title}" was deleted.`);
    await refresh();
  }

  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-3">
      {(Object.keys(kindInfo) as ContentKind[]).map(kind => { const { label, icon: Icon, help } = kindInfo[kind]; return (
        <button key={kind} type="button" onClick={() => { setAdding(kind); setMessage(''); }}
          className="flex items-start gap-3 rounded-xl border-2 border-dashed border-primary/40 bg-card p-4 text-left transition-colors hover:border-primary hover:bg-accent">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Icon size={20} /></span>
          <span><span className="flex items-center gap-1 font-semibold"><Plus size={14} />{label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{help}</span></span>
        </button>); })}
    </div>

    <p role="status" className="min-h-5 text-sm font-medium text-primary">{message}</p>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">Your lab's material {content.data ? `(${content.data.length})` : ''}</h2>
      <div className="flex flex-wrap gap-2">
        <label className="relative block w-64"><span className="sr-only">Search</span><Search size={16} className="absolute left-3 top-3 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search title or topic" className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm" /></label>
        <Button variant="outline" onClick={() => void content.refetch()} disabled={content.isFetching}><RefreshCw />Refresh</Button>
      </div>
    </div>

    {content.isPending && <p role="status">Loading…</p>}
    {content.isError && <p role="alert">Unable to load lab content. If this is the first time, ask the admin to run database update 0008. <Button variant="link" onClick={() => void content.refetch()}>Retry</Button></p>}
    {content.isSuccess && content.data.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">Nothing added yet. Use the buttons above to add your first file, note or link.</p>}
    {content.isSuccess && content.data.length > 0 && rows.length === 0 && <p className="text-muted-foreground">Nothing matches your search.</p>}

    <ul className="space-y-2">
      {rows.map(row => { const Icon = row.kind === 'file' ? FileText : row.kind === 'note' ? StickyNote : Link2; return (
        <li key={row.id} className={`flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 ${row.hidden ? 'border-dashed border-border opacity-70' : 'border-border'}`}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground"><Icon size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{row.title}{row.hidden && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Hidden</span>}</p>
            <p className="text-xs text-muted-foreground">
              {row.kind === 'file' ? `${fileLabel(row.file_name)} · ${formatBytes(row.file_size)}` : row.kind === 'note' ? 'Note' : 'Link'}
              {row.topic ? ` · ${row.topic}` : ''} · added {new Date(row.created_at).toLocaleDateString()}
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" disabled={busyId === row.id} onClick={() => setEditing(row)}><Pencil />Edit</Button>
            <Button size="sm" variant="outline" disabled={busyId === row.id} onClick={() => void toggleHidden(row)}>{row.hidden ? <><Eye />Show</> : <><EyeOff />Hide</>}</Button>
            <ConfirmDelete title={`Delete "${row.title}"?`} description={row.kind === 'file' ? 'The file is removed for good and students can no longer open it. To keep it but take it away from students, use Hide instead.' : 'This is removed for good. To keep it but take it away from students, use Hide instead.'} onConfirm={() => void remove(row)}>
              <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={busyId === row.id}><Trash2 />Delete</Button>
            </ConfirmDelete>
          </div>
        </li>); })}
    </ul>

    <Dialog open={adding !== null} onOpenChange={open => { if (!open) setAdding(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {adding && <AddContent kind={adding} labId={labId} topics={topics} onDone={async text => { setAdding(null); setMessage(text); await refresh(); }} />}
      </DialogContent>
    </Dialog>
    <Dialog open={editing !== null} onOpenChange={open => { if (!open) setEditing(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {editing && <EditContent row={editing} topics={topics} onDone={async text => { setEditing(null); setMessage(text); await refresh(); }} />}
      </DialogContent>
    </Dialog>
  </div>;
}

/** Short steps for putting a big file on YouTube, Google Drive or OneDrive so students can open it. */
type BigFilePlace = 'youtube' | 'onedrive' | 'gdrive';
const placeNames: Record<BigFilePlace, string> = { youtube: 'YouTube', onedrive: 'OneDrive', gdrive: 'Google Drive' };
function BigFileSteps({ file }: { file: File }) {
  const video = file.type.startsWith('video/');
  const places: BigFilePlace[] = video ? ['youtube', 'onedrive', 'gdrive'] : ['onedrive', 'gdrive'];
  const [place, setPlace] = useState<BigFilePlace>(places[0]!);
  const link = 'font-medium text-primary underline';
  return <div className="space-y-2 rounded-lg border border-border bg-accent/40 p-3 text-sm">
    <div role="tablist" aria-label="Where to put the file" className="flex flex-wrap gap-1">
      {places.map(p => <button key={p} type="button" role="tab" aria-selected={place === p} onClick={() => setPlace(p)}
        className={`rounded-md px-3 py-1.5 text-sm font-semibold ${place === p ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-accent'}`}>{placeNames[p]}</button>)}
    </div>
    <ol className="list-decimal space-y-1 pl-5">
      {place === 'youtube' && <><li>Open <a className={link} href="https://studio.youtube.com" target="_blank" rel="noreferrer">YouTube Studio</a> and upload the video as <b>Unlisted</b> (only people with the link can watch).</li><li>Copy the video link.</li></>}
      {place === 'onedrive' && <><li>Open <a className={link} href="https://www.office.com/launch/onedrive" target="_blank" rel="noreferrer">OneDrive</a> (sign in with your company email) and upload <b>{file.name}</b>.</li>
        <li>Select it → <b>Share</b> → open the link settings (⚙ or "Anyone with the link…") → choose <b>Anyone</b> with <b>Can view</b> → <b>Apply</b> → <b>Copy link</b>.</li></>}
      {place === 'gdrive' && <><li>Open <a className={link} href="https://drive.google.com/drive/my-drive" target="_blank" rel="noreferrer">Google Drive</a> and upload <b>{file.name}</b>.</li><li>Right-click it → <b>Share</b> → General access: <b>Anyone with the link</b> → <b>Copy link</b>.</li></>}
      <li>Paste the link under <b>Web address</b> below and press <b>Add for students</b>.</li>
    </ol>
    {place === 'onedrive' && <p className="text-xs text-muted-foreground">If <b>Anyone</b> is greyed out, your company allows sharing only inside TATA IIS. Students who sign in with a personal email won&apos;t be able to open it, so use Google Drive or YouTube for that file instead.</p>}
  </div>;
}

function TopicField({ value, onChange, topics }: { value: string; onChange: (v: string) => void; topics: string[] }) {
  return <label className="block text-sm font-medium">Topic or chapter <span className="font-normal text-muted-foreground">(optional, helps students find it)</span>
    <input list="lab-topics" value={value} maxLength={120} onChange={e => onChange(e.target.value)} placeholder="e.g. Robot safety" className={input} />
    <datalist id="lab-topics">{topics.map(t => <option key={t} value={t} />)}</datalist>
  </label>;
}

function AddContent({ kind: startKind, labId, topics, onDone }: { kind: ContentKind; labId: string; topics: string[]; onDone: (message: string) => Promise<void> }) {
  const [kind, setKind] = useState<ContentKind>(startKind);
  // Files over the upload limit are shared as a OneDrive / Google Drive / YouTube link instead.
  const [bigFiles, setBigFiles] = useState<File[]>([]);
  const [linkFor, setLinkFor] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);

  function pick(list: FileList | null) {
    const chosen = [...(list ?? [])].filter(f => f.size > 0);
    const big = chosen.filter(f => f.size > maxFileBytes);
    const small = chosen.filter(f => f.size <= maxFileBytes && !checkFile(f));
    setError(chosen.length === 0 && (list?.length ?? 0) > 0 ? 'That file is empty.' : '');
    setBigFiles(big);
    setFiles(small);
    if (small.length === 1 && !title) setTitle(titleFromFileName(small[0]!.name));
  }

  function addAsLink(file: File) {
    setLinkFor(file);
    setKind('link');
    setTitle(titleFromFileName(file.name));
    setUrl('');
    setError('');
  }

  async function save() {
    setError('');
    if (kind === 'file') {
      if (files.length === 0) { setError(bigFiles.length ? 'This file is over 50 MB. Press "Add it as a link" below.' : 'Choose at least one file.'); return; }
      setBusy(true);
      const { data: { session } } = await supabase.auth.getSession();
      const url = supabaseUrl(); const key = supabasePublishableKey();
      if (!session || !url || !key) { setBusy(false); setError('Your sign-in has expired. Sign out and sign in again.'); return; }
      let done = 0;
      const uploaded: string[] = [];
      const failed: File[] = [];
      const problems: string[] = [];
      for (const [i, file] of files.entries()) {
        const label = `Uploading ${i + 1} of ${files.length}: ${file.name}`;
        setProgress(`${label}…`);
        const id = crypto.randomUUID();
        const path = storagePath(labId, file.name, id);
        const check = checkContent('file', { title: files.length === 1 && title.trim() ? title : titleFromFileName(file.name), topic, description });
        if ('error' in check) { setError(check.error ?? 'Check the form.'); setBusy(false); setProgress(''); return; }
        try {
          await uploadResumable({ storageUrl: url, apiKey: key, accessToken: session.access_token, bucket: storageBucket, path, file, contentType: file.type || undefined,
            onProgress: f => setProgress(`${label} — ${Math.round(f * 100)}%`) });
        } catch (e) { failed.push(file); problems.push(`${file.name}: ${uploadProblem(e)}`); continue; }
        const { error: rowError } = await supabase.from('lab_content').insert({
          id, lab_id: labId, kind: 'file', ...check.data, body: '', url: '', file_path: path, file_name: file.name.slice(0, 300), file_type: file.type.slice(0, 200), file_size: file.size,
        });
        if (rowError) { await supabase.storage.from(storageBucket).remove([path]); failed.push(file); problems.push(`${file.name}: could not be saved, please try again`); continue; }
        uploaded.push(file.name);
        done++;
      }
      setBusy(false); setProgress('');
      if (failed.length) {
        // Keep only the files that failed, so pressing the button again does not add duplicates.
        setFiles(failed);
        setNote(done ? `${done} file${done > 1 ? 's were' : ' was'} added (${uploaded.join(', ')}).` : '');
        setError(`${failed.length === 1 ? 'This file' : `${failed.length} files`} could not be uploaded — ${problems.join(' · ')}`);
        return;
      }
      const added = done === 1 ? `"${uploaded[0]}" was added. Students can open it now.` : `${done} files were added. Students can open them now.`;
      if (bigFiles[0]) { setFiles([]); setNote(`${added} Now add the big file as a link.`); addAsLink(bigFiles[0]); return; }
      await onDone(added);
      return;
    }
    const check = checkContent(kind, { title, topic, description, body, url });
    if ('error' in check) { setError(check.error ?? 'Check the form.'); return; }
    setBusy(true);
    const { error: saveError } = await supabase.from('lab_content').insert({ lab_id: labId, kind, ...check.data });
    setBusy(false);
    if (saveError) { setError('Could not save. Please try again.'); return; }
    const others = linkFor ? bigFiles.filter(f => f !== linkFor) : [];
    if (others[0]) { setBigFiles(others); setNote(`"${check.data.title}" was added. Next big file:`); setTopic(topic); setDescription(''); addAsLink(others[0]); return; }
    await onDone(`"${check.data.title}" was added. Students can see it now.`);
  }

  return <form className="space-y-4" onSubmit={e => { e.preventDefault(); void save(); }}>
    <DialogHeader><DialogTitle>{linkFor ? 'Add a big file as a link' : kindInfo[kind].label}</DialogTitle><DialogDescription>{linkFor ? `${linkFor.name} is ${formatBytes(linkFor.size)}, so students will open it from OneDrive, Google Drive or YouTube.` : kindInfo[kind].help}</DialogDescription></DialogHeader>
    {note && <p role="status" className="rounded-md bg-primary/10 p-2 text-sm text-primary">{note}</p>}
    {linkFor && <BigFileSteps file={linkFor} />}
    {kind === 'file' && <div>
      <input ref={picker} type="file" multiple accept={acceptedFiles} className="sr-only" onChange={e => pick(e.target.files)} />
      <button type="button" onClick={() => picker.current?.click()}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); pick(e.dataTransfer.files); }}
        className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-primary/50 bg-accent/40 p-6 text-center hover:border-primary">
        <Upload className="text-primary" /><span className="font-semibold">Click to choose files, or drag them here</span><span className="text-xs text-muted-foreground">Any size — files over 50 MB are added as a link</span>
      </button>
      {bigFiles.length > 0 && <div role="status" className="mt-3 space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
        <p className="font-medium">{bigFiles.length === 1 ? 'This file is' : 'These files are'} bigger than 50 MB. Put {bigFiles.length === 1 ? 'it' : 'each one'} on OneDrive, Google Drive or YouTube and add the link — students open it the same way.</p>
        <ul className="space-y-1">{bigFiles.map(f => <li key={f.name + f.size} className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 truncate">{f.name} · {formatBytes(f.size)}</span>{files.length === 0 && <Button type="button" size="sm" onClick={() => addAsLink(f)}><Link2 />Add it as a link</Button>}</li>)}</ul>
        {files.length > 0 && <p>Press <b>Add for students</b>: the other {files.length === 1 ? 'file uploads' : `${files.length} files upload`} first, then you add the big {bigFiles.length === 1 ? 'one' : 'ones'} as a link.</p>}
      </div>}
      {files.length > 0 && <ul className="mt-3 space-y-1 text-sm">{files.map(f => <li key={f.name} className="flex items-center justify-between gap-2 rounded border border-border px-2 py-1"><span className="truncate">{f.name}</span><span className="shrink-0 text-muted-foreground">{formatBytes(f.size)}</span></li>)}</ul>}
    </div>}
    {(kind !== 'file' || files.length <= 1) && <label className="block text-sm font-medium">Title<input required={kind !== 'file'} value={title} maxLength={200} onChange={e => setTitle(e.target.value)} placeholder={kind === 'file' ? 'Taken from the file name if left empty' : 'e.g. Robot safety rules'} className={input} /></label>}
    {kind === 'file' && files.length > 1 && <p className="text-sm text-muted-foreground">Each file is titled from its file name. You can rename any of them afterwards with Edit.</p>}
    <TopicField value={topic} onChange={setTopic} topics={topics} />
    {kind === 'link' && <label className="block text-sm font-medium">Web address<input required type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://" className={input} /></label>}
    {kind === 'note' && <label className="block text-sm font-medium">Note<textarea required value={body} onChange={e => setBody(e.target.value)} rows={10} className="mt-1 w-full rounded-md border border-input bg-background p-3 text-[15px]" placeholder="Write or paste the note here. Blank lines start a new paragraph." /></label>}
    <label className="block text-sm font-medium">Short description <span className="font-normal text-muted-foreground">(optional)</span><textarea value={description} maxLength={2000} onChange={e => setDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-input bg-background p-3 text-[15px]" /></label>
    {progress && <p role="status" className="text-sm text-primary">{progress}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex gap-2"><Button disabled={busy}><Plus />{busy ? 'Saving…' : 'Add for students'}</Button></div>
  </form>;
}

function EditContent({ row, topics, onDone }: { row: ContentRow; topics: string[]; onDone: (message: string) => Promise<void> }) {
  const [title, setTitle] = useState(row.title);
  const [topic, setTopic] = useState(row.topic);
  const [description, setDescription] = useState(row.description);
  const [body, setBody] = useState(row.body);
  const [url, setUrl] = useState(row.url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    const check = checkContent(row.kind, { title, topic, description, body, url });
    if ('error' in check) { setError(check.error ?? 'Check the form.'); return; }
    setBusy(true);
    const changes = row.kind === 'file' ? { title: check.data.title, topic: check.data.topic, description: check.data.description } : check.data;
    const { error: saveError } = await supabase.from('lab_content').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', row.id);
    setBusy(false);
    if (saveError) { setError('Could not save your changes. Please try again.'); return; }
    await onDone(`"${check.data.title}" was updated.`);
  }
  return <form className="space-y-4" onSubmit={e => { e.preventDefault(); void save(); }}>
    <DialogHeader><DialogTitle>Edit</DialogTitle><DialogDescription>{row.kind === 'file' ? `File: ${row.file_name}. To replace the file itself, delete this item and upload the new file.` : 'Change the details below.'}</DialogDescription></DialogHeader>
    <label className="block text-sm font-medium">Title<input required value={title} maxLength={200} onChange={e => setTitle(e.target.value)} className={input} /></label>
    <TopicField value={topic} onChange={setTopic} topics={topics} />
    {row.kind === 'link' && <label className="block text-sm font-medium">Web address<input required type="url" value={url} onChange={e => setUrl(e.target.value)} className={input} /></label>}
    {row.kind === 'note' && <label className="block text-sm font-medium">Note<textarea required value={body} onChange={e => setBody(e.target.value)} rows={10} className="mt-1 w-full rounded-md border border-input bg-background p-3 text-[15px]" /></label>}
    <label className="block text-sm font-medium">Short description<textarea value={description} maxLength={2000} onChange={e => setDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-input bg-background p-3 text-[15px]" /></label>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex gap-2"><Button disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button></div>
  </form>;
}

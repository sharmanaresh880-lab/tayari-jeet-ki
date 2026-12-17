import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, ExternalLink, FileText, Link2, Search, StickyNote, Library, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { fileLabel, formatBytes, previewKind, storageBucket } from '@/lib/lab-content';
import type { StudyMaterial } from '@/lib/study-materials';
import { useLabContent, type ContentRow } from './lab-content-manager';
import { usePortalLanguage } from './portal-language';

/** Students: everything their lab's staff added, plus the built-in manuals that belong to the lab. */
export function LabLibrary({ labId, labName, manuals, onReadManual, onManage }: { labId: string; labName: string; manuals: StudyMaterial[]; onReadManual: (m: StudyMaterial) => void; onManage?: () => void }) {
  const { t } = usePortalLanguage();
  const content = useLabContent(labId);
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState('');
  const [open, setOpen] = useState<ContentRow | null>(null);
  const items = (content.data ?? []).filter(c => !c.hidden);
  const topics = useMemo(() => [...new Set(items.map(c => c.topic).filter(Boolean))].sort(), [items]);
  const needle = search.trim().toLowerCase();
  const shown = items.filter(c => (!topic || c.topic === topic) && (!needle || [c.title, c.topic, c.description].some(v => v.toLowerCase().includes(needle))));
  const shownManuals = manuals.filter(m => !topic && (!needle || [m.title, m.description ?? '', ...m.tags].some(v => v.toLowerCase().includes(needle))));
  const groups = new Map<string, ContentRow[]>();
  for (const item of shown) groups.set(item.topic || 'Other material', [...(groups.get(item.topic || 'Other material') ?? []), item]);

  return <section className="study-library space-y-5 text-foreground">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Library className="text-primary" />{t('Study Material')}</h1>
        <p className="mt-1 text-muted-foreground">Notes, files and links from your staff for <strong className="text-foreground">{labName}</strong>.</p>
      </div>
      {onManage && <Button onClick={onManage}><Settings2 />Add or delete material</Button>}
    </div>

    <div className="flex flex-wrap items-center gap-2">
      <label className="relative block w-full max-w-sm"><span className="sr-only">Search</span><Search size={16} className="absolute left-3 top-3.5 text-muted-foreground" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search material" className="h-11 w-full rounded-md border border-input bg-card pl-9 pr-3" /></label>
      {topics.length > 0 && <div className="flex flex-wrap gap-1">
        {['', ...topics].map(tp => <button key={tp || 'all'} type="button" onClick={() => setTopic(tp)} className={`min-h-9 rounded-full border px-3 text-sm ${topic === tp ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-accent'}`}>{tp || 'All'}</button>)}
      </div>}
    </div>

    {content.isPending && <p role="status">Loading your lab's material…</p>}
    {content.isError && <p role="alert">Could not load your lab's material. Check your internet. <Button variant="link" onClick={() => void content.refetch()}>Retry</Button></p>}
    {content.isSuccess && items.length === 0 && manuals.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">Your staff have not added any material for {labName} yet. Check back soon.</p>}

    {content.isSuccess && (items.length > 0 || manuals.length > 0) && shown.length === 0 && shownManuals.length === 0 &&
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">Nothing matches {needle ? <>&ldquo;{search.trim()}&rdquo;</> : 'this topic'}. <button type="button" className="font-medium text-primary underline" onClick={() => { setSearch(''); setTopic(''); }}>Show everything</button></p>}

    {[...groups.entries()].map(([name, list]) => <div key={name} className="space-y-2">
      <h2 className="text-base font-semibold text-muted-foreground">{name}</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map(item => { const Icon = item.kind === 'file' ? FileText : item.kind === 'note' ? StickyNote : Link2; return (
          <button key={item.id} type="button" onClick={() => item.kind === 'link' ? window.open(item.url, '_blank', 'noopener,noreferrer') : setOpen(item)}
            className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-accent">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><Icon size={20} /></span>
            <span className="min-w-0">
              <span className="block break-words font-semibold">{item.title}</span>
              <span className="block text-xs text-muted-foreground">{item.kind === 'file' ? `${fileLabel(item.file_name)} · ${formatBytes(item.file_size)}` : item.kind === 'note' ? 'Note' : 'Opens in a new tab'} · {new Date(item.created_at).toLocaleDateString()}</span>
              {item.description && <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{item.description}</span>}
            </span>
          </button>); })}
      </div>
    </div>)}

    {shownManuals.length > 0 && <div className="space-y-2">
      <h2 className="text-base font-semibold text-muted-foreground">Manuals</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shownManuals.map(m => <button key={m.id} type="button" onClick={() => onReadManual(m)} className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-left hover:border-primary hover:bg-accent">
          {m.previewUrl ? <img src={m.previewUrl} alt="" className="h-14 w-11 shrink-0 rounded border border-border object-cover" /> : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><BookOpen size={20} /></span>}
          <span className="min-w-0"><span className="block break-words font-semibold">{t(m.title)}</span><span className="block text-xs text-muted-foreground">{m.type} · {m.pages} pages · read in the portal</span></span>
        </button>)}
      </div>
    </div>}

    <Dialog open={open !== null} onOpenChange={o => { if (!o) setOpen(null); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">{open && <OpenItem item={open} />}</DialogContent>
    </Dialog>
  </section>;
}

function OpenItem({ item }: { item: ContentRow }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState<string | null>(null);
  const kind = item.kind === 'file' ? previewKind(item.file_name, item.file_type) : 'note';

  useEffect(() => {
    if (item.kind !== 'file') return;
    void supabase.storage.from(storageBucket).createSignedUrl(item.file_path, 60 * 60).then(async ({ data, error: e }) => {
      if (e || !data) { setError('Could not open this file. Check your internet and try again.'); return; }
      setUrl(data.signedUrl);
      if (kind === 'text') { try { setText((await (await fetch(data.signedUrl)).text()).slice(0, 200000)); } catch { /* the download button still works */ } }
    });
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function download() {
    const { data, error: e } = await supabase.storage.from(storageBucket).createSignedUrl(item.file_path, 60 * 10, { download: item.file_name });
    if (e || !data) { setError('Could not download this file. Please try again.'); return; }
    window.location.href = data.signedUrl;
  }

  return <div className="space-y-4">
    <DialogHeader><DialogTitle className="pr-8">{item.title}</DialogTitle>{item.description && <DialogDescription>{item.description}</DialogDescription>}</DialogHeader>
    {item.kind === 'note' && <article className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{item.body}</article>}
    {item.kind === 'file' && <>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {!url && !error && <p role="status">Opening…</p>}
      {url && kind === 'pdf' && <iframe title={item.title} src={url} className="h-[70vh] w-full rounded-md border border-border" />}
      {url && kind === 'image' && <img src={url} alt={item.title} className="mx-auto max-h-[70vh] rounded-md" />}
      {url && kind === 'video' && <video src={url} controls className="max-h-[70vh] w-full rounded-md" />}
      {url && kind === 'audio' && <audio src={url} controls className="w-full" />}
      {url && kind === 'text' && <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md border border-border p-3 text-sm">{text ?? 'Loading…'}</pre>}
      {url && kind === 'download' && <p className="text-muted-foreground">{fileLabel(item.file_name)} files open in their own app. Download it to read it.</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void download()}><Download />Download {fileLabel(item.file_name)}</Button>
        {url && kind !== 'download' && <Button variant="outline" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}><ExternalLink />Open in new tab</Button>}
      </div>
    </>}
  </div>;
}

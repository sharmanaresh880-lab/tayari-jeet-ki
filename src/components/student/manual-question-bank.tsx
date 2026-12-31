import { usePortalLanguage } from './portal-language';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Sparkles, BookOpen, RefreshCw, Download, Play, Eye, Pencil, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { saveQuestionSet } from '@/lib/manual-questions.functions';
import { createFreeQuestions } from '@/lib/free-practice';
import { linkedFilePages, readLabFile, readZipOfFiles, readableKind, readableLink, type FileTextPage } from '@/lib/lab-file-text';
import { readLinkedFile } from '@/lib/link-file.functions';
import { storageBucket } from '@/lib/lab-content';
import { useLabContent } from './lab-content-manager';
import { deleteQuestionSet, removeSetQuestion, renameQuestionSet } from '@/lib/question-sets.functions';
import { setTitle } from '@/lib/question-sets';
import type { Database } from '@/integrations/supabase/types';
import { practiceQuestionSchema, minimumSourcePages, maximumSourcePages, minimumQuestions, maximumQuestions, generationInput, manualPages } from '@/lib/manual-questions';
import type { StudyMaterial } from '@/lib/study-materials';
import { studyLanguages, languageLabels, isStudyLanguage, languageDirection, languageCodes, type StudyLanguage } from '@/lib/study-languages';
import { mockTestTopics } from '@/lib/student-quiz';
import { matchesMockTopic } from '@/lib/mock-test-materials';
import {ReadAloud} from './study-audio';

type Props = { userId: string; labId?: string; manuals: StudyMaterial[]; view: 'generate' | 'bank' | 'create-test'; onBank: () => void; onRead: (material: StudyMaterial, page?: number) => void; onTakeTest?: (setId: string) => void; onTests?: (setId: string) => void };
export function ManualQuestionBank({ userId, labId = '', manuals, view, onBank, onRead, onTakeTest, onTests }: Props) {
  const {t} = usePortalLanguage();
  const available = manuals.filter(m => ['PDF','PPTX'].includes(m.type) && m.sections?.length);
  const [topic,setTopic] = useState<string>(mockTestTopics[0]);
  const eligible = available.filter(m => (m.sections?.length ?? 0) >= minimumSourcePages && (view !== 'create-test' || matchesMockTopic(m,topic)));
  // Files staff uploaded to this lab (PDF, PowerPoint, Word) can be used too; their text is read in the browser.
  const labContent = useLabContent(labId);
  // Uploaded PDF / PowerPoint / Word files, and OneDrive / SharePoint links (their slide text is fetched through the server).
  const labFiles = (labContent.data ?? []).filter(c => !c.hidden && (c.kind === 'file' ? (!!readableKind(c.file_name) || c.file_name.toLowerCase().endsWith('.zip')) : c.kind === 'link' && readableLink(c.url)));
  // Other links (for example YouTube) can't be read; they are listed, greyed out, so nothing silently goes missing.
  const labLinks = (labContent.data ?? []).filter(c => c.kind === 'link' && !c.hidden && !readableLink(c.url));
  // Built-in ZIPs of study files (the printed assessments) are read in the browser, like lab files.
  const zipManuals = manuals.filter(m => m.type === 'ZIP' && m.originalFile && (view !== 'create-test' || matchesMockTopic(m, topic)));
  const [labPages, setLabPages] = useState<Record<string, FileTextPage[] | 'error'>>({});
  const [manualId, setManualId] = useState(eligible[0]?.id ?? '');
  const labFile = manualId.startsWith('lab:') ? labFiles.find(f => `lab:${f.id}` === manualId) : undefined;
  const zipManual = manualId.startsWith('zip:') ? zipManuals.find(m => `zip:${m.id}` === manualId) : undefined;
  // Cache key of a source read in the browser (a lab file or a built-in ZIP).
  const keyOf = (v: string) => (v.startsWith('lab:') ? v.slice(4) : v);
  const fileKey = labFile || zipManual ? keyOf(manualId) : undefined;
  const filePages = fileKey ? labPages[fileKey] : undefined;
  // Kept as typed text so a box can be cleared and never shows a stray 0 or leading zeros (010).
  const [startText, setStartText] = useState('1'); const [endText, setEndText] = useState(() => String(Math.min(20, eligible[0]?.sections?.length ?? 1)));
  const [countText, setCountText] = useState('10');
  const start = Number(startText) || 0; const end = Number(endText) || 0; const count = Number(countText) || 0;
  const setStart = (n: number) => setStartText(String(n)); const setEnd = (n: number) => setEndText(String(n)); const [format, setFormat] = useState<'MCQ'|'Q&A'|'Flash Card'>('MCQ');
  const [language, setLanguage] = useState<StudyLanguage>('English');
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [requestId, setRequestId] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [languageFilter,setLanguageFilter] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const client = useQueryClient(); const save = useServerFn(saveQuestionSet); const readLink = useServerFn(readLinkedFile);
  const key = ['student-records', userId, 'manual-questions'];
  const sets = useQuery({ queryKey: key, queryFn: async ({ signal }) => {
    const { data, error } = await supabase.from('manual_question_sets').select().eq('user_id', userId).order('created_at', { ascending: false }).limit(100).abortSignal(signal);
    if (error) throw new Error('Unable to load your question bank.'); return data;
  }, refetchInterval: query => query.state.data?.some(s => s.status === 'generating') ? 5000 : false });
  const material = available.find(m => m.id === manualId);
  const maxPage = fileKey ? (Array.isArray(filePages) ? filePages.length : 1) : material?.sections?.length ?? 1;
  const reading = !!fileKey && filePages === undefined;

  // Pick the first lab file when there is no built-in manual to start with.
  useEffect(() => { if (!manualId && labFiles[0]) { setManualId(`lab:${labFiles[0].id}`); setStartText('1'); } }, [manualId, labFiles.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Read a chosen lab file once (kept for this visit).
  useEffect(() => {
    if (!fileKey || labPages[fileKey] !== undefined) return;
    const key = fileKey;
    let stop = false;
    setMessage('Reading the file…');
    void (async () => {
      try {
        let pages: FileTextPage[];
        if (zipManual?.originalFile) pages = await readZipOfFiles(zipManual.originalFile.url);
        else if (labFile?.kind === 'link') pages = await linkedFilePages((await readLink({ data: { contentId: labFile.id } })).entries);
        else {
          const { data, error } = await supabase.storage.from(storageBucket).createSignedUrl(labFile!.file_path, 600);
          if (error || !data) throw new Error('Could not open the file. Check your internet and try again.');
          pages = await readLabFile(data.signedUrl, labFile!.file_name);
        }
        if (stop) return;
        setLabPages(prev => ({ ...prev, [key]: pages })); setEndText(String(Math.min(20, pages.length))); setMessage('');
      } catch (e) { if (!stop) { setLabPages(prev => ({ ...prev, [key]: 'error' })); setMessage(e instanceof Error ? e.message : 'Could not read this file.'); } }
    })();
    return () => { stop = true; };
  }, [fileKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = sets.data?.some(s => s.status === 'generating') ?? false;
  const rangeLimit = Math.min(maxPage, maximumSourcePages);
  const problems = view === 'bank' ? [] : [
    startText === '' && 'Enter the first page.',
    endText === '' && 'Enter the last page.',
    countText === '' && 'Enter how many questions you want.',
    startText !== '' && (start < 1 || start > maxPage) && `From page must be between 1 and ${maxPage}.`,
    endText !== '' && (end < 1 || end > maxPage) && `To page must be between 1 and ${maxPage} (the last page of this manual).`,
    startText !== '' && endText !== '' && start > end && `From page (${start}) is after To page (${end}).`,
    start >= 1 && end >= start && end - start + 1 > maximumSourcePages && `Choose at most ${maximumSourcePages} pages at a time.`,
    countText !== '' && (count < minimumQuestions || count > maximumQuestions) && `Questions must be between ${minimumQuestions} and ${maximumQuestions}.`,
  ].filter((p): p is string => Boolean(p));
  const digits = (value: string) => value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 4);
  const sourceReady = fileKey ? Array.isArray(filePages) : eligible.some(m=>m.id===manualId);
  const valid = problems.length === 0 && sourceReady && end <= maxPage && generationInput.safeParse({ id: requestId ?? '00000000-0000-4000-8000-000000000000', materialId: manualId, startPage: start, endPage: end, count, format, language }).success;
  const inputClass = 'mt-2 w-full rounded-md border border-input bg-card p-3 text-foreground';
  async function submit() {
    if (!valid || (!material && !fileKey)) return;
    setBusy(true); setMessage(labFile ? 'Generating questions from the file…' : 'Reading manual pages and generating questions…');
    let id = requestId;
    try {
      // Questions are made here in the browser; the server only checks and saves them.
      const pages = fileKey && Array.isArray(filePages) ? filePages.slice(start - 1, end) : manualPages(material!, start, end);
      if (pages.map(p => p.text).join('').trim().length < 100) throw new Error('These pages contain too little readable text. Choose another section.');
      await new Promise(r => setTimeout(r, 30)); // let the "Generating…" message show first
      const questions = createFreeQuestions(pages, count, format, language);
      // Only a set that is being saved gets an id, so a retry after a save problem never makes a duplicate.
      if (!id) { id = crypto.randomUUID(); setRequestId(id); }
      const result = await save({ data: { id, materialId: zipManual ? zipManual.id : manualId, materialTitle: (labFile?.title ?? zipManual?.title ?? material?.title ?? 'Practice set').slice(0, 200), startPage: start, endPage: end, count, format, language, questions } });
      await client.invalidateQueries({ queryKey: key });
      if (result.status === 'completed') { setMessage('Questions saved to your question bank.'); setRequestId(null); if (onTests) onTests(result.id); else onBank(); }
      else setMessage(result.error_message || 'Generation is still running. Check the question bank before starting another request.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to confirm generation. Check the question bank.'); }
    finally { setBusy(false); }
  }
  return <section className="study-library space-y-5 text-foreground">
    <h2 className="flex items-center gap-2 text-xl font-bold">{view === 'bank' ? <><BookOpen />{t('Manual practice questions')}</> : <><Sparkles />{view === 'create-test' ? t('Create Mock Test') : t('Generate from a manual')}</>}</h2>
    {sets.isError && <div role="alert">Unable to load your question bank. <Button variant="outline" onClick={() => void sets.refetch()}><RefreshCw />{t('Retry')}</Button></div>}
    {view !== 'bank' && <form className="space-y-4" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <fieldset disabled={busy || running || sets.isPending || sets.isError} className="space-y-4">
        {view === 'create-test' && <label className="block text-sm">{t('Mock Test Topic')}<select className={inputClass} value={topic} onChange={e=>{const next=e.target.value; setTopic(next); setManualId(available.find(m=>(m.sections?.length??0)>=minimumSourcePages && matchesMockTopic(m,next))?.id??''); setStart(1); setEnd(Math.min(20, available.find(m=>matchesMockTopic(m,next))?.sections?.length ?? 1)); setRequestId(null);}}>{mockTestTopics.map(item=><option key={item} value={item}>{t(item)}</option>)}</select></label>}
        <label className="block text-sm">{t('Manual or lab file')}<select className={inputClass} value={manualId} onChange={e => { const v = e.target.value; setManualId(v); setStart(1); const f = v.startsWith('lab:') || v.startsWith('zip:') ? labPages[keyOf(v)] : undefined; setEnd(Math.min(20, Array.isArray(f) ? f.length : available.find(m=>m.id===v)?.sections?.length ?? 1)); setRequestId(null); setMessage(''); }}>
          {eligible.length===0 && zipManuals.length===0 && labFiles.length===0 && <option value="">{t('No qualifying manual')}</option>}
          {eligible.length + zipManuals.length > 0 && <optgroup label="Built-in manuals">{eligible.map(m => <option key={m.id} value={m.id}>{t(m.title)}</option>)}{zipManuals.map(m => <option key={m.id} value={`zip:${m.id}`}>{t(m.title)}</option>)}</optgroup>}
          {labFiles.length + labLinks.length > 0 && <optgroup label="Your lab's files">{labFiles.map(f => <option key={f.id} value={`lab:${f.id}`}>{f.title}</option>)}{labLinks.map(f => <option key={f.id} value="" disabled>{f.title} (link: upload the file to use it)</option>)}</optgroup>}
        </select></label>
        {reading && <p role="status" className="text-sm text-primary">Reading {labFile?.title ?? zipManual?.title}… big files can take up to a minute.</p>}
        {labLinks.length > 0 && <p className="text-xs text-muted-foreground">Greyed-out items are links the site can't read (such as YouTube). OneDrive / SharePoint links to PowerPoint or Word files can be used.</p>}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <label className="text-sm">{t('From page / slide')}<span className="text-muted-foreground"> (1–{maxPage})</span><input type="text" inputMode="numeric" required value={startText} onChange={e => { setStartText(digits(e.target.value)); setRequestId(null); }} className={inputClass} /></label>
          <label className="text-sm">{t('To page / slide')}<span className="text-muted-foreground"> (last: {maxPage})</span><input type="text" inputMode="numeric" required value={endText} onChange={e => { setEndText(digits(e.target.value)); setRequestId(null); }} className={inputClass} /></label>
          <label className="text-sm">{t('Questions')}<span className="text-muted-foreground"> ({minimumQuestions}–{maximumQuestions})</span><input type="text" inputMode="numeric" required value={countText} onChange={e => { setCountText(digits(e.target.value)); setRequestId(null); }} className={inputClass} /></label>
          <label className="text-sm">{t('Format')}<select className={inputClass} value={format} onChange={e => { const v=e.target.value; if(v==='MCQ'||v==='Q&A'||v==='Flash Card') setFormat(v); setRequestId(null); }}>{['MCQ','Q&A','Flash Card'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="text-sm">{t('Language')}<select className={inputClass} value={language} onChange={e => { const v=e.target.value; if(isStudyLanguage(v)) setLanguage(v); setRequestId(null); }}>{studyLanguages.map(v => <option key={v} value={v}>{languageLabels[v]}</option>)}</select></label>
        </div>
        <p className="text-sm text-muted-foreground">Free fill-in-the-blank practice made from real sentences in the manual · No AI or credits needed. Prompts use your selected language; the manual sentences and answers stay in the manual’s original language.</p>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>{reading ? 'Reading the file…' : <>This {fileKey ? 'file' : 'manual'} has <strong className="text-foreground">{maxPage}</strong> pages / slides (page 1 to page {maxPage}).</>}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => { setStart(1); setEnd(rangeLimit); setRequestId(null); }}>{maxPage > maximumSourcePages ? `First ${rangeLimit} pages` : 'Whole manual'}</Button>
          <span>For more questions, choose more pages.</span>
        </div>
        {problems.length > 0 && <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-amber-700">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
        {eligible.length === 0 && zipManuals.length === 0 && labFiles.length === 0 && <p role="alert">No {view==='create-test' ? topic : ''} manual or lab file is available yet.</p>}
        <Button disabled={!valid}><Sparkles />{busy ? t('Generating…') : requestId ? t('Check generation') : view==='create-test' ? t('Create Mock Test') : t('Generate practice questions')}</Button>
      </fieldset>
    </form>}
    <p role="status" className="text-sm text-muted-foreground">{t(message || (running ? 'Generation in progress. Your saved set will appear here when it finishes.' : ''))}</p>
    <Button variant="outline" onClick={view !== 'bank' ? onBank : () => void sets.refetch()}><BookOpen />{view !== 'bank' ? t('View question bank') : t('Refresh question bank')}</Button>
    {view === 'bank' && <>
      <label className="block text-sm">{t('Filter by manual')}<select className={inputClass} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">{t('All manuals')}</option>{available.map(m => <option key={m.id} value={m.id}>{t(m.title)}</option>)}{zipManuals.map(m => <option key={m.id} value={m.id}>{t(m.title)}</option>)}{labFiles.map(f => <option key={f.id} value={`lab:${f.id}`}>{f.title}</option>)}</select></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} className="h-4 w-4" /><Eye size={16} />Show all answers (answer key)</label>
      <label className="block text-sm">{t('Filter by language')}<select className={inputClass} value={languageFilter} onChange={e=>setLanguageFilter(e.target.value)}><option value="all">{t('All languages')}</option>{studyLanguages.map(v=><option key={v} value={v}>{languageLabels[v]}</option>)}</select></label>
      {sets.isPending && <p role="status">{t('Loading saved questions…')}</p>}
      {sets.data?.length === 0 && <p className="text-muted-foreground">{t('No generated practice questions yet.')}</p>}
      {!!sets.data?.length && !sets.data.some(s => (filter === 'all' || s.material_id === filter) && (languageFilter==='all'||s.language===languageFilter)) &&
        <p className="rounded-lg border border-dashed border-border p-4 text-muted-foreground">No question sets match these filters. <button type="button" className="font-medium text-primary underline" onClick={() => { setFilter('all'); setLanguageFilter('all'); }}>Show all sets</button></p>}
      {sets.data?.filter(s => (filter === 'all' || s.material_id === filter) && (languageFilter==='all'||s.language===languageFilter)).map(s => {
        const source = available.find(m => m.id === s.material_id);
        const parsed = practiceQuestionSchema.array().safeParse(s.questions);
        return <section key={s.id} className="space-y-4 border-t border-border pt-5">
          <SetHeader set={s} onChanged={() => client.invalidateQueries({ queryKey: key })} /><p className="text-sm text-muted-foreground">{s.format} · {s.language} · Pages {s.start_page}–{s.end_page} · {s.requested_count} questions</p>
          {s.status==='completed' && parsed.success && <Button variant="outline" onClick={()=>{const text=[setTitle(s),s.language,...parsed.data.map((q,i)=>`${i+1}. ${q.question}\n${q.options.map((o,j)=>`${String.fromCharCode(65+j)}. ${o}`).join('\n')}`)].join('\n\n');const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`mock-test-${s.language}-${s.id}.txt`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);}}><Download />{t('Download test paper')}</Button>}
          {s.status==='completed' && parsed.success && onTakeTest && <Button className="ml-2" onClick={()=>onTakeTest(s.id)}><Play />Take test</Button>}
          {s.status !== 'completed' ? <p role="status">{s.status === 'generating' ? t('Generating…') : s.error_message}</p> : parsed.success ? parsed.data.map((q, i) => <article key={i} dir={languageDirection(s.language)} lang={isStudyLanguage(s.language)?languageCodes[s.language]:'en'} className="break-words rounded-lg border border-border bg-card p-4">
            <p className="font-semibold">{i + 1}. {q.question}</p>
            <ReadAloud text={[q.question,...q.options].join('. ')} languageCode={isStudyLanguage(s.language)?languageCodes[s.language]:'en'}/>
            {q.options.length > 0 && <ul className="mt-3 list-inside list-disc space-y-1 text-sm">{q.options.map(o => <li key={o}>{o}</li>)}</ul>}
            <details key={String(showAll)} open={showAll} className="mt-4 text-sm"><summary className="cursor-pointer text-primary">{t('Show answer and explanation')}</summary><p className="mt-3 font-medium">{q.answer}</p><p className="mt-2">{q.explanation}</p><blockquote className="mt-3 border-l-2 border-border pl-3 text-muted-foreground">{q.sourceQuote}</blockquote></details>
            <div className="mt-3 flex flex-wrap items-center gap-2"><Button variant="ghost" size="sm" disabled={!source} onClick={() => { if(source) onRead(source, q.sourcePage); }}>{t('Source page / slide')} {q.sourcePage}</Button>{parsed.data.length > 1 && <RemoveQuestion setId={s.id} index={i} question={q.question} onChanged={() => client.invalidateQueries({ queryKey: key })} />}</div>
          </article>) : <p role="alert">This saved set could not be read.</p>}
        </section>;
      })}
      {sets.data?.length === 100 && <p className="text-muted-foreground">Showing the latest 100 sets.</p>}
    </>}
  </section>;
}

type QuestionSet = Database['public']['Tables']['manual_question_sets']['Row'];

/** A saved set's name with Rename and Delete; both ask before changing anything. */
function SetHeader({ set, onChanged }: { set: QuestionSet; onChanged: () => Promise<void> }) {
  const { t } = usePortalLanguage();
  const rename = useServerFn(renameQuestionSet);
  const remove = useServerFn(deleteQuestionSet);
  const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view');
  const [name, setName] = useState(setTitle(set));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await action(); await onChanged(); setMode('view'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-2">
    {mode === 'rename'
      ? <form className="flex flex-wrap items-center gap-2" onSubmit={e => { e.preventDefault(); void run(() => rename({ data: { setId: set.id, name } })); }}>
          <label className="sr-only" htmlFor={`name-${set.id}`}>Set name</label>
          <input id={`name-${set.id}`} autoFocus maxLength={120} value={name} onChange={e => setName(e.target.value)} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-3 font-semibold" />
          <Button size="sm" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save name'}</Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { setMode('view'); setName(setTitle(set)); setError(''); }}><X />Cancel</Button>
        </form>
      : <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="min-w-0 break-words text-lg font-semibold">{t(setTitle(set))}</h3>
          {set.status !== 'generating' && <div className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setMode('rename'); setError(''); }}><Pencil />Rename</Button>
            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => { setMode('delete'); setError(''); }}><Trash2 />Delete</Button>
          </div>}
        </div>}
    {set.name && mode === 'view' && <p className="text-xs text-muted-foreground">From {t(set.material_title)}</p>}
    {mode === 'delete' && <div role="alertdialog" aria-label="Delete this set?" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-red-50 p-3 text-sm">
      <span>Delete “{setTitle(set)}” and all its questions? Past scores stay in your history.</span>
      <Button size="sm" variant="destructive" disabled={busy} onClick={() => void run(() => remove({ data: { setId: set.id } }))}>{busy ? 'Deleting…' : 'Yes, delete'}</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode('view')}>Cancel</Button>
    </div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}

/** Removes one weak question from a saved set after a second click to confirm. */
function RemoveQuestion({ setId, index, question, onChanged }: { setId: string; index: number; question: string; onChanged: () => Promise<void> }) {
  const remove = useServerFn(removeSetQuestion);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    setBusy(true); setError('');
    try { await remove({ data: { setId, index, question } }); await onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not remove the question.'); setBusy(false); }
  }
  if (!confirming) return <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setConfirming(true)}><Trash2 />Remove question</Button>;
  return <span className="flex flex-wrap items-center gap-2 text-sm">
    Remove this question?
    <Button size="sm" variant="destructive" disabled={busy} onClick={() => void confirm()}>{busy ? 'Removing…' : 'Yes, remove'}</Button>
    <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
    {error && <span role="alert" className="text-destructive">{error}</span>}
  </span>;
}

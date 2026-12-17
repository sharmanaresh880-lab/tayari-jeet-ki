import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, FileSpreadsheet, Download, Pencil, Trash2, Eye, EyeOff, RefreshCw, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { csvTemplate, difficulties, labQuestionInput, questionsFromCsv, type CsvRowResult, type Difficulty, type LabQuestionInput } from '@/lib/lab-practice';
import { ConfirmDelete } from './confirm-delete';

type QuestionRow = Database['public']['Tables']['lab_questions']['Row'];
export const labQuestionsKey = (labId: string, scope: 'manage' | 'study') => ['student-records', 'lab-questions', scope, labId];

const input = 'mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-[15px]';
const optionsOf = (row: QuestionRow) => (Array.isArray(row.options) ? row.options.filter((o): o is string => typeof o === 'string') : []);

export function LabQuestionManager({ labId }: { labId: string }) {
  const client = useQueryClient();
  const key = labQuestionsKey(labId, 'manage');
  const questions = useQuery({ queryKey: key, queryFn: async ({ signal }) => {
    const { data, error } = await supabase.from('lab_questions').select().eq('lab_id', labId).order('created_at', { ascending: false }).limit(5000).abortSignal(signal);
    if (error) throw new Error('Unable to load the question bank.');
    return data as QuestionRow[];
  } });
  const [mode, setMode] = useState<'add' | 'import' | null>(null);
  const [editing, setEditing] = useState<QuestionRow | null>(null);
  const [topicFilter, setTopicFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = async () => { await client.invalidateQueries({ queryKey: key }); await client.invalidateQueries({ queryKey: labQuestionsKey(labId, 'study') }); };

  const all = useMemo(() => questions.data ?? [], [questions.data]);
  const topics = useMemo(() => [...new Set(all.map(q => q.topic))].sort(), [all]);
  const needle = search.trim().toLowerCase();
  const rows = all.filter(q => (!topicFilter || q.topic === topicFilter) && (!needle || q.question.toLowerCase().includes(needle) || q.answer.toLowerCase().includes(needle)));
  const visible = all.filter(q => !q.hidden).length;
  const allShownSelected = rows.length > 0 && rows.every(r => selected.has(r.id));

  function toggle(id: string) { setSelected(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }

  async function update(ids: string[], changes: Partial<Pick<QuestionRow, 'hidden'>>, done: string) {
    setBusy(true); setMessage('');
    const { error } = await supabase.from('lab_questions').update({ ...changes, updated_at: new Date().toISOString() }).in('id', ids);
    setBusy(false); setMessage(error ? 'Could not save the change. Please try again.' : done);
    await refresh();
  }
  async function remove(ids: string[]) {
    setBusy(true); setMessage('');
    const { error } = await supabase.from('lab_questions').delete().in('id', ids);
    setBusy(false);
    setMessage(error ? 'Could not delete. Please try again.' : `${ids.length} question${ids.length === 1 ? '' : 's'} deleted.`);
    setSelected(new Set());
    await refresh();
  }

  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-2">
      <button type="button" onClick={() => { setMode('add'); setMessage(''); }} className="flex items-start gap-3 rounded-xl border-2 border-dashed border-primary/40 bg-card p-4 text-left hover:border-primary hover:bg-accent">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Plus size={20} /></span>
        <span><span className="font-semibold">Add a question</span><span className="mt-0.5 block text-xs text-muted-foreground">Multiple choice or written answer, one at a time</span></span>
      </button>
      <button type="button" onClick={() => { setMode('import'); setMessage(''); }} className="flex items-start gap-3 rounded-xl border-2 border-dashed border-primary/40 bg-card p-4 text-left hover:border-primary hover:bg-accent">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><FileSpreadsheet size={20} /></span>
        <span><span className="font-semibold">Import many from Excel</span><span className="mt-0.5 block text-xs text-muted-foreground">Fill the template in Excel, save as CSV, upload</span></span>
      </button>
    </div>

    <p role="status" className="min-h-5 text-sm font-medium text-primary">{message}</p>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">Questions {questions.data ? `(${all.length} · ${visible} shown to students)` : ''}</h2>
      <div className="flex flex-wrap gap-2">
        <select value={topicFilter} onChange={e => setTopicFilter(e.target.value)} className="h-10 rounded-md border border-input bg-card px-2 text-sm" aria-label="Filter by topic">
          <option value="">All topics</option>{topics.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <label className="relative block w-56"><span className="sr-only">Search questions</span><Search size={16} className="absolute left-3 top-3 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search questions" className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm" /></label>
        <Button variant="outline" onClick={() => void questions.refetch()} disabled={questions.isFetching}><RefreshCw />Refresh</Button>
      </div>
    </div>

    {selected.size > 0 && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
      <span className="font-medium">{selected.size} selected</span>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void update([...selected], { hidden: true }, `${selected.size} questions hidden from students.`)}><EyeOff />Hide</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void update([...selected], { hidden: false }, `${selected.size} questions shown to students.`)}><Eye />Show</Button>
      <ConfirmDelete title={`Delete ${selected.size} question${selected.size === 1 ? '' : 's'}?`} description="They are removed for good from the question bank and from new practice tests. Saved scores are kept." onConfirm={() => void remove([...selected])}>
        <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={busy}><Trash2 />Delete selected</Button>
      </ConfirmDelete>
      <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear selection</Button>
    </div>}

    {questions.isPending && <p role="status">Loading…</p>}
    {questions.isError && <p role="alert">Unable to load the question bank. If this is the first time, ask the admin to run database update 0008. <Button variant="link" onClick={() => void questions.refetch()}>Retry</Button></p>}
    {questions.isSuccess && all.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">No questions yet. Students build practice tests from this bank, so add a few questions or import a whole Excel sheet.</p>}

    {rows.length > 0 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={allShownSelected} onChange={() => setSelected(allShownSelected ? new Set() : new Set(rows.map(r => r.id)))} />Select all {rows.length} shown</label>}
    <ul className="space-y-2">
      {rows.map(row => { const options = optionsOf(row); return (
        <li key={row.id} className={`flex gap-3 rounded-lg border bg-card p-3 ${row.hidden ? 'border-dashed opacity-70' : 'border-border'}`}>
          <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={selected.has(row.id)} onChange={() => toggle(row.id)} aria-label="Select question" />
          <div className="min-w-0 flex-1">
            <p className="whitespace-pre-wrap break-words font-medium">{row.question}</p>
            {options.length > 0
              ? <ol className="mt-1 grid gap-x-4 text-sm sm:grid-cols-2">{options.map((o, i) => <li key={i} className={o === row.answer ? 'font-semibold text-emerald-700' : 'text-muted-foreground'}>{String.fromCharCode(65 + i)}. {o}{o === row.answer ? ' ✓' : ''}</li>)}</ol>
              : <p className="mt-1 text-sm">Answer: <span className="font-semibold text-emerald-700">{row.answer}</span></p>}
            <p className="mt-1 text-xs text-muted-foreground">{row.topic} · {row.difficulty} · {options.length ? 'Multiple choice' : 'Written answer'}{row.hidden ? ' · Hidden' : ''}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-start">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(row)}><Pencil />Edit</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void update([row.id], { hidden: !row.hidden }, row.hidden ? 'Question shown to students.' : 'Question hidden from students.')}>{row.hidden ? <><Eye />Show</> : <><EyeOff />Hide</>}</Button>
            <ConfirmDelete title="Delete this question?" description="It is removed for good from the question bank and from new practice tests." onConfirm={() => void remove([row.id])}>
              <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={busy}><Trash2 />Delete</Button>
            </ConfirmDelete>
          </div>
        </li>); })}
    </ul>

    <Dialog open={mode !== null || editing !== null} onOpenChange={open => { if (!open) { setMode(null); setEditing(null); } }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {mode === 'add' && <QuestionForm labId={labId} topics={topics} onSaved={refresh} onDone={async text => { setMode(null); setMessage(text); await refresh(); }} />}
        {editing && <QuestionForm labId={labId} topics={topics} row={editing} onDone={async text => { setEditing(null); setMessage(text); await refresh(); }} />}
        {mode === 'import' && <ImportQuestions labId={labId} onDone={async text => { setMode(null); setMessage(text); await refresh(); }} />}
      </DialogContent>
    </Dialog>
  </div>;
}

function QuestionForm({ labId, topics, row, onDone, onSaved }: { labId: string; topics: string[]; row?: QuestionRow; onDone: (message: string) => Promise<void>; onSaved?: () => Promise<void> }) {
  const initialOptions = row ? optionsOf(row) : ['', '', '', ''];
  const [kind, setKind] = useState<'mcq' | 'written'>(row && initialOptions.length === 0 ? 'written' : 'mcq');
  const [topic, setTopic] = useState(row?.topic ?? topics[0] ?? '');
  const [difficulty, setDifficulty] = useState<Difficulty>(row?.difficulty ?? 'Medium');
  const [question, setQuestion] = useState(row?.question ?? '');
  const [options, setOptions] = useState<string[]>(initialOptions.length ? initialOptions : ['', '', '', '']);
  const [correct, setCorrect] = useState(() => Math.max(0, initialOptions.indexOf(row?.answer ?? '')));
  const [written, setWritten] = useState(row && initialOptions.length === 0 ? row.answer : '');
  const [explanation, setExplanation] = useState(row?.explanation ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [keepOpen, setKeepOpen] = useState(false);

  async function save() {
    const filled = options.map(o => o.trim());
    const value: LabQuestionInput = kind === 'mcq'
      ? { topic, difficulty, question, options: filled.filter(Boolean), answer: filled[correct] ?? '', explanation }
      : { topic, difficulty, question, options: [], answer: written, explanation };
    if (kind === 'mcq' && !filled[correct]) { setError('The option marked as correct is empty.'); return; }
    const parsed = labQuestionInput.safeParse(value);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Check the form.'); return; }
    setBusy(true); setError('');
    const result = row
      ? await supabase.from('lab_questions').update({ ...parsed.data, updated_at: new Date().toISOString() }).eq('id', row.id)
      : await supabase.from('lab_questions').insert({ ...parsed.data, lab_id: labId });
    setBusy(false);
    if (result.error) { setError('Could not save. Please try again.'); return; }
    if (!row && keepOpen) {
      setQuestion(''); setOptions(['', '', '', '']); setCorrect(0); setWritten(''); setExplanation('');
      setError('Saved. Add the next question.');
      // Keep the list behind the dialog up to date while staff add several in a row.
      await onSaved?.();
      return;
    }
    await onDone(row ? 'Question updated.' : 'Question added. Students can use it in practice tests now.');
  }

  return <form className="space-y-4" onSubmit={e => { e.preventDefault(); void save(); }}>
    <DialogHeader><DialogTitle>{row ? 'Edit question' : 'Add a question'}</DialogTitle><DialogDescription>Students see this in practice tests built from your lab's question bank.</DialogDescription></DialogHeader>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">Topic or chapter<input required list="question-topics" value={topic} maxLength={120} onChange={e => setTopic(e.target.value)} placeholder="e.g. Robot safety" className={input} />
        <datalist id="question-topics">{topics.map(t => <option key={t} value={t} />)}</datalist></label>
      <label className="block text-sm font-medium">Difficulty<select value={difficulty} onChange={e => setDifficulty(e.target.value as Difficulty)} className={input}>{difficulties.map(d => <option key={d}>{d}</option>)}</select></label>
    </div>
    <div role="radiogroup" aria-label="Question type" className="inline-grid grid-cols-2 gap-1 rounded-lg border border-border p-1">
      {([['mcq', 'Multiple choice'], ['written', 'Written answer']] as const).map(([value, label]) =>
        <button key={value} type="button" role="radio" aria-checked={kind === value} onClick={() => setKind(value)} className={`rounded-md px-3 py-2 text-sm font-medium ${kind === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}>{label}</button>)}
    </div>
    <label className="block text-sm font-medium">Question<textarea required value={question} onChange={e => setQuestion(e.target.value)} rows={3} className="mt-1 w-full rounded-md border border-input bg-background p-3 text-[15px]" /></label>
    {kind === 'mcq' && <fieldset className="space-y-2"><legend className="text-sm font-medium">Options <span className="font-normal text-muted-foreground">(tick the correct one)</span></legend>
      {options.map((o, i) => <div key={i} className="flex items-center gap-2">
        <input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)} className="h-5 w-5 shrink-0 accent-[var(--primary)]" aria-label={`Option ${String.fromCharCode(65 + i)} is correct`} />
        <span className="w-5 font-mono text-sm text-muted-foreground">{String.fromCharCode(65 + i)}</span>
        <input value={o} maxLength={500} onChange={e => setOptions(prev => prev.map((p, j) => (j === i ? e.target.value : p)))} className="h-10 flex-1 rounded-md border border-input bg-background px-3" placeholder={i < 2 ? 'Required' : 'Optional'} />
        {options.length > 2 && <Button type="button" size="icon" variant="ghost" aria-label="Remove option" onClick={() => { setOptions(prev => prev.filter((_, j) => j !== i)); setCorrect(c => (c === i ? 0 : c > i ? c - 1 : c)); }}><Trash2 /></Button>}
      </div>)}
      {options.length < 6 && <Button type="button" size="sm" variant="outline" onClick={() => setOptions(prev => [...prev, ''])}><Plus />Add option</Button>}
    </fieldset>}
    {kind === 'written' && <label className="block text-sm font-medium">Correct answer<input required value={written} maxLength={2000} onChange={e => setWritten(e.target.value)} className={input} />
      <span className="mt-1 block text-xs font-normal text-muted-foreground">Keep it short (a word or a few words). Capital letters, spaces and punctuation are ignored when marking.</span></label>}
    <label className="block text-sm font-medium">Explanation <span className="font-normal text-muted-foreground">(optional, shown after the test)</span><textarea value={explanation} maxLength={3000} onChange={e => setExplanation(e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-input bg-background p-3 text-[15px]" /></label>
    {error && <p role="status" className={`text-sm ${error.startsWith('Saved') ? 'text-emerald-700' : 'text-destructive'}`}>{error}</p>}
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled={busy}>{busy ? 'Saving…' : row ? 'Save changes' : 'Save question'}</Button>
      {!row && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={keepOpen} onChange={e => setKeepOpen(e.target.checked)} />Add another after saving</label>}
    </div>
  </form>;
}

function ImportQuestions({ labId, onDone }: { labId: string; onDone: (message: string) => Promise<void> }) {
  const [rows, setRows] = useState<CsvRowResult[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const good = (rows ?? []).filter(r => r.question);
  const bad = (rows ?? []).filter(r => r.error);

  function downloadTemplate() {
    const blob = new Blob(['\uFEFF' + csvTemplate], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'question-bank-template.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function read(file: File | undefined) {
    setError(''); setRows(null);
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) { setError('This is an Excel file. In Excel choose File → Save As → "CSV UTF-8 (Comma delimited)", then upload the .csv file.'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('The file is larger than 5 MB. Split it into smaller files.'); return; }
    setFileName(file.name);
    const parsed = questionsFromCsv(await file.text());
    if (parsed.length === 0) { setError('No questions found in this file. Check it uses the template columns.'); return; }
    if (parsed.length > 2000) { setError('At most 2000 questions per file. Split it into smaller files.'); return; }
    setRows(parsed);
  }

  async function save() {
    setBusy(true); setError('');
    const batch = good.map(r => ({ ...r.question!, lab_id: labId }));
    for (let i = 0; i < batch.length; i += 200) {
      const { error: saveError } = await supabase.from('lab_questions').insert(batch.slice(i, i + 200));
      if (saveError) { setBusy(false); setError(`Stopped after ${i} questions: ${saveError.message}. Fix the file and import the rest.`); return; }
    }
    setBusy(false);
    await onDone(`${batch.length} questions imported${bad.length ? ` (${bad.length} rows skipped)` : ''}. Students can use them now.`);
  }

  return <div className="space-y-4">
    <DialogHeader><DialogTitle>Import questions from Excel</DialogTitle><DialogDescription>Many questions at once, in four steps.</DialogDescription></DialogHeader>
    <ol className="list-decimal space-y-1 pl-5 text-sm">
      <li><Button variant="link" className="h-auto p-0" onClick={downloadTemplate}><Download size={14} />Download the template</Button> and open it in Excel.</li>
      <li>One question per row. For multiple choice fill option_a to option_d and put the correct letter (A, B, C or D) in <em>answer</em>. For a written answer leave the options empty.</li>
      <li>Save it: File → Save As → <strong>CSV UTF-8 (Comma delimited)</strong>.</li>
      <li>Upload the CSV file below, check the preview, then import.</li>
    </ol>
    <input ref={picker} type="file" accept=".csv,text/csv,.xlsx,.xls" className="sr-only" onChange={e => void read(e.target.files?.[0])} />
    <Button variant="outline" onClick={() => picker.current?.click()}><FileSpreadsheet />{fileName ? `Choose another file (${fileName})` : 'Choose CSV file'}</Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {rows && <div className="space-y-3">
      <p className="flex items-center gap-2 font-medium text-emerald-700"><CheckCircle2 size={18} />{good.length} questions ready to import</p>
      {bad.length > 0 && <div className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
        <p className="flex items-center gap-2 font-medium"><AlertTriangle size={16} />{bad.length} rows have problems and will be skipped:</p>
        <ul className="mt-1 max-h-32 list-disc overflow-y-auto pl-5">{bad.slice(0, 50).map(r => <li key={r.line}>Row {r.line}: {r.error}</li>)}</ul>
      </div>}
      {good.length > 0 && <div className="max-h-56 overflow-y-auto rounded-md border border-border"><table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-card"><tr><th className="p-2">Topic</th><th className="p-2">Level</th><th className="p-2">Question</th><th className="p-2">Answer</th></tr></thead>
        <tbody>{good.slice(0, 100).map(r => <tr key={r.line} className="border-t border-border"><td className="p-2">{r.question!.topic}</td><td className="p-2">{r.question!.difficulty}</td><td className="p-2">{r.question!.question}</td><td className="p-2">{r.question!.answer}</td></tr>)}</tbody>
      </table></div>}
      <Button disabled={busy || good.length === 0} onClick={() => void save()}><FileSpreadsheet />{busy ? 'Importing…' : `Import ${good.length} questions`}</Button>
    </div>}
  </div>;
}

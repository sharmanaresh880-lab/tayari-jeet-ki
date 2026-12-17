import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Play, Printer, RotateCcw, WifiOff, Shuffle, ListChecks, Sparkles, ArrowLeft, CloudUpload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import {
  buildPracticeTest, countChoices, defaultSettings, difficulties, gradeLabTest, matchingQuestions, minuteChoices, practiceTitle,
  questionTypes, toLabQuestion, topicCounts, type GeneratorSettings, type LabQuestion, type SubmitLabTest,
} from '@/lib/lab-practice';
import { submitLabTest } from '@/lib/lab-practice.functions';
import { ExamRunner, type ExamResult, type ExamSet } from './exam-runner';
import { labQuestionsKey } from './lab-question-manager';
import { usePortalLanguage } from './portal-language';

type Bank = { questions: LabQuestion[]; savedAt: string; offline: boolean };
const bankKey = (labId: string) => `tjk-lab-questions-${labId}`;
const pendingKey = (userId: string) => `tjk-pending-tests-${userId}`;
const settingsKey = (labId: string) => `tjk-practice-settings-${labId}`;

function readJson<T>(key: string): T | null {
  try { const raw = window.localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}
function writeJson(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: works for this visit only */ }
}

/**
 * The lab question bank, kept on this device after each successful load so practice keeps working
 * without internet. Hidden questions are never included.
 */
function useLabBank(labId: string) {
  return useQuery({
    queryKey: labQuestionsKey(labId, 'study'),
    // Short, so questions staff add show up the next time a student opens Practice Test.
    staleTime: 30 * 1000,
    retry: 1,
    queryFn: async ({ signal }): Promise<Bank> => {
      try {
        const { data, error } = await supabase.from('lab_questions').select('id, lab_id, topic, difficulty, question, options, answer, explanation').eq('lab_id', labId).eq('hidden', false).limit(5000).abortSignal(signal);
        if (error) throw error;
        const questions = (data ?? []).map(toLabQuestion).filter((q): q is LabQuestion => q !== null);
        const bank = { questions, savedAt: new Date().toISOString(), offline: false };
        writeJson(bankKey(labId), bank);
        return bank;
      } catch (error) {
        const saved = readJson<Bank>(bankKey(labId));
        if (saved?.questions) return { ...saved, offline: true };
        throw error;
      }
    },
  });
}

/** Students: build a test from their lab's question bank in seconds. No AI, no internet needed once loaded. */
export function PracticeGenerator({ userId, labId, labName, refresh }: { userId: string; labId: string; labName: string; refresh: () => Promise<void> }) {
  const { t } = usePortalLanguage();
  const bank = useLabBank(labId);
  const save = useServerFn(submitLabTest);
  const [settings, setSettings] = useState<GeneratorSettings>(() => ({ ...defaultSettings, ...(readJson<GeneratorSettings>(settingsKey(labId)) ?? {}) }));
  const [test, setTest] = useState<{ questions: LabQuestion[]; title: string; minutes: number; seed: number } | null>(null);
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(() => readJson<SubmitLabTest[]>(pendingKey(userId))?.length ?? 0);
  const [message, setMessage] = useState('');

  const questions = useMemo(() => bank.data?.questions ?? [], [bank.data]);
  const topics = useMemo(() => topicCounts(questions), [questions]);
  const available = matchingQuestions(questions, settings).length;
  const count = Math.min(settings.count, available);
  const update = (patch: Partial<GeneratorSettings>) => setSettings(prev => { const next = { ...prev, ...patch }; writeJson(settingsKey(labId), next); return next; });

  /** Scores taken offline wait on this device and are sent (and re-marked by the server) once online. */
  const flush = useCallback(async () => {
    const queue = readJson<SubmitLabTest[]>(pendingKey(userId)) ?? [];
    if (queue.length === 0 || !navigator.onLine) return;
    const left: SubmitLabTest[] = [];
    for (const item of queue) {
      try { await save({ data: item }); }
      catch (error) { if (!(error instanceof Error && /changed or removed/.test(error.message))) left.push(item); }
    }
    writeJson(pendingKey(userId), left);
    setPending(left.length);
    if (left.length < queue.length) await refresh();
  }, [userId, save, refresh]);

  useEffect(() => {
    void flush();
    const online = () => void flush();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [flush]);

  function start(list?: LabQuestion[], title?: string) {
    const seed = Date.now();
    const picked = list ?? buildPracticeTest(questions, settings, seed);
    if (picked.length === 0) { setMessage('No questions match. Choose more topics or another difficulty.'); return; }
    setMessage(''); setNote('');
    setTest({ questions: picked, title: title ?? practiceTitle(labName, settings, picked.length), minutes: list ? Math.max(5, picked.length) : settings.minutes, seed });
    window.scrollTo({ top: 0 });
  }

  async function grade(attemptId: string, answers: string[]): Promise<ExamResult> {
    const current = test!;
    const graded = gradeLabTest(current.questions, answers);
    const payload: SubmitLabTest = { attemptId, title: current.title, questionIds: current.questions.map(q => q.id), answers };
    try {
      if (!navigator.onLine) throw new Error('offline');
      await save({ data: payload });
      setNote('Your score is saved and shown in My Dashboard.');
    } catch (error) {
      if (error instanceof Error && /changed or removed/.test(error.message)) { setNote(error.message); }
      else {
        const queue = [...(readJson<SubmitLabTest[]>(pendingKey(userId)) ?? []), payload].slice(-50);
        writeJson(pendingKey(userId), queue); setPending(queue.length);
        setNote(navigator.onLine
          ? 'Your score could not be saved right now. It is kept on this device and will be sent automatically.'
          : 'You are offline. Your score is kept on this device and will be saved automatically when you are back online.');
      }
    }
    return { score: graded.score, total: graded.total, results: graded.results.map(r => ({ given: r.given, correct: r.correct, correctAnswer: r.correctAnswer })) };
  }

  if (test) {
    const set: ExamSet = {
      id: `practice-${test.seed}`, name: test.title, material_title: test.title, material_id: '', format: 'Practice', language: 'English', start_page: 0, end_page: 0,
      questions: test.questions.map(q => ({ question: q.question, answer: q.answer, options: q.options, explanation: q.explanation, sourcePage: 0, sourceQuote: '' })),
    };
    return <ExamRunner key={test.seed} set={set} onExit={() => setTest(null)} onFinished={refresh} grade={grade} savedNote={note}
      subtitle={test.minutes ? `${test.minutes} min time limit` : 'No time limit'}
      durationSeconds={test.minutes * 60}
      resultActions={result => {
        const wrong = test.questions.filter((_, i) => !result.results[i]?.correct);
        return <>
          {wrong.length > 0 && <Button onClick={() => start(wrong, `Retry wrong answers (${labName}): ${wrong.length} questions`)}><RotateCcw />Retry {wrong.length} wrong only</Button>}
          <Button variant="outline" onClick={() => start()}><Shuffle />New test, same settings</Button>
          <Button variant="outline" onClick={() => printPaper(test.title, labName, test.questions, true)}><Printer />Print with answers</Button>
          <Button variant="ghost" onClick={() => setTest(null)}><ArrowLeft />Change settings</Button>
        </>;
      }} />;
  }

  const chip = (active: boolean) => `min-h-10 rounded-full border px-3 text-sm transition-colors ${active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-accent'}`;
  return <section className="study-library space-y-5 text-foreground">
    <div className="rounded-xl border border-border bg-card px-5 py-4">
      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Sparkles className="text-primary" />{t('Practice Test')}</h1>
      <p className="mt-1 text-muted-foreground">Make your own test from the <strong className="text-foreground">{labName}</strong> question bank. Every test is different. It works without internet once the questions have loaded.</p>
    </div>

    {bank.data?.offline && <p className="flex items-center gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900"><WifiOff size={16} />You are offline. Using the questions saved on this device on {new Date(bank.data.savedAt).toLocaleString()}.</p>}
    {pending > 0 && <p className="flex items-center gap-2 rounded-md border border-border bg-card p-3 text-sm"><CloudUpload size={16} />{pending} test score{pending === 1 ? '' : 's'} waiting to be saved. They are sent automatically when you are online.<Button size="sm" variant="link" onClick={() => void flush()}>Send now</Button></p>}

    {bank.isPending && <p role="status">Loading your lab's questions…</p>}
    {bank.isError && <p role="alert">Could not load the question bank. Check your internet. <Button variant="link" onClick={() => void bank.refetch()}>Retry</Button></p>}
    {bank.isSuccess && questions.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">Your staff have not added questions for {labName} yet. Practice tests will appear here as soon as they do.</p>}

    {questions.length > 0 && <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6 rounded-xl border border-border bg-card p-5">
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">1</span>Topics</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(settings.topics.length === 0)} onClick={() => update({ topics: [] })}>All topics ({questions.length})</button>
            {topics.map(({ topic, count: n }) => { const on = settings.topics.includes(topic); return (
              <button key={topic} type="button" aria-pressed={on} className={chip(on)} onClick={() => update({ topics: on ? settings.topics.filter(x => x !== topic) : [...settings.topics, topic] })}>{topic} ({n})</button>); })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">2</span>Difficulty</legend>
          <div className="flex flex-wrap gap-2">{(['Mixed', ...difficulties] as const).map(d => <button key={d} type="button" className={chip(settings.difficulty === d)} onClick={() => update({ difficulty: d })}>{d}</button>)}</div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">3</span>Question type</legend>
          <div className="flex flex-wrap gap-2">{questionTypes.map(q => <button key={q} type="button" className={chip(settings.type === q)} onClick={() => update({ type: q })}>{q}</button>)}</div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">4</span>Number of questions</legend>
          <div className="flex flex-wrap items-center gap-2">
            {countChoices.map(n => <button key={n} type="button" disabled={n > available && n !== countChoices[0]} className={`${chip(settings.count === n)} disabled:opacity-40`} onClick={() => update({ count: n, minutes: settings.minutes === settings.count ? n : settings.minutes })}>{n}</button>)}
            <label className="flex items-center gap-2 text-sm">or<input type="number" min={1} max={200} value={settings.count} onChange={e => update({ count: Math.max(1, Math.min(200, Number(e.target.value) || 1)) })} className="h-10 w-20 rounded-md border border-input bg-background px-2" /></label>
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">5</span>Time limit</legend>
          <div className="flex flex-wrap gap-2">{minuteChoices.map(m => <button key={m} type="button" className={chip(settings.minutes === m)} onClick={() => update({ minutes: m })}>{m === 0 ? 'No limit' : `${m} min`}</button>)}</div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={settings.shuffleOptions} onChange={e => update({ shuffleOptions: e.target.checked })} />Shuffle the answer options</label>
      </div>

      <aside className="h-fit space-y-4 rounded-xl border-2 border-primary/40 bg-card p-5 lg:sticky lg:top-32">
        <p className="flex items-center gap-2 font-semibold"><ListChecks className="text-primary" size={18} />Your test</p>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Questions</dt><dd className="font-semibold">{count}{count < settings.count ? ` (only ${available} match)` : ''}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Topics</dt><dd className="max-w-40 truncate text-right font-semibold">{settings.topics.length === 0 ? 'All' : settings.topics.join(', ')}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Difficulty</dt><dd className="font-semibold">{settings.difficulty}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Time</dt><dd className="font-semibold">{settings.minutes ? `${settings.minutes} min` : 'No limit'}</dd></div>
        </dl>
        <Button className="h-12 w-full text-base" disabled={available === 0} onClick={() => start()}><Play />Start test</Button>
        <Button variant="outline" className="w-full" disabled={available === 0} onClick={() => printPaper(practiceTitle(labName, settings, count), labName, buildPracticeTest(questions, settings), false)}><Printer />Print a test paper</Button>
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        {available === 0 && <p className="text-sm text-muted-foreground">No questions match these choices. Pick more topics or another difficulty.</p>}
      </aside>
    </div>}
  </section>;
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Opens a clean printable paper (and answer key) in a new window. Works offline. */
function printPaper(title: string, labName: string, questions: LabQuestion[], withAnswers: boolean) {
  const win = window.open('', '_blank');
  if (!win) { window.alert('Allow pop-ups for this site to print the test.'); return; }
  const items = questions.map((q, i) => `<li><p class="q">${escapeHtml(q.question)}</p>${q.options.length
    ? `<ol class="opts" type="A">${q.options.map(o => `<li>${escapeHtml(o)}</li>`).join('')}</ol>`
    : '<div class="line"></div>'}${withAnswers ? `<p class="ans">Answer: ${escapeHtml(q.answer)}${q.explanation ? ` — ${escapeHtml(q.explanation)}` : ''}</p>` : ''}</li>`).join('');
  const key = withAnswers ? '' : `<section class="key"><h2>Answer key</h2><ol>${questions.map(q => `<li>${escapeHtml(q.options.length ? `${String.fromCharCode(65 + q.options.indexOf(q.answer))}. ${q.answer}` : q.answer)}</li>`).join('')}</ol></section>`;
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
    body{font-family:Inter,Arial,sans-serif;color:#111;margin:32px;font-size:14px}h1{font-size:20px;margin:0}header{border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:16px}
    .meta{display:flex;gap:24px;margin-top:8px;font-size:13px}.meta span{border-bottom:1px solid #999;min-width:160px;display:inline-block}
    ol.qs>li{margin-bottom:14px;page-break-inside:avoid}.q{font-weight:600;margin:0 0 4px;white-space:pre-wrap}.opts{margin:0;padding-left:22px}.line{border-bottom:1px solid #999;height:26px;width:70%}
    .ans{color:#065f46;margin:4px 0 0}.key{page-break-before:always}.key ol{columns:3}@media print{button{display:none}}
  </style></head><body><header><h1>${escapeHtml(title)}</h1><p>Tayari Jeet Ki · ${escapeHtml(labName)} · ${questions.length} questions</p>
  <div class="meta">Name: <span></span> Student ID: <span></span> Date: <span></span></div></header>
  <button onclick="window.print()">Print</button><ol class="qs">${items}</ol>${key}<script>setTimeout(function(){window.print()},300)</script></body></html>`);
  win.document.close();
}

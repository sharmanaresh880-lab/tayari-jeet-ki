import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ChevronLeft, ChevronRight, Send, Timer, RotateCcw, ArrowLeft, CheckCircle2, XCircle, BookOpen, Bookmark, Eraser } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePortalLanguage } from './portal-language';
import { ReadAloud } from './study-audio';
import { submitPracticeTest } from '@/lib/practice-test.functions';
import { setTitle } from '@/lib/question-sets';
import type { GradedQuestion } from '@/lib/practice-test';
import type { PracticeQuestion } from '@/lib/manual-questions';
import { isStudyLanguage, languageCodes, languageDirection } from '@/lib/study-languages';

export type ExamSet = { id: string; name?: string | null; material_title: string; material_id: string; format: string; language: string; start_page: number; end_page: number; questions: PracticeQuestion[] };
export type ExamResult = { score: number; total: number; results: GradedQuestion[] };
type Result = ExamResult;

/** The five question states of the NTA (NEET / JEE) computer-based test. */
export type QuestionStatus = 'not-visited' | 'not-answered' | 'answered' | 'marked' | 'answered-marked';

export const statusInfo: Record<QuestionStatus, { label: string; tile: string }> = {
  'not-visited': { label: 'Not visited', tile: 'rounded-md border border-slate-300 bg-slate-100 text-slate-700' },
  'not-answered': { label: 'Not answered', tile: 'rounded-md rounded-tl-xl rounded-tr-xl border border-red-500 bg-red-600 text-white' },
  answered: { label: 'Answered', tile: 'rounded-md rounded-bl-xl rounded-br-xl border border-emerald-500 bg-emerald-600 text-white' },
  marked: { label: 'Marked for review', tile: 'rounded-full border border-violet-400 bg-violet-600 text-white' },
  'answered-marked': { label: 'Answered & marked for review (will be evaluated)', tile: 'rounded-full border border-violet-400 bg-violet-600 text-white' },
};
const statusOrder: QuestionStatus[] = ['answered', 'not-answered', 'not-visited', 'marked', 'answered-marked'];

export function questionStatus(visited: boolean, answer: string, marked: boolean): QuestionStatus {
  const has = answer.trim() !== '';
  if (marked) return has ? 'answered-marked' : 'marked';
  if (has) return 'answered';
  return visited ? 'not-answered' : 'not-visited';
}

/** One minute per question, like NEET (200 min / 180 questions); at least 5 minutes. */
export const examSeconds = (questions: number) => Math.max(5, questions) * 60;

const clock = (seconds: number) => {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(s).padStart(2, '0')}`;
};

/** Splits "Complete the source excerpt (12):\n<sentence>" into its instruction and its sentence. */
function splitQuestion(text: string) {
  const [first, ...rest] = text.split('\n');
  return rest.length ? { prompt: first ?? '', body: rest.join('\n') } : { prompt: '', body: text };
}

function Tile({ status, number, current, onClick }: { status: QuestionStatus; number: number; current?: boolean; onClick?: () => void }) {
  const className = `relative flex h-10 w-10 items-center justify-center text-sm font-semibold ${statusInfo[status].tile} ${current ? 'ring-2 ring-orange-400 ring-offset-2 ring-offset-background' : ''}`;
  const tick = status === 'answered-marked' && <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-background bg-emerald-500" />;
  return onClick
    ? <button type="button" onClick={onClick} aria-label={`Question ${number}, ${statusInfo[status].label.toLowerCase()}`} aria-current={current || undefined} className={className}>{number}{tick}</button>
    : <span aria-hidden className={className}>{number}{tick}</span>;
}

/**
 * The exam screen. By default it marks a saved mock test on the server; practice tests from the lab
 * question bank pass their own grade function (marked in the browser, so it also works offline),
 * their own time limit (0 = no limit) and extra buttons for the result screen.
 */
export function ExamRunner({ set, onExit, onFinished, onSource, grade, subtitle, durationSeconds, resultActions, savedNote }: {
  set: ExamSet; onExit: () => void; onFinished: () => Promise<void>; onSource?: (page: number) => void;
  grade?: (attemptId: string, answers: string[]) => Promise<Result>; subtitle?: string; durationSeconds?: number;
  resultActions?: (result: Result) => ReactNode; savedNote?: string;
}) {
  const { t } = usePortalLanguage();
  const submit = useServerFn(submitPracticeTest);
  const total = set.questions.length;
  const duration = durationSeconds ?? examSeconds(total);
  const timed = duration > 0;
  const info = subtitle ?? `${set.format} · ${set.language} · pages ${set.start_page}–${set.end_page} · ${total} questions`;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>(() => Array(total).fill(''));
  const [visited, setVisited] = useState<boolean[]>(() => Array.from({ length: total }, (_, i) => i === 0));
  const [marked, setMarked] = useState<boolean[]>(() => Array(total).fill(false));
  const [attemptId, setAttemptId] = useState(() => crypto.randomUUID());
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);
  const [summary, setSummary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const autoSubmitted = useRef(false);

  useEffect(() => {
    if (result) return;
    const timer = window.setInterval(() => { const seconds = Math.floor((Date.now() - startedAt) / 1000); setElapsed(timed ? Math.min(duration, seconds) : seconds); }, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt, result, duration, timed]);

  const remaining = duration - elapsed;
  const statuses = answers.map((a, i) => questionStatus(visited[i] ?? false, a, marked[i] ?? false));
  const counts = Object.fromEntries(statusOrder.map(s => [s, statuses.filter(x => x === s).length])) as Record<QuestionStatus, number>;
  const answeredCount = counts.answered + counts['answered-marked'];
  const q = set.questions[index]!;
  const lang = isStudyLanguage(set.language) ? languageCodes[set.language] : 'en';
  const dir = isStudyLanguage(set.language) ? languageDirection(set.language) : 'ltr';
  const typed = q.options.length === 0;
  const last = index === total - 1;

  function go(next: number) {
    setVisited(prev => prev.map((v, i) => (i === next ? true : v)));
    setIndex(next); setSummary(false);
  }
  const answer = (value: string) => setAnswers(prev => prev.map((a, i) => (i === index ? value : a)));
  const setMark = (value: boolean) => setMarked(prev => prev.map((m, i) => (i === index ? value : m)));
  /** Save & Next clears a review mark, as in the NTA test; on the last question it opens the submit summary. */
  function saveAndNext() { setMark(false); if (last) setSummary(true); else go(index + 1); }
  function markAndNext() { setMark(true); if (last) setSummary(true); else go(index + 1); }

  async function finish() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const graded = grade ? await grade(attemptId, answers) : await submit({ data: { attemptId, setId: set.id, answers } });
      setResult(graded);
      window.scrollTo({ top: 0 });
      await onFinished();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not submit. Please try again.');
    } finally { setBusy(false); setSummary(false); }
  }

  useEffect(() => {
    if (timed && remaining <= 0 && !result && !autoSubmitted.current) { autoSubmitted.current = true; setMessage('Time is up. Your test was submitted automatically.'); void finish(); }
  });

  function retake() {
    setAnswers(Array(total).fill('')); setVisited(Array.from({ length: total }, (_, i) => i === 0)); setMarked(Array(total).fill(false));
    setIndex(0); setResult(null); setMessage(''); setSummary(false); autoSubmitted.current = false;
    setAttemptId(crypto.randomUUID()); setStartedAt(Date.now()); setElapsed(0);
  }

  if (result) {
    const percent = Math.round((result.score / result.total) * 100);
    const given = result.results.filter(r => r.given.trim() !== '').length;
    return <section className="study-library space-y-6 text-foreground">
      <div className="rounded-lg border border-border bg-card p-6 text-center">
        <p className="text-sm text-muted-foreground">{setTitle(set)} · {info}</p>
        <p className="mt-3 text-4xl font-bold text-primary">{result.score} / {result.total}</p>
        <p className="mt-1 text-lg">{percent}% · time taken {clock(elapsed)}</p>
        <div className="mx-auto mt-4 grid max-w-md grid-cols-3 gap-2 text-sm">
          <p className="rounded-md border border-emerald-500/50 p-2"><span className="block text-xl font-bold text-emerald-700">{result.score}</span>Correct</p>
          <p className="rounded-md border border-destructive/60 p-2"><span className="block text-xl font-bold text-destructive">{given - result.score}</span>Wrong</p>
          <p className="rounded-md border border-border p-2"><span className="block text-xl font-bold">{result.total - given}</span>Not answered</p>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{savedNote ?? 'Your score is saved and shown in My Dashboard.'}</p>
        {message && <p className="mt-1 text-sm text-amber-700">{message}</p>}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {resultActions?.(result)}
          <Button onClick={retake} variant={resultActions ? 'outline' : 'default'}><RotateCcw />Retake test</Button>
          <Button variant="outline" onClick={onExit}><ArrowLeft />Back to tests</Button>
        </div>
      </div>
      <h3 className="text-lg font-semibold">Answer review</h3>
      {set.questions.map((question, i) => { const r = result.results[i]!; const parts = splitQuestion(question.question); return (
        <article key={i} dir={dir} lang={lang} className={`break-words rounded-lg border p-4 ${r.correct ? 'border-emerald-500/50' : 'border-destructive/60'}`}>
          <p className="flex items-start gap-2 font-semibold">{r.correct ? <CheckCircle2 className="shrink-0 text-emerald-700" size={20} /> : <XCircle className="shrink-0 text-destructive" size={20} />}<span>{i + 1}. {parts.body}</span></p>
          <p className="mt-3 text-sm">Your answer: <span className={r.correct ? 'font-medium text-emerald-700' : 'font-medium text-destructive'}>{r.given.trim() || '(not answered)'}</span></p>
          {!r.correct && <p className="mt-1 text-sm">Correct answer: <span className="font-medium text-emerald-700">{r.correctAnswer}</span></p>}
          {question.explanation.trim() && <blockquote dir="ltr" lang="en" className="mt-3 border-l-2 border-border pl-3 text-sm text-muted-foreground">{question.explanation}</blockquote>}
          {onSource && question.sourcePage > 0 && <Button className="mt-2" size="sm" variant="ghost" onClick={() => onSource(question.sourcePage)}><BookOpen />{t('Source page / slide')} {question.sourcePage}</Button>}
        </article>); })}
    </section>;
  }

  const parts = splitQuestion(q.question);
  const lowTime = timed && remaining <= 60;
  return <section className="study-library space-y-4 text-foreground">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <div className="min-w-0">
        <h2 className="text-lg font-bold">{setTitle(set)}</h2>
        <p className="text-sm text-muted-foreground">{info}</p>
      </div>
      <p className={`flex items-center gap-2 rounded-md border px-3 py-2 font-mono ${lowTime ? 'border-destructive text-destructive' : 'border-border'}`} aria-label="Time left" role="timer"><Timer size={16} />{timed ? <>Time left {clock(remaining)}</> : <>Time {clock(elapsed)}</>}</p>
    </div>

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <article dir={dir} lang={lang} className="space-y-4 rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <p className="font-semibold">Question {index + 1} of {total}</p>
            {marked[index] && <span className="flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-800"><Bookmark size={12} />Marked for review</span>}
          </div>
          {parts.prompt && <p className="text-sm text-muted-foreground">{parts.prompt}</p>}
          <p className="whitespace-pre-wrap text-lg font-semibold leading-relaxed">{parts.body}</p>
          <ReadAloud text={[parts.body, ...q.options.map((o, j) => `${j + 1}. ${o}`)].join('. ')} languageCode={lang} />
          {!typed && <fieldset className="space-y-2"><legend className="sr-only">Choose one answer</legend>
            {q.options.map((option, j) => { const selected = answers[index] === option; return (
              <label key={option} className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 transition-colors ${selected ? 'border-primary bg-primary/10' : 'border-border hover:bg-accent'}`}>
                <input type="radio" name={`q-${index}`} value={option} checked={selected} onChange={() => answer(option)} className="h-4 w-4 accent-[var(--primary)]" />
                <span className="font-mono text-sm text-muted-foreground">({j + 1})</span><span>{option}</span>
              </label>); })}
          </fieldset>}
          {typed && <label className="block text-sm">Type your answer
            <input value={answers[index]} onChange={e => answer(e.target.value)} maxLength={500} autoComplete="off" className="mt-2 w-full rounded-md border border-input bg-background p-3 text-base"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveAndNext(); } }} />
            <span className="mt-1 block text-xs text-muted-foreground">Capital letters, spaces and punctuation don't matter.</span></label>}
        </article>

        <div className="flex flex-wrap gap-2">
          <Button className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={busy} onClick={saveAndNext}>{last ? <><Send />Save &amp; Submit</> : <>Save &amp; Next<ChevronRight /></>}</Button>
          <Button className="bg-violet-600 text-white hover:bg-violet-700" disabled={busy} onClick={markAndNext}><Bookmark />{last ? 'Mark for Review & Submit' : 'Mark for Review & Next'}</Button>
          <Button variant="outline" disabled={busy || !answers[index]} onClick={() => answer('')}><Eraser />Clear Response</Button>
          <Button variant="outline" disabled={index === 0 || busy} onClick={() => go(index - 1)}><ChevronLeft />Back</Button>
        </div>
        <p className="text-xs text-muted-foreground">Questions that are answered and marked for review are also evaluated.</p>
      </div>

      <aside className="space-y-4 rounded-lg border border-border bg-card p-4" aria-label="Question palette">
        <ul className="grid grid-cols-1 gap-2 text-xs">
          {statusOrder.map(s => <li key={s} className="flex items-center gap-2"><Tile status={s} number={counts[s]} /><span>{statusInfo[s].label}</span></li>)}
        </ul>
        <div className="border-t border-border pt-3">
          <p className="mb-2 text-sm font-semibold">Choose a question</p>
          <div className="flex max-h-72 flex-wrap gap-2 overflow-y-auto p-1">
            {statuses.map((s, i) => <Tile key={i} status={s} number={i + 1} current={i === index} onClick={() => go(i)} />)}
          </div>
        </div>
        <Button className="w-full" disabled={busy} onClick={() => setSummary(true)}><Send />Submit test</Button>
      </aside>
    </div>

    {summary && <div role="alertdialog" aria-label="Exam summary" className="space-y-4 rounded-lg border border-primary/40 bg-card p-5">
      <h3 className="text-lg font-semibold">Exam summary</h3>
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="border-b border-border text-left text-muted-foreground">
          <th className="p-2">Total questions</th><th className="p-2">Answered</th><th className="p-2">Not answered</th><th className="p-2">Marked for review</th><th className="p-2">Answered &amp; marked</th><th className="p-2">Not visited</th>
        </tr></thead>
        <tbody><tr className="text-lg font-semibold">
          <td className="p-2">{total}</td><td className="p-2 text-emerald-700">{counts.answered}</td><td className="p-2 text-red-700">{counts['not-answered']}</td>
          <td className="p-2 text-violet-700">{counts.marked}</td><td className="p-2 text-violet-700">{counts['answered-marked']}</td><td className="p-2">{counts['not-visited']}</td>
        </tr></tbody>
      </table></div>
      <p>{answeredCount} of {total} questions will be evaluated.{answeredCount < total ? ' Questions without an answer count as wrong.' : ''} Are you sure you want to submit?</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => void finish()}><Send />{busy ? 'Submitting…' : 'Yes, submit test'}</Button>
        <Button variant="outline" disabled={busy} onClick={() => setSummary(false)}>No, go back</Button>
      </div>
    </div>}
    <p role="status" className="text-sm text-destructive">{message}</p>

    <div className="border-t border-border pt-4">
      <Button variant="ghost" disabled={busy} onClick={onExit}><ArrowLeft />Leave test (answers are not saved)</Button>
    </div>
  </section>;
}

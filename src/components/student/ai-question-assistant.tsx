import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Bot, Sparkles, Trash2, Save, Wand2, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePortalLanguage } from './portal-language';
import { generateAiQuestions, refineAiQuestions, saveAiQuestionSet } from '@/lib/ai-questions.functions';
import { aiLimits, aiFormats, aiDifficulties, type AiFormat } from '@/lib/ai-questions';
import type { PracticeQuestion } from '@/lib/manual-questions';
import type { StudyMaterial } from '@/lib/study-materials';
import { studyLanguages, languageLabels, isStudyLanguage, languageDirection, languageCodes, type StudyLanguage } from '@/lib/study-languages';
import { mockTestTopics } from '@/lib/student-quiz';
import { matchesMockTopic } from '@/lib/mock-test-materials';

type Props = { userId: string; manuals: StudyMaterial[]; mode: 'bank' | 'test'; onSaved: (setId: string) => void; onRead: (material: StudyMaterial, page?: number) => void };
type Difficulty = (typeof aiDifficulties)[number];

const inputClass = 'mt-2 w-full rounded-md border border-input bg-card p-3 text-foreground';
const suggestions = ['Make them harder', 'Add more safety questions', 'Use simpler language', 'Turn them into scenario-based questions'];

export function AiQuestionAssistant({ userId, manuals, mode, onSaved, onRead }: Props) {
  const { t } = usePortalLanguage();
  const client = useQueryClient();
  const generate = useServerFn(generateAiQuestions);
  const refine = useServerFn(refineAiQuestions);
  const save = useServerFn(saveAiQuestionSet);

  const readable = useMemo(() => manuals.filter(m => ['PDF', 'PPTX'].includes(m.type) && (m.sections?.length ?? 0) > 0), [manuals]);
  const [topic, setTopic] = useState<string>(mockTestTopics[0]);
  const eligible = mode === 'test' ? readable.filter(m => matchesMockTopic(m, topic)) : readable;
  const [manualId, setManualId] = useState(eligible[0]?.id ?? '');
  const material = eligible.find(m => m.id === manualId);
  const total = material?.sections?.length ?? 1;
  // Typed text, so boxes can be cleared without showing 0 or leading zeros.
  const [startText, setStartText] = useState('1');
  const [endText, setEndText] = useState(String(Math.min(10, total)));
  const [countText, setCountText] = useState('10');
  const start = Number(startText) || 0; const end = Number(endText) || 0; const count = Number(countText) || 0;
  const setStart = (n: number) => setStartText(String(n)); const setEnd = (n: number) => setEndText(String(n));
  const digits = (value: string) => value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 4);
  const [format, setFormat] = useState<AiFormat>('MCQ');
  const [difficulty, setDifficulty] = useState<Difficulty>('Mixed');
  const [language, setLanguage] = useState<StudyLanguage>('English');
  const [instructions, setInstructions] = useState('');
  const [feedback, setFeedback] = useState('');

  const [draft, setDraft] = useState<PracticeQuestion[] | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'' | 'generate' | 'refine' | 'save'>('');
  const [message, setMessage] = useState('');
  const [saveId, setSaveId] = useState<string | null>(null);

  const pageCount = end - start + 1;
  const rangeOk = start >= 1 && end <= total && end >= start && pageCount <= aiLimits.maxPages;
  const countOk = count >= aiLimits.minQuestions && count <= aiLimits.maxQuestions;
  const request = { materialId: manualId, startPage: start, endPage: end, count, format, language, difficulty, instructions };

  function pickManual(id: string) {
    const next = readable.find(m => m.id === id);
    setManualId(id); setStart(1); setEnd(Math.min(10, next?.sections?.length ?? 1)); setDraft(null); setNote(''); setMessage('');
  }

  function applyResult(result: { questions: PracticeQuestion[]; dropped: number; note: string }) {
    setDraft(result.questions); setNote(result.note); setSaveId(null);
    setMessage(result.dropped > 0
      ? `${result.dropped} question(s) were removed because their quote could not be found on the cited page.`
      : '');
  }

  async function run(kind: 'generate' | 'refine') {
    if (!rangeOk || !countOk || !material) return;
    setBusy(kind); setMessage(kind === 'generate' ? `The AI assistant is reading pages ${start}–${end} and writing questions. This can take a minute…` : 'The AI assistant is updating your draft…');
    try {
      const result = kind === 'generate'
        ? await generate({ data: request })
        : await refine({ data: { ...request, draft: draft ?? [], feedback } });
      applyResult(result);
      if (kind === 'refine') setFeedback('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The AI assistant could not finish. Please retry.');
    } finally { setBusy(''); }
  }

  async function saveDraft() {
    if (!draft?.length) return;
    setBusy('save'); setMessage('Saving to your question bank…');
    const id = saveId ?? crypto.randomUUID(); setSaveId(id);
    try {
      await save({ data: { ...request, id, questions: draft } });
      await client.invalidateQueries({ queryKey: ['student-records', userId, 'manual-questions'] });
      setDraft(null); setNote(''); setSaveId(null); setMessage('');
      onSaved(id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save. Please retry.');
    } finally { setBusy(''); }
  }

  const disabled = busy !== '';
  return <section className="study-library space-y-5 text-foreground">
    <h2 className="flex items-center gap-2 text-xl font-bold"><Bot />{mode === 'test' ? 'Create Mock Test with the AI Assistant' : 'Build Question Bank with the AI Assistant'}</h2>
    <p className="text-sm text-muted-foreground">Pick manual pages and tell the assistant what you need. It writes a draft from those pages only; you review it, ask for changes, then save. Limit: {aiLimits.requestsPerDay} AI requests per day.</p>

    <form className="space-y-4" onSubmit={e => { e.preventDefault(); void run('generate'); }}>
      <fieldset disabled={disabled} className="space-y-4">
        {mode === 'test' && <label className="block text-sm">{t('Mock Test Topic')}<select className={inputClass} value={topic} onChange={e => { setTopic(e.target.value); const first = readable.find(m => matchesMockTopic(m, e.target.value)); pickManual(first?.id ?? ''); }}>{mockTestTopics.map(item => <option key={item} value={item}>{t(item)}</option>)}</select></label>}
        <label className="block text-sm">{t('Uploaded manual')}<select className={inputClass} value={manualId} onChange={e => pickManual(e.target.value)}>
          {eligible.length === 0 && <option value="">{t('No qualifying manual')}</option>}
          {eligible.map(m => <option key={m.id} value={m.id}>{t(m.title)} ({m.sections?.length} {m.type === 'PPTX' ? 'slides' : 'pages'})</option>)}
        </select></label>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <label className="text-sm">{t('From page / slide')}<span className="text-muted-foreground"> (1–{total})</span><input type="text" inputMode="numeric" required value={startText} onChange={e => setStartText(digits(e.target.value))} className={inputClass} /></label>
          <label className="text-sm">{t('To page / slide')}<span className="text-muted-foreground"> (last: {total})</span><input type="text" inputMode="numeric" required value={endText} onChange={e => setEndText(digits(e.target.value))} className={inputClass} /></label>
          <label className="text-sm">{t('Questions')}<span className="text-muted-foreground"> ({aiLimits.minQuestions}–{aiLimits.maxQuestions})</span><input type="text" inputMode="numeric" required value={countText} onChange={e => setCountText(digits(e.target.value))} className={inputClass} /></label>
          <label className="text-sm">{t('Format')}<select className={inputClass} value={format} onChange={e => { const v = e.target.value; if ((aiFormats as readonly string[]).includes(v)) setFormat(v as AiFormat); }}>{aiFormats.map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="text-sm">Difficulty<select className={inputClass} value={difficulty} onChange={e => setDifficulty(e.target.value as Difficulty)}>{aiDifficulties.map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="text-sm">{t('Language')}<select className={inputClass} value={language} onChange={e => { if (isStudyLanguage(e.target.value)) setLanguage(e.target.value); }}>{studyLanguages.map(v => <option key={v} value={v}>{languageLabels[v]}</option>)}</select></label>
        </div>
        <p className="text-xs text-muted-foreground">{pageCount > 0 ? pageCount : 0} of max {aiLimits.maxPages} pages · {aiLimits.minQuestions}–{aiLimits.maxQuestions} questions{!rangeOk && ` · choose pages 1–${total}, at most ${aiLimits.maxPages} at a time`}</p>
        <label className="block text-sm">What should the assistant focus on? (optional)<textarea maxLength={1000} value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="e.g. Focus on TCP calibration and safety. Make questions like the final assessment." className={`${inputClass} min-h-20`} /></label>
        <Button disabled={!rangeOk || !countOk || !material}><Sparkles />{busy === 'generate' ? 'Writing questions…' : draft ? 'Start a new draft' : 'Ask AI to create questions'}</Button>
      </fieldset>
    </form>

    <p role="status" className="text-sm text-muted-foreground">{message}</p>

    {draft && <section className="space-y-4 border-t border-border pt-5">
      {note && <div className="flex gap-3 rounded-lg border border-primary/40 bg-primary/10 p-4 text-sm"><Bot className="shrink-0 text-primary" size={20} /><p>{note}</p></div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Draft: {draft.length} {format} question{draft.length === 1 ? '' : 's'} · {material?.title} pages {start}–{end}</h3>
        <Button disabled={disabled || draft.length === 0} onClick={() => void saveDraft()}><Save />{busy === 'save' ? 'Saving…' : mode === 'test' ? 'Save mock test' : 'Save to question bank'}</Button>
      </div>
      {draft.length === 0 && <p role="alert">No usable questions were produced. Try other pages or ask for fewer questions.</p>}
      {draft.map((q, i) => <article key={`${i}-${q.question}`} dir={languageDirection(language)} lang={languageCodes[language]} className="break-words rounded-lg border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="font-semibold">{i + 1}. {q.question}</p>
          <Button size="icon" variant="ghost" aria-label={`Remove question ${i + 1}`} title="Remove this question" disabled={disabled} onClick={() => setDraft(draft.filter((_, j) => j !== i))}><Trash2 /></Button>
        </div>
        {q.options.length > 0 && <ul className="mt-3 list-inside list-disc space-y-1 text-sm">{q.options.map(o => <li key={o} className={o === q.answer ? 'font-semibold text-primary' : ''}>{o}</li>)}</ul>}
        <details className="mt-3 text-sm"><summary className="cursor-pointer text-primary">{t('Show answer and explanation')}</summary>
          <p className="mt-3 font-medium">{q.answer}</p><p className="mt-2">{q.explanation}</p>
          <blockquote dir="ltr" lang="en" className="mt-3 border-l-2 border-border pl-3 text-muted-foreground">{q.sourceQuote}</blockquote>
        </details>
        <Button className="mt-2" variant="ghost" size="sm" disabled={!material} onClick={() => { if (material) onRead(material, q.sourcePage); }}><BookOpen />{t('Source page / slide')} {q.sourcePage}</Button>
      </article>)}

      <form className="space-y-3 rounded-lg border border-border p-4" onSubmit={e => { e.preventDefault(); void run('refine'); }}>
        <label className="block text-sm font-medium">Ask the assistant to change this draft
          <textarea maxLength={1000} value={feedback} onChange={e => setFeedback(e.target.value)} disabled={disabled} placeholder="e.g. Replace question 3, and add two questions about payload settings." className={`${inputClass} min-h-20`} /></label>
        <div className="flex flex-wrap gap-2">{suggestions.map(s => <Button key={s} type="button" size="sm" variant="outline" disabled={disabled} onClick={() => setFeedback(s)}>{s}</Button>)}</div>
        <Button disabled={disabled || feedback.trim().length < 3 || draft.length === 0}><Wand2 />{busy === 'refine' ? 'Updating…' : 'Update draft'}</Button>
      </form>
    </section>}
  </section>;
}

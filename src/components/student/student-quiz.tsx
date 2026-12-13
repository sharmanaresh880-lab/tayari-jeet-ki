import { usePortalLanguage } from '@/components/student/portal-language';
import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { quizQuestions, quizTopic } from '@/lib/student-quiz';
import { submitStudentQuiz } from '@/lib/student-records.functions';
import {MicrophoneInput,ReadAloud} from './study-audio';
import {spokenOption} from '@/lib/study-audio';
export function StudentQuiz({ refresh }: { refresh: () => Promise<void> }) {
  const {t} = usePortalLanguage();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const submit = useServerFn(submitStudentQuiz);
  async function finish() {
    setBusy(true); setMessage('');
    const id = attemptId ?? crypto.randomUUID(); setAttemptId(id);
    try { const saved = await submit({ data: { id, answers } }); setResult(saved); await refresh(); setMessage('Quiz score saved'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save quiz. Please retry.'); }
    finally { setBusy(false); }
  }
  return <section className="study-library space-y-5 text-foreground">
    <h2 className="text-xl font-bold">{t('Appear for Mock Test')}</h2><p className="text-muted-foreground">{t(quizTopic)}</p>
    {quizQuestions.map((q, i) => <fieldset key={q.id} disabled={busy || result !== null} className="space-y-2 border-b border-border pb-5"><legend className="mb-3 font-semibold">Q{i + 1}. {t(q.q)}</legend><ReadAloud text={[t(q.q),...q.options.map((o,j)=>`${j+1}. ${t(o)}`)].join('. ')}/>{q.options.map(option => <label key={option} className="flex items-center gap-3 rounded-md border border-border p-3"><input type="radio" name={q.id} value={option} checked={answers[q.id] === option} onChange={() => { setAnswers({ ...answers, [q.id]: option }); setAttemptId(null); }} />{t(option)}</label>)}<MicrophoneInput disabled={busy||result!==null} onTranscript={text=>{const index=spokenOption(text,q.options.map(o=>t(o)));const option=q.options[index];if(option){setAnswers(previous=>({...previous,[q.id]:option}));setAttemptId(null);}else setMessage('Voice answer was not matched. Choose an option or say its number.');}}/>{result && <p className="text-sm text-muted-foreground">{t('Correct answer')}: {t(q.answer)}</p>}</fieldset>)}
    {result ? <div className="space-y-3"><p className="text-xl font-bold">{t('Score')}: {result.score} / {result.total} ({Math.round(result.score / result.total * 100)}%)</p><Button onClick={() => { setResult(null); setAnswers({}); setAttemptId(null); setMessage(''); }}>{t('Try again')}</Button></div> : <Button disabled={busy || quizQuestions.some(q => !answers[q.id])} onClick={() => void finish()}>{busy ? t('Saving…') : t('Submit quiz')}</Button>}
    <p role="status" className="text-sm text-muted-foreground">{t(message)}</p>
  </section>;
}

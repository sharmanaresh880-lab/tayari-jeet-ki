import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, Play, Plus, RefreshCw, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { practiceQuestionSchema } from '@/lib/manual-questions';
import { setTitle } from '@/lib/question-sets';
import type { StudyMaterial } from '@/lib/study-materials';
import { usePortalLanguage } from './portal-language';
import { ExamRunner, type ExamSet } from './exam-runner';

type Attempt = Database['public']['Tables']['quiz_attempts']['Row'];

export function questionSetsQueryKey(userId: string) {
  return ['student-records', userId, 'manual-questions'];
}

/** Lists the student's own saved question sets as tests; a newly created set opens straight into the exam. */
export function MockTestCenter({ userId, attempts, manuals, openSetId, onOpenSet, refresh, onCreate, onRead }: {
  userId: string; attempts: Attempt[]; manuals: StudyMaterial[]; openSetId: string | null; onOpenSet: (id: string | null) => void;
  refresh: () => Promise<void>; onCreate: () => void; onRead: (material: StudyMaterial, page?: number) => void;
}) {
  const { t } = usePortalLanguage();
  const sets = useQuery({ queryKey: questionSetsQueryKey(userId), queryFn: async ({ signal }) => {
    const { data, error } = await supabase.from('manual_question_sets').select().eq('user_id', userId).order('created_at', { ascending: false }).limit(100).abortSignal(signal);
    if (error) throw new Error('Unable to load your tests.');
    return data;
  } });

  const tests: (ExamSet & { created_at: string; generator: string })[] = (sets.data ?? []).flatMap(s => {
    if (s.status !== 'completed') return [];
    const parsed = practiceQuestionSchema.array().safeParse(s.questions);
    return parsed.success && parsed.data.length > 0 ? [{ ...s, questions: parsed.data }] : [];
  });
  const bestFor = (setId: string) => {
    const mine = attempts.filter(a => (a.answers as { setId?: string } | null)?.setId === setId);
    return mine.length ? { best: Math.max(...mine.map(a => Math.round((a.score / a.total) * 100))), count: mine.length } : null;
  };

  const open = tests.find(s => s.id === openSetId);
  if (open) {
    const material = manuals.find(m => m.id === open.material_id);
    return <ExamRunner key={open.id} set={open} onExit={() => onOpenSet(null)} onFinished={refresh} onSource={page => { if (material) onRead(material, page); }} />;
  }
  if (openSetId && (sets.isPending || sets.isFetching)) return <p role="status" className="text-foreground">Opening your test…</p>;

  return <section className="study-library space-y-5 text-foreground">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold"><ClipboardCheck />{t('Appear for Mock Test')}</h2>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void sets.refetch()}><RefreshCw />Refresh</Button><Button onClick={onCreate}><Plus />{t('Create Mock Test')}</Button></div>
    </div>
    <p className="text-sm text-muted-foreground">Every question set you create is saved in your Question Bank and listed here. Start one to answer it like an exam: one question at a time, then submit to see your score and the correct answers.</p>

    {sets.isPending && <p role="status">Loading your tests…</p>}
    {sets.isError && <p role="alert">Unable to load your tests. <Button variant="link" onClick={() => void sets.refetch()}>Retry</Button></p>}
    {sets.isSuccess && tests.length === 0 && <div className="rounded-lg border border-dashed border-border p-6 text-center"><p className="mb-3">You have no saved tests yet.</p><Button onClick={onCreate}><Plus />{t('Create Mock Test')}</Button></div>}
    {tests.map(s => { const stats = bestFor(s.id); return (
      <article key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
        <div className="min-w-0">
          <p className="break-words font-semibold">{t(setTitle(s))}</p>{s.name && <p className="text-xs text-muted-foreground">From {t(s.material_title)}</p>}
          <p className="text-sm text-muted-foreground">{s.questions.length} {s.format} questions · {s.language} · pages {s.start_page}–{s.end_page} · created {new Date(s.created_at).toLocaleDateString()}{s.generator === 'ai' ? ' · AI assistant' : ''}</p>
          {stats && <p className="mt-1 flex items-center gap-1 text-sm text-primary"><Trophy size={14} />Best {stats.best}% · taken {stats.count} time{stats.count === 1 ? '' : 's'}</p>}
        </div>
        <Button onClick={() => onOpenSet(s.id)}><Play />{stats ? 'Take again' : 'Start test'}</Button>
      </article>); })}
  </section>;
}

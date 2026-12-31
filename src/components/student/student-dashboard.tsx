import { usePortalLanguage } from '@/components/student/portal-language';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import type { StudyMaterial } from '@/lib/study-materials';
type MaterialRecord = Database['public']['Tables']['student_materials']['Row'];
type Attempt = Database['public']['Tables']['quiz_attempts']['Row'];

const percent = (a: Attempt) => Math.round((a.score / a.total) * 100);
const scoreChip = (p: number) => (p >= 70 ? 'bg-emerald-100 text-emerald-800' : p >= 40 ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800');

/**
 * `books` is every built-in manual (progress from any lab counts); `readable` are the ones the current lab
 * shows, which can be reopened. Staff files, notes and links are saved as "lab:<id>" and looked up here.
 */
export function StudentDashboard({ materials, attempts, books, readable = books, onRead, onOpenLab }: { materials: MaterialRecord[]; attempts: Attempt[]; books: StudyMaterial[]; readable?: StudyMaterial[]; onRead: (book: StudyMaterial) => void; onOpenLab?: (contentId: string) => void }) {
  const {t} = usePortalLanguage();
  const labIds = materials.filter(r => r.material_id.startsWith('lab:')).map(r => r.material_id.slice(4));
  const labItems = useQuery({
    queryKey: ['student-records', 'dashboard-lab-items', [...labIds].sort().join(',')],
    enabled: labIds.length > 0,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('lab_content').select('id, title, kind').in('id', labIds.slice(0, 300)).abortSignal(signal);
      if (error) throw new Error('Unable to load your study progress.');
      return data;
    },
  });
  const labItem = (record: MaterialRecord) => record.material_id.startsWith('lab:') ? labItems.data?.find(c => c.id === record.material_id.slice(4)) : undefined;
  // Count progress on built-in manuals and on staff material that still exists (deleted items drop out).
  materials = materials.filter(record => books.some(book => book.id === record.material_id) || !!labItem(record));
  const best = attempts.length ? Math.max(...attempts.map(percent)) : 0;
  const tiles: [string, string | number, boolean][] = [
    ['Materials started', materials.length, false],
    ['Completed', materials.filter(m => m.completed).length, false],
    ['Saved notes', materials.filter(m => (m.note ?? '').trim()).length, false],
    ['Best quiz score', `${best}%`, true],
  ];
  return <section className="space-y-5 text-foreground" aria-label={t('My Dashboard')}>
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {tiles.map(([label, value, highlight]) => <div key={label} className={`rounded-xl border p-4 ${highlight ? 'border-primary/30 bg-accent' : 'border-border bg-card'}`}>
        <dt className={`text-sm ${highlight ? 'text-accent-foreground' : 'text-muted-foreground'}`}>{t(label)}</dt>
        <dd className={`mt-1 text-3xl font-bold ${highlight ? 'text-primary' : ''}`}>{value}</dd>
      </div>)}
    </dl>

    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <h2 className="px-5 pb-2 pt-4 text-base font-semibold">{t('Quiz history')}</h2>
        {!attempts.length ? <p className="px-5 pb-5 text-sm text-muted-foreground">{t('No completed quizzes yet.')}</p> :
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr className="border-b border-border text-xs text-muted-foreground"><th scope="col" className="px-5 py-2.5 font-semibold">{t('Quiz')}</th><th scope="col" className="px-3 py-2.5 font-semibold">{t('Score')}</th><th scope="col" className="px-5 py-2.5 font-semibold">{t('Date')}</th></tr></thead>
            <tbody>{attempts.map(a => <tr key={a.id} className="border-b border-border last:border-0">
              <th scope="row" className="px-5 py-3 font-medium">{t(a.topic)}</th>
              <td className="whitespace-nowrap px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${scoreChip(percent(a))}`}>{a.score} / {a.total} ({percent(a)}%)</span></td>
              <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">{new Date(a.created_at).toLocaleString()}</td>
            </tr>)}</tbody>
          </table></div>}
        {attempts.length === 100 && <p className="px-5 pb-4 text-sm text-muted-foreground">{t('Showing your latest 100 attempts.')}</p>}
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">{t('Continue studying')}</h2>
        {!materials.length && <p className="text-sm text-muted-foreground">{t('No saved study progress yet.')}</p>}
        {materials.map(record => { const item = labItem(record);
          if (item) return <div key={record.material_id} className="space-y-1.5">
            <p className="break-words text-sm font-semibold">{item.title}</p>
            <div className="h-1.5 rounded-full bg-muted" role="progressbar" aria-label={`${item.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={record.completed ? 100 : 30}><div className="h-1.5 rounded-full bg-primary" style={{ width: record.completed ? '100%' : '30%' }} /></div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>{record.completed ? t('Completed') : t('Started')}{(record.note ?? '').trim() ? ' · Note saved' : ''} · {new Date(record.updated_at).toLocaleDateString()}</span>
              {onOpenLab && <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onOpenLab(item.id)}>{item.kind === 'link' ? t('Open in Study Material') : t('Open again')}</Button>}
            </div>
          </div>;
          const book = books.find(b => b.id === record.material_id); if (!book) return null;
          const total = book.sections?.length || book.pages || 1; const page = record.page_index + 1;
          const done = record.completed ? 100 : Math.min(100, Math.round((page / total) * 100));
          return <div key={record.material_id} className="space-y-1.5">
            <p className="break-words text-sm font-semibold">{t(book.title)}</p>
            <div className="h-1.5 rounded-full bg-muted" role="progressbar" aria-label={`${book.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}><div className="h-1.5 rounded-full bg-primary" style={{ width: `${done}%` }} /></div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>{record.completed ? t('Completed') : `${t(book.type === 'PPTX' ? 'Slide' : 'Page')} ${page} / ${total}`}{(record.note ?? '').trim() ? ' · Note saved' : ''}</span>
              {readable.some(b => b.id === book.id) ? <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onRead(book)}>{t('Continue reading')}</Button> : <span className="text-xs">{t('Another lab')}</span>}
            </div>
          </div>; })}
      </section>
    </div>
  </section>;
}

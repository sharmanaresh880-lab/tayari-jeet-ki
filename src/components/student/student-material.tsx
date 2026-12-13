import { usePortalLanguage } from '@/components/student/portal-language';
import { useRef, useState } from 'react';
import { Save, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StudyMaterialReader } from '@/components/study-material-reader';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import type { StudyMaterial } from '@/lib/study-materials';
import { clampPage } from '@/lib/student-quiz';
import { MicrophoneInput,ReadAloud } from './study-audio';
import {appendDictation} from '@/lib/study-audio';
type MaterialRecord = Database['public']['Tables']['student_materials']['Row'];
export function StudentMaterial({ material, userId, record, refresh, initialPage }: { material: StudyMaterial; userId: string; record?: MaterialRecord; initialPage?: number; refresh: () => Promise<void> }) {
  const {t} = usePortalLanguage();
  const [page, setPage] = useState(clampPage(initialPage ? initialPage - 1 : record?.page_index ?? 0, material.sections?.length ?? 1));
  const [note, setNote] = useState(record?.note ?? '');
  const [completed, setCompleted] = useState(record?.completed ?? false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const queue = useRef(Promise.resolve());
  async function persist(patch: { page_index?: number; note?: string; completed?: boolean }, success: string) {
    setSaving(true); setMessage('Saving…');
    const save = queue.current.then(async () => {
      const { error } = await supabase.from('student_materials').upsert({ user_id: userId, material_id: material.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id,material_id', defaultToNull: false });
      if (error) throw error;
      await refresh();
    });
    queue.current = save.catch(() => {});
    try { await save; setMessage(success); } catch { setMessage('Not saved. Please retry before leaving.'); } finally { setSaving(false); }
  }
  return <div className="study-library space-y-4 text-foreground">
    <StudyMaterialReader material={material} pageIndex={page} onPageChange={next => { setPage(next); void persist({ page_index: next }, 'Reading progress saved'); }} />
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" disabled={saving} onClick={() => void persist({ page_index: page }, 'Reading progress saved')}><Save />{t('Save progress')}</Button>
      <Button variant={completed ? 'secondary' : 'outline'} disabled={saving} onClick={async () => { const next = !completed; setCompleted(next); await persist({ completed: next, page_index: page }, next ? 'Material completed' : 'Marked in progress'); }}><CheckCircle2 />{completed ? t('Completed — mark in progress') : t('Mark completed')}</Button>
    </div>
    <label className="block text-sm font-medium">{t('My Highlight Note')}<textarea maxLength={20000} value={note} onChange={e => setNote(e.target.value)} className="mt-2 min-h-24 w-full rounded-md border border-input bg-card p-3" /></label>
    <MicrophoneInput disabled={saving} onTranscript={text=>setNote(previous=>appendDictation(previous,text))}/>
    <ReadAloud text={note}/>
    <Button disabled={saving} onClick={() => void persist({ note, page_index: page, completed }, 'Note saved')}><Save />{t('Save note')}</Button>
    <p role="status" className="text-sm text-muted-foreground">{t(message)}</p>
  </div>;
}

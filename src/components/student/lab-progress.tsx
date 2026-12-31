import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

type MaterialRecord = Database['public']['Tables']['student_materials']['Row'];

/** Progress records for staff-added material use this id, so they never clash with built-in manuals. */
export const labProgressId = (contentId: string) => `lab:${contentId}`;

/** Saves that a student opened a staff file, note or link (counts as "started" on the dashboard). */
export async function markOpened(userId: string, contentId: string, existing: MaterialRecord | undefined, refresh: () => Promise<void>) {
  const { error } = await supabase.from('student_materials').upsert(
    { user_id: userId, material_id: labProgressId(contentId), updated_at: new Date().toISOString(), ...(existing ? {} : { page_index: 0 }) },
    { onConflict: 'user_id,material_id', defaultToNull: false });
  if (!error) await refresh();
}

/** "Mark completed" and a personal note for a staff file or note, shown under it. */
export function LabProgress({ userId, contentId, record, refresh }: { userId: string; contentId: string; record?: MaterialRecord; refresh: () => Promise<void> }) {
  const [completed, setCompleted] = useState(record?.completed ?? false);
  const [note, setNote] = useState(record?.note ?? '');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const opened = useRef(false);
  useEffect(() => { if (!opened.current) { opened.current = true; void markOpened(userId, contentId, record, refresh); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(patch: { completed?: boolean; note?: string }, done: string) {
    setSaving(true); setMessage('Saving…');
    const { error } = await supabase.from('student_materials').upsert(
      { user_id: userId, material_id: labProgressId(contentId), ...patch, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,material_id', defaultToNull: false });
    setSaving(false);
    if (error) { setMessage('Not saved. Please try again.'); return; }
    setMessage(done); await refresh();
  }

  return <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
    <div className="flex flex-wrap items-center gap-3">
      <Button variant={completed ? 'secondary' : 'outline'} disabled={saving} onClick={() => { const next = !completed; setCompleted(next); void save({ completed: next }, next ? 'Marked completed' : 'Marked in progress'); }}>
        <CheckCircle2 />{completed ? 'Completed — mark in progress' : 'Mark completed'}
      </Button>
      <span role="status" className="text-sm text-muted-foreground">{message}</span>
    </div>
    <label className="block text-sm font-medium">My note
      <textarea maxLength={20000} value={note} onChange={e => setNote(e.target.value)} className="mt-1 min-h-20 w-full rounded-md border border-input bg-card p-2" placeholder="Write what you learned or want to remember" />
    </label>
    <Button size="sm" disabled={saving} onClick={() => void save({ note }, 'Note saved')}><Save />Save note</Button>
  </div>;
}

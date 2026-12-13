import { usePortalLanguage } from '@/components/student/portal-language';
import { useState } from 'react';
import { Save, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { Role } from '@/lib/roles';
export function StudentProfile({ userId, role, initialName, initialId, refresh }: { userId: string; role: Role; initialName: string; initialId: string; refresh: () => Promise<void> }) {
  const label = role === 'student' ? 'Student' : role === 'staff' ? 'Staff' : 'Admin';
  const {t} = usePortalLanguage();
  const [name, setName] = useState(initialName);
  const [studentId, setStudentId] = useState(initialId);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save() {
    setBusy(true); setMessage(t('Saving…'));
    try {
      const { error } = await supabase.from('profiles').update({ display_name: name.trim(), student_id: studentId.trim(), updated_at: new Date().toISOString() }).eq('id', userId);
      if (error) throw error;
      await refresh(); setMessage('Profile saved');
    } catch { setMessage('Profile not saved. Please retry.'); } finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-xl border border-border bg-card p-5 text-foreground">
    <h2 className="flex items-center gap-2 text-base font-semibold [&_svg]:size-5 [&_svg]:text-primary"><User />{t(`${label} profile`)}</h2>
    <form onSubmit={e => { e.preventDefault(); void save(); }} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">{t('Display name')}<input maxLength={100} value={name} onChange={e => setName(e.target.value)} className="mt-1.5 h-11 w-full rounded-md border border-input bg-card px-3" /></label><label className="text-sm font-medium">{t(`${label} ID`)}<input maxLength={100} value={studentId} onChange={e => setStudentId(e.target.value)} className="mt-1.5 h-11 w-full rounded-md border border-input bg-card px-3" /></label></div>
      <Button disabled={busy}><Save />{busy ? t('Saving…') : t('Save profile')}</Button><p role="status" className="text-sm text-muted-foreground">{t(message)}</p>
    </form>
  </section>;
}

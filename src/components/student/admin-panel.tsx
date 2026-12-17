import { Fragment, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Check, X, RefreshCw, Search, ChevronDown, ChevronRight, Users, UserCheck, Clock, FlaskConical } from 'lucide-react';
import { labLabel } from '@/lib/labs';
import { useLabs } from './lab-picker';
import { SchoolsLabsManager } from './schools-labs-manager';
import { ShareLinksPanel } from './share-links';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import type { StudyMaterial } from '@/lib/study-materials';

type Profile = Database['public']['Tables']['profiles']['Row'];
type Material = Database['public']['Tables']['student_materials']['Row'];
type Attempt = Database['public']['Tables']['quiz_attempts']['Row'];
type SetSummary = Pick<Database['public']['Tables']['manual_question_sets']['Row'], 'user_id' | 'generator' | 'created_at'>;

const ROW_LIMIT = 5000;
const date = (value: string) => new Date(value).toLocaleDateString();

export function AdminPanel({ adminId, adminLab, books, onOwnLabChanged }: { adminId: string; adminLab: string | null; books: StudyMaterial[]; onOwnLabChanged: () => Promise<void> }) {
  const client = useQueryClient();
  const key = ['student-records', adminId, 'admin-panel'];
  const data = useQuery({ queryKey: key, queryFn: async ({ signal }) => {
    const [profiles, materials, attempts, sets] = await Promise.all([
      supabase.from('profiles').select().order('created_at', { ascending: false }).limit(ROW_LIMIT).abortSignal(signal),
      supabase.from('student_materials').select().limit(ROW_LIMIT).abortSignal(signal),
      supabase.from('quiz_attempts').select().order('created_at', { ascending: false }).limit(ROW_LIMIT).abortSignal(signal),
      supabase.from('manual_question_sets').select('user_id, generator, created_at').limit(ROW_LIMIT).abortSignal(signal),
    ]);
    const failed = [profiles, materials, attempts, sets].find(r => r.error);
    if (failed) throw new Error('Unable to load admin data.');
    return {
      profiles: (profiles.data ?? []) as Profile[], materials: (materials.data ?? []) as Material[], attempts: (attempts.data ?? []) as Attempt[],
      sets: (sets.data ?? []) as SetSummary[],
    };
  } });
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [labFilter, setLabFilter] = useState('');
  const labs = useLabs();
  const labName = (id: string | null) => (labs.data ? labLabel(id, labs.data.schools, labs.data.labs) : '') || 'No lab';

  const people = useMemo(() => {
    const d = data.data; if (!d) return [];
    return d.profiles.filter(p => p.role !== 'admin').map(p => {
      const materials = d.materials.filter(m => m.user_id === p.id);
      const attempts = d.attempts.filter(a => a.user_id === p.id);
      const best = attempts.length ? Math.max(...attempts.map(a => Math.round(a.score / a.total * 100))) : null;
      return {
        profile: p, materials, attempts, best,
        sets: d.sets.filter(s => s.user_id === p.id).length,
      };
    });
  }, [data.data]);

  async function setOwnLab(labId: string) {
    if (!labId || labId === adminLab) return;
    setBusyId(adminId); setMessage('');
    const { error } = await supabase.rpc('set_my_lab', { new_lab: labId });
    setBusyId(null);
    if (error) { setMessage(`Could not change your lab: ${error.message}`); return; }
    setMessage(`You now manage ${labName(labId)}.`);
    await onOwnLabChanged();
  }

  async function setLab(target: Profile, labId: string) {
    if (!labId || labId === target.lab_id) return;
    setBusyId(target.id); setMessage('');
    const { error } = await supabase.rpc('admin_set_member_lab', { target: target.id, new_lab: labId });
    setBusyId(null);
    if (error) { setMessage(`Could not change the lab of ${target.display_name || target.email}: ${error.message}`); return; }
    setMessage(`${target.display_name || target.email} moved to ${labName(labId)}.`);
    await client.invalidateQueries({ queryKey: key });
  }

  const labSelect = (p: Profile) => <select aria-label={`Lab of ${p.display_name || p.email}`} value={p.lab_id ?? ''} disabled={busyId === p.id || !labs.data}
    onChange={e => void setLab(p, e.target.value)} className="h-9 max-w-56 rounded-md border border-input bg-card px-2 text-sm">
    {!p.lab_id && <option value="">No lab</option>}
    {labs.data?.grouped.map(s => <optgroup key={s.id} label={s.name}>{s.labs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
  </select>;

  async function setStatus(target: Profile, status: Profile['status'], done: string) {
    setBusyId(target.id); setMessage('');
    const { error } = await supabase.rpc('admin_set_member_status', { target: target.id, new_status: status });
    setBusyId(null);
    if (error) { setMessage(`Could not update ${target.display_name || target.email}: ${error.message}`); return; }
    setMessage(done);
    await client.invalidateQueries({ queryKey: key });
  }

  if (data.isPending) return <p role="status" className="study-library text-foreground">Loading admin data…</p>;
  if (data.isError) return <div role="alert" className="study-library space-y-3 text-foreground"><p>Unable to load admin data.</p><Button variant="outline" onClick={() => void data.refetch()}><RefreshCw />Retry</Button></div>;

  const inLab = (p: Profile) => !labFilter || (labFilter === 'none' ? !p.lab_id : p.lab_id === labFilter);
  const pending = people.filter(p => p.profile.role === 'staff' && p.profile.status === 'pending');
  const staff = people.filter(p => p.profile.role === 'staff' && p.profile.status !== 'pending' && inLab(p.profile));
  const needle = search.trim().toLowerCase();
  const students = people.filter(p => p.profile.role === 'student' && inLab(p.profile) && (!needle || [p.profile.display_name, p.profile.email, p.profile.student_id].some(v => v.toLowerCase().includes(needle))));
  const bookTitle = (id: string) => books.find(b => b.id === id)?.title ?? id;
  const name = (p: Profile) => p.display_name || '(no name)';

  return <section className="study-library space-y-8 text-foreground">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold"><ShieldCheck />Admin Panel</h2>
      <Button variant="outline" onClick={() => void data.refetch()} disabled={data.isFetching}><RefreshCw />{data.isFetching ? 'Refreshing…' : 'Refresh'}</Button>
    </div>
    <p role="status" className="text-sm text-muted-foreground">{message}</p>

    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
      <FlaskConical size={18} className="text-primary" />
      <div className="min-w-0 flex-1"><p className="font-semibold">Your own lab</p><p className="text-sm text-muted-foreground">Like staff, you can add or delete study material only in this lab. You can look at every other lab, but not change it.</p></div>
      <select aria-label="Your own lab" value={adminLab ?? ''} disabled={busyId === adminId || !labs.data} onChange={e => void setOwnLab(e.target.value)} className="h-10 max-w-64 rounded-md border border-input bg-card px-2 text-sm">
        {!adminLab && <option value="">Choose your lab</option>}
        {labs.data?.grouped.map(s => <optgroup key={s.id} label={s.name}>{s.labs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
      </select>
    </div>

    <dl className="grid grid-cols-2 gap-4 border-y border-border py-5 md:grid-cols-4">
      {([[<Users key="s" size={16} />, 'Students', people.filter(p => p.profile.role === 'student').length],
        [<UserCheck key="t" size={16} />, 'Active staff', staff.filter(p => p.profile.status === 'active').length],
        [<Clock key="p" size={16} />, 'Pending staff requests', pending.length],
        [<FlaskConical key="l" size={16} />, 'Labs', labs.data?.labs.length ?? '…'],
      ] as const).map(([icon, label, value]) => <div key={label}><dt className="flex items-center gap-2 text-sm text-muted-foreground">{icon}{label}</dt><dd className="mt-2 text-2xl font-bold text-primary">{value}</dd></div>)}
    </dl>

    <section className="space-y-3">
      <h3 className="text-lg font-semibold">Staff requests waiting for approval</h3>
      {pending.length === 0 && <p className="text-muted-foreground">No pending requests.</p>}
      {pending.map(({ profile: p }) => <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
        <div className="min-w-0"><p className="font-medium">{name(p)}</p><p className="break-all text-sm text-muted-foreground">{p.email} · requested {date(p.created_at)}</p><p className="text-sm">Lab: <strong>{labName(p.lab_id)}</strong></p></div>
        <div className="flex gap-2">
          <Button disabled={busyId === p.id} onClick={() => void setStatus(p, 'active', `${name(p)} can now use the portal as staff.`)}><Check />Approve</Button>
          <Button variant="outline" disabled={busyId === p.id} onClick={() => void setStatus(p, 'rejected', `${name(p)}'s request was rejected.`)}><X />Reject</Button>
        </div>
      </div>)}
    </section>

    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <h3 className="text-lg font-semibold">Staff</h3>
        <label className="flex items-center gap-2 text-sm">Show lab
          <select value={labFilter} onChange={e => setLabFilter(e.target.value)} className="h-9 rounded-md border border-input bg-card px-2">
            <option value="">All labs</option><option value="none">No lab yet</option>
            {labs.data?.grouped.map(s => <optgroup key={s.id} label={s.name}>{s.labs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
          </select></label>
      </div>
      {staff.length === 0 && <p className="text-muted-foreground">No staff accounts yet.</p>}
      {staff.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="text-muted-foreground"><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Staff ID</th><th className="py-2 pr-4">Lab</th><th className="py-2 pr-4">Status</th><th className="py-2 pr-4">Question sets</th><th className="py-2"></th></tr></thead>
        <tbody>{staff.map(({ profile: p, sets }) => <tr key={p.id} className="border-t border-border">
          <td className="py-2 pr-4">{name(p)}</td><td className="break-all py-2 pr-4">{p.email}</td><td className="py-2 pr-4">{p.student_id || '—'}</td>
          <td className="py-2 pr-4">{labSelect(p)}</td><td className="py-2 pr-4">{p.status === 'active' ? 'Active' : 'Deactivated'}</td><td className="py-2 pr-4">{sets}</td>
          <td className="py-2 text-right">{p.status === 'active'
            ? <Button size="sm" variant="outline" disabled={busyId === p.id} onClick={() => void setStatus(p, 'rejected', `${name(p)} was deactivated.`)}>Deactivate</Button>
            : <Button size="sm" disabled={busyId === p.id} onClick={() => void setStatus(p, 'active', `${name(p)} was reactivated.`)}>Activate</Button>}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>

    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">Students</h3>
        <label className="relative block w-full max-w-xs"><span className="sr-only">Search students</span><Search size={16} className="absolute left-3 top-3 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email or ID" className="w-full rounded-md border border-input bg-card p-2 pl-9" /></label>
      </div>
      {students.length === 0 && <p className="text-muted-foreground">{needle ? 'No students match your search.' : labFilter === 'none' ? 'Every student has chosen a lab.' : labFilter ? 'No students in this lab yet.' : 'No students have signed up yet.'}</p>}
      {students.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="text-muted-foreground"><th className="py-2 pr-2"></th><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Student ID</th><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Lab</th><th className="py-2 pr-4">Joined</th><th className="py-2 pr-4">Books started / done</th><th className="py-2 pr-4">Quizzes</th><th className="py-2 pr-4">Best score</th><th className="py-2 pr-4">Question sets</th><th className="py-2"></th></tr></thead>
        <tbody>{students.map(s => { const p = s.profile; const expanded = open === p.id; return <Fragment key={p.id}>
          <tr className="border-t border-border">
            <td className="py-2 pr-2"><Button size="icon" variant="ghost" aria-label={expanded ? 'Hide details' : 'Show details'} onClick={() => setOpen(expanded ? null : p.id)}>{expanded ? <ChevronDown /> : <ChevronRight />}</Button></td>
            <td className="py-2 pr-4">{name(p)}{p.status !== 'active' && <span className="ml-2 text-xs text-destructive">deactivated</span>}</td>
            <td className="py-2 pr-4">{p.student_id || '—'}</td><td className="break-all py-2 pr-4">{p.email}</td><td className="py-2 pr-4">{labSelect(p)}</td><td className="whitespace-nowrap py-2 pr-4">{date(p.created_at)}</td>
            <td className="py-2 pr-4">{s.materials.length} / {s.materials.filter(m => m.completed).length}</td><td className="py-2 pr-4">{s.attempts.length}</td>
            <td className="py-2 pr-4">{s.best === null ? '—' : `${s.best}%`}</td><td className="py-2 pr-4">{s.sets}</td>
            <td className="py-2 text-right">{p.status === 'active'
              ? <Button size="sm" variant="ghost" disabled={busyId === p.id} onClick={() => void setStatus(p, 'rejected', `${name(p)} was deactivated.`)}>Deactivate</Button>
              : <Button size="sm" variant="outline" disabled={busyId === p.id} onClick={() => void setStatus(p, 'active', `${name(p)} was reactivated.`)}>Activate</Button>}</td>
          </tr>
          {expanded && <tr><td colSpan={11} className="bg-card p-4">
            <div className="grid gap-6 md:grid-cols-2">
              <div><p className="mb-2 font-medium">Reading progress</p>{s.materials.length === 0 ? <p className="text-muted-foreground">Not started any book.</p> : <ul className="space-y-1">{s.materials.map(m => <li key={m.material_id}>{bookTitle(m.material_id)} — page {m.page_index + 1}{m.completed ? ' · completed' : ''}{m.note.trim() ? ' · has notes' : ''}</li>)}</ul>}</div>
              <div><p className="mb-2 font-medium">Quiz history</p>{s.attempts.length === 0 ? <p className="text-muted-foreground">No quizzes yet.</p> : <ul className="space-y-1">{s.attempts.map(a => <li key={a.id}>{date(a.created_at)} — {a.score}/{a.total} ({Math.round(a.score / a.total * 100)}%)</li>)}</ul>}</div>
            </div>
          </td></tr>}
        </Fragment>; })}</tbody>
      </table></div>}
    </section>

    <ShareLinksPanel />

    <SchoolsLabsManager />
  </section>;
}

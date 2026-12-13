import { Fragment, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Check, X, RefreshCw, Search, ChevronDown, ChevronRight, Users, UserCheck, Clock, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import type { StudyMaterial } from '@/lib/study-materials';

type Profile = Database['public']['Tables']['profiles']['Row'];
type Material = Database['public']['Tables']['student_materials']['Row'];
type Attempt = Database['public']['Tables']['quiz_attempts']['Row'];
type SetSummary = Pick<Database['public']['Tables']['manual_question_sets']['Row'], 'user_id' | 'generator' | 'created_at'>;
type Usage = Pick<Database['public']['Tables']['ai_usage']['Row'], 'user_id' | 'input_tokens' | 'output_tokens' | 'created_at'>;

const ROW_LIMIT = 5000;
const date = (value: string) => new Date(value).toLocaleDateString();

export function AdminPanel({ adminId, books }: { adminId: string; books: StudyMaterial[] }) {
  const client = useQueryClient();
  const key = ['student-records', adminId, 'admin-panel'];
  const data = useQuery({ queryKey: key, queryFn: async ({ signal }) => {
    const [profiles, materials, attempts, sets, usage] = await Promise.all([
      supabase.from('profiles').select().order('created_at', { ascending: false }).limit(ROW_LIMIT).abortSignal(signal),
      supabase.from('student_materials').select().limit(ROW_LIMIT).abortSignal(signal),
      supabase.from('quiz_attempts').select().order('created_at', { ascending: false }).limit(ROW_LIMIT).abortSignal(signal),
      supabase.from('manual_question_sets').select('user_id, generator, created_at').limit(ROW_LIMIT).abortSignal(signal),
      supabase.from('ai_usage').select('user_id, input_tokens, output_tokens, created_at').order('created_at', { ascending: false }).limit(ROW_LIMIT).abortSignal(signal),
    ]);
    const failed = [profiles, materials, attempts, sets, usage].find(r => r.error);
    if (failed) throw new Error('Unable to load admin data.');
    return {
      profiles: (profiles.data ?? []) as Profile[], materials: (materials.data ?? []) as Material[], attempts: (attempts.data ?? []) as Attempt[],
      sets: (sets.data ?? []) as SetSummary[], usage: (usage.data ?? []) as Usage[],
    };
  } });
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const people = useMemo(() => {
    const d = data.data; if (!d) return [];
    return d.profiles.filter(p => p.role !== 'admin').map(p => {
      const materials = d.materials.filter(m => m.user_id === p.id);
      const attempts = d.attempts.filter(a => a.user_id === p.id);
      const best = attempts.length ? Math.max(...attempts.map(a => Math.round(a.score / a.total * 100))) : null;
      return {
        profile: p, materials, attempts, best,
        sets: d.sets.filter(s => s.user_id === p.id).length,
        aiRequests: d.usage.filter(u => u.user_id === p.id).length,
      };
    });
  }, [data.data]);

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

  const pending = people.filter(p => p.profile.role === 'staff' && p.profile.status === 'pending');
  const staff = people.filter(p => p.profile.role === 'staff' && p.profile.status !== 'pending');
  const needle = search.trim().toLowerCase();
  const students = people.filter(p => p.profile.role === 'student' && (!needle || [p.profile.display_name, p.profile.email, p.profile.student_id].some(v => v.toLowerCase().includes(needle))));
  const thirtyDays = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentUsage = data.data.usage.filter(u => new Date(u.created_at).getTime() >= thirtyDays);
  const bookTitle = (id: string) => books.find(b => b.id === id)?.title ?? id;
  const name = (p: Profile) => p.display_name || '(no name)';

  return <section className="study-library space-y-8 text-foreground">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold"><ShieldCheck />Admin Panel</h2>
      <Button variant="outline" onClick={() => void data.refetch()} disabled={data.isFetching}><RefreshCw />{data.isFetching ? 'Refreshing…' : 'Refresh'}</Button>
    </div>
    <p role="status" className="text-sm text-muted-foreground">{message}</p>

    <dl className="grid grid-cols-2 gap-4 border-y border-border py-5 md:grid-cols-4">
      {([[<Users key="s" size={16} />, 'Students', people.filter(p => p.profile.role === 'student').length],
        [<UserCheck key="t" size={16} />, 'Active staff', staff.filter(p => p.profile.status === 'active').length],
        [<Clock key="p" size={16} />, 'Pending staff requests', pending.length],
        [<Sparkles key="a" size={16} />, 'AI requests (30 days)', `${recentUsage.length} · ${Math.round(recentUsage.reduce((n, u) => n + u.input_tokens + u.output_tokens, 0) / 1000)}k tokens`],
      ] as const).map(([icon, label, value]) => <div key={label}><dt className="flex items-center gap-2 text-sm text-muted-foreground">{icon}{label}</dt><dd className="mt-2 text-2xl font-bold text-primary">{value}</dd></div>)}
    </dl>

    <section className="space-y-3">
      <h3 className="text-lg font-semibold">Staff requests waiting for approval</h3>
      {pending.length === 0 && <p className="text-muted-foreground">No pending requests.</p>}
      {pending.map(({ profile: p }) => <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
        <div className="min-w-0"><p className="font-medium">{name(p)}</p><p className="break-all text-sm text-muted-foreground">{p.email} · requested {date(p.created_at)}</p></div>
        <div className="flex gap-2">
          <Button disabled={busyId === p.id} onClick={() => void setStatus(p, 'active', `${name(p)} can now use the portal as staff.`)}><Check />Approve</Button>
          <Button variant="outline" disabled={busyId === p.id} onClick={() => void setStatus(p, 'rejected', `${name(p)}'s request was rejected.`)}><X />Reject</Button>
        </div>
      </div>)}
    </section>

    <section className="space-y-3">
      <h3 className="text-lg font-semibold">Staff</h3>
      {staff.length === 0 && <p className="text-muted-foreground">No staff accounts yet.</p>}
      {staff.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="text-muted-foreground"><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Staff ID</th><th className="py-2 pr-4">Status</th><th className="py-2 pr-4">Question sets</th><th className="py-2 pr-4">AI requests</th><th className="py-2"></th></tr></thead>
        <tbody>{staff.map(({ profile: p, sets, aiRequests }) => <tr key={p.id} className="border-t border-border">
          <td className="py-2 pr-4">{name(p)}</td><td className="break-all py-2 pr-4">{p.email}</td><td className="py-2 pr-4">{p.student_id || '—'}</td>
          <td className="py-2 pr-4">{p.status === 'active' ? 'Active' : 'Deactivated'}</td><td className="py-2 pr-4">{sets}</td><td className="py-2 pr-4">{aiRequests}</td>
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
      {students.length === 0 && <p className="text-muted-foreground">{needle ? 'No students match your search.' : 'No students have signed up yet.'}</p>}
      {students.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="text-muted-foreground"><th className="py-2 pr-2"></th><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">Student ID</th><th className="py-2 pr-4">Email</th><th className="py-2 pr-4">Joined</th><th className="py-2 pr-4">Books started / done</th><th className="py-2 pr-4">Quizzes</th><th className="py-2 pr-4">Best score</th><th className="py-2 pr-4">Question sets</th><th className="py-2"></th></tr></thead>
        <tbody>{students.map(s => { const p = s.profile; const expanded = open === p.id; return <Fragment key={p.id}>
          <tr className="border-t border-border">
            <td className="py-2 pr-2"><Button size="icon" variant="ghost" aria-label={expanded ? 'Hide details' : 'Show details'} onClick={() => setOpen(expanded ? null : p.id)}>{expanded ? <ChevronDown /> : <ChevronRight />}</Button></td>
            <td className="py-2 pr-4">{name(p)}{p.status !== 'active' && <span className="ml-2 text-xs text-destructive">deactivated</span>}</td>
            <td className="py-2 pr-4">{p.student_id || '—'}</td><td className="break-all py-2 pr-4">{p.email}</td><td className="whitespace-nowrap py-2 pr-4">{date(p.created_at)}</td>
            <td className="py-2 pr-4">{s.materials.length} / {s.materials.filter(m => m.completed).length}</td><td className="py-2 pr-4">{s.attempts.length}</td>
            <td className="py-2 pr-4">{s.best === null ? '—' : `${s.best}%`}</td><td className="py-2 pr-4">{s.sets}</td>
            <td className="py-2 text-right">{p.status === 'active'
              ? <Button size="sm" variant="ghost" disabled={busyId === p.id} onClick={() => void setStatus(p, 'rejected', `${name(p)} was deactivated.`)}>Deactivate</Button>
              : <Button size="sm" variant="outline" disabled={busyId === p.id} onClick={() => void setStatus(p, 'active', `${name(p)} was reactivated.`)}>Activate</Button>}</td>
          </tr>
          {expanded && <tr><td colSpan={10} className="bg-card p-4">
            <div className="grid gap-6 md:grid-cols-2">
              <div><p className="mb-2 font-medium">Reading progress</p>{s.materials.length === 0 ? <p className="text-muted-foreground">Not started any book.</p> : <ul className="space-y-1">{s.materials.map(m => <li key={m.material_id}>{bookTitle(m.material_id)} — page {m.page_index + 1}{m.completed ? ' · completed' : ''}{m.note.trim() ? ' · has notes' : ''}</li>)}</ul>}</div>
              <div><p className="mb-2 font-medium">Quiz history</p>{s.attempts.length === 0 ? <p className="text-muted-foreground">No quizzes yet.</p> : <ul className="space-y-1">{s.attempts.map(a => <li key={a.id}>{date(a.created_at)} — {a.score}/{a.total} ({Math.round(a.score / a.total * 100)}%)</li>)}</ul>}</div>
            </div>
          </td></tr>}
        </Fragment>; })}</tbody>
      </table></div>}
    </section>
  </section>;
}

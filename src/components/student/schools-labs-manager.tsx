import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, FlaskConical, Pencil, Plus, Trash2, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { ConfirmDelete } from './confirm-delete';
import { labsQueryKey, useLabs } from './lab-picker';

/** Admin only: add, rename and delete schools and labs. A lab that still has people in it cannot be deleted. */
export function SchoolsLabsManager() {
  const client = useQueryClient();
  const labs = useLabs();
  const [newSchool, setNewSchool] = useState('');
  const [newLab, setNewLab] = useState<Record<string, string>>({});
  const [renaming, setRenaming] = useState<{ table: 'schools' | 'labs'; id: string; name: string } | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action: () => PromiseLike<{ error: { message: string; code?: string } | null }>, done: string) {
    setBusy(true); setMessage('');
    const { error } = await action();
    setBusy(false);
    if (error) {
      setMessage(error.code === '23503' ? 'This lab still has students or staff. Move them to another lab first, then delete it.'
        : error.code === '23505' ? 'That name is already used.' : `Could not save: ${error.message}`);
      return false;
    }
    setMessage(done);
    await client.invalidateQueries({ queryKey: labsQueryKey });
    return true;
  }

  const nextOrder = (items: { sort_order: number }[]) => Math.max(0, ...items.map(i => i.sort_order)) + 1;

  return <section className="space-y-4 border-t border-border pt-6">
    <div>
      <h3 className="flex items-center gap-2 text-lg font-semibold"><Building2 size={18} />Schools and labs</h3>
      <p className="text-sm text-muted-foreground">These appear on the sign-in page. Students and staff pick one lab and see only that lab's content.</p>
    </div>
    <p role="status" className="min-h-5 text-sm font-medium text-primary">{message}</p>
    {labs.isPending && <p role="status">Loading…</p>}
    {labs.isError && <p role="alert">Could not load schools and labs. Run database update 0008 first.</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      {labs.data?.grouped.map(school => <div key={school.id} className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          {renaming?.id === school.id
            ? <RenameField value={renaming.name} onChange={name => setRenaming({ ...renaming, name })} onCancel={() => setRenaming(null)}
                onSave={async () => { if (await run(() => supabase.from('schools').update({ name: renaming.name.trim() }).eq('id', school.id), 'School renamed.')) setRenaming(null); }} busy={busy} />
            : <p className="font-semibold">{school.name}</p>}
          {renaming?.id !== school.id && <div className="flex shrink-0 gap-1">
            <Button size="icon" variant="ghost" aria-label={`Rename ${school.name}`} onClick={() => setRenaming({ table: 'schools', id: school.id, name: school.name })}><Pencil /></Button>
            <ConfirmDelete title={`Delete ${school.name}?`} description={school.labs.length ? `Its ${school.labs.length} lab(s) and all their content and questions are deleted too. This only works when no one is in those labs.` : 'This school has no labs.'}
              onConfirm={() => void run(() => supabase.from('schools').delete().eq('id', school.id), 'School deleted.')}>
              <Button size="icon" variant="ghost" className="text-destructive" aria-label={`Delete ${school.name}`}><Trash2 /></Button>
            </ConfirmDelete>
          </div>}
        </div>
        <ul className="mt-2 space-y-1">
          {school.labs.map(lab => <li key={lab.id} className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-accent">
            {renaming?.id === lab.id
              ? <RenameField value={renaming.name} onChange={name => setRenaming({ ...renaming, name })} onCancel={() => setRenaming(null)}
                  onSave={async () => { if (await run(() => supabase.from('labs').update({ name: renaming.name.trim() }).eq('id', lab.id), 'Lab renamed.')) setRenaming(null); }} busy={busy} />
              : <span className="flex items-center gap-2 text-sm"><FlaskConical size={14} className="text-primary" />{lab.name}</span>}
            {renaming?.id !== lab.id && <span className="flex shrink-0 gap-1">
              <Button size="icon" variant="ghost" aria-label={`Rename ${lab.name}`} onClick={() => setRenaming({ table: 'labs', id: lab.id, name: lab.name })}><Pencil /></Button>
              <ConfirmDelete title={`Delete ${lab.name}?`} description="All study material and questions of this lab are deleted too. This only works when no student or staff member is in the lab."
                onConfirm={() => void run(() => supabase.from('labs').delete().eq('id', lab.id), 'Lab deleted.')}>
                <Button size="icon" variant="ghost" className="text-destructive" aria-label={`Delete ${lab.name}`}><Trash2 /></Button>
              </ConfirmDelete>
            </span>}
          </li>)}
        </ul>
        <form className="mt-2 flex gap-2" onSubmit={async e => {
          e.preventDefault(); const name = (newLab[school.id] ?? '').trim(); if (!name) return;
          if (await run(() => supabase.from('labs').insert({ school_id: school.id, name, sort_order: nextOrder(school.labs) }), `${name} added.`)) setNewLab(prev => ({ ...prev, [school.id]: '' }));
        }}>
          <input value={newLab[school.id] ?? ''} maxLength={120} onChange={e => setNewLab(prev => ({ ...prev, [school.id]: e.target.value }))} placeholder="New lab name" className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm" />
          <Button size="sm" variant="outline" disabled={busy}><Plus />Add lab</Button>
        </form>
      </div>)}
    </div>
    {labs.data && <form className="flex max-w-md gap-2" onSubmit={async e => {
      e.preventDefault(); const name = newSchool.trim(); if (!name) return;
      if (await run(() => supabase.from('schools').insert({ name, sort_order: nextOrder(labs.data.schools) }), `${name} added. Now add its labs.`)) setNewSchool('');
    }}>
      <input value={newSchool} maxLength={120} onChange={e => setNewSchool(e.target.value)} placeholder="New school name" className="h-10 flex-1 rounded-md border border-input bg-background px-3" />
      <Button disabled={busy}><Plus />Add school</Button>
    </form>}
  </section>;
}

function RenameField({ value, onChange, onSave, onCancel, busy }: { value: string; onChange: (v: string) => void; onSave: () => void; onCancel: () => void; busy: boolean }) {
  return <form className="flex flex-1 gap-1" onSubmit={e => { e.preventDefault(); if (value.trim()) onSave(); }}>
    <input autoFocus value={value} maxLength={120} onChange={e => onChange(e.target.value)} className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm" />
    <Button size="icon" variant="ghost" aria-label="Save name" disabled={busy}><Check /></Button>
    <Button type="button" size="icon" variant="ghost" aria-label="Cancel" onClick={onCancel}><X /></Button>
  </form>;
}

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { BookOpen, Trash2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { StudyMaterial } from '@/lib/study-materials';
import { ConfirmDelete } from './confirm-delete';

export const hiddenManualsKey = (labId: string) => ['student-records', 'lab-hidden-manuals', labId];

/** The built-in manuals this lab has removed from its bookshelf. If the list cannot load, nothing is hidden. */
export function useHiddenManuals(labId: string) {
  return useQuery({
    queryKey: hiddenManualsKey(labId),
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('lab_hidden_manuals').select('material_id').eq('lab_id', labId).abortSignal(signal);
      if (error) return [] as string[];
      return (data ?? []).map(r => r.material_id);
    },
  });
}

/** Staff and the admin (own lab only): remove built-in manuals from the lab's bookshelf, or put them back. */
export function BookshelfManager({ labId, manuals }: { labId: string; manuals: StudyMaterial[] }) {
  const client = useQueryClient();
  const hidden = useHiddenManuals(labId);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const removed = new Set(hidden.data ?? []);

  async function setRemoved(m: StudyMaterial, remove: boolean) {
    setBusy(m.id); setMessage('');
    const { error } = remove
      ? await supabase.from('lab_hidden_manuals').insert({ lab_id: labId, material_id: m.id })
      : await supabase.from('lab_hidden_manuals').delete().eq('lab_id', labId).eq('material_id', m.id);
    setBusy(null);
    setMessage(error ? `Could not change "${m.title}". Please try again.` : remove ? `"${m.title}" was removed from your lab's bookshelf.` : `"${m.title}" is back on your lab's bookshelf.`);
    await client.invalidateQueries({ queryKey: hiddenManualsKey(labId) });
  }

  /** Removes every built-in manual from this lab at once, or puts them all back. */
  async function setAllRemoved(remove: boolean) {
    setBusy('all'); setMessage('');
    const toRemove = manuals.filter(m => !removed.has(m.id));
    const { error } = remove
      ? (toRemove.length ? await supabase.from('lab_hidden_manuals').insert(toRemove.map(m => ({ lab_id: labId, material_id: m.id }))) : { error: null })
      : await supabase.from('lab_hidden_manuals').delete().eq('lab_id', labId);
    setBusy(null);
    setMessage(error ? 'Could not change the manuals. Please try again.' : remove ? `All ${manuals.length} built-in manuals were removed from your lab. Only your own uploaded material is shown now.` : 'All built-in manuals are back on your lab\'s bookshelf.');
    await client.invalidateQueries({ queryKey: hiddenManualsKey(labId) });
  }
  const shownCount = manuals.filter(m => !removed.has(m.id)).length;

  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">These manuals come with the portal. Removing one takes it off your lab's bookshelf, question builder and mock tests. Students' saved notes are kept, and you can put it back at any time.</p>
    {manuals.length > 0 && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-3">
      <span className="mr-auto text-sm"><strong>{shownCount}</strong> of {manuals.length} built-in manuals are shown to your lab.</span>
      {shownCount > 0 && <ConfirmDelete title={`Remove all ${shownCount} built-in manuals from your lab?`} description="Students of your lab will see only the material your staff uploaded, in Study Material, the question builder and mock tests. Nothing is deleted: you can put them all back from here." confirmLabel="Yes, remove all" onConfirm={() => void setAllRemoved(true)}>
        <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={busy !== null}><Trash2 />Remove all built-in manuals</Button>
      </ConfirmDelete>}
      {removed.size > 0 && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void setAllRemoved(false)}><RotateCcw />Put all back</Button>}
    </div>}
    <p role="status" className="min-h-5 text-sm font-medium text-primary">{message}</p>
    {manuals.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">Your lab has no built-in manuals. Add your own files under Study material.</p>}
    <ul className="space-y-2">
      {manuals.map(m => { const isRemoved = removed.has(m.id); return (
        <li key={m.id} className={`flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 ${isRemoved ? 'border-dashed opacity-70' : 'border-border'}`}>
          {m.previewUrl ? <img src={m.previewUrl} alt="" className="h-12 w-10 shrink-0 rounded border border-border object-cover" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-primary"><BookOpen size={18} /></span>}
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{m.title}{isRemoved && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Removed</span>}</p>
            <p className="text-xs text-muted-foreground">{m.type} · {m.pages} pages · built-in manual</p>
          </div>
          {isRemoved
            ? <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void setRemoved(m, false)}><RotateCcw />Put back</Button>
            : <ConfirmDelete title={`Remove "${m.title}" from your lab?`} description="Students of your lab will no longer see this manual. You can put it back later from this list." confirmLabel="Yes, remove" onConfirm={() => void setRemoved(m, true)}>
                <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={busy !== null}><Trash2 />Remove</Button>
              </ConfirmDelete>}
        </li>); })}
    </ul>
  </div>;
}

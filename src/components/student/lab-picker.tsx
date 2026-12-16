import { useQuery } from '@tanstack/react-query';
import { Building2, FlaskConical } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { groupLabs, type Lab, type School } from '@/lib/labs';

export const labsQueryKey = ['labs'];

/** Schools and labs, readable before sign-in. Kept for the whole visit. */
export function useLabs() {
  return useQuery({
    queryKey: labsQueryKey,
    staleTime: 10 * 60 * 1000,
    queryFn: async ({ signal }) => {
      const [schools, labs] = await Promise.all([
        supabase.from('schools').select('id, name, sort_order').abortSignal(signal),
        supabase.from('labs').select('id, school_id, name, sort_order').abortSignal(signal),
      ]);
      if (schools.error || labs.error) throw new Error('Unable to load schools and labs.');
      const s = (schools.data ?? []) as School[];
      const l = (labs.data ?? []) as Lab[];
      return { schools: s, labs: l, grouped: groupLabs(s, l) };
    },
  });
}

const selectClass = 'mt-1.5 h-11 w-full rounded-md border border-input bg-card px-3 text-[15px] disabled:opacity-60';

/**
 * Two dropdowns: School, then Lab inside it. Picking a lab is required wherever this is shown.
 * Choosing a school with only one lab selects that lab straight away.
 */
export function LabPicker({ schoolId, labId, onChange, disabled, required = true }: {
  schoolId: string; labId: string; onChange: (schoolId: string, labId: string) => void; disabled?: boolean; required?: boolean;
}) {
  const labs = useLabs();
  if (labs.isPending) return <p role="status" className="text-sm text-muted-foreground">Loading schools and labs…</p>;
  if (labs.isError) return <p role="alert" className="text-sm text-destructive">Could not load schools and labs. Check your internet and <button type="button" className="underline" onClick={() => void labs.refetch()}>try again</button>.</p>;
  const school = labs.data.grouped.find(s => s.id === schoolId);
  return <div className="grid gap-4 sm:grid-cols-2">
    <label className="block text-sm font-medium"><span className="flex items-center gap-2"><Building2 size={14} /> School</span>
      <select aria-label="School" required={required} disabled={disabled} value={schoolId} className={selectClass}
        onChange={e => { const next = labs.data.grouped.find(s => s.id === e.target.value); onChange(e.target.value, next?.labs.length === 1 ? next.labs[0]!.id : ''); }}>
        <option value="">Choose school</option>
        {labs.data.grouped.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
    <label className="block text-sm font-medium"><span className="flex items-center gap-2"><FlaskConical size={14} /> Lab</span>
      <select aria-label="Lab" required={required} disabled={disabled || !school} value={labId} className={selectClass} onChange={e => onChange(schoolId, e.target.value)}>
        <option value="">{school ? 'Choose lab' : 'Choose a school first'}</option>
        {school?.labs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
    </label>
  </div>;
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ban, FlaskConical, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { checkLab, clearChosenLab, labLabel, readChosenLab } from '@/lib/labs';
import type { Role } from '@/lib/roles';
import { LabPicker, useLabs } from './lab-picker';

/**
 * Runs once after sign-in, before the portal opens:
 *  - the lab picked on the sign-in page must be the account's own lab (students and staff);
 *  - an account without a lab (older accounts, Google sign-in) takes the picked lab, or chooses one here.
 * The database enforces the same rule: content is only ever returned for the account's own lab.
 */
export function LabGate({ role, accountLab, email, onSignOut, onAssigned, children }: {
  role: Role; accountLab: string | null; email: string; onSignOut: () => Promise<void>; onAssigned: () => Promise<void>;
  children: (labId: string) => ReactNode;
}) {
  const labs = useLabs();
  const [chosen] = useState(() => readChosenLab());
  const decision = checkLab(role, accountLab, chosen);
  const [schoolId, setSchoolId] = useState('');
  const [labId, setLabId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const assigning = useRef(false);

  async function assign(target: string) {
    setBusy(true); setMessage('');
    const { error } = await supabase.rpc('set_my_lab', { new_lab: target });
    if (error) { setBusy(false); setMessage(error.message || 'Could not save your lab. Please try again.'); return; }
    clearChosenLab();
    await onAssigned();
    setBusy(false);
  }

  useEffect(() => {
    if (decision.kind === 'assign' && !assigning.current) { assigning.current = true; void assign(decision.labId); }
    if (decision.kind === 'ok') clearChosenLab();
  });

  const signOut = async () => { clearChosenLab(); try { await onSignOut(); } catch { setMessage('Unable to sign out. Please retry.'); } };
  const shell = (body: ReactNode) => <main className="study-library flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
    <section className="w-full max-w-lg space-y-4 rounded-lg border border-border bg-card p-8">{body}
      <p className="break-all text-sm text-muted-foreground">Signed in as {email}</p>
      <p role="status" className="text-sm text-destructive">{message}</p>
    </section></main>;

  if (decision.kind === 'ok') return <>{children(decision.labId)}</>;
  if (decision.kind === 'assign') return shell(<p role="status">Saving your lab…</p>);

  if (decision.kind === 'mismatch') {
    const own = labs.data ? labLabel(decision.accountLab, labs.data.schools, labs.data.labs) : '';
    const picked = labs.data ? labLabel(decision.chosenLab, labs.data.schools, labs.data.labs) : '';
    return shell(<>
      <Ban className="text-destructive" />
      <h1 className="text-xl font-bold">Wrong lab selected</h1>
      <p className="text-muted-foreground">This account belongs to <strong className="text-foreground">{own || 'another lab'}</strong>{picked ? <>, but you chose <strong className="text-foreground">{picked}</strong></> : ''}. Sign out and sign in again with your own lab.</p>
      <p className="text-sm text-muted-foreground">If you have moved to another lab, ask the admin to change it for you.</p>
      <Button onClick={() => void signOut()}><LogOut />Sign out and choose again</Button>
    </>);
  }

  return shell(<>
    <FlaskConical className="text-primary" />
    <h1 className="text-xl font-bold">{role === 'admin' ? 'Choose a lab to open' : 'Choose your school and lab'}</h1>
    <p className="text-muted-foreground">{role === 'admin' ? 'You can switch to any lab later from the top of the page.' : 'Your account does not have a lab yet. You will see only this lab\'s study material and tests. Only the admin can change it later.'}</p>
    <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (labId) void assign(labId); }}>
      <LabPicker schoolId={schoolId} labId={labId} disabled={busy} onChange={(s, l) => { setSchoolId(s); setLabId(l); }} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !labId}>{busy ? 'Saving…' : 'Continue'}</Button>
        <Button type="button" variant="outline" onClick={() => void signOut()}><LogOut />Sign out</Button>
      </div>
    </form>
  </>);
}

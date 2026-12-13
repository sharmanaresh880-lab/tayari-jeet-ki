import { useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { validNewPassword } from '@/lib/student-access';
export const Route = createFileRoute('/reset-password')({
  head: () => ({ meta: [
    { title: 'Reset student password — Tayari Jeet Ki' }, { name: 'description', content: 'Securely reset your Tayari Jeet Ki robotics student account password.' },
    { property: 'og:title', content: 'Reset student password — Tayari Jeet Ki' }, { property: 'og:description', content: 'Recover access to your private robotics study progress, notes and scores.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }), component: ResetPassword,
});
function ResetPassword() {
  const [ready, setReady] = useState(false); const [password, setPassword] = useState(''); const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const [message, setMessage] = useState('');
  useEffect(() => {
    const recovery = new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => { if (event === 'PASSWORD_RECOVERY') setReady(true); });
    if (recovery) void supabase.auth.getUser().then(({ data, error }) => { if(data.user && !error) setReady(true); else setMessage('This reset link is invalid or expired. Request a new link from sign-in.'); });
    else setMessage('Open the password-reset link from your email to continue.');
    return () => subscription.unsubscribe();
  }, []);
  async function save() {
    if (!ready || !validNewPassword(password, confirmation)) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if(error) { setMessage('Password could not be changed. Choose a strong, unused password or request a new reset link.'); return; }
      setDone(true); setPassword(''); setConfirmation(''); setMessage('Password updated. Your study records are unchanged.');
    } catch { setMessage('Unable to update your password. Please try again.'); } finally { setBusy(false); }
  }
  return <main className="study-library flex min-h-screen items-center justify-center bg-background p-4 text-foreground"><section className="w-full max-w-md space-y-5 rounded-lg border border-border bg-card p-6"><h1 className="text-xl font-bold">Reset student password</h1>
    {ready && !done && <form onSubmit={e => { e.preventDefault(); void save(); }} className="space-y-4"><label className="block text-sm">New password<input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-md border border-input bg-background p-3" /></label><label className="block text-sm">Confirm password<input required minLength={8} type="password" autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} className="mt-2 w-full rounded-md border border-input bg-background p-3" /></label><Button disabled={busy || !validNewPassword(password,confirmation)}>{busy ? 'Saving…' : 'Update password'}</Button></form>}
    <p role="status" className="text-sm text-muted-foreground">{message}</p><Button asChild variant="outline"><Link to="/">{done ? 'Return to studies' : 'Back to sign in'}</Link></Button>
  </section></main>;
}

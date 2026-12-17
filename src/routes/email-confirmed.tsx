import { useEffect, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';

export const Route = createFileRoute('/email-confirmed')({
  head: () => ({ meta: [{ title: 'Email confirmed — Tayari Jeet Ki' }, { name: 'robots', content: 'noindex' }] }),
  component: EmailConfirmed,
});

/**
 * The confirmation link in the sign-up email lands here. Supabase confirms the address and signs
 * the student in, so we take them straight into their lab's portal. If the link was opened in a
 * browser that cannot keep the session, they land on the sign-in page with a "confirmed" note.
 */
function EmailConfirmed() {
  const navigate = useNavigate();
  const [message, setMessage] = useState('Confirming your email…');

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const failure = hash.get('error_description') ?? query.get('error_description');
    if (failure) {
      setMessage(`${failure.replace(/\+/g, ' ')}. Sign in again, or create the account again to get a new link.`);
      return;
    }
    void (async () => {
      // Reading the session lets Supabase finish processing the link.
      const { data } = await supabase.auth.getSession();
      setMessage(data.session ? 'Email confirmed. Opening your portal…' : 'Email confirmed.');
      await navigate({ to: '/', search: data.session ? {} : { confirmed: true }, replace: true });
    })().catch(() => setMessage('Your email may already be confirmed. Go to the sign-in page and try signing in.'));
  }, [navigate]);

  return <main className="study-library flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
    <section className="w-full max-w-md space-y-4 rounded-lg border border-border bg-card p-6">
      <h1 className="text-xl font-bold">Tayari Jeet Ki</h1>
      <p role="status" className="text-muted-foreground">{message}</p>
      <a className="text-primary underline" href="/">Go to sign in</a>
    </section>
  </main>;
}

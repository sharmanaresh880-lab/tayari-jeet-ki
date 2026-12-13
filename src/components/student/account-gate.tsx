import { useState } from 'react';
import { Clock, Ban, RefreshCw, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Access } from '@/lib/roles';

/** Shown instead of the portal to accounts that are signed in but not (or no longer) active. */
export function AccountGate({ access, email, onSignOut, onRefresh }: { access: Exclude<Access, 'portal'>; email: string; onSignOut: () => Promise<void>; onRefresh: () => void }) {
  const [message, setMessage] = useState('');
  const content = {
    pending: { icon: <Clock className="text-primary" />, title: 'Waiting for admin approval', body: 'Your staff account request has been received. The portal admin needs to approve it before you can use Tayari Jeet Ki. Check back later, or contact the admin.' },
    rejected: { icon: <Ban className="text-destructive" />, title: 'Account not active', body: 'This account has not been approved or has been deactivated. Contact the portal admin if you think this is a mistake.' },
    'missing-profile': { icon: <Ban className="text-destructive" />, title: 'Account setup incomplete', body: 'We could not find your profile. Sign out and sign in again, or contact the portal admin.' },
  }[access];
  return <main className="study-library flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
    <section className="w-full max-w-md space-y-4 rounded-lg border border-border bg-card p-8">
      {content.icon}
      <h1 className="text-xl font-bold">{content.title}</h1>
      <p className="text-muted-foreground">{content.body}</p>
      <p className="break-all text-sm text-muted-foreground">Signed in as {email}</p>
      <div className="flex flex-wrap gap-2">
        {access === 'pending' && <Button variant="outline" onClick={onRefresh}><RefreshCw />Check again</Button>}
        <Button onClick={async () => { try { await onSignOut(); } catch { setMessage('Unable to sign out. Please retry.'); } }}><LogOut />Sign out</Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">{message}</p>
    </section>
  </main>;
}

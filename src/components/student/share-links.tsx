import { useState } from 'react';
import { Check, Copy, Link2, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signInLink, type LinkRole } from '@/lib/labs';
import { useLabs } from './lab-picker';

const origin = () => (typeof window === 'undefined' ? 'https://tayari-jeet-ki.netlify.app' : window.location.origin);

/** A link with a Copy button (and Share on phones that support it). */
export function CopyLink({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(url); }
    catch { window.prompt('Copy this link:', url); return; }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return <div className="flex min-w-0 items-center gap-2">
    <code className="min-w-0 flex-1 truncate rounded border border-border bg-background px-2 py-1.5 text-xs" title={url}>{url}</code>
    <Button size="sm" variant="outline" onClick={() => void copy()} aria-label={`Copy ${label}`}>{copied ? <><Check />Copied</> : <><Copy />Copy</>}</Button>
    {canShare && <Button size="sm" variant="ghost" aria-label={`Share ${label}`} onClick={() => void navigator.share({ title: 'Tayari Jeet Ki · TATA IIS', text: label, url }).catch(() => {})}><Share2 /></Button>}
  </div>;
}

/** Staff: the link to send to this lab's students (and to new staff of the lab). */
export function LabShareBox({ lab }: { lab: { name: string } }) {
  return <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-4">
    <p className="flex items-center gap-2 font-semibold"><Link2 size={16} className="text-primary" />Share with your students</p>
    <p className="text-sm text-muted-foreground">Send this link on WhatsApp or email. It opens the sign-in page with {lab.name} already chosen.</p>
    <CopyLink url={signInLink(origin(), 'student', lab)} label={`${lab.name} student link`} />
    <p className="pt-1 text-sm text-muted-foreground">For new staff of {lab.name}:</p>
    <CopyLink url={signInLink(origin(), 'staff', lab)} label={`${lab.name} staff link`} />
  </div>;
}

/** Admin: every lab's student and staff link, plus the admin link. */
export function ShareLinksPanel() {
  const labs = useLabs();
  const [role, setRole] = useState<Exclude<LinkRole, 'admin'>>('student');
  return <section className="space-y-4 border-t border-border pt-6">
    <div>
      <h3 className="flex items-center gap-2 text-lg font-semibold"><Link2 size={18} />Share links</h3>
      <p className="text-sm text-muted-foreground">Each link opens the sign-in page with the right tab and lab already chosen, so nobody has to search. Copy and send it on WhatsApp, email or a notice board.</p>
    </div>
    <div className="space-y-1 rounded-lg border border-border bg-card p-4">
      <p className="font-medium">Admin link</p>
      <CopyLink url={signInLink(origin(), 'admin')} label="admin link" />
      <p className="text-xs text-muted-foreground">Main website (everyone): {origin()}</p>
    </div>
    <div role="tablist" aria-label="Link type" className="inline-grid grid-cols-2 gap-1 rounded-lg border border-border bg-card p-1">
      {(['student', 'staff'] as const).map(r => <button key={r} type="button" role="tab" aria-selected={role === r} onClick={() => setRole(r)}
        className={`rounded-md px-4 py-2 text-sm font-semibold ${role === r ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}>{r === 'student' ? 'Student links' : 'Staff links'}</button>)}
    </div>
    {labs.isPending && <p role="status">Loading labs…</p>}
    <div className="space-y-4">
      {labs.data?.grouped.map(school => <div key={school.id} className="rounded-lg border border-border bg-card p-4">
        <p className="mb-2 font-semibold">{school.name}</p>
        <ul className="space-y-2">
          {school.labs.map(lab => <li key={lab.id} className="grid items-center gap-1 sm:grid-cols-[200px_minmax(0,1fr)]">
            <span className="text-sm font-medium">{lab.name}</span>
            <CopyLink url={signInLink(origin(), role, lab)} label={`${lab.name} ${role} link`} />
          </li>)}
        </ul>
      </div>)}
    </div>
  </section>;
}

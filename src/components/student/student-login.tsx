import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Mail, Eye, EyeOff, GraduationCap, BriefcaseBusiness, CheckCircle2, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { requestStaffAccount } from '@/lib/staff-access.functions';
import { staffRequestInput } from '@/lib/roles';
import { PortalLanguagePicker, usePortalLanguage } from './portal-language';
import { LabPicker, useLabs } from './lab-picker';
import { findLabByLink, rememberChosenLab } from '@/lib/labs';

type Tab = 'student' | 'staff';
type Mode = 'sign-in' | 'sign-up' | 'recover';

const inputClass = 'mt-1.5 h-11 w-full rounded-md border border-input bg-card px-3 text-[15px]';

// "Continue with Google" stays hidden until Google sign-in is switched on in Supabase
// (Authentication → Sign In / Providers → Google) and VITE_GOOGLE_SIGN_IN=true is set in Netlify.
const showGoogle = import.meta.env?.['VITE_GOOGLE_SIGN_IN'] === 'true';

/** Plain reasons for a failed sign-up, so students know what to fix. */
export function signUpProblem(raw: string) {
  const m = raw.toLowerCase();
  if (m.includes('already registered') || m.includes('already exists')) return 'This email already has an account. Choose Sign in instead (or Forgot password).';
  if (m.includes('password')) return 'Choose a stronger password: at least 8 characters, with letters and numbers.';
  if (m.includes('email') && (m.includes('invalid') || m.includes('valid'))) return 'Check the email address — it looks incorrect.';
  if (m.includes('rate') || m.includes('too many') || m.includes('security purposes')) return 'Many people are signing up at the same moment. Wait one minute and press Create account again.';
  return 'Could not create the account right now. Wait a minute and try again, or tell your lab trainer.';
}

export function StudentLogin({ notice, linkRole, linkLab }: { notice?: string; linkRole?: 'student' | 'staff' | 'admin'; linkLab?: string }) {
  const { t } = usePortalLanguage();
  const [tab, setTab] = useState<Tab>(linkRole === 'staff' || linkRole === 'admin' ? 'staff' : 'student');
  const [mode, setMode] = useState<Mode>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [schoolId, setSchoolId] = useState('');
  const [labId, setLabId] = useState('');
  // A shared lab link fills in the school and lab once the list has loaded.
  const labs = useLabs();
  const [linkApplied, setLinkApplied] = useState(false);
  useEffect(() => {
    if (linkApplied || !labs.data || !linkLab) return;
    const lab = findLabByLink(labs.data.labs, linkLab);
    if (lab) { setSchoolId(lab.school_id); setLabId(lab.id); }
    setLinkApplied(true);
  }, [labs.data, linkLab, linkApplied]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const requestStaff = useServerFn(requestStaffAccount);

  function switchTo(nextTab: Tab, nextMode: Mode = 'sign-in') {
    setTab(nextTab); setMode(nextMode); setMessage('');
  }

  async function submit() {
    if (mode !== 'recover' && !labId) { setMessage('Choose your school and lab first.'); return; }
    setBusy(true); setMessage('');
    try {
      if (mode !== 'recover') rememberChosenLab(labId);
      if (mode === 'recover') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
        setMessage(error ? 'Unable to send a reset link right now. Please try again later.' : 'If this email has an account, a password-reset link is on its way.');
        return;
      }
      if (mode === 'sign-up' && tab === 'student') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { emailRedirectTo: `${window.location.origin}/email-confirmed`, data: { display_name: name.trim(), lab_id: labId } },
        });
        if (error) setMessage(signUpProblem(error.message));
        else if (!data.session) { setMode('sign-in'); setPassword(''); setMessage(`We sent a confirmation link to ${email.trim()}. Open it to finish and you'll be signed in. Can't find it? Check the Spam or Promotions folder.`); }
        return;
      }
      if (mode === 'sign-up' && tab === 'staff') {
        const parsed = staffRequestInput.safeParse({ displayName: name, email, password, labId });
        if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? 'Check the form.'); return; }
        await requestStaff({ data: parsed.data });
        setMode('sign-in'); setPassword('');
        setMessage('Request sent. The admin must approve your staff account before you can use the portal. You can sign in to check its status.');
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setMessage(tab === 'student'
        ? (/confirm/i.test(error.message) ? 'Your account is waiting for approval. Ask your lab trainer or the admin to activate it.' : 'Wrong email or password. If you are new, choose Create account first. Forgot it? Use Forgot password.')
        : 'Unable to sign in. Check your email and password.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Sign-in is unavailable. Please try again.');
    } finally { setBusy(false); }
  }

  async function google() {
    if (!labId) { setMessage('Choose your school and lab first.'); return; }
    rememberChosenLab(labId);
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
      if (error) setMessage(error.message);
    } catch { setMessage('Sign-in is unavailable. Please try again.'); }
    finally { setBusy(false); }
  }

  const heading = mode === 'recover' ? 'Reset your password'
    : tab === 'student' ? (mode === 'sign-up' ? 'Create student account' : 'Student sign-in')
    : (mode === 'sign-up' ? 'Request a staff account' : linkRole === 'admin' ? 'Admin sign-in' : 'Staff & admin sign-in');

  return <div className="flex min-h-screen flex-col bg-background text-foreground">
    <header className="border-b border-border bg-card px-4 py-4 sm:px-10">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2.5"><span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">TJ</span><span className="text-lg font-bold tracking-tight">Tayari Jeet Ki</span></div><PortalLanguagePicker /></div>
    </header>
    <main className="flex flex-1 items-center justify-center px-4 py-10">
    <section className="w-full max-w-[520px] rounded-2xl border border-border bg-card p-7 shadow-[0_4px_16px_rgba(15,23,42,0.06)] sm:p-9">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight">Tayari Jeet Ki <span className="font-semibold text-muted-foreground">· TATA IIS</span></h1>
        <p className="mt-2 text-lg font-semibold text-primary">Aaj ki tayari, kal ki jeet.</p>
        <p className="text-sm text-muted-foreground">Today's preparation is tomorrow's victory.</p>
      </div>
      <ul className="mt-4 space-y-1.5 rounded-lg bg-accent/60 px-4 py-3 text-sm">
        {["Learn from your own lab's material, made by your own trainers", "Practise until you're confident, with a new test every time", 'Every test brings you one step closer to your dream job'].map(line => <li key={line} className="flex items-start gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-primary" />{line}</li>)}
      </ul>
      <div role="tablist" aria-label="Account type" className="mt-6 grid grid-cols-2 border-b border-border">
        {(['student', 'staff'] as const).map(value => <button key={value} type="button" role="tab" aria-selected={tab === value}
          onClick={() => switchTo(value)}
          className={`-mb-px flex h-11 items-center justify-center gap-2 border-b-2 text-[15px] transition-colors ${tab === value ? 'border-primary font-semibold text-primary' : 'border-transparent font-medium text-muted-foreground hover:text-foreground'}`}>
          {value === 'student' ? <GraduationCap size={16} /> : <BriefcaseBusiness size={16} />}{t(value === 'student' ? 'Student' : 'Staff')}
        </button>)}
      </div>
      <h2 className="mb-4 mt-5 text-base font-semibold">{t(heading)}</h2>
      {notice && <p role="status" className="mb-4 flex items-start gap-2 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-primary" />{notice}</p>}
      {tab === 'student' && mode === 'sign-up' && <p className="mb-4 text-sm text-muted-foreground">Free student access. We'll email you a link to confirm your address. Click it and you're signed in to your lab.</p>}
      {tab === 'staff' && mode === 'sign-up' && <p className="mb-4 text-sm text-muted-foreground">Staff accounts are approved by the portal admin. No confirmation email is sent.</p>}
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); void submit(); }}>
        {mode !== 'recover' && <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="mb-2 text-sm font-semibold">{tab === 'student' ? 'Your school and lab' : 'Lab you work in'}</p>
          <LabPicker schoolId={schoolId} labId={labId} disabled={busy} onChange={(s, l) => { setSchoolId(s); setLabId(l); }} />
          <p className="mt-2 text-xs text-muted-foreground">{mode === 'sign-up' ? "You will see only this lab's content. Only the admin can change it later." : 'Choose the lab your account belongs to.'}</p>
        </div>}
        {mode === 'sign-up' && <label className="block text-sm font-medium"><span className="flex items-center gap-2"><User size={14} /> Full name</span><input required={tab === 'staff'} maxLength={100} autoComplete="name" value={name} onChange={e => setName(e.target.value)} className={inputClass} /></label>}
        <label className="block text-sm font-medium"><span className="flex items-center gap-2"><Mail size={14} /> {t('Email')}</span><input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={inputClass} /></label>
        {mode !== 'recover' && <div><label className="block text-sm font-medium">{t('Password')}<div className="relative mt-1.5">
          <input required minLength={mode === 'sign-up' ? 8 : 1} type={showPassword ? 'text' : 'password'} autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} className="h-11 w-full rounded-md border border-input bg-card px-3 pr-12 text-[15px]" />
          <Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1" title={showPassword ? 'Hide password' : 'Show password'} aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff /> : <Eye />}</Button>
        </div></label>{mode === 'sign-up' && <p className="mt-1 text-xs text-muted-foreground">At least 8 characters.</p>}</div>}
        <Button className="h-11 w-full text-[15px]" disabled={busy}>{busy ? 'Please wait…' : mode === 'recover' ? 'Send reset link' : mode === 'sign-up' ? (tab === 'student' ? 'Create account' : 'Send request to admin') : t('Sign in')}</Button>
      </form>
      <p role="status" className="my-3 text-sm text-muted-foreground">{message}</p>
      <div className="space-y-2">
        {mode === 'sign-in' && <Button variant="link" className="w-full" disabled={busy} onClick={() => { setMode('recover'); setMessage(''); }}>{t('Forgot password?')}</Button>}
        {mode === 'recover' && <Button variant="outline" className="w-full" disabled={busy} onClick={() => { setMode('sign-in'); setMessage(''); }}>Back to sign in</Button>}
        {showGoogle && tab === 'student' && mode !== 'recover' && <Button className="google-sign-in h-11 w-full" variant="outline" disabled={busy} onClick={() => void google()}><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"/></svg>{t('Continue with Google')}</Button>}
        {mode !== 'recover' && <Button className="w-full" variant="ghost" disabled={busy} onClick={() => { setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up'); setMessage(''); }}>
          {mode === 'sign-up' ? 'Already registered? Sign in' : tab === 'student' ? t('Create a student account') : 'New staff member? Request an account'}
        </Button>}
      </div>
    </section>
    </main>
    <footer className="border-t border-border bg-card px-4 py-4 text-center text-[13px] text-muted-foreground"><p className="mb-1 text-sm italic text-foreground">Skilling India's youth, together with TATA IIS.</p>Sign in to your own lab · Students confirm their email · Staff accounts are approved by the admin</footer>
  </div>;
}

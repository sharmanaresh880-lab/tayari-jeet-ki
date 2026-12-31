import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { BookOpen, Eye, FlaskConical, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { User as StudentUser } from '@supabase/supabase-js';
import { useStudentSession } from '@/components/student/student-session';
import { StudentLogin } from '@/components/student/student-login';
import { StudentMaterial } from '@/components/student/student-material';
import { StudentDashboard } from '@/components/student/student-dashboard';
import { ManualQuestionBank } from '@/components/student/manual-question-bank';
import { StudentProfile } from '@/components/student/student-profile';
import { useStudentRecords } from '@/components/student/use-student-records';
import { roboticsMaterials } from "@/lib/robotics-materials";
import { PortalLanguageProvider, PortalLanguagePicker, PortalLanguageNotice, usePortalLanguage } from '@/components/student/portal-language';
import type { StudyMaterial as Book } from "@/lib/study-materials";
import { AdminPanel } from '@/components/student/admin-panel';
import { AccountGate } from '@/components/student/account-gate';
import { MockTestCenter } from '@/components/student/mock-test-center';
import { accessFor, canManageLab, navFor, roleLabels, type Role } from '@/lib/roles';
import { readableKind, readableLink } from '@/lib/lab-file-text';
import { useLabContent } from '@/components/student/lab-content-manager';
import { useHiddenManuals } from '@/components/student/lab-bookshelf';
import { LabGate } from '@/components/student/lab-gate';
import { useLabs } from '@/components/student/lab-picker';
import { LabLibrary } from '@/components/student/lab-library';
import { LabContentManager } from '@/components/student/lab-content-manager';
import { PracticeGenerator } from '@/components/student/practice-generator';
import { labLabel, manualsForLab } from '@/lib/labs';

export const Route = createFileRoute("/")({
  // The portal is drawn in the browser. This keeps the large built-in manual text out of the
  // server's work on each visit, so it fits the free hosting plan's per-request limit.
  ssr: false,
  // Share links: /?as=student&lab=industrial-robotics opens sign-in with the tab and lab already chosen.
  validateSearch: (search: Record<string, unknown>): { confirmed?: boolean; as?: 'student' | 'staff' | 'admin'; lab?: string } => ({
    ...(search.confirmed === true || search.confirmed === "true" ? { confirmed: true } : {}),
    ...(search.as === 'student' || search.as === 'staff' || search.as === 'admin' ? { as: search.as } : {}),
    ...(typeof search.lab === 'string' && search.lab.length <= 120 ? { lab: search.lab } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Tayari Jeet Ki · TATA IIS — Aaj ki tayari, kal ki jeet" },
      {
        name: "description",
        content:
          "Private student progress, robotics manuals and practice for industrial robots, cobots and autonomous robots.",
      },
      { property: "og:title", content: "Tayari Jeet Ki · TATA IIS" },
      { property: "og:description", content: "Study industrial robotics, cobots and autonomous robots with uploaded manuals, private notes and saved quiz scores." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TayariJeetKi,
});

type Question = { bookId: string; q: string };

const questionBank: Question[] = [
  { bookId: 'uploaded-irc5', q: 'What is TCP in robot programming?' },
  { bookId: 'uploaded-cobot-handbook', q: 'Why is a cobot application risk assessment required?' },
  { bookId: 'uploaded-amr-assessment', q: 'AMR' },
];

function TayariJeetKi() {
  const { user, loading, error } = useStudentSession();
  const { confirmed, as, lab } = Route.useSearch();
  if (loading) return <div className="study-library min-h-screen bg-background p-8 text-foreground" role="status">Checking sign-in…</div>;
  if (error) return <div className="study-library min-h-screen bg-background p-8 text-foreground"><p role="alert">{error}</p><Button onClick={() => window.location.reload()}>Retry</Button></div>;
  // One language setting for the sign-in page and the portal, so a choice made before signing in stays.
  return <PortalLanguageProvider>
    {!user
      ? <StudentLogin {...(confirmed ? { notice: 'Your email is confirmed. Choose your school and lab, then sign in with your email and password.' } : {})} {...(as ? { linkRole: as } : {})} {...(lab ? { linkLab: lab } : {})} />
      : <StudentPortal key={user.id} user={user} />}
  </PortalLanguageProvider>;
}

function StudentPortal({ user }: { user: StudentUser }) {
  const records = useStudentRecords(user.id);
  const { signOut } = useStudentSession();
  if (records.isPending) return <div className="study-library min-h-screen bg-background p-8 text-foreground" role="status">Loading your study records…</div>;
  if (records.isError || !records.data) return <div className="study-library min-h-screen bg-background p-8 text-foreground"><p role="alert">Unable to load your saved records.</p><Button onClick={() => void records.refetch()}>Retry</Button><Button variant="outline" onClick={() => void signOut()}>Sign out</Button></div>;
  const { profile } = records.data;
  const access = accessFor(profile);
  if (access !== 'portal') return <AccountGate access={access} email={user.email ?? ''} onSignOut={signOut} onRefresh={() => void records.refetch()} />;
  return <LabGate role={profile!.role} accountLab={profile!.lab_id ?? null} email={user.email ?? ''} onSignOut={signOut} onAssigned={records.refresh}>
    {labId => <PortalBody user={user} role={profile!.role} startLab={labId} />}
  </LabGate>;
}

function PortalBody({ user, role, startLab }: { user: StudentUser; role: Role; startLab: string }) {
  const {t} = usePortalLanguage();
  const records = useStudentRecords(user.id);
  const labs = useLabs();
  const { signOut } = useStudentSession();
  const [signoutError, setSignoutError] = useState('');
  const [active, setActive] = useState("My Dashboard");
  // Students and staff always work in their own lab; the admin can switch to any lab.
  const [viewLab, setViewLab] = useState(startLab);
  const labId = role === 'admin' ? viewLab : (records.data?.profile?.lab_id ?? startLab);
  const lab = labs.data?.labs.find(l => l.id === labId);
  const labName = lab?.name ?? '';
  const ownLab = records.data?.profile?.lab_id ?? null;
  const canManage = canManageLab(role, ownLab, labId);
  const allManuals = useMemo(() => manualsForLab(roboticsMaterials, labName), [labName]);
  const hiddenManuals = useHiddenManuals(labId);
  const manuals = useMemo(() => allManuals.filter(m => !(hiddenManuals.data ?? []).includes(m.id)), [allManuals, hiddenManuals.data]);
  // Question-bank menus also appear when staff have uploaded readable files (PDF, PowerPoint, Word) to this lab.
  const labContent = useLabContent(labId);
  const labHasReadableFiles = (labContent.data ?? []).some(c => !c.hidden && (c.kind === 'file' ? (!!readableKind(c.file_name) || c.file_name.toLowerCase().endsWith('.zip')) : c.kind === 'link' && readableLink(c.url)));
  const [selectedBook, setSelectedBook] = useState<Book | undefined>();
  const [sourcePage, setSourcePage] = useState<number | undefined>();
  const [openTestId, setOpenTestId] = useState<string | null>(null);
  const [openLabItem, setOpenLabItem] = useState<string | null>(null);
  const openTests = (setId: string | null = null) => { setOpenTestId(setId); setActive('Appear Mock Test'); };
  const book = selectedBook && manuals.some(m => m.id === selectedBook.id) ? selectedBook : manuals[0];

  const selectedQuestions = useMemo(
    () => questionBank.filter((q) => q.bookId === book?.id),
    [book],
  );
  if (!records.data) return null;
  const { materials, attempts, profile } = records.data;
  const selectedRecord = materials.find(m => m.material_id === book?.id);
  const readBook = (next: Book, page?: number) => { setSourcePage(page); setSelectedBook(next); setActive('View Books'); };

  const nav = navFor(role, { hasManuals: manuals.length > 0 || labHasReadableFiles, canManage });
  const ownLabName = labs.data?.labs.find(l => l.id === ownLab)?.name ?? '';
  const displayName = profile?.display_name || user.email || 'Student';
  const go = (item: string) => { setActive(item); setOpenTestId(null); };
  const current = active === 'View Books' ? 'Study Material' : active;
  const fullLab = labs.data ? labLabel(labId, labs.data.schools, labs.data.labs) : '';
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">TJ</span>
              <span className="text-lg font-bold tracking-tight">Tayari Jeet Ki</span>
              {role === 'admin' && labs.data
                ? <label className="ml-2 flex items-center gap-1 text-sm"><FlaskConical size={16} className="text-primary" /><span className="sr-only">Lab to view</span>
                    <select value={viewLab} onChange={e => { setViewLab(e.target.value); setOpenTestId(null); }} className="h-9 max-w-64 rounded-md border border-input bg-card px-2 font-medium">
                      {labs.data.grouped.map(s => <optgroup key={s.id} label={s.name}>{s.labs.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
                    </select></label>
                : fullLab && <span title={fullLab} className="ml-2 hidden max-w-80 truncate rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-sm font-medium text-primary md:inline-flex md:items-center md:gap-1"><FlaskConical size={14} />{labName}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <PortalLanguagePicker />
              <span className="flex items-center gap-2 rounded-full border border-border py-1 pl-1 pr-3 text-sm font-medium">
                <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">{(profile?.display_name || user.email || 'S').trim().charAt(0).toUpperCase()}</span>
                <span className="hidden max-w-48 truncate sm:inline">{displayName}{profile?.student_id ? ` · ${profile.student_id}` : ''}</span>
                <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">{roleLabels[role]}</span>
              </span>
              <Button variant="outline" size="sm" onClick={async () => { try { await signOut(); } catch { setSignoutError('Unable to sign out. Please retry.'); } }}>{t('Sign out')}</Button>
            </div>
          </div>
          <nav aria-label="Main menu" className="-mb-px flex gap-1 overflow-x-auto">
            {nav.map((item) => (
              <button key={item} type="button" onClick={() => go(item)} aria-current={current === item ? 'page' : undefined}
                className={`min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm transition-colors ${current === item ? 'border-primary font-semibold text-primary' : 'border-transparent font-medium text-muted-foreground hover:text-foreground'}`}>
                {t(item)}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        <PortalLanguageNotice />
        <main className="min-w-0 space-y-5">
          {signoutError && <p role="alert">{signoutError}</p>}
          {!lab && labs.isSuccess && <p role="alert">Your lab could not be found. It may have been renamed or removed. Contact the admin.</p>}
          {role === 'admin' && lab && !canManage && <p className="flex items-start gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900"><Lock size={16} className="mt-0.5 shrink-0" /><span><strong>View only.</strong> You are looking at {labName}. Only {labName} staff can add or delete its material. You manage {ownLabName ? <strong>{ownLabName}</strong> : 'your own lab'}{ownLabName ? '' : ' (choose it in the Admin Panel)'}.</span></p>}

          {lab && active === "Study Material" && <LabLibrary key={labId} labId={labId} labName={labName} manuals={manuals} onReadManual={m => readBook(m)} canDownload={role !== 'student'} progress={{ userId: user.id, records: materials, refresh: records.refresh }} openId={openLabItem} onOpened={() => setOpenLabItem(null)} {...(canManage ? { onManage: () => go('Manage Lab Content') } : {})} />}

          {lab && active === "Practice Test" && <PracticeGenerator key={labId} userId={user.id} labId={labId} labName={labName} refresh={records.refresh} />}

          {lab && active === "Manage Lab Content" && canManage && <LabContentManager key={labId} labId={labId} labName={fullLab || labName} shortName={labName} manuals={allManuals} />}
          {lab && active === "Manage Lab Content" && !canManage && <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">You can add or delete material only in your own lab.</p>}

          {active === "View Books" && book && (
            <section className="grid xl:grid-cols-[260px_minmax(0,1fr)] gap-5">
              <Panel title={t('Books')} icon={<BookOpen />}>
                <div className="max-h-96 space-y-2 overflow-y-auto">
                  {manuals.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => { setSourcePage(undefined); setSelectedBook(item); }}
                      className={`w-full rounded-lg border p-3 text-left transition-colors ${
                        book.id === item.id
                          ? "border-primary bg-accent"
                          : "border-border bg-card hover:bg-muted"
                      }`}
                    >
                      <p className="font-semibold text-sm">{t(item.title)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t(item.subject)} • {item.type}
                      </p>
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel title={t(book.title)} icon={<Eye />}>
                <div className="study-library mb-4 flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setActive("Study Material")}><BookOpen /> {t('Back to materials')}</Button>
                </div>
                <div className="flex flex-wrap gap-2 mb-4">
                  {book.tags.map((tag) => (
                    <span key={tag} className="rounded-full border border-primary/20 bg-accent px-2 py-0.5 text-xs text-accent-foreground">{tag}</span>
                  ))}
                </div>
                <StudentMaterial key={`${book.id}-${sourcePage ?? "saved"}`} material={book} {...(sourcePage ? { initialPage: sourcePage } : {})} userId={user.id} {...(selectedRecord ? { record: selectedRecord } : {})} refresh={records.refresh} />
                {selectedQuestions.length > 0 && (
                  <div className="mt-5">
                    <p className="mb-2 text-sm font-semibold text-primary">{t('Related questions')}</p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                      {selectedQuestions.map((q, i) => <li key={i}>{q.q}</li>)}
                    </ul>
                  </div>
                )}
              </Panel>
            </section>
          )}

          {active === "Build Question Bank" && (manuals.length > 0 || labHasReadableFiles) &&
            <ManualQuestionBank userId={user.id} labId={labId} manuals={manuals} view="generate" onBank={() => setActive('Question Bank')} onRead={readBook} onTests={id => openTests(id)} />}

          {active === "Question Bank" && (manuals.length > 0 || labHasReadableFiles) &&
            <ManualQuestionBank userId={user.id} labId={labId} manuals={manuals} view="bank" onBank={() => setActive('Question Bank')} onRead={readBook} onTakeTest={id => openTests(id)} />}

          {active === "Create Mock Test" && (manuals.length > 0 || labHasReadableFiles) &&
            <ManualQuestionBank key="create-test" userId={user.id} labId={labId} manuals={manuals} view="create-test" onBank={() => setActive('Question Bank')} onRead={readBook} onTests={id => openTests(id)} />}

          {active === "Appear Mock Test" && <MockTestCenter userId={user.id} attempts={attempts} manuals={manuals} openSetId={openTestId} onOpenSet={setOpenTestId} refresh={records.refresh} onCreate={() => setActive('Create Mock Test')} onRead={readBook} />}

          {active === "Admin Panel" && role === 'admin' && <AdminPanel adminId={user.id} adminLab={ownLab} books={roboticsMaterials} onOwnLabChanged={records.refresh} />}

          {active === "My Dashboard" && <>
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-6 py-5">
              <div><h1 className="text-2xl font-bold tracking-tight">{t('Welcome back')}, {displayName}</h1><p className="mt-1 text-muted-foreground">{labName ? <>{labName} · </> : null}{t('Read your study material, then test yourself with a practice test.')}</p></div>
              <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => go('Study Material')}>{t('Study Material')}</Button><Button onClick={() => go('Practice Test')}>{t('Practice Test')}</Button>{canManage && <Button variant="outline" onClick={() => go('Manage Lab Content')}>{t('Manage Lab Content')}</Button>}</div>
            </section>
            <StudentDashboard materials={materials} attempts={attempts} books={roboticsMaterials} readable={manuals} onRead={readBook} onOpenLab={id => { setOpenLabItem(id); setActive('Study Material'); }} />
            <StudentProfile userId={user.id} role={role} initialName={profile?.display_name ?? ''} initialId={profile?.student_id ?? ''} refresh={records.refresh} />
          </>}

        </main>
      </div>
    </div>
  );
}

function Panel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold [&_svg]:size-5 [&_svg]:text-primary">{icon}{title}</h2>
      {children}
    </section>
  );
}





import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import {
  BookOpen,
  FileText,
  Brain,
  ClipboardCheck,
  BarChart3,
  Upload,
  Star,
  Lock,
  User,
  Timer,
  Trophy,
  Highlighter,
  Eye,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StudyLibrary } from "@/components/study-library";
import type { User as StudentUser } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useStudentSession } from '@/components/student/student-session';
import { StudentLogin } from '@/components/student/student-login';
import { StudentMaterial } from '@/components/student/student-material';
import { StudentDashboard } from '@/components/student/student-dashboard';
import { ManualQuestionBank } from '@/components/student/manual-question-bank';
import { StudentProfile } from '@/components/student/student-profile';
import { useStudentRecords } from '@/components/student/use-student-records';
import { roboticsMaterials, roboticsSubjects } from "@/lib/robotics-materials";
import { mockTestTopics } from '@/lib/student-quiz';
import { PortalLanguageProvider, PortalLanguagePicker, PortalLanguageNotice, usePortalLanguage } from '@/components/student/portal-language';
import type { StudyMaterial as Book } from "@/lib/study-materials";
import { AdminPanel } from '@/components/student/admin-panel';
import { AiQuestionAssistant } from '@/components/student/ai-question-assistant';
import { AccountGate } from '@/components/student/account-gate';
import { MockTestCenter } from '@/components/student/mock-test-center';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { aiAssistantStatus } from '@/lib/ai-questions.functions';
import { accessFor, navFor, roleLabels } from '@/lib/roles';

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { confirmed?: boolean } =>
    search.confirmed === true || search.confirmed === "true" ? { confirmed: true } : {},
  head: () => ({
    meta: [
      { title: "Tayari Jeet Ki — Student Knowledge-Check Portal" },
      {
        name: "description",
        content:
          "Private student progress, robotics manuals and practice for industrial robots, cobots and autonomous robots.",
      },
      { property: "og:title", content: "Tayari Jeet Ki — Study Materials & Practice" },
      { property: "og:description", content: "Study industrial robotics, cobots and autonomous robots with uploaded manuals, private notes and saved quiz scores." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TayariJeetKi,
});

const subjects = roboticsSubjects;
const preloadedBooks: Book[] = roboticsMaterials;

type Question = {
  bookId: string;
  type: string;
  q: string;
  answer: string;
  options?: string[];
};

const questionBank: Question[] = [
  { bookId: 'uploaded-irc5', type: 'MCQ', q: 'What is TCP in robot programming?', options: ['Tool Center Point', 'Total Control Program', 'Torque Control Path', 'Tool Current Position'], answer: 'Tool Center Point' },
  { bookId: 'uploaded-cobot-handbook', type: 'Q&A', q: 'Why is a cobot application risk assessment required?', answer: 'It identifies application hazards and determines protective measures before collaborative operation.' },
  { bookId: 'uploaded-amr-assessment', type: 'Flash Card', q: 'AMR', answer: 'Autonomous Mobile Robot: a mobile robot that navigates its environment.' },
];

type GenItem = { q?: string; front?: string; answer?: string; back?: string; options?: string[] };

function buildGeneratedItems({
  topic,
  language,
  count,
  mode,
}: {
  topic: string;
  language: string;
  count: number | string;
  mode: string;
}): GenItem[] {
  const baseTopic = topic || "Industrial Robotics";
  return Array.from({ length: Number(count || 5) }, (_, i) => {
    const n = i + 1;
    if (mode === "Flash Card")
      return {
        front: `${baseTopic} Key Term ${n}`,
        back: `${language}: Short revision point for ${baseTopic} concept ${n}.`,
      };
    if (mode === "MCQ")
      return {
        q: `${language}: Which statement is correct for ${baseTopic} concept ${n}?`,
        answer: `Correct principle of ${baseTopic} concept ${n}`,
        options: ["Correct principle", "Wrong sequence", "Unsafe method", "Unrelated tool"],
      };
    return {
      q: `${language}: Explain ${baseTopic} concept ${n}.`,
      answer: `This answer explains ${baseTopic} concept ${n} using basic definition, application and industrial example.`,
    };
  });
}

function TayariJeetKi() {
  const { user, loading, error } = useStudentSession();
  const { confirmed } = Route.useSearch();
  if (loading) return <div className="study-library min-h-screen bg-background p-8 text-foreground" role="status">Checking sign-in…</div>;
  if (error) return <div className="study-library min-h-screen bg-background p-8 text-foreground"><p role="alert">{error}</p><Button onClick={() => window.location.reload()}>Retry</Button></div>;
  // One language setting for the sign-in page and the portal, so a choice made before signing in stays.
  return <PortalLanguageProvider>
    {!user
      ? <StudentLogin {...(confirmed ? { notice: 'Your email is confirmed. Sign in with your email and password to start studying.' } : {})} />
      : <StudentPortal key={user.id} user={user} />}
  </PortalLanguageProvider>;
}

function StudentPortal({ user }: { user: StudentUser }) {
  const {t} = usePortalLanguage();
  const records = useStudentRecords(user.id);
  const { signOut } = useStudentSession();
  const [signoutError, setSignoutError] = useState('');
  const [active, setActive] = useState("My Dashboard");
  const [selectedBook, setSelectedBook] = useState<Book | undefined>(preloadedBooks[0]);
  const [sourcePage, setSourcePage] = useState<number | undefined>();
  const [topic, setTopic] = useState<string>(mockTestTopics[0]);
  const [language, setLanguage] = useState("English");
  const [count, setCount] = useState<number | string>(5);
  const [mode, setMode] = useState("MCQ");
  const [mockType, setMockType] = useState("MCQ");
  const [builder, setBuilder] = useState<'ai' | 'free'>('ai');
  const [openTestId, setOpenTestId] = useState<string | null>(null);
  const openTests = (setId: string | null = null) => { setOpenTestId(setId); setActive('Appear Mock Test'); };
  const checkAi = useServerFn(aiAssistantStatus);
  const aiStatus = useQuery({ queryKey: ['student-records', user.id, 'ai-status'], queryFn: () => checkAi(), staleTime: 5 * 60 * 1000 });
  const aiReady = aiStatus.data?.available === true;
  const [generated, setGenerated] = useState<GenItem[]>(
    buildGeneratedItems({ topic, language, count, mode }),
  );


  const selectedQuestions = useMemo(
    () => questionBank.filter((q) => q.bookId === selectedBook?.id),
    [selectedBook],
  );
  if (records.isPending) return <div className="study-library min-h-screen bg-background p-8 text-foreground" role="status">Loading your study records…</div>;
  if (records.isError || !records.data) return <div className="study-library min-h-screen bg-background p-8 text-foreground"><p role="alert">Unable to load your saved records.</p><Button onClick={() => void records.refetch()}>Retry</Button><Button variant="outline" onClick={() => void signOut()}>Sign out</Button></div>;
  const { materials, attempts, profile } = records.data;
  const access = accessFor(profile);
  if (access !== 'portal') return <AccountGate access={access} email={user.email ?? ''} onSignOut={signOut} onRefresh={() => void records.refetch()} />;
  const role = profile!.role;
  const selectedRecord = materials.find(m => m.material_id === selectedBook?.id);
  const readBook = (book: Book, page?: number) => { setSourcePage(page); setSelectedBook(book); setActive('View Books'); };

  const nav = navFor(role);
  const builderSwitch = !aiReady ? null : (
    <div role="tablist" aria-label="How to create questions" className="study-library inline-grid grid-cols-2 gap-1 rounded-md border border-border p-1 text-foreground">
      {([['ai', 'AI Assistant'], ['free', 'Quick generator (no AI)']] as const).map(([value, label]) => (
        <button key={value} type="button" role="tab" aria-selected={builder === value} onClick={() => setBuilder(value)}
          className={`rounded px-3 py-2 text-sm font-medium transition-colors ${builder === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}>{label}</button>
      ))}
    </div>
  );

  const displayName = profile?.display_name || user.email || 'Student';
  const go = (item: string) => { setActive(item); setOpenTestId(null); };
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">TJ</span>
              <span className="text-lg font-bold tracking-tight">Tayari Jeet Ki</span>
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
              <button key={item} type="button" onClick={() => go(item)} aria-current={active === item ? 'page' : undefined}
                className={`min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm transition-colors ${active === item ? 'border-primary font-semibold text-primary' : 'border-transparent font-medium text-muted-foreground hover:text-foreground'}`}>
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
          {active === "Bookshelf" && (
            <StudyLibrary materials={preloadedBooks} subjects={subjects} onRead={readBook} />
          )}

          {active === "View Books" && selectedBook && (
            <section className="grid xl:grid-cols-[260px_minmax(0,1fr)] gap-5">
              <Panel title={t('Books')} icon={<BookOpen />}>
                <div className="max-h-96 space-y-2 overflow-y-auto">
                  {preloadedBooks.map((book) => (
                    <button
                      key={book.id}
                      onClick={() => { setSourcePage(undefined); setSelectedBook(book); }}
                      className={`w-full rounded-lg border p-3 text-left transition-colors ${
                        selectedBook.id === book.id
                          ? "border-primary bg-accent"
                          : "border-border bg-card hover:bg-muted"
                      }`}
                    >
                      <p className="font-semibold text-sm">{t(book.title)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t(book.subject)} • {book.type}
                      </p>
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel title={t(selectedBook.title)} icon={<Eye />}>
                <div className="study-library mb-4 flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setActive("Bookshelf")}><BookOpen /> {t('Back to materials')}</Button>
                </div>
                <div className="flex flex-wrap gap-2 mb-4">
                  {selectedBook.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full border border-primary/20 bg-accent px-2 py-0.5 text-xs text-accent-foreground"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <StudentMaterial key={`${selectedBook.id}-${sourcePage ?? "saved"}`} material={selectedBook} {...(sourcePage ? { initialPage: sourcePage } : {})} userId={user.id} {...(selectedRecord ? { record: selectedRecord } : {})} refresh={records.refresh} />
                {selectedQuestions.length > 0 && (
                  <div className="mt-5">
                    <p className="mb-2 text-sm font-semibold text-primary">{t('Related questions')}</p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                      {selectedQuestions.map((q, i) => (
                        <li key={i}>{q.q}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </Panel>
            </section>
          )}

          {active === "Build Question Bank" && <>
            {builderSwitch}
            {builder === 'ai' && aiReady
              ? <AiQuestionAssistant key="ai-bank" userId={user.id} manuals={roboticsMaterials} mode="bank" onSaved={id => openTests(id)} onRead={readBook} />
              : <ManualQuestionBank userId={user.id} manuals={roboticsMaterials} view="generate" onBank={() => setActive('Question Bank')} onRead={readBook} onTests={id => openTests(id)} />}
          </>}

          {active === "Question Bank" && <>
            <ManualQuestionBank userId={user.id} manuals={roboticsMaterials} view="bank" onBank={() => setActive('Question Bank')} onRead={readBook} onTakeTest={id => openTests(id)} />
          </>}

          {active === "Create Mock Test" && <>
            {builderSwitch}
            {builder === 'ai' && aiReady
              ? <AiQuestionAssistant key="ai-test" userId={user.id} manuals={roboticsMaterials} mode="test" onSaved={id => openTests(id)} onRead={readBook} />
              : <ManualQuestionBank key="create-test" userId={user.id} manuals={roboticsMaterials} view="create-test" onBank={() => setActive('Question Bank')} onRead={readBook} onTests={id => openTests(id)} />}
          </>}

          {active === "Appear Mock Test" && <MockTestCenter userId={user.id} attempts={attempts} manuals={roboticsMaterials} openSetId={openTestId} onOpenSet={setOpenTestId} refresh={records.refresh} onCreate={() => setActive('Create Mock Test')} onRead={readBook} />}

          {active === "Admin Panel" && role === 'admin' && <AdminPanel adminId={user.id} books={preloadedBooks} />}

          {active === "My Dashboard" && <>
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-6 py-5">
              <div><h1 className="text-2xl font-bold tracking-tight">{t('Welcome back')}, {displayName}</h1><p className="mt-1 text-muted-foreground">{t('Pick up a manual or test yourself on what you have read.')}</p></div>
              <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => go('Build Question Bank')}>{t('Build Question Bank')}</Button><Button onClick={() => go('Create Mock Test')}>{t('Create Mock Test')}</Button></div>
            </section>
            <StudentDashboard materials={materials} attempts={attempts} books={preloadedBooks} onRead={readBook} />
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





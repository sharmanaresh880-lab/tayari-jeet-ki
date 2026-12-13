import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
const StudentSession = createContext<{ user: User | null; loading: boolean; error: string; signOut: () => Promise<void> }>({ user: null, loading: true, error: '', signOut: async () => {} });
export function StudentSessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const identity = useRef<string | null>(null);
  const queryClient = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    let alive = true; let transitioned = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED', 'PASSWORD_RECOVERY'].includes(event) || !alive) return;
      transitioned = true;
      const next = session?.user ?? null;
      if (identity.current !== (next?.id ?? null)) {
        void queryClient.cancelQueries({ queryKey: ['student-records'] });
        queryClient.removeQueries({ queryKey: ['student-records'] });
      }
      identity.current = next?.id ?? null;
      setUser(next); setLoading(false); setError('');
      void router.invalidate();
    });
    void supabase.auth.getUser().then(({ data, error: authError }) => {
      if (!alive || transitioned) return;
      identity.current = data.user?.id ?? null; setUser(data.user);
      if (authError && authError.name !== 'AuthSessionMissingError') setError('Unable to check your sign-in. Please refresh and try again.');
      setLoading(false);
    }).catch(() => { if(alive) { setError('Unable to check your sign-in. Please refresh and try again.'); setLoading(false); } });
    return () => { alive = false; subscription.unsubscribe(); };
  }, [queryClient, router]);
  async function signOut() {
    setLoading(true);
    try {
      await queryClient.cancelQueries({ queryKey: ['student-records'] });
      queryClient.removeQueries({ queryKey: ['student-records'] });
      const { error: signoutError } = await supabase.auth.signOut();
      if (signoutError) throw signoutError;
      identity.current = null; setUser(null);
      await router.navigate({ to: '/', replace: true });
    } finally { setLoading(false); }
  }
  return <StudentSession.Provider value={{ user, loading, error, signOut }}>{children}</StudentSession.Provider>;
}
export const useStudentSession = () => useContext(StudentSession);

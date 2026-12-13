import { useQuery, useQueryClient } from '@tanstack/react-query';
import { studentRecordsKey, studentOwnsRecord } from '@/lib/student-access';
import { supabase } from '@/integrations/supabase/client';
export function useStudentRecords(userId: string) {
  const client = useQueryClient();
  const key = studentRecordsKey(userId);
  const query = useQuery({ queryKey: key, queryFn: async ({ signal }) => {
    const [materials, attempts, profile] = await Promise.all([
      supabase.from('student_materials').select().eq('user_id', userId).order('updated_at', { ascending: false }).limit(500).abortSignal(signal),
      supabase.from('quiz_attempts').select().eq('user_id', userId).order('created_at', { ascending: false }).limit(100).abortSignal(signal),
      supabase.from('profiles').select().eq('id', userId).abortSignal(signal).maybeSingle(),
    ]);
    if (materials.error || attempts.error || profile.error) throw new Error('Unable to load your saved records.');
    return { materials: (materials.data ?? []).filter(row => studentOwnsRecord(userId, row.user_id)), attempts: (attempts.data ?? []).filter(row => studentOwnsRecord(userId, row.user_id)), profile: profile.data && studentOwnsRecord(userId, profile.data.id) ? profile.data : null };
  }});
  return { ...query, refresh: () => client.invalidateQueries({ queryKey: key }) };
}

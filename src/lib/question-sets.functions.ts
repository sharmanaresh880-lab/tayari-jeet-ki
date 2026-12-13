import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { practiceQuestionSchema } from './manual-questions';
import { deleteSetInput, removeQuestionInput, renameSetInput } from './question-sets';

/**
 * Rename, delete and remove-question for saved question sets. Each one first reads the set with the
 * student's own session (row-level security only returns their sets), then writes with the server key,
 * limited to that set and that student. Students cannot change any other field this way.
 */
async function ownSet(supabase: SupabaseClient<Database>, userId: string, setId: string) {
  const [{ data: profile }, { data: set, error }] = await Promise.all([
    supabase.from('profiles').select('status').eq('id', userId).maybeSingle(),
    supabase.from('manual_question_sets').select().eq('id', setId).maybeSingle(),
  ]);
  if (profile?.status !== 'active') throw new Error('Your account is not active.');
  if (error || !set || set.user_id !== userId) throw new Error('This question set could not be found.');
  const { createSupabaseAdminClient } = await import('@/integrations/supabase/admin.server');
  return { set, admin: createSupabaseAdminClient() };
}

export const renameQuestionSet = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(renameSetInput)
  .handler(async ({ data, context }) => {
    const { admin } = await ownSet(context.supabase, context.userId, data.setId);
    const { error } = await admin.from('manual_question_sets').update({ name: data.name }).eq('id', data.setId).eq('user_id', context.userId);
    if (error) {
      console.error('[question sets] rename', error.message);
      throw new Error(error.message.includes('name') ? 'Renaming needs a database update (migration 0007). Ask the admin to run it.' : 'Could not rename. Please try again.');
    }
    return { name: data.name };
  });

export const deleteQuestionSet = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(deleteSetInput)
  .handler(async ({ data, context }) => {
    const { set, admin } = await ownSet(context.supabase, context.userId, data.setId);
    if (set.status === 'generating') throw new Error('Wait for this set to finish generating before deleting it.');
    const { error } = await admin.from('manual_question_sets').delete().eq('id', data.setId).eq('user_id', context.userId);
    if (error) { console.error('[question sets] delete', error.message); throw new Error('Could not delete. Please try again.'); }
    return { ok: true as const };
  });

export const removeSetQuestion = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(removeQuestionInput)
  .handler(async ({ data, context }) => {
    const { set, admin } = await ownSet(context.supabase, context.userId, data.setId);
    const parsed = practiceQuestionSchema.array().safeParse(set.questions);
    if (set.status !== 'completed' || !parsed.success) throw new Error('This question set could not be read.');
    const questions = parsed.data;
    // The question text guards against removing the wrong one if the list changed in another tab.
    if (questions[data.index]?.question !== data.question) throw new Error('This set has changed. Reload the Question Bank and try again.');
    if (questions.length <= 1) throw new Error('A set needs at least one question. Delete the whole set instead.');
    const remaining = questions.filter((_, i) => i !== data.index);
    const { error } = await admin.from('manual_question_sets').update({ questions: remaining, requested_count: remaining.length }).eq('id', data.setId).eq('user_id', context.userId);
    if (error) { console.error('[question sets] remove question', error.message); throw new Error('Could not remove the question. Please try again.'); }
    return { count: remaining.length };
  });

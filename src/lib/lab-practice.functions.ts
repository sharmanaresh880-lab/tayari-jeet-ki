import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { gradeLabTest, submitLabTestInput, toLabQuestion } from './lab-practice';

/**
 * Saves the score of a practice test built in the browser. The browser marks the test straight away
 * (it works offline), but the saved score is always worked out again here from the questions in the
 * database, read with the student's own session so only their lab's questions can count.
 */
export const submitLabTest = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(submitLabTestInput)
  .handler(async ({ data, context }) => {
    const [{ data: profile }, { data: rows, error }] = await Promise.all([
      context.supabase.from('profiles').select('status, lab_id').eq('id', context.userId).maybeSingle(),
      context.supabase.from('lab_questions').select('id, lab_id, topic, difficulty, question, options, answer, explanation').in('id', data.questionIds),
    ]);
    if (profile?.status !== 'active') throw new Error('Your account is not active.');
    if (error) throw new Error('Could not check your answers. Please try again.');
    const byId = new Map((rows ?? []).map(r => [r.id, toLabQuestion(r)]));
    const questions = data.questionIds.map(id => byId.get(id));
    if (questions.some(q => !q)) throw new Error('Some questions in this test were changed or removed by staff. Your score was not saved.');
    const graded = gradeLabTest(questions as NonNullable<(typeof questions)[number]>[], data.answers);

    const { createSupabaseAdminClient } = await import('@/integrations/supabase/admin.server');
    const admin = createSupabaseAdminClient();
    const { error: saveError } = await admin.from('quiz_attempts').insert({
      id: data.attemptId, user_id: context.userId, topic: data.title,
      answers: { labTest: true, labId: profile.lab_id, questionIds: data.questionIds, responses: data.answers },
      score: graded.score, total: graded.total,
    });
    if (saveError && saveError.code !== '23505') {
      console.error('[lab test] attempt not saved', saveError.message);
      throw new Error('Your test was marked but the score could not be saved. It will be saved next time you are online.');
    }
    return { score: graded.score, total: graded.total };
  });

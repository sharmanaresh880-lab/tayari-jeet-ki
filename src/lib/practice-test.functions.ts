import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { practiceQuestionSchema } from './manual-questions';
import { attemptTopic, gradeTest, submitPracticeInput } from './practice-test';

/**
 * Marks a mock test on the server and saves the score. The answer key never comes from the browser:
 * the questions are read from the saved set, so a score can't be faked. Attempts are written with the
 * server key because the quiz_attempts table only lets browsers insert the fixed robotics quiz.
 */
export const submitPracticeTest = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(submitPracticeInput)
  .handler(async ({ data, context }) => {
    const [{ data: profile }, { data: set, error: setError }] = await Promise.all([
      context.supabase.from('profiles').select('status').eq('id', context.userId).maybeSingle(),
      context.supabase.from('manual_question_sets').select().eq('id', data.setId).maybeSingle(),
    ]);
    if (profile?.status !== 'active') throw new Error('Your account is not active.');
    if (setError || !set || set.user_id !== context.userId || set.status !== 'completed') throw new Error('This test could not be found.');
    const questions = practiceQuestionSchema.array().safeParse(set.questions);
    if (!questions.success || questions.data.length === 0) throw new Error('This test could not be read.');
    if (data.answers.length !== questions.data.length) throw new Error('The answers do not match this test. Reload and try again.');

    const graded = gradeTest(questions.data, set.format, data.answers);
    const { createSupabaseAdminClient } = await import('@/integrations/supabase/admin.server');
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from('quiz_attempts').insert({
      id: data.attemptId, user_id: context.userId, topic: attemptTopic(set),
      answers: { setId: set.id, responses: data.answers }, score: graded.score, total: graded.total,
    });
    if (error && error.code !== '23505') {
      console.error('[mock test] attempt not saved', error.message);
      throw new Error('Your answers were marked but the score could not be saved. Please submit again.');
    }
    return graded;
  });

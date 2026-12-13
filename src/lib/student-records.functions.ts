import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { quizQuestions, quizTopic, scoreQuiz } from './student-quiz';

export const submitStudentQuiz = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ id: z.string().uuid(), answers: z.record(z.string().max(200)) }))
  .handler(async ({ data, context }) => {
    for (const question of quizQuestions) {
      if (!(question.options as readonly string[]).includes(data.answers[question.id] ?? '')) throw new Error('Answer every question before submitting.');
    }
    const answers = Object.fromEntries(quizQuestions.map(q => [q.id, data.answers[q.id] ?? '']));
    const result = scoreQuiz(answers);
    const row = { id: data.id, user_id: context.userId, topic: quizTopic, answers, ...result };
    const { data: attempt, error } = await context.supabase.from('quiz_attempts').insert(row).select().single();
    if (error?.code === '23505') {
      const existing = await context.supabase.from('quiz_attempts').select().eq('id', data.id).single();
      if (existing.error) throw new Error('Unable to retrieve saved quiz.');
      return existing.data;
    }
    if (error) throw new Error('Your quiz could not be saved. Please retry.');
    return attempt;
  });

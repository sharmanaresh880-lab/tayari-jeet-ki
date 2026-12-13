import { setTitle } from './question-sets';
import { z } from 'zod';
import type { PracticeQuestion } from './manual-questions';

export const submitPracticeInput = z.object({
  attemptId: z.string().uuid(),
  setId: z.string().uuid(),
  answers: z.array(z.string().max(500)).max(200),
});

/** Typed answers are compared ignoring case, spaces and punctuation ("Tool  center-point." = "tool center point"). */
export function normalizeAnswer(text: string) {
  return text.toLowerCase().normalize('NFKC').replace(/[\s\p{P}]+/gu, ' ').trim();
}

export type GradedQuestion = { given: string; correct: boolean; correctAnswer: string };

export function gradeTest(questions: PracticeQuestion[], format: string, answers: string[]) {
  const results: GradedQuestion[] = questions.map((q, i) => {
    const given = answers[i] ?? '';
    const correct = format === 'MCQ' ? given === q.answer : given.trim() !== '' && normalizeAnswer(given) === normalizeAnswer(q.answer);
    return { given, correct, correctAnswer: q.answer };
  });
  return { score: results.filter(r => r.correct).length, total: questions.length, results };
}

/** The title saved with each attempt, shown in the dashboard and to the admin. */
export function attemptTopic(set: { name?: string | null; material_title: string; start_page: number; end_page: number; format: string }) {
  return `Mock test: ${setTitle(set)} (pages ${set.start_page}–${set.end_page}, ${set.format})`;
}

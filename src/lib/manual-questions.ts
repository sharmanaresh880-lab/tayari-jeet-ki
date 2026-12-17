import { z } from 'zod';
import type { StudyMaterial } from './study-materials';
import { studyLanguages } from './study-languages';
export const minimumSourcePages = 1;
export const maximumSourcePages = 200;
export const minimumQuestions = 1;
export const maximumQuestions = 200;
export const generationInput = z.object({
  id: z.string().uuid(), materialId: z.string().min(1), startPage: z.number().int().min(1), endPage: z.number().int().min(1),
  count: z.number().int().min(minimumQuestions).max(maximumQuestions), format: z.enum(['MCQ', 'Q&A', 'Flash Card']), language: z.enum(studyLanguages),
}).refine(v => v.endPage >= v.startPage && v.endPage - v.startPage + 1 <= maximumSourcePages, `Select 1–${maximumSourcePages} consecutive pages.`);
export const practiceQuestionSchema = z.object({
  question: z.string().min(5).max(2000), answer: z.string().min(1).max(3000), options: z.array(z.string().min(1).max(500)).max(4),
  explanation: z.string().min(1).max(3000), sourcePage: z.number().int().min(1), sourceQuote: z.string().min(10).max(1000),
});
export type PracticeQuestion = z.infer<typeof practiceQuestionSchema>;
export function manualPages(material: StudyMaterial, start: number, end: number) {
  if (!material.originalFile || !['PDF', 'PPTX'].includes(material.type) || !material.sections?.length) throw new Error('Choose an uploaded PDF or presentation.');
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > material.sections.length || end < start || end - start + 1 > maximumSourcePages) throw new Error(`Select 1–${maximumSourcePages} valid pages within this manual.`);
  const pages = material.sections.slice(start - 1, end).map((s, i) => ({ page: start + i, text: s.content }));
  if (pages.reduce((n, p) => n + p.text.length, 0) > 1000000) throw new Error('This section is too large. Choose fewer pages.');
  if (pages.map(p => p.text).join('').trim().length < 100) throw new Error('These pages contain too little readable text. Choose another section.');
  return pages;
}
const normalize = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
export function validateQuestions(raw: unknown, pages: { page: number; text: string }[], count: number, format: string) {
  const result = z.object({ questions: z.array(practiceQuestionSchema).length(count) }).parse(raw).questions;
  const unique = new Set<string>();
  for (const q of result) {
    const page = pages.find(p => p.page === q.sourcePage);
    if (!page || !normalize(page.text).includes(normalize(q.sourceQuote))) throw new Error('A generated question could not be verified against its source page.');
    if (format === 'MCQ' && (q.options.length !== 4 || new Set(q.options).size !== 4 || !q.options.includes(q.answer))) throw new Error('Invalid multiple-choice answer.');
    if (format !== 'MCQ' && q.options.length !== 0) throw new Error('Unexpected answer options.');
    if (unique.has(normalize(q.question))) throw new Error('Duplicate question returned.');
    unique.add(normalize(q.question));
  }
  return result;
}
export const outputSchema = {
  type: 'object', additionalProperties: false, required: ['questions'], properties: { questions: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['question','answer','options','explanation','sourcePage','sourceQuote'], properties: {
      question: { type: 'string' }, answer: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, explanation: { type: 'string' }, sourcePage: { type: 'integer' }, sourceQuote: { type: 'string' },
    },
  } } },
};

/** Questions from a staff-uploaded lab file: the browser reads the file's pages and sends their text. */
export const labFileGenerationInput = z.object({
  id: z.string().uuid(), contentId: z.string().uuid(),
  startPage: z.number().int().min(1), endPage: z.number().int().min(1),
  count: z.number().int().min(minimumQuestions).max(maximumQuestions), format: z.enum(['MCQ', 'Q&A', 'Flash Card']), language: z.enum(studyLanguages),
  pages: z.array(z.object({ page: z.number().int().min(1), text: z.string().max(40000) })).min(1).max(maximumSourcePages),
}).refine(v => v.endPage >= v.startPage && v.endPage - v.startPage + 1 <= maximumSourcePages, `Select 1–${maximumSourcePages} consecutive pages.`)
  .refine(v => v.pages.length === v.endPage - v.startPage + 1 && v.pages.every((p, i) => p.page === v.startPage + i), 'The pages sent do not match the chosen range.')
  .refine(v => v.pages.reduce((n, p) => n + p.text.length, 0) <= 1000000, 'This section is too large. Choose fewer pages.');
export const labMaterialId = (contentId: string) => `lab:${contentId}`;

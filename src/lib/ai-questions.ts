// AI question assistant: limits, input validation and answer checking.
// Browser-safe (no SDK or secrets here) so the form and the server share the same rules.
import { z } from 'zod';
import type { StudyMaterial } from './study-materials';
import { studyLanguages, type StudyLanguage } from './study-languages';
import type { PracticeQuestion } from './manual-questions';

export const aiLimits = {
  maxPages: 40,
  minQuestions: 5,
  maxQuestions: 25,
  maxSourceCharacters: 150_000,
  requestsPerDay: 20,
} as const;

export const aiFormats = ['MCQ', 'Q&A', 'Flash Card'] as const;
export const aiDifficulties = ['Easy', 'Medium', 'Hard', 'Mixed'] as const;
export type AiFormat = (typeof aiFormats)[number];

const requestFields = {
  materialId: z.string().min(1),
  startPage: z.number().int().min(1),
  endPage: z.number().int().min(1),
  count: z.number().int().min(aiLimits.minQuestions).max(aiLimits.maxQuestions),
  format: z.enum(aiFormats),
  language: z.enum(studyLanguages),
  difficulty: z.enum(aiDifficulties),
  instructions: z.string().trim().max(1000).default(''),
};
const pageRange = (v: { startPage: number; endPage: number }) =>
  v.endPage >= v.startPage && v.endPage - v.startPage + 1 <= aiLimits.maxPages;
const pageRangeMessage = `Choose 1–${aiLimits.maxPages} consecutive pages.`;

export const aiQuestionSchema = z.object({
  question: z.string().min(5).max(2000),
  answer: z.string().min(1).max(3000),
  options: z.array(z.string().min(1).max(500)).max(4),
  explanation: z.string().min(1).max(3000),
  sourcePage: z.number().int().min(1),
  sourceQuote: z.string().min(10).max(1000),
});

export const aiGenerateInput = z.object(requestFields).refine(pageRange, pageRangeMessage);
export const aiRefineInput = z
  .object({
    ...requestFields,
    draft: z.array(aiQuestionSchema).min(1).max(aiLimits.maxQuestions),
    feedback: z.string().trim().min(3, 'Tell the assistant what to change.').max(1000),
  })
  .refine(pageRange, pageRangeMessage);
export const aiSaveInput = z
  .object({ ...requestFields, id: z.string().uuid(), questions: z.array(aiQuestionSchema).min(1).max(aiLimits.maxQuestions) })
  .refine(pageRange, pageRangeMessage);

export type AiGenerateRequest = z.infer<typeof aiGenerateInput>;

/** The manual pages the assistant may use, with page numbers the questions must cite. */
export function aiSourcePages(material: StudyMaterial, start: number, end: number) {
  if (!material.originalFile || !['PDF', 'PPTX'].includes(material.type) || !material.sections?.length) {
    throw new Error('Choose an uploaded PDF or presentation.');
  }
  const total = material.sections.length;
  if (start < 1 || end > total || end < start || end - start + 1 > aiLimits.maxPages) {
    throw new Error(`Choose 1–${aiLimits.maxPages} pages between 1 and ${total}.`);
  }
  const pages = material.sections.slice(start - 1, end).map((s, i) => ({ page: start + i, text: s.content }));
  const characters = pages.reduce((n, p) => n + p.text.length, 0);
  if (characters > aiLimits.maxSourceCharacters) throw new Error('These pages contain too much text. Choose fewer pages.');
  if (pages.map((p) => p.text).join('').trim().length < 200) throw new Error('These pages contain too little readable text. Choose other pages.');
  return pages;
}

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Keeps only questions that are well-formed and whose quote really appears on the cited page,
 * so nothing unsupported by the manual reaches the question bank.
 */
export function checkAiQuestions(raw: unknown[], pages: { page: number; text: string }[], format: AiFormat) {
  const kept: PracticeQuestion[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const parsed = aiQuestionSchema.safeParse(item);
    if (!parsed.success) continue;
    const q = parsed.data;
    const page = pages.find((p) => p.page === q.sourcePage);
    if (!page || !normalize(page.text).includes(normalize(q.sourceQuote))) continue;
    if (format === 'MCQ') {
      if (q.options.length !== 4 || new Set(q.options.map(normalize)).size !== 4 || !q.options.includes(q.answer)) continue;
    } else if (q.options.length !== 0) {
      q.options = [];
    }
    const key = normalize(q.question);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(q);
  }
  return { kept, dropped: raw.length - kept.length };
}

export const aiSystemPrompt = `You are the question-writing assistant for Tayari Jeet Ki, a training portal where industrial robotics students prepare for assessments on industrial robots, cobots, autonomous mobile robots and welding robots.

You write practice questions from the manual pages you are given, for a teacher or student who reviews them before saving.

Ground every question in the pages:
- Each question must be answerable from the cited page alone. Do not use outside knowledge for facts, values, part numbers or procedures.
- sourcePage is the number of the page the answer comes from.
- sourceQuote is copied character-for-character from that page: one or two consecutive sentences (under 300 characters) that support the answer. Do not paraphrase, translate or fix typos in it. Questions whose quote does not match the page are discarded automatically.
- Skip pages that are only copyright notices, tables of contents or indexes.

Write useful questions:
- Test understanding that matters on the shop floor or in the assessment: safety, setup, programming, operation, troubleshooting, terminology. Prefer one clear idea per question.
- Spread questions across the selected pages rather than clustering on one page.
- For MCQ: exactly four options, one correct, three plausible distractors of similar length and style; "answer" must equal the correct option exactly. Vary the position of the correct option.
- For Q&A: options is an empty list; the answer is 1–3 sentences.
- For Flash Card: options is an empty list; "question" is the term or prompt on the front, "answer" is the short definition on the back.
- explanation says in one or two sentences why the answer is right.

Language: write question, options, answer and explanation in the requested language, keeping technical terms (TCP, RAPID, FlexPendant, payload) in their usual English form where that is how technicians say them. sourceQuote always stays in the manual's original language.

assistantNote: one or two short sentences to the person, in English, about what you made or changed, and anything they should check (for example, if the pages had little usable content).`;

export function aiTaskText(req: AiGenerateRequest, materialTitle: string, language: StudyLanguage) {
  return [
    `Write ${req.count} ${req.format} questions from "${materialTitle}", pages ${req.startPage}–${req.endPage}.`,
    `Difficulty: ${req.difficulty}${req.difficulty === 'Mixed' ? ' (a mix of easy, medium and hard)' : ''}.`,
    `Language for questions and answers: ${language}.`,
    req.instructions ? `Extra instructions from the person:\n${req.instructions}` : '',
  ].filter(Boolean).join('\n');
}

export function aiSourceText(materialTitle: string, pages: { page: number; text: string }[]) {
  return `<manual title="${materialTitle.replace(/"/g, "'")}">\n${pages
    .map((p) => `<page number="${p.page}">\n${p.text}\n</page>`)
    .join('\n')}\n</manual>`;
}

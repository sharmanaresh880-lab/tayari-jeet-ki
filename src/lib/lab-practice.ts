import { z } from 'zod';
import { normalizeAnswer } from './practice-test';

/**
 * The lab question bank and the offline practice-test generator.
 * Everything here is plain TypeScript with no network or AI calls, so tests are built and marked
 * in the browser (also without internet) and the same rules are re-checked on the server when a score is saved.
 */

export const difficulties = ['Easy', 'Medium', 'Hard'] as const;
export type Difficulty = (typeof difficulties)[number];

/** One question as staff enter it. Two to six options make it multiple choice; no options means a written answer. */
export const labQuestionInput = z.object({
  topic: z.string().trim().min(1, 'Enter a topic.').max(120, 'Topic: at most 120 characters.'),
  difficulty: z.enum(difficulties),
  question: z.string().trim().min(3, 'Enter the question.').max(2000, 'Question: at most 2000 characters.'),
  options: z.array(z.string().trim().min(1).max(500)).max(6, 'At most 6 options.'),
  answer: z.string().trim().min(1, 'Enter the correct answer.').max(2000),
  explanation: z.string().trim().max(3000).default(''),
}).superRefine((q, ctx) => {
  if (q.options.length === 1) ctx.addIssue({ code: 'custom', path: ['options'], message: 'A multiple-choice question needs at least 2 options.' });
  if (q.options.length >= 2) {
    if (new Set(q.options.map(o => o.toLowerCase())).size !== q.options.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Two options are the same.' });
    if (!q.options.includes(q.answer)) ctx.addIssue({ code: 'custom', path: ['answer'], message: 'The correct answer must be one of the options.' });
  }
});
export type LabQuestionInput = z.infer<typeof labQuestionInput>;

/** A saved question as students receive it. */
export type LabQuestion = LabQuestionInput & { id: string; lab_id: string };

/** Reads a saved row; rows with broken options are skipped rather than crashing a test. */
export function toLabQuestion(row: { id: string; lab_id: string; topic: string; difficulty: string; question: string; options: unknown; answer: string; explanation: string }): LabQuestion | null {
  const options = Array.isArray(row.options) ? row.options.filter((o): o is string => typeof o === 'string') : [];
  const parsed = labQuestionInput.safeParse({ ...row, options });
  return parsed.success ? { ...parsed.data, id: row.id, lab_id: row.lab_id } : null;
}

// ===== CSV import (Excel: File > Save As > CSV) =====

export const csvColumns = ['topic', 'difficulty', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'answer', 'explanation'] as const;

export const csvTemplate = [
  csvColumns.join(','),
  'Robot safety,Easy,What does TCP stand for in robot programming?,Tool Center Point,Total Control Program,Torque Control Path,Tool Current Position,A,The TCP is the point the robot moves and orients.',
  'Robot safety,Medium,Which device stops the robot immediately in an emergency?,Emergency stop button,Teach pendant jog key,Speed override,Mode selector,A,',
  'Welding,Hard,Name the gas commonly used to shield a MIG weld on mild steel.,,,,,Argon CO2 mix,Written answer: leave the option columns empty.',
].join('\r\n');

/** Splits CSV text into rows, handling quotes, commas and line breaks inside quotes, and Excel's BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === ';' && !input.slice(0, 200).includes(',')) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(cell => cell.trim() !== ''));
}

export type CsvRowResult = { line: number; question?: LabQuestionInput; error?: string };

const normalizeDifficulty = (value: string): Difficulty | null => {
  const v = value.trim().toLowerCase();
  if (!v) return 'Medium';
  return difficulties.find(d => d.toLowerCase() === v) ?? null;
};

/**
 * Turns CSV rows into questions. The answer can be the letter of an option (A–D) or its exact text.
 * Rows with problems are reported with their line number and are not imported.
 */
export function questionsFromCsv(text: string, defaultTopic = 'General'): CsvRowResult[] {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];
  const header = rows[0]!.map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const hasHeader = header.includes('question');
  const col = (name: string, fallback: number) => (hasHeader ? header.indexOf(name) : fallback);
  const idx = Object.fromEntries(csvColumns.map((c, i) => [c, col(c, i)])) as Record<(typeof csvColumns)[number], number>;
  const extraOptions = hasHeader ? header.map((h, i) => (/^option_[e-f]$/.test(h) ? i : -1)).filter(i => i >= 0) : [];
  const cell = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  return rows.slice(hasHeader ? 1 : 0).map((r, n) => {
    const line = n + (hasHeader ? 2 : 1);
    const options = [idx.option_a, idx.option_b, idx.option_c, idx.option_d, ...extraOptions].map(i => cell(r, i)).filter(Boolean);
    let answer = cell(r, idx.answer);
    const letter = /^[A-Fa-f]$/.test(answer) ? answer.toUpperCase().charCodeAt(0) - 65 : -1;
    if (options.length >= 2 && letter >= 0) {
      if (!options[letter]) return { line, error: `Answer "${answer}" points to an empty option.` };
      answer = options[letter]!;
    } else if (options.length >= 2) {
      const match = options.find(o => o.toLowerCase() === answer.toLowerCase());
      if (match) answer = match;
    }
    const difficulty = normalizeDifficulty(cell(r, idx.difficulty));
    if (!difficulty) return { line, error: `Difficulty must be Easy, Medium or Hard (found "${cell(r, idx.difficulty)}").` };
    const parsed = labQuestionInput.safeParse({
      topic: cell(r, idx.topic) || defaultTopic, difficulty, question: cell(r, idx.question), options, answer, explanation: cell(r, idx.explanation),
    });
    return parsed.success ? { line, question: parsed.data } : { line, error: parsed.error.issues[0]?.message ?? 'Check this row.' };
  });
}

// ===== Practice-test generator =====

export const questionTypes = ['Any', 'Multiple choice', 'Written answer'] as const;
export type QuestionType = (typeof questionTypes)[number];

export type GeneratorSettings = {
  topics: string[]; // empty = all topics
  difficulty: Difficulty | 'Mixed';
  type: QuestionType;
  count: number;
  minutes: number; // 0 = no time limit
  shuffleOptions: boolean;
};

export const defaultSettings: GeneratorSettings = { topics: [], difficulty: 'Mixed', type: 'Any', count: 20, minutes: 20, shuffleOptions: true };
export const countChoices = [10, 20, 30, 50, 100];
export const minuteChoices = [0, 10, 20, 30, 45, 60, 90, 120];

/** Small, fast, seedable random numbers so a test can be rebuilt exactly (mulberry32). */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** The questions that match the chosen topics, difficulty and type. */
export function matchingQuestions(bank: LabQuestion[], s: Pick<GeneratorSettings, 'topics' | 'difficulty' | 'type'>) {
  return bank.filter(q =>
    (s.topics.length === 0 || s.topics.includes(q.topic)) &&
    (s.difficulty === 'Mixed' || q.difficulty === s.difficulty) &&
    (s.type === 'Any' || (s.type === 'Multiple choice' ? q.options.length >= 2 : q.options.length === 0)));
}

/** Topic names with how many questions each has, most first. */
export function topicCounts(bank: LabQuestion[]) {
  const counts = new Map<string, number>();
  for (const q of bank) counts.set(q.topic, (counts.get(q.topic) ?? 0) + 1);
  return [...counts.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

/**
 * Builds a random test. When several topics are chosen, questions are shared out across them so one big
 * topic does not crowd out the others. Options are shuffled so students cannot learn answer positions.
 */
export function buildPracticeTest(bank: LabQuestion[], settings: GeneratorSettings, seed = Date.now()): LabQuestion[] {
  const random = seededRandom(seed);
  const pool = matchingQuestions(bank, settings);
  const count = Math.max(1, Math.min(settings.count, pool.length));
  const groups = new Map<string, LabQuestion[]>();
  for (const q of shuffle(pool, random)) groups.set(q.topic, [...(groups.get(q.topic) ?? []), q]);
  const picked: LabQuestion[] = [];
  const queues = shuffle([...groups.values()], random);
  while (picked.length < count && queues.some(g => g.length)) {
    for (const g of queues) { const next = g.shift(); if (next) picked.push(next); if (picked.length >= count) break; }
  }
  return shuffle(picked, random).map(q => (settings.shuffleOptions && q.options.length >= 2 ? { ...q, options: shuffle(q.options, random) } : q));
}

export type LabGraded = { id: string; given: string; correct: boolean; correctAnswer: string };

/** Multiple choice must match exactly; written answers ignore case, spaces and punctuation. */
export function gradeLabTest(questions: Pick<LabQuestion, 'id' | 'options' | 'answer'>[], answers: string[]) {
  const results: LabGraded[] = questions.map((q, i) => {
    const given = answers[i] ?? '';
    const correct = q.options.length >= 2 ? given === q.answer : given.trim() !== '' && normalizeAnswer(given) === normalizeAnswer(q.answer);
    return { id: q.id, given, correct, correctAnswer: q.answer };
  });
  return { score: results.filter(r => r.correct).length, total: questions.length, results };
}

export const submitLabTestInput = z.object({
  attemptId: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  questionIds: z.array(z.string().uuid()).min(1).max(200),
  answers: z.array(z.string().max(2000)).max(200),
}).refine(v => v.answers.length === v.questionIds.length, 'Answers do not match the questions.');
export type SubmitLabTest = z.infer<typeof submitLabTestInput>;

/** "Practice test: Robot safety, Welding · 20 questions · Mixed" */
export function practiceTitle(labName: string, settings: GeneratorSettings, count: number) {
  const topics = settings.topics.length === 0 ? 'All topics' : settings.topics.length <= 3 ? settings.topics.join(', ') : `${settings.topics.length} topics`;
  return `Practice test (${labName}): ${topics} · ${count} questions · ${settings.difficulty}`.slice(0, 200);
}

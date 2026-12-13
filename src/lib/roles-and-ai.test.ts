import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessFor, navFor, staffRequestInput } from './roles';
import { aiGenerateInput, aiLimits, aiSourcePages, checkAiQuestions } from './ai-questions';
import { importedStudyMaterials } from './imported-study-materials';

test('only active accounts reach the portal; pending and rejected staff are held back', () => {
  assert.equal(accessFor({ role: 'student', status: 'active' }), 'portal');
  assert.equal(accessFor({ role: 'staff', status: 'active' }), 'portal');
  assert.equal(accessFor({ role: 'staff', status: 'pending' }), 'pending');
  assert.equal(accessFor({ role: 'staff', status: 'rejected' }), 'rejected');
  assert.equal(accessFor(null), 'missing-profile');
});

test('only the admin sees the Admin Panel', () => {
  assert.ok(navFor('admin').includes('Admin Panel'));
  assert.ok(!navFor('staff').includes('Admin Panel'));
  assert.ok(!navFor('student').includes('Admin Panel'));
});

test('staff requests need a name, a valid email and an 8-character password', () => {
  assert.ok(staffRequestInput.safeParse({ displayName: 'Asha Rao', email: 'Asha@Example.com ', password: 'longenough' }).success);
  assert.equal(staffRequestInput.parse({ displayName: 'Asha Rao', email: ' Asha@Example.com', password: 'longenough' }).email, 'asha@example.com');
  assert.ok(!staffRequestInput.safeParse({ displayName: 'A', email: 'a@b.co', password: 'longenough' }).success);
  assert.ok(!staffRequestInput.safeParse({ displayName: 'Asha Rao', email: 'not-an-email', password: 'longenough' }).success);
  assert.ok(!staffRequestInput.safeParse({ displayName: 'Asha Rao', email: 'a@b.co', password: 'short' }).success);
});

test('AI requests are limited to a small page range and question count', () => {
  const base = { materialId: 'x', startPage: 1, endPage: 10, count: 10, format: 'MCQ', language: 'English', difficulty: 'Mixed', instructions: '' };
  assert.ok(aiGenerateInput.safeParse(base).success);
  assert.ok(!aiGenerateInput.safeParse({ ...base, endPage: aiLimits.maxPages + 1 }).success);
  assert.ok(!aiGenerateInput.safeParse({ ...base, startPage: 10, endPage: 9 }).success);
  assert.ok(!aiGenerateInput.safeParse({ ...base, count: aiLimits.maxQuestions + 1 }).success);
  assert.ok(!aiGenerateInput.safeParse({ ...base, count: aiLimits.minQuestions - 1 }).success);
});

test('AI questions are kept only when their quote is really on the cited page', () => {
  const manual = importedStudyMaterials.find(m => m.id === 'uploaded-rapid-kernel');
  assert.ok(manual);
  const pages = aiSourcePages(manual, 20, 25);
  const page = pages.find(p => p.text.trim().length > 200);
  assert.ok(page, 'expected readable text in pages 20-25');
  const sentence = page.text.replace(/\s+/g, ' ').trim().slice(0, 120);
  const good = { question: 'What does this section describe?', options: ['A', 'B', 'C', 'D'], answer: 'A', explanation: 'Stated on the page.', sourcePage: page.page, sourceQuote: sentence };
  const wrongPage = { ...good, question: 'Same quote, wrong page?', sourcePage: page.page === 20 ? 21 : 20 };
  const invented = { ...good, question: 'An invented quote?', sourceQuote: 'This sentence does not appear anywhere in the manual at all.' };
  const badOptions = { ...good, question: 'Answer missing from options?', answer: 'E' };
  const duplicate = { ...good };
  const { kept, dropped } = checkAiQuestions([good, wrongPage, invented, badOptions, duplicate], pages, 'MCQ');
  assert.equal(kept.length, 1);
  assert.equal(dropped, 4);
});

test('Q&A and flash cards never carry answer options', () => {
  const manual = importedStudyMaterials.find(m => m.id === 'uploaded-rapid-kernel');
  assert.ok(manual);
  const pages = aiSourcePages(manual, 20, 25);
  const page = pages.find(p => p.text.trim().length > 200)!;
  const quote = page.text.replace(/\s+/g, ' ').trim().slice(0, 80);
  const { kept } = checkAiQuestions([{ question: 'Explain this.', options: ['x'], answer: 'Because.', explanation: 'Page says so.', sourcePage: page.page, sourceQuote: quote }], pages, 'Q&A');
  assert.deepEqual(kept[0]?.options, []);
});

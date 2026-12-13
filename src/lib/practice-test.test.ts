import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeTest, normalizeAnswer, attemptTopic } from './practice-test';

const q = (answer: string, options: string[] = []) => ({ question: 'Complete:\nThe _____ moves.', answer, options, explanation: 'The robot moves.', sourcePage: 1, sourceQuote: 'The robot moves.' });

test('MCQ answers must match the correct option exactly; blanks are wrong', () => {
  const questions = [q('Robot', ['Robot', 'Sensor', 'Motor', 'Relay']), q('Sensor', ['Robot', 'Sensor', 'Motor', 'Relay']), q('Motor', ['Robot', 'Sensor', 'Motor', 'Relay'])];
  const graded = gradeTest(questions, 'MCQ', ['Robot', 'Motor', '']);
  assert.equal(graded.score, 1);
  assert.equal(graded.total, 3);
  assert.deepEqual(graded.results.map(r => r.correct), [true, false, false]);
  assert.equal(graded.results[1]?.correctAnswer, 'Sensor');
});

test('typed answers ignore capitals, extra spaces and punctuation', () => {
  assert.equal(normalizeAnswer('  Tool  Center-Point. '), normalizeAnswer('tool center point'));
  const graded = gradeTest([q('FlexPendant'), q('Z-axis'), q('payload')], 'Q&A', ['flexpendant', 'z axis', 'pay load']);
  assert.deepEqual(graded.results.map(r => r.correct), [true, true, false]);
  assert.equal(gradeTest([q('x-y')], 'Flash Card', ['   ']).score, 0);
});

test('attempt titles name the manual, pages and format', () => {
  assert.equal(attemptTopic({ material_title: 'RAPID Kernel', start_page: 1, end_page: 20, format: 'MCQ' }), 'Mock test: RAPID Kernel (pages 1–20, MCQ)');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createFreeQuestions } from './free-practice';

// Real sentences from the RAPID Kernel PDF whose text extraction glued words together.
const glued = [
  'Static errors Static errors are detected either when a module is loaded into the task buffer or beforeprogramexecutionafter programmodification.',
  'Examples withnum DescriptionExample declaration of a variableVAR num counter; num literal usagecounter := 250; The type dnum represents a numeric value.',
  'The robot controller stores every declared variableVAR in the persistent memory of the system.',
];
const clean = [
  'A program that contains placeholders is syntactically correct and can be loaded to the task buffer.',
  'All characters of an identifier are significant when the controller compares two identifiers.',
  'The FlexPendant shows the program pointer so the operator can follow the robot program step by step.',
  'Each persistent variable keeps its value after the controller is restarted or the program is reset.',
];

test('glued PDF words are never used as questions or answers', () => {
  const pages = [{ page: 20, text: [...glued, ...clean].join(' ') + '\n\n' + clean.join(' ') }];
  const qs = createFreeQuestions(pages, 4, 'Q&A', 'English');
  assert.equal(qs.length, 4, 'only the 4 clean sentences are used');
  assert.ok(qs.length > 0, 'clean sentences still make questions');
  for (const q of qs) {
    assert.doesNotMatch(q.answer, /beforeprogram|variableVAR|DescriptionExample/);
    assert.doesNotMatch(q.question, /beforeprogram|variableVAR|DescriptionExample|Static errors Static errors/);
    for (const o of q.options) assert.doesNotMatch(o, /beforeprogram|variableVAR|DescriptionExample/);
  }
});

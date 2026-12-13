import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampPage, scoreQuiz, mockTestTopics, quizQuestions } from './student-quiz';

test('quiz scores count correct answers rather than attempted answers', () => {
  assert.deepEqual(scoreQuiz({ 'robot-tcp': 'Tool Center Point', 'cobot-safety': 'wrong', 'amr-navigation': 'An autonomous mobile robot' }), { score: 2, total: 4 });
  assert.deepEqual(scoreQuiz({}), { score: 0, total: 4 });
});
test('mock-test topics are industrial robots, cobots, AMR and welding robots',()=>{
  assert.deepEqual(mockTestTopics,['Industrial Robots','Cobots','AMR','Welding Robots']);
  assert.deepEqual(scoreQuiz(Object.fromEntries(quizQuestions.map(q=>[q.id,q.answer]))),{score:4,total:4});
  assert.deepEqual(scoreQuiz({'welding-safety':'Suitable guarding and protection from arc radiation'}),{score:1,total:4});
});
test('restored reading progress stays inside the material', () => {
  assert.equal(clampPage(12, 249), 12);
  assert.equal(clampPage(300, 249), 248);
  assert.equal(clampPage(-1, 249), 0);
  assert.equal(clampPage(12, 0), 0);
});

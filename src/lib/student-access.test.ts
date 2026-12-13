import { test } from 'node:test';
import assert from 'node:assert/strict';
import { studentOwnsRecord, studentRecordsKey, validNewPassword } from './student-access';
import { roboticsMaterials, roboticsSubjects } from './robotics-materials';
test('student records remain identity-scoped and cannot belong to another or signed-out student', () => {
  assert.equal(studentOwnsRecord('student-a','student-a'),true);
  assert.equal(studentOwnsRecord('student-b','student-a'),false);
  assert.equal(studentOwnsRecord(null,'student-a'),false);
  assert.notDeepEqual(studentRecordsKey('student-a'),studentRecordsKey('student-b'));
});
test('robotics library preserves every uploaded original and excludes unrelated starter subjects', () => {
  assert.equal(roboticsMaterials.length,15);
  assert.deepEqual(roboticsSubjects,['Industrial Robotics','Collaborative Robots (Cobots)','Autonomous Robots']);
  assert.equal(roboticsMaterials.find(m=>m.id==='uploaded-amr-assessment')?.subject,'Autonomous Robots');
  assert.equal(roboticsMaterials.find(m=>m.id==='uploaded-cobot-handbook')?.subject,'Collaborative Robots (Cobots)');
  assert.equal(roboticsMaterials.find(m=>m.id==='uploaded-rapid-kernel')?.subject,'Industrial Robotics');
  assert.ok(roboticsMaterials.every(m=>m.originalFile && roboticsSubjects.includes(m.subject)));
});
test('new passwords require eight characters and matching confirmation', () => {
  assert.equal(validNewPassword('1234567','1234567'),false);
  assert.equal(validNewPassword('12345678','different'),false);
  assert.equal(validNewPassword('long-new-password','long-new-password'),true);
});

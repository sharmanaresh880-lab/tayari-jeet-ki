import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLab, findLabByLink, groupLabs, labLabel, labSlug, manualsForLab, signInLink } from './labs';
import { buildPracticeTest, gradeLabTest, labQuestionInput, matchingQuestions, questionsFromCsv, csvTemplate, parseCsv, submitLabTestInput, topicCounts, type LabQuestion } from './lab-practice';
import { checkContent, checkFile, previewKind, storagePath, titleFromFileName } from './lab-content';
import { roboticsMaterials } from './robotics-materials';

const LAB_A = '11111111-1111-4111-8111-111111111111';
const LAB_B = '22222222-2222-4222-8222-222222222222';

test('students and staff must sign in to their own lab', () => {
  assert.deepEqual(checkLab('student', LAB_A, LAB_A), { kind: 'ok', labId: LAB_A });
  assert.deepEqual(checkLab('student', LAB_A, LAB_B), { kind: 'mismatch', accountLab: LAB_A, chosenLab: LAB_B });
  assert.deepEqual(checkLab('staff', LAB_A, LAB_B), { kind: 'mismatch', accountLab: LAB_A, chosenLab: LAB_B });
  assert.deepEqual(checkLab('student', LAB_A, null), { kind: 'ok', labId: LAB_A }); // page reload keeps the session
  assert.deepEqual(checkLab('student', null, LAB_B), { kind: 'assign', labId: LAB_B });
  assert.deepEqual(checkLab('staff', null, null), { kind: 'choose' });
});

test('the admin may open any lab, and gets an own lab like everyone else', () => {
  assert.deepEqual(checkLab('admin', LAB_A, LAB_B), { kind: 'ok', labId: LAB_B });
  assert.deepEqual(checkLab('admin', LAB_A, null), { kind: 'ok', labId: LAB_A });
  assert.deepEqual(checkLab('admin', null, LAB_B), { kind: 'assign', labId: LAB_B });
  assert.deepEqual(checkLab('admin', null, null), { kind: 'choose' });
});

test('schools list their labs in order; labels name lab and school', () => {
  const schools = [{ id: 's2', name: 'School of Energy', sort_order: 2 }, { id: 's1', name: 'School of Intelligent Automation & Robotics', sort_order: 1 }];
  const labs = [{ id: 'l2', school_id: 's1', name: 'Industrial Robotics', sort_order: 2 }, { id: 'l1', school_id: 's1', name: 'Mechatronics', sort_order: 1 }, { id: 'l3', school_id: 's2', name: 'Battery Systems', sort_order: 1 }];
  const grouped = groupLabs(schools, labs);
  assert.deepEqual(grouped.map(s => s.id), ['s1', 's2']);
  assert.deepEqual(grouped[0]!.labs.map(l => l.name), ['Mechatronics', 'Industrial Robotics']);
  assert.equal(labLabel('l3', schools, labs), 'Battery Systems · School of Energy');
  assert.equal(labLabel('missing', schools, labs), '');
});

test('built-in manuals go only to their labs', () => {
  const robotics = manualsForLab(roboticsMaterials, 'Industrial Robotics').map(m => m.id);
  const cobot = manualsForLab(roboticsMaterials, 'Cobot / AMR').map(m => m.id);
  assert.ok(robotics.includes('uploaded-rapid-kernel'));
  assert.ok(!robotics.includes('uploaded-cobot-handbook'));
  assert.ok(cobot.includes('uploaded-cobot-handbook'));
  assert.ok(manualsForLab(roboticsMaterials, 'Welding (M&R)').some(m => m.id === 'uploaded-arc-welding'));
  assert.equal(manualsForLab(roboticsMaterials, 'CNC Machining').length, 0);
  assert.equal(manualsForLab(roboticsMaterials, undefined).length, 0);
  // Every built-in manual belongs to at least one lab, so nothing silently disappears.
  for (const m of roboticsMaterials) assert.ok(['Industrial Robotics', 'Cobot / AMR'].some(l => manualsForLab([m], l).length), m.id);
});

test('a question needs a correct answer that is one of its options', () => {
  const base = { topic: 'Safety', difficulty: 'Easy' as const, question: 'What stops the robot?', explanation: '' };
  assert.ok(labQuestionInput.safeParse({ ...base, options: ['E-stop', 'Jog key'], answer: 'E-stop' }).success);
  assert.ok(!labQuestionInput.safeParse({ ...base, options: ['E-stop', 'Jog key'], answer: 'Speed' }).success);
  assert.ok(!labQuestionInput.safeParse({ ...base, options: ['E-stop'], answer: 'E-stop' }).success);
  assert.ok(!labQuestionInput.safeParse({ ...base, options: ['E-stop', 'e-stop'], answer: 'E-stop' }).success);
  assert.ok(labQuestionInput.safeParse({ ...base, options: [], answer: 'Emergency stop' }).success);
});

test('the Excel template imports cleanly, with letters turned into answers', () => {
  const rows = questionsFromCsv(csvTemplate);
  assert.equal(rows.length, 3);
  assert.ok(rows.every(r => r.question), JSON.stringify(rows.filter(r => r.error)));
  assert.equal(rows[0]!.question!.answer, 'Tool Center Point');
  assert.deepEqual(rows[2]!.question!.options, []);
  assert.equal(rows[2]!.question!.answer, 'Argon CO2 mix');
});

test('CSV import reports bad rows by line and keeps the good ones', () => {
  const csv = 'topic,difficulty,question,option_a,option_b,option_c,option_d,answer,explanation\n'
    + 'Welding,Easy,"Which gas, usually?",Argon,Oxygen,,,A,\n'
    + 'Welding,Very hard,Bad level?,X,Y,,,A,\n'
    + 'Welding,Easy,Missing answer option?,X,Y,,,D,\n'
    + ',,"Line one\nline two?",Yes,No,,,No,\n';
  const rows = questionsFromCsv(csv, 'General');
  assert.equal(rows.length, 4);
  assert.equal(rows[0]!.question!.question, 'Which gas, usually?');
  assert.match(rows[1]!.error!, /Difficulty/);
  assert.equal(rows[1]!.line, 3);
  assert.match(rows[2]!.error!, /empty option/);
  assert.equal(rows[3]!.question!.topic, 'General');
  assert.equal(rows[3]!.question!.difficulty, 'Medium');
  assert.equal(rows[3]!.question!.question, 'Line one\nline two?');
});

test('CSV parser handles quotes, Windows line ends and Excel BOM', () => {
  assert.deepEqual(parseCsv('\uFEFFa,"b ""q""",c\r\n1,2,3\r\n'), [['a', 'b "q"', 'c'], ['1', '2', '3']]);
});

const bank: LabQuestion[] = Array.from({ length: 30 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, lab_id: LAB_A,
  topic: i < 20 ? 'Robots' : 'Welding', difficulty: i % 3 === 0 ? 'Hard' : 'Easy',
  question: `Question ${i}?`, options: i % 5 === 0 ? [] : ['A', 'B', 'C', 'D'].map(x => `${x}${i}`), answer: i % 5 === 0 ? `Answer ${i}` : `A${i}`, explanation: '',
}));

test('the generator picks the right number of distinct questions that match the settings', () => {
  const settings = { topics: [], difficulty: 'Mixed' as const, type: 'Any' as const, count: 10, minutes: 10, shuffleOptions: true };
  const picked = buildPracticeTest(bank, settings, 42);
  assert.equal(picked.length, 10);
  assert.equal(new Set(picked.map(q => q.id)).size, 10);
  const hardWelding = buildPracticeTest(bank, { ...settings, topics: ['Welding'], difficulty: 'Hard', count: 50 }, 1);
  assert.equal(hardWelding.length, matchingQuestions(bank, { topics: ['Welding'], difficulty: 'Hard', type: 'Any' }).length);
  assert.ok(hardWelding.every(q => q.topic === 'Welding' && q.difficulty === 'Hard'));
  assert.ok(buildPracticeTest(bank, { ...settings, type: 'Written answer', count: 50 }, 3).every(q => q.options.length === 0));
});

test('several topics share the test fairly and the same seed rebuilds the same test', () => {
  const settings = { topics: ['Robots', 'Welding'], difficulty: 'Mixed' as const, type: 'Any' as const, count: 10, minutes: 0, shuffleOptions: true };
  const picked = buildPracticeTest(bank, settings, 7);
  assert.equal(picked.filter(q => q.topic === 'Welding').length, 5);
  assert.deepEqual(buildPracticeTest(bank, settings, 7), picked);
  assert.notDeepEqual(buildPracticeTest(bank, settings, 8).map(q => q.id), picked.map(q => q.id));
  for (const q of picked) if (q.options.length) assert.ok(q.options.includes(q.answer));
});

test('topic counts are listed biggest first', () => {
  assert.deepEqual(topicCounts(bank), [{ topic: 'Robots', count: 20 }, { topic: 'Welding', count: 10 }]);
});

test('marking: choices must match exactly, written answers ignore case and punctuation', () => {
  const qs = [{ id: 'a', options: ['X', 'Y'], answer: 'X' }, { id: 'b', options: [], answer: 'Tool Center Point' }, { id: 'c', options: [], answer: 'Argon' }];
  const result = gradeLabTest(qs, ['X', ' tool  center-point. ', '']);
  assert.equal(result.score, 2);
  assert.equal(result.total, 3);
  assert.equal(result.results[2]!.correct, false);
});

test('a saved score must send one answer per question', () => {
  const id = '33333333-3333-4333-8333-333333333333';
  assert.ok(submitLabTestInput.safeParse({ attemptId: id, title: 'T', questionIds: [id], answers: ['x'] }).success);
  assert.ok(!submitLabTestInput.safeParse({ attemptId: id, title: 'T', questionIds: [id], answers: [] }).success);
});

test('staff uploads: size limit, safe storage paths, readable titles and previews', () => {
  assert.equal(checkFile({ name: 'a.pdf', size: 1000 }), null);
  assert.match(checkFile({ name: 'big.mp4', size: 60 * 1024 * 1024 })!, /50 MB/);
  assert.match(checkFile({ name: 'empty.pdf', size: 0 })!, /empty/);
  assert.equal(storagePath(LAB_A, 'Robot Safety (v2)#.pdf', 'abc'), `${LAB_A}/abc-Robot-Safety-v2.pdf`);
  assert.equal(titleFromFileName('robot_safety-notes.pdf'), 'Robot safety notes');
  assert.equal(previewKind('x.PDF'), 'pdf');
  assert.equal(previewKind('clip.mp4'), 'video');
  assert.equal(previewKind('slides.pptx'), 'office');
  assert.equal(previewKind('notes.DOCX'), 'office');
  assert.equal(previewKind('marks.xlsx'), 'office');
  assert.equal(previewKind('bundle.zip'), 'download');
});

test('notes need text and links need a full web address', () => {
  assert.ok('error' in checkContent('note', { title: 'Note', body: '' }));
  assert.ok('data' in checkContent('note', { title: 'Note', body: 'Always wear PPE.' }));
  assert.ok('error' in checkContent('link', { title: 'Video', url: 'youtube' }));
  assert.ok('data' in checkContent('link', { title: 'Video', url: 'https://youtube.com/watch?v=1' }));
  assert.ok('error' in checkContent('file', { title: '' }));
});

test('share links: readable lab names that open the right lab and tab', () => {
  assert.equal(labSlug('Cobot / AMR'), 'cobot-amr');
  assert.equal(labSlug('Welding (M&R)'), 'welding-m-r');
  assert.equal(labSlug('CAD / CAM / CAE'), 'cad-cam-cae');
  assert.equal(labSlug('3D Printing'), '3d-printing');
  const labs = [{ id: 'l1', name: 'Industrial Robotics' }, { id: 'l2', name: 'Cobot / AMR' }];
  assert.equal(findLabByLink(labs, 'cobot-amr')?.id, 'l2');
  assert.equal(findLabByLink(labs, 'Industrial Robotics')?.id, 'l1');
  assert.equal(findLabByLink(labs, 'l1')?.id, 'l1');
  assert.equal(findLabByLink(labs, 'nope'), undefined);
  assert.equal(signInLink('https://x.app', 'student', labs[1]), 'https://x.app/?as=student&lab=cobot-amr');
  assert.equal(signInLink('https://x.app', 'admin', labs[1]), 'https://x.app/?as=admin');
});

test('sign-up problems are explained in plain words', async () => {
  const { signUpProblem } = await import('../components/student/student-login');
  assert.match(signUpProblem('User already registered'), /already has an account/);
  assert.match(signUpProblem('Password should be at least 6 characters'), /stronger password/);
  assert.match(signUpProblem('For security purposes, you can only request this after 14 seconds.'), /Wait one minute/);
});

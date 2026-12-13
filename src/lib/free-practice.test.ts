import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFreeQuestions, isFrontMatterPage, completionPrompts } from './free-practice';
import { importedStudyMaterials } from './imported-study-materials';
import { manualPages } from './manual-questions';
import { freePortalDictionary } from './free-portal-language';
import { studyLanguages } from './study-languages';

test('creates 100 saved-ready MCQs from 100 original pages without network or AI credits', () => {
  const manual = importedStudyMaterials.find(m => m.id === 'uploaded-rapid-kernel');
  assert.ok(manual);
  const pages = manualPages(manual, 1, 100);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('No paid or network calls allowed'); };
  try {
    const questions = createFreeQuestions(pages, 100, 'MCQ', 'English');
    assert.equal(questions.length, 100);
    assert.equal(pages.length, 100);
    assert.ok(new Set(questions.map(q=>q.sourcePage)).size > 20);
    for (const q of questions) {
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4);
      assert.ok(q.options.includes(q.answer));
      assert.ok(q.sourceQuote.includes(q.answer));
      const norm=(t:string)=>t.replace(/\s+/g,' ');
      assert.ok(norm(pages.find(p=>p.page===q.sourcePage)?.text ?? '').includes(norm(q.sourceQuote)));
      assert.doesNotMatch(q.sourceQuote, /copyright|subject to change|all rights reserved/i);
    }
  } finally { globalThis.fetch = originalFetch; }
});

test('all 23 languages have free prompts and Tamil does not translate original excerpts', () => {
  for (const language of studyLanguages) assert.ok(completionPrompts[language].length > 5);
  const pages = [{page:1,text:'The robot controller manages program execution safely in every operating mode.'}];
  const questions = createFreeQuestions(pages, 1, 'Q&A', 'Tamil');
  assert.match(questions[0]?.question ?? '', /மூல/);
  assert.equal(questions[0]?.sourceQuote, pages[0]?.text);
  assert.equal(questions[0]?.answer, 'controller');
});

test('free language dictionaries use bundled labels and safe untranslated fallbacks', () => {
  assert.equal(freePortalDictionary('Tamil')['Bookshelf'], 'நூலகம்');
  assert.equal(freePortalDictionary('English')['Bookshelf'], 'Bookshelf');
  assert.equal(freePortalDictionary('Bodo')['Bookshelf'], 'Bookshelf');
});

test('insufficient source text never fabricates questions, and says how many are possible', () => {
  assert.throws(()=>createFreeQuestions([{page:1,text:'The robot controller manages program execution safely in every operating mode.'}],5,'Q&A','English'),/only 1 question/);
});

test('any small number of questions works, spread across the chosen pages, skipping legal boilerplate', () => {
  const manual = importedStudyMaterials.find(m => m.id === 'uploaded-rapid-kernel');
  assert.ok(manual);
  const pages = manualPages(manual, 1, 40);
  for (const count of [1, 7, 23]) {
    const questions = createFreeQuestions(pages, count, 'MCQ', 'English');
    assert.equal(questions.length, count);
    for (const q of questions) {
      assert.doesNotMatch(q.sourceQuote, /copyright|subject to change|without notice|all rights reserved|\.{3}/i);
      assert.ok(q.question.includes('_____'));
      assert.ok(!q.question.split('\n')[1]?.includes(q.answer), 'the answer must be hidden in the question');
    }
    if (count >= 7) assert.ok(new Set(questions.map(q => q.sourcePage)).size >= Math.min(count, 5), 'questions should come from several pages');
  }
});
test('skips contents, revision-history and copyright pages and glued headings', () => {
  assert.equal(isFrontMatterPage('Table of contents\nOverview 7\nSafety 9'), true);
  assert.equal(isFrontMatterPage('Revision\nA Released with RobotWare 7.0.\nB Released with RobotWare 7.6.'), true);
  assert.equal(isFrontMatterPage('1 Introduction 9\n1.1 Design objectives 9\n1.2 Language elements 10\n2 Lexical elements 11\n2.1 Character set 11\n2.2 Tokens 12'), true);
  assert.equal(isFrontMatterPage('The robot controller manages program execution safely in every operating mode. It stops the robot when a guard opens.'), false);
  const pages = [
    { page: 1, text: 'Revision\nA Released with RobotWare 7.0.\nB Released with RobotWare 7.6. • Added support for division of pos, see Multiplication operators on page 65.' },
    { page: 2, text: '1 Introduction 1.1 Design objectives The RAPID concept The RAPID language supports a leveled programming concept.\n\nThe robot controller manages program execution safely in every operating mode.\n\nThe FlexPendant shows the program pointer while the controller runs the selected routine.' },
  ];
  const questions = createFreeQuestions(pages, 2, 'Q&A', 'English');
  for (const q of questions) {
    assert.equal(q.sourcePage, 2);
    assert.doesNotMatch(q.question, /Released with|Design objectives/);
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generationInput, manualPages, validateQuestions } from './manual-questions';
import type { StudyMaterial } from './study-materials';
import { studyLanguages, languageDirection } from './study-languages';
import { matchesMockTopic } from './mock-test-materials';
const material: StudyMaterial = { id:'manual',subject:'Robotics',type:'PDF',title:'Manual',author:'Author',pages:250,tags:[],content:'',originalFile:{url:'/manual.pdf',filename:'manual.pdf'},sections:Array.from({length:250},(_,i)=>({title:`Page ${i+1}`,content:`The robot controller manages safe program execution. This is page ${i+1}.`})) };
test('generation accepts English and all 22 scheduled Indian languages',()=>{
  assert.equal(studyLanguages.length,23);
  for(const language of ['English','Assamese','Bengali','Bodo','Dogri','Gujarati','Hindi','Kannada','Kashmiri','Konkani','Maithili','Malayalam','Manipuri','Marathi','Nepali','Odia','Punjabi','Sanskrit','Santali','Sindhi','Tamil','Telugu','Urdu']) assert.equal(generationInput.safeParse({id:'00000000-0000-4000-8000-000000000000',materialId:'manual',startPage:1,endPage:100,count:100,format:'MCQ',language}).success,true);
  assert.equal(languageDirection('Urdu'),'rtl');
  assert.equal(languageDirection('Tamil'),'ltr');
});
test('mock creation keeps the four topics tied to matching manuals',()=>{
  assert.equal(matchesMockTopic({...material,id:'uploaded-arcware'},'Welding Robots'),true);
  assert.equal(matchesMockTopic({...material,id:'uploaded-rapid-kernel'},'Welding Robots'),false);
  assert.equal(matchesMockTopic({...material,subject:'Collaborative Robots (Cobots)'},'Cobots'),true);
  assert.equal(matchesMockTopic({...material,subject:'Autonomous Robots'},'AMR'),true);
});
test('translated questions preserve verifiable original source quotes',()=>{
  const pages=manualPages(material,1,100);
  const questions=pages.map(p=>({question:`பக்கம் ${p.page}: நிரல் செயலாக்கத்தை எது கட்டுப்படுத்துகிறது?`,answer:'ரோபோ கட்டுப்படுத்தி',options:[],explanation:'கட்டுப்படுத்தி நிரல் செயலாக்கத்தை நிர்வகிக்கிறது.',sourcePage:p.page,sourceQuote:'The robot controller manages safe program execution.'}));
  assert.equal(validateQuestions({questions},pages,100,'Q&A').length,100);
  assert.throws(()=>validateQuestions({questions:questions.map(q=>({...q,sourceQuote:'ரோபோ கட்டுப்படுத்தி நிரலை நிர்வகிக்கிறது.'}))},pages,100,'Q&A'));
});
test('generation reads the selected uploaded manual pages, including later pages', () => {
  const pages = manualPages(material, 21, 120);
  assert.equal(pages.length,100);
  assert.equal(pages[99]?.page,120);
  assert.match(pages[0]?.text ?? '',/page 21/);
  assert.equal(manualPages(material,1,2).length,2);
  assert.throws(()=>manualPages(material,10,9));
  assert.throws(()=>manualPages(material,152,251));
  assert.throws(()=>manualPages(material,1,201));
});
test('any page range from 1 to 200 pages is accepted',()=>{
  const input={id:'00000000-0000-4000-8000-000000000000',materialId:'manual',startPage:1,endPage:100,count:100,format:'MCQ',language:'English'};
  assert.equal(generationInput.safeParse(input).success,true);
  assert.equal(generationInput.safeParse({...input,endPage:1}).success,true);
  assert.equal(generationInput.safeParse({...input,startPage:5,endPage:4}).success,false);
  assert.equal(generationInput.safeParse({...input,endPage:201}).success,false);
});
test('any question count from 1 to 200 is accepted, and the exact count is enforced',()=>{
  const input={id:'00000000-0000-4000-8000-000000000000',materialId:'manual',startPage:1,endPage:100,count:100,format:'MCQ',language:'English'};
  assert.equal(generationInput.safeParse(input).success,true);
  assert.equal(generationInput.safeParse({...input,count:1}).success,true);
  assert.equal(generationInput.safeParse({...input,count:0}).success,false);
  assert.equal(generationInput.safeParse({...input,count:201}).success,false);
  const pages=manualPages(material,1,100);
  const questions=pages.map(p=>({question:`What manages execution on page ${p.page}?`,answer:'Robot controller',options:[],explanation:'The controller manages execution.',sourcePage:p.page,sourceQuote:'The robot controller manages safe program execution.'}));
  assert.equal(validateQuestions({questions},pages,100,'Q&A').length,100);
  assert.throws(()=>validateQuestions({questions:questions.slice(0,99)},pages,100,'Q&A'));
});
test('question citations must quote the actual cited source page',()=>{
  const pages=manualPages(material,1,100);
  const q={question:'What manages program execution?',answer:'Robot controller',options:[],explanation:'The controller manages execution.',sourcePage:1,sourceQuote:'The robot controller manages safe program execution.'};
  assert.equal(validateQuestions({questions:[q]},pages,1,'Q&A').length,1);
  assert.throws(()=>validateQuestions({questions:[{...q,sourceQuote:'This text is invented.'}]},pages,1,'Q&A'));
  assert.throws(()=>validateQuestions({questions:[{...q,sourcePage:101}]},pages,1,'Q&A'));
});
test('multiple choice has four distinct options and an answer among them',()=>{
  const q={question:'What manages program execution?',answer:'Robot controller',options:['Robot controller','Sensor','Motor','Relay'],explanation:'The controller manages execution.',sourcePage:1,sourceQuote:'The robot controller manages safe program execution.'};
  const pages=manualPages(material,1,100);
  assert.equal(validateQuestions({questions:[q]},pages,1,'MCQ').length,1);
  assert.throws(()=>validateQuestions({questions:[{...q,answer:'Other'}]},pages,1,'MCQ'));
  const questions=pages.map(p=>({...q,question:`What manages program execution on page ${p.page}?`,sourcePage:p.page}));
  assert.equal(validateQuestions({questions},pages,100,'MCQ').length,100);
  assert.throws(()=>validateQuestions({questions:questions.map((v,i)=>i===99 ? {...v,options:['Robot controller','Robot controller','Motor','Relay']} : v)},pages,100,'MCQ'));
});

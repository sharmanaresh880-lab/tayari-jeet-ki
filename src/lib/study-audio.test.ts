import {test} from 'node:test';
import assert from 'node:assert/strict';
import {appendDictation,spokenOption} from './study-audio';
test('microphone dictation preserves existing notes and caps saved note size',()=>{
 assert.equal(appendDictation('My robot note',' safety check '),'My robot note safety check');
 assert.equal(appendDictation('My robot note',' '),'My robot note');
 assert.equal(appendDictation('x'.repeat(19999),'extra').length,20000);
});
test('spoken quiz choices match explicit options without guessing or auto submitting',()=>{
 assert.equal(spokenOption('option 2',['A','B','C','D']),1);
 assert.equal(spokenOption('Tool Center Point',['Tool Center Point','Other']),0);
 assert.equal(spokenOption('maybe the first one',['A','B','C','D']),-1);
});
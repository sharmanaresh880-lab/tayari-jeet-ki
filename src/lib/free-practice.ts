import { validateQuestions, type PracticeQuestion } from './manual-questions';
import type { StudyLanguage } from './study-languages';

export const completionPrompts: Record<StudyLanguage, string> = {
  English: 'Complete the source excerpt', Assamese: 'উৎসৰ বাক্য সম্পূৰ্ণ কৰক', Bengali: 'উৎসের বাক্য সম্পূর্ণ করুন', Bodo: 'फुंखानि बाथ्रा आबु खालाम', Dogri: 'स्रोत दा वाक्य पूरा करो', Gujarati: 'મૂળ વાક્ય પૂર્ણ કરો', Hindi: 'स्रोत का वाक्य पूरा करें', Kannada: 'ಮೂಲ ವಾಕ್ಯವನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ', Kashmiri: 'ماخذُک جُملہٕ مکمل کٔرِو', Konkani: 'मूळ वाक्य पुराय करात', Maithili: 'स्रोतक वाक्य पूरा करू', Malayalam: 'മൂല വാക്യം പൂർത്തിയാക്കുക', Manipuri: 'হৌরকফম্গী ৱাহৈ মপুং ফাহনবীয়ু', Marathi: 'मूळ वाक्य पूर्ण करा', Nepali: 'स्रोत वाक्य पूरा गर्नुहोस्', Odia: 'ମୂଳ ବାକ୍ୟ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ', Punjabi: 'ਸਰੋਤ ਵਾਕ ਪੂਰਾ ਕਰੋ', Sanskrit: 'मूलवाक्यं पूरयत', Santali: 'ᱢᱩᱞ ᱣᱟᱠᱭ ᱯᱩᱨᱟᱹᱣ ᱢᱮ', Sindhi: 'ماخذ جو جملو مڪمل ڪريو', Tamil: 'மூல வாக்கியத்தை நிறைவு செய்யவும்', Telugu: 'మూల వాక్యాన్ని పూర్తి చేయండి', Urdu: 'ماخذ کا جملہ مکمل کریں',
};

// Lines that are legal text, headers or navigation rather than teaching content.
const boilerplate = /copyright|all rights reserved|subject to change|without notice|trademark|liab(le|ility)|warrant|reproduc|written (approval|permission)|construed as a commitment|assumes no responsibility|document id|table of contents|^contents\b|^index\b|revision\b|^page \d|^slide \d|\bslide \d+\b|skribenta|additional copies|full name:|time: \d+ mins|module assessment|trace back information|checked in \d{4}|(january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}, \d{4}|::=/i;

// Common English words that make poor blanks.
const stopwords = new Set(`about above according across actually after again against allow allows also although always among another answer anything appear apply are around available based because become been before being below between both called cannot case cause certain change changed check could current default described description different does doing done down during each either else enough ensure even every example except figure first following found from further given going have having here however important include included includes including information inside instead into itself just keep kind last later least less like likely made make makes making many might more most much must need needed needs never next none normal note number often only other others otherwise over part particular possible present previous provide provided reason refer related required result same section see seen select selected sequence several shall shown should show shows similar since some something specific still such sure system take than that their them then there therefore these they thing this those though through thus together under unless until upon used useful user uses using usually value various very want well were what when where whether which while whole will with within without would your above below chapter manual description following introduction overview general not which what`.split(/\s+/));

const technicalTerms = /robot|control|payload|joint|axis|axes|signal|program|routine|module|instruction|variable|sensor|motor|gripper|tool|frame|speed|torque|safety|weld|arc|wire|torch|calibrat|coordinat|position|teach|pendant|servo|encoder|brake|cable|voltage|current|network|modbus|register|coil|plc|navigat|laser|scanner|collision|stop|guard|fence|zone|cobot|mobile|battery|charger|map|path|trajectory|interpolat|parameter|configur|printing|layer|nozzle|filament|controller|cabinet|interface|input|output/i;

type Excerpt = { page: number; quote: string; answer: string; score: number; shape: string };

/**
 * Whole pages that teach nothing: tables of contents, revision histories, copyright/legal pages and
 * indexes. Questions from them read like "B Released with _____ 7.6", so they are skipped entirely.
 */
export function isFrontMatterPage(text: string) {
  if (/table of contents|revision history|document history|change history|^\s*(contents|index)\s*$/im.test(text)) return true;
  if ((text.match(/released with robotware|^\s*revision\s*[a-z]?\b/gim) ?? []).length >= 2) return true;
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length >= 6) {
    const pageRefs = lines.filter(l => /(\.{2,}|\s)\d{1,4}$/.test(l) && !/[.!?]\s*\d{1,4}$/.test(l)).length;
    if (pageRefs >= 5 && pageRefs / lines.length > 0.4) return true; // contents or index page
  }
  const legal = text.match(/copyright|all rights reserved|without notice|trademark|liab(le|ility)|warrant|written permission/gi) ?? [];
  return legal.length >= 3;
}

/** Splits a page into whole sentences, joining PDF line breaks inside a sentence. */
function sentences(text: string) {
  return text
    .split(/\n\s*\n/)
    .flatMap(paragraph => paragraph.replace(/\s*\n\s*/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/))
    .map(s => s.trim())
    // "7. What happens when…?" in an assessment paper: keep the question without its number.
    .map(s => (/^\d{1,3}\.\s+\S.*\?$/.test(s) ? s.replace(/^\d{1,3}\.\s+/, '') : s));
}

function usableSentence(sentence: string) {
  if (sentence.length < 40 || sentence.length > 320) return false;
  if (boilerplate.test(sentence)) return false;
  if (/\.{3,}|\t|_{3,}/.test(sentence)) return false; // table-of-contents leaders and form blanks
  if (/^[—–-]/.test(sentence)) return false; // slide titles and running headers
  if (/\b[a-z]{2,}[A-Z][a-z]/.test(sentence)) return false; // words glued together by PDF table extraction
  if (/[A-Z][a-z]{4,}[A-Z][a-z]{4,}/.test(sentence)) return false; // two capitalised words glued ("DescriptionExample")
  if (/\b[a-z]{3,}[A-Z]{2,}\b/.test(sentence)) return false; // a word glued to a keyword ("variableVAR")
  if (/\b[a-z]{19,}\b/.test(sentence)) return false; // several lowercase words glued ("beforeprogramexecutionafter")
  if (/^(\S+(?:\s\S+){0,3})\s+\1\b/i.test(sentence)) return false; // a heading repeated in front ("Static errors Static errors are …")
  if ((sentence.match(/(^|\s)\d+(?=\s|$)/g) ?? []).length >= 4) return false; // numbered diagram labels
  if (/^\d+(\.\d+)*\.?\s+\S/.test(sentence)) return false; // starts with a section number ("1 Introduction 1.1 …")
  if (/\b\d+\.\d+(\.\d+)*\s+[A-Z][a-z]/.test(sentence)) return false; // a section heading glued into the sentence
  if (/^[A-Z]\s+[A-Z]/.test(sentence)) return false; // revision letters ("B Released with …")
  if (/[•▪●◦]/.test(sentence)) return false; // bullet lists run together
  if ((sentence.match(/\|/g) ?? []).length >= 2) return false; // table rows
  if (!/[.!?]["')]?$/.test(sentence)) return false; // list items and headings have no closing full stop
  if (/\w[a-z]\s(The|This|These|Before|After|If|When|For|Use|Make|Verify)\s[a-z]/.test(sentence)) return false; // a heading glued in front ("…scope The manual covers")
  if ((sentence.match(/(^|\s)[A-Da-d]\)\s/g) ?? []).length >= 2) return false; // answer options of a printed question
  if (/\b(on|see) page \d+|\bsee (chapter|section)\b|\bpage \d+\b/i.test(sentence)) return false; // cross-references
  const words = sentence.split(/\s+/);
  if (words.length < 7) return false;
  const letters = sentence.replace(/[^A-Za-z]/g, '').length;
  const symbols = sentence.replace(/[A-Za-z0-9\s.,;:'"()\-/]/g, '').length;
  if (symbols / sentence.length > 0.04) return false; // operator tables and syntax rules
  return letters / sentence.length > 0.6;
}

function wordShape(word: string) {
  if (/^[A-Z0-9]{2,}$/.test(word)) return 'acronym';
  if (/\d/.test(word) || /[a-z][A-Z]/.test(word) || /_/.test(word)) return 'code';
  return 'word';
}

function scoreWord(word: string, index: number) {
  let score = 0;
  const shape = wordShape(word);
  if (shape === 'acronym') score += 5;
  if (shape === 'code') score += 5;
  if (index > 0 && /^[A-Z]/.test(word) && shape === 'word') score += 2;
  if (technicalTerms.test(word)) score += 3;
  if (word.length >= 8) score += 2; else if (word.length >= 5) score += 1;
  return score;
}

/** Picks the most technical word of a sentence as the blank. */
function bestBlank(sentence: string, frequency: Map<string, number>) {
  const tokens = sentence.match(/\b[A-Za-z][A-Za-z0-9_-]{2,30}\b/g) ?? [];
  let best: { word: string; score: number } | null = null;
  tokens.forEach((word, index) => {
    if (stopwords.has(word.toLowerCase())) return;
    if (word.length < 3 || (word.length < 5 && wordShape(word) === 'word')) return;
    // Never use a glued PDF artefact as the answer a student has to type or pick.
    if (/[a-z]{3,}[A-Z]{2,}$/.test(word) || /^[a-z]{19,}$/.test(word) || /[A-Z][a-z]{4,}[A-Z][a-z]{4,}/.test(word)) return;
    // Words seen only once in the chosen pages are often PDF artefacts ("DescriptionExample"), so skip them.
    if (wordShape(word) === 'code' && ((frequency.get(word) ?? 0) < 2 || (/[a-z][A-Z]/.test(word) && word.length > 12))) return;
    // Skip blanks that would still be visible inside another word ("position" in "positions").
    // A word that appears twice usually means a heading glued to its sentence ("Safety devices … Safety devices").
    if ((sentence.match(new RegExp(`\\b${escapeRegExp(word)}\\b`, 'gi')) ?? []).length > 1) return;
    const masked = sentence.replace(new RegExp(`\\b${escapeRegExp(word)}\\b`, 'g'), '');
    if (masked.toLowerCase().includes(word.toLowerCase())) return;
    const score = scoreWord(word, index);
    if (!best || score > best.score || (score === best.score && word.length > best.word.length)) best = { word, score };
  });
  return best as { word: string; score: number } | null;
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pickEvenly<T>(items: T[], count: number) {
  if (count >= items.length) return items;
  return Array.from({ length: count }, (_, i) => items[Math.floor((i * items.length) / count)]!);
}

/**
 * Builds fill-in-the-blank practice questions from the manual's own sentences, without AI.
 * Each question blanks a technical term in a real sentence; MCQ distractors are other terms
 * from the same pages with a similar form. Questions are spread across the chosen pages.
 */
export function createFreeQuestions(pages: { page: number; text: string }[], count: number, format: string, language: StudyLanguage): PracticeQuestion[] {
  const seen = new Set<string>();
  const frequency = new Map<string, number>();
  for (const page of pages) for (const word of page.text.match(/\b[A-Za-z][A-Za-z0-9_-]{2,30}\b/g) ?? []) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  const byPage: Excerpt[][] = pages.filter(page => !isFrontMatterPage(page.text)).map(page => {
    const found: Excerpt[] = [];
    for (const quote of sentences(page.text)) {
      if (!usableSentence(quote) || seen.has(quote.toLowerCase())) continue;
      const blank = bestBlank(quote, frequency);
      if (!blank) continue;
      // Two sentences that differ only in the blanked word would become the same question.
      const maskedKey = `${page.page}|${quote.replace(new RegExp(`\\b${escapeRegExp(blank.word)}\\b`, 'g'), '_').replace(/\s+/g, ' ').toLowerCase()}`;
      if (seen.has(maskedKey)) continue;
      seen.add(quote.toLowerCase()); seen.add(maskedKey);
      found.push({ page: page.page, quote, answer: blank.word, score: blank.score, shape: wordShape(blank.word) });
    }
    return found.sort((a, b) => b.score - a.score);
  }).filter(group => group.length > 0);

  const available = byPage.reduce((n, g) => n + g.length, 0);
  if (available < count) {
    throw new Error(available === 0
      ? 'These pages do not contain enough readable sentences. Choose other pages.'
      : `These pages contain enough distinct sentences for only ${available} question${available === 1 ? '' : 's'}. Choose more pages or ask for fewer questions.`);
  }

  // Best sentence from evenly spaced pages first, then further rounds if more are needed.
  const chosen: Excerpt[] = [];
  for (let round = 0; chosen.length < count; round++) {
    const remaining = byPage.filter(g => g[round]);
    chosen.push(...pickEvenly(remaining, count - chosen.length).map(g => g[round]!));
  }
  chosen.sort((a, b) => a.page - b.page);

  const vocabulary = new Map<string, string[]>();
  for (const group of byPage) for (const e of group) {
    const list = vocabulary.get(e.shape) ?? [];
    if (!list.some(w => w.toLowerCase() === e.answer.toLowerCase())) list.push(e.answer);
    vocabulary.set(e.shape, list);
  }
  const allTerms = [...vocabulary.values()].flat();

  const questions = chosen.map((c, i) => {
    let options: string[] = [];
    if (format === 'MCQ') {
      const pool = [...(vocabulary.get(c.shape) ?? []), ...allTerms]
        .filter(w => (frequency.get(w) ?? 0) >= 2 && w.length <= 16)
        .filter((w, idx, all) => all.findIndex(o => o.toLowerCase() === w.toLowerCase()) === idx)
        .filter(w => w.toLowerCase() !== c.answer.toLowerCase() && !c.quote.toLowerCase().includes(w.toLowerCase()));
      // Prefer distractors of similar length, then rotate so the same words don't repeat everywhere.
      pool.sort((a, b) => Math.abs(a.length - c.answer.length) - Math.abs(b.length - c.answer.length));
      const shortlist = pool.slice(0, 9);
      const distractors = [0, 1, 2].map(k => shortlist[(i + k * 3) % Math.max(1, shortlist.length)]).filter((w, idx, all): w is string => !!w && all.indexOf(w) === idx);
      for (const w of pool) { if (distractors.length >= 3) break; if (!distractors.includes(w)) distractors.push(w); }
      if (distractors.length < 3) throw new Error('These pages do not have enough different technical terms for multiple choice. Choose more pages or use Q&A.');
      options = distractors.slice(0, 3);
      options.splice(i % 4, 0, c.answer);
    }
    const masked = c.quote.replace(new RegExp(`\\b${escapeRegExp(c.answer)}\\b`, 'g'), '_____');
    return { question: `${completionPrompts[language]} (${c.page}):\n${masked}`, answer: c.answer, options, explanation: c.quote, sourcePage: c.page, sourceQuote: c.quote };
  });
  return validateQuestions({ questions }, pages, count, format);
}

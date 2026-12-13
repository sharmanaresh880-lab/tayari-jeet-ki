// End-to-end check of the portal in a real (headless) browser.
// Creates temporary student / staff / admin accounts, clicks through every feature, then deletes them.
// Usage: start the app (npm run dev), then: npm run e2e        (add HEADED=1 to watch it)
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:8080';
const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) { console.error('Needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env'); process.exit(1); }
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const stamp = Date.now();
const password = `E2e-${stamp}-pass`;
const accounts = {
  student: { email: `e2e-student-${stamp}@example.com`, name: 'E2E Student' },
  staff: { email: `e2e-staff-${stamp}@example.com`, name: 'E2E Staff Member' },
  admin: { email: `e2e-admin-${stamp}@example.com`, name: 'E2E Admin' },
};
const createdIds = [];
const results = [];
let currentPage;
const shotDir = process.env.E2E_SHOTS ?? 'test-results';
const problems = [];

async function step(name, fn) {
  const started = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`PASS  ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`); }
  catch (error) {
    results.push({ name, ok: false });
    if (currentPage) { const { mkdirSync } = await import('node:fs'); mkdirSync(shotDir, { recursive: true }); await currentPage.screenshot({ path: `${shotDir}/failure.png`, fullPage: true }).catch(() => {}); console.log(`      screenshot: ${shotDir}/failure.png`); } console.log(`FAIL  ${name}\n      ${String(error?.message ?? error).split('\n')[0]}`); throw error; }
}

async function createAccount(kind) {
  const a = accounts[kind];
  const { data, error } = await admin.auth.admin.createUser({ email: a.email, password, email_confirm: true, user_metadata: { display_name: a.name } });
  if (error) throw error;
  createdIds.push(data.user.id);
  return data.user.id;
}

async function signIn(page, kind, tab = 'Student') {
  await page.goto(BASE);
  await page.getByRole('tab', { name: tab }).click();
  await page.getByLabel('Email').fill(accounts[kind].email);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function signOut(page) {
  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await page.getByRole('tab', { name: 'Student' }).waitFor();
}

const nav = (page, item) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: item, exact: true }).click();
const main = page => page.locator('main');

async function run() {
  const browser = await chromium.launch({ headless: !process.env.HEADED });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  context.setDefaultTimeout(20_000);
  const page = await context.newPage();
  currentPage = page;
  page.on('pageerror', e => problems.push(`page error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource: the server responded with a status of 40[01]/.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`); });

  try {
    await step('Sign-in page: Student/Staff tabs, create-account and forgot-password switches', async () => {
      await page.goto(BASE);
      await page.getByText('Student sign-in').waitFor();
      await page.getByRole('button', { name: 'Create a student account' }).click();
      await page.getByText('Create student account').waitFor();
      await page.getByRole('button', { name: 'Already registered? Sign in' }).click();
      await page.getByRole('button', { name: 'Forgot password?' }).click();
      await page.getByRole('button', { name: 'Send reset link' }).waitFor();
      await page.getByRole('button', { name: 'Back to sign in' }).click();
      await page.getByRole('tab', { name: 'Staff' }).click();
      await page.getByText('Staff & admin sign-in').waitFor();
      if (await page.getByRole('button', { name: 'Continue with Google' }).count()) throw new Error('Google button should be student-only');
    });

    await step('Sign-in page language: Hindi labels apply, then back to English', async () => {
      await page.getByLabel('Portal language').selectOption('Hindi');
      await page.getByRole('button', { name: 'Apply language' }).click();
      await page.getByText('Tayari Jeet Ki में आपका स्वागत है').waitFor();
      await page.getByRole('tab', { name: 'छात्र' }).waitFor();
      await page.getByLabel('Portal language').selectOption('English');
      await page.getByRole('button', { name: 'Apply language' }).click();
      await page.getByText('Welcome to Tayari Jeet Ki').waitFor();
    });

    await step('Email-confirmed link lands on sign-in with a confirmation message', async () => {
      await page.goto(`${BASE}/email-confirmed`);
      await page.getByText('Your email is confirmed').waitFor();
      if (!page.url().includes('confirmed=true')) throw new Error(`unexpected URL ${page.url()}`);
    });

    const studentId = await createAccount('student');
    await step('Student signs in and every menu item opens', async () => {
      await signIn(page, 'student');
      await page.getByRole('navigation', { name: 'Main menu' }).waitFor();
      for (const item of ['Bookshelf', 'View Books', 'Build Question Bank', 'Question Bank', 'Create Mock Test', 'Appear Mock Test', 'My Dashboard']) {
        await nav(page, item);
        await main(page).locator(':scope > *').first().waitFor();
      }
      if (await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Admin Panel' }).count()) throw new Error('students must not see Admin Panel');
    });

    await step('Bookshelf search, open a manual, page through it, save a note and mark completed', async () => {
      await nav(page, 'Bookshelf');
      await page.getByLabel('Search study materials').fill('RAPID');
      await page.getByText(/^\d+ materials?$/).waitFor();
      if (await main(page).getByRole('button', { name: /download/i }).count()) throw new Error('Bookshelf should not offer downloads');
      await main(page).getByRole('button', { name: 'Read material' }).first().click();
      if (await main(page).getByRole('button', { name: /download/i }).or(main(page).getByRole('link', { name: /open pdf/i })).count()) throw new Error('Reader should not offer downloads');
      await page.getByRole('button', { name: 'Next page' }).click();
      await page.getByText('Reading progress saved').waitFor();
      await page.getByLabel('My Highlight Note').fill('E2E note: TCP means Tool Center Point.');
      await page.getByRole('button', { name: 'Save note' }).click();
      await page.getByText('Note saved').waitFor();
      await page.getByRole('button', { name: 'Mark completed' }).click();
      await page.getByText('Material completed').waitFor();
    });

    await step('Dashboard: save name and student ID', async () => {
      await nav(page, 'My Dashboard');
      await page.getByLabel('Display name').fill('E2E Student Renamed');
      await page.getByLabel('Student ID').fill('TIIS-E2E-001');
      await page.getByRole('button', { name: 'Save profile' }).click();
      await page.getByText('Profile saved').waitFor();
      await page.getByText('TIIS-E2E-001').first().waitFor();
    });

    await step('Page and question boxes: last page shown, can be cleared, no leading zeros, wrong range warned', async () => {
      await nav(page, 'Build Question Bank');
      await page.getByText('(last: 160)').waitFor();
      const from = page.getByLabel('From page / slide'), to = page.getByLabel('To page / slide'), qs = page.getByLabel('Questions');
      await qs.fill('');
      if (await qs.inputValue() !== '') throw new Error(`cleared box shows "${await qs.inputValue()}"`);
      await page.getByText('Enter how many questions you want.').waitFor();
      await qs.pressSequentially('011');
      if (await qs.inputValue() !== '11') throw new Error(`typing 011 shows "${await qs.inputValue()}"`);
      await from.fill('24'); await to.fill('20');
      await page.getByText('From page (24) is after To page (20).').waitFor();
      if (await main(page).getByRole('button', { name: 'Generate practice questions' }).isEnabled()) throw new Error('Generate should be disabled for 24 to 20');
      await to.fill('999');
      await page.getByText('To page must be between 1 and 160', { exact: false }).waitFor();
      await main(page).getByRole('button', { name: 'Whole manual' }).or(main(page).getByRole('button', { name: /^First \d+ pages$/ })).click();
      if (await from.inputValue() !== '1' || await to.inputValue() !== '160') throw new Error(`quick range set ${await from.inputValue()}-${await to.inputValue()}`);
      await from.fill('1'); await to.fill('20'); await qs.fill('10');
    });

    await step('Build Question Bank (free): Generate opens the 7 new MCQ questions straight in the exam', async () => {
      await nav(page, 'Build Question Bank');
      if (await page.getByRole('tab', { name: 'AI Assistant' }).count()) throw new Error('AI tab should be hidden without an API key');
      await page.getByLabel('To page / slide').fill('30');
      await page.getByLabel('Questions').fill('7');
      await main(page).getByRole('button', { name: 'Generate practice questions' }).click();
      await page.getByText('Question 1 of 7').waitFor();
      await page.getByText('pages 1–30 · 7 questions').waitFor();
      if (await page.getByText('Quick robotics quiz').count()) throw new Error('built-in quiz should not be offered');
    });

    await step('NEET/JEE-style MCQ test: Save & Next, Mark for Review, palette colours, exam summary, submit', async () => {
      await page.getByRole('timer').getByText(/Time left/).waitFor();
      const pick = () => main(page).getByRole('radio').first().check();
      const btn = name => main(page).getByRole('button', { name, exact: true });
      await pick(); await btn('Save & Next').click();                      // Q1 answered
      await pick(); await btn('Mark for Review & Next').click();           // Q2 answered & marked
      await btn('Mark for Review & Next').click();                         // Q3 marked, no answer
      await btn('Save & Next').click();                                    // Q4 not answered
      await pick();                                                        // Q5 answered (selection is kept)
      await page.getByRole('button', { name: 'Question 7, not visited' }).click();   // skip Q6
      await page.getByText('Question 7 of 7').waitFor();
      for (const [n, label] of [[1, 'answered'], [2, 'answered & marked for review (will be evaluated)'], [3, 'marked for review'], [4, 'not answered'], [6, 'not visited']])
        await page.getByRole('button', { name: `Question ${n}, ${label}` }).waitFor();
      await page.getByRole('button', { name: 'Question 3, marked for review' }).click();
      await main(page).locator('article').getByText('Marked for review', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Question 7, not answered' }).click();
      await pick(); await btn('Save & Submit').click();                    // Q7 answered, opens summary
      const cells = await page.getByRole('alertdialog', { name: 'Exam summary' }).locator('tbody td').allTextContents();
      if (cells.join(',') !== '7,3,1,1,1,1') throw new Error(`exam summary shows ${cells.join(',')}`);
      await page.getByText('4 of 7 questions will be evaluated.', { exact: false }).waitFor();
      await btn('No, go back').click();
      await page.getByRole('button', { name: 'Submit test', exact: true }).click();
      await btn('Yes, submit test').click();
      await page.getByText('Answer review').waitFor();
      await page.getByText(/^\d+ \/ 7$/).waitFor();
    });

    await step('Question Bank lists the saved 7 questions with answer key and a Take test button', async () => {
      await nav(page, 'Question Bank');
      await page.getByText('Manual practice questions').waitFor();
      const items = await main(page).locator('article').count();
      if (items !== 7) throw new Error(`expected only the 7 saved questions, saw ${items}`);
      if (await page.getByText('Read Question Bank').count()) throw new Error('built-in sample questions should be gone');
      await page.getByLabel('Show all answers (answer key)').check();
      const open = await main(page).locator('details[open]').count();
      if (open < 7) throw new Error(`answer key not shown (${open} open)`);
      await main(page).getByRole('button', { name: 'Take test' }).first().click();
      await page.getByText('Question 1 of 7').waitFor();
      await main(page).getByRole('button', { name: /Leave test/ }).click();
    });

    await step('Question Bank: remove one question (asks first), then rename the set', async () => {
      await nav(page, 'Question Bank');
      await main(page).getByRole('button', { name: 'Remove question' }).first().click();
      await main(page).getByRole('button', { name: 'Cancel' }).click();
      await main(page).getByRole('button', { name: 'Remove question' }).first().click();
      await main(page).getByRole('button', { name: 'Yes, remove' }).click();
      await page.waitForFunction(() => document.querySelectorAll('main article').length === 6);
      const { error: noColumn } = await admin.from('manual_question_sets').select('name').limit(1);
      if (noColumn) { console.log('      (rename skipped: run supabase/migrations/0007_question_set_names.sql)'); return; }
      await main(page).getByRole('button', { name: 'Rename' }).first().click();
      await main(page).getByLabel('Set name').fill('My RAPID practice');
      await main(page).getByRole('button', { name: 'Save name' }).click();
      await main(page).getByRole('heading', { name: 'My RAPID practice' }).waitFor();
    });

    await step('Create Mock Test (free, Q&A, 3 questions) opens straight in the exam; blank answers show in the summary', async () => {
      await nav(page, 'Create Mock Test');
      await main(page).getByLabel('Format').selectOption('Q&A');
      await main(page).getByLabel('Questions').fill('3');
      await main(page).getByRole('button', { name: 'Create Mock Test' }).click();
      await page.getByText('Question 1 of 3').waitFor();
      await page.getByLabel('Type your answer').fill('controller');
      await main(page).getByRole('button', { name: 'Save & Next', exact: true }).click();
      await page.getByLabel('Type your answer').fill('robot');
      await main(page).getByRole('button', { name: 'Save & Next', exact: true }).click();
      await main(page).getByRole('button', { name: 'Save & Submit', exact: true }).click();
      const cells = await page.getByRole('alertdialog', { name: 'Exam summary' }).locator('tbody td').allTextContents();
      if (cells.join(',') !== '3,2,1,0,0,0') throw new Error(`exam summary shows ${cells.join(',')}`);
      await main(page).getByRole('button', { name: 'Yes, submit test' }).click();
      await page.getByText('Answer review').waitFor();
      await page.getByText('(not answered)').waitFor();
      await page.getByRole('button', { name: 'Back to tests' }).click();
      await page.getByText('Taken 1 time', { exact: false }).first().waitFor();
    });

    await step('Appear Mock Test lists only the tests you created (no built-in quiz)', async () => {
      const tests = await main(page).getByRole('button', { name: /^(Start test|Take again)$/ }).count();
      if (tests !== 2) throw new Error(`expected 2 saved tests, saw ${tests}`);
      if (await page.getByText('Quick robotics quiz').count()) throw new Error('built-in quiz should not be listed');
    });

    await step('Question Bank: delete a set (asks first); its past score stays in history', async () => {
      await nav(page, 'Question Bank');
      const before = await main(page).getByRole('button', { name: 'Delete' }).count();
      await main(page).getByRole('button', { name: 'Delete' }).first().click();
      await main(page).getByRole('button', { name: 'Yes, delete' }).click();
      await page.waitForFunction(n => [...document.querySelectorAll('main button')].filter(b => b.textContent?.trim() === 'Delete').length === n - 1, before);
    });

    await step('Dashboard shows reading progress and both test scores', async () => {
      await nav(page, 'My Dashboard');
      await page.getByText('Continue studying').waitFor();
      await main(page).locator('tbody tr').nth(1).waitFor().catch(async () => { throw new Error(`expected 2 attempts in quiz history, saw ${await main(page).locator('tbody tr').count()}`); });
      await page.getByText('Mock test: ', { exact: false }).first().waitFor();
    });

    await step('Student signs out', async () => { await signOut(page); });

    await step('Staff requests an account (no email) and sees "waiting for approval"', async () => {
      await page.getByRole('tab', { name: 'Staff' }).click();
      await page.getByRole('button', { name: 'New staff member? Request an account' }).click();
      await page.getByLabel('Full name').fill(accounts.staff.name);
      await page.getByLabel('Email').fill(accounts.staff.email);
      await page.locator('input[autocomplete="new-password"]').fill(password);
      await page.getByRole('button', { name: 'Send request to admin' }).click();
      await page.getByText('Request sent.', { exact: false }).waitFor();
      const { data } = await admin.from('profiles').select('id, role, status').eq('email', accounts.staff.email).single();
      createdIds.push(data.id);
      if (data.role !== 'staff' || data.status !== 'pending') throw new Error(`staff profile is ${data.role}/${data.status}`);
      await signIn(page, 'staff', 'Staff');
      await page.getByText('Waiting for admin approval').waitFor();
      await signOut(page);
    });

    const adminId = await createAccount('admin');
    const { error: promoteError } = await admin.from('profiles').update({ role: 'admin', status: 'active' }).eq('id', adminId);
    if (promoteError) throw promoteError;

    await step('Admin sees the Admin Panel, the student’s progress, and approves the staff request', async () => {
      await signIn(page, 'admin', 'Staff');
      await nav(page, 'Admin Panel');
      await page.getByText('Staff requests waiting for approval').waitFor();
      await page.getByText('TIIS-E2E-001').waitFor();
      await page.getByRole('button', { name: 'Show details' }).first().click();
      await page.getByText('Reading progress').waitFor();
      const request = main(page).locator('div', { hasText: accounts.staff.email }).filter({ has: page.getByRole('button', { name: 'Approve' }) }).last();
      await request.getByRole('button', { name: 'Approve' }).click();
      await page.getByText('can now use the portal as staff').waitFor();
      await signOut(page);
    });

    await step('Approved staff member reaches the portal (Staff badge, no Admin Panel)', async () => {
      await signIn(page, 'staff', 'Staff');
      await page.getByRole('navigation', { name: 'Main menu' }).waitFor();
      await page.locator('header').getByText('Staff', { exact: true }).waitFor();
      if (await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Admin Panel' }).count()) throw new Error('staff must not see Admin Panel');
      await signOut(page);
    });

    await step('Security: a student cannot read other people’s data or call admin actions', async () => {
      const anon = createClient(url, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
      const { error } = await anon.auth.signInWithPassword({ email: accounts.student.email, password });
      if (error) throw error;
      const { data: profiles } = await anon.from('profiles').select('id');
      if (profiles.length !== 1 || profiles[0].id !== studentId) throw new Error(`student can see ${profiles.length} profiles`);
      const { error: rpcError } = await anon.rpc('admin_set_member_status', { target: adminId, new_status: 'rejected' });
      if (!rpcError) throw new Error('student was allowed to call an admin action');
      const { error: roleError } = await anon.from('profiles').update({ role: 'admin' }).eq('id', studentId);
      if (!roleError) throw new Error('student was allowed to change their own role');
      const { error: fakeScore } = await anon.from('quiz_attempts').insert({ user_id: studentId, topic: 'Mock test: fake', answers: {}, score: 10, total: 10 });
      if (!fakeScore) throw new Error('student was allowed to insert a made-up score');
    });
  } finally {
    await browser.close();
  }
}

async function cleanup() {
  for (const id of createdIds) {
    for (const table of ['student_materials', 'quiz_attempts', 'manual_question_sets']) await admin.from(table).delete().eq('user_id', id);
    await admin.auth.admin.deleteUser(id);
  }
  console.log(`\nCleaned up ${createdIds.length} test account(s) and their data.`);
}

let failed = false;
try { await run(); } catch { failed = true; } finally { await cleanup(); }
if (problems.length) { console.log('\nBrowser errors seen during the run:'); for (const p of [...new Set(problems)]) console.log(' -', p); }
const passed = results.filter(r => r.ok).length;
console.log(`\n${passed}/${results.length} checks passed${failed ? ' (stopped at the first failure)' : ''}.`);
process.exit(failed || problems.length ? 1 : 0);

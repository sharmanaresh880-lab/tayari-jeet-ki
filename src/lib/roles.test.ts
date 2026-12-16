import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessFor, navFor, staffRequestInput } from './roles';

test('only active accounts reach the portal; pending and rejected staff are held back', () => {
  assert.equal(accessFor({ role: 'student', status: 'active' }), 'portal');
  assert.equal(accessFor({ role: 'staff', status: 'active' }), 'portal');
  assert.equal(accessFor({ role: 'staff', status: 'pending' }), 'pending');
  assert.equal(accessFor({ role: 'staff', status: 'rejected' }), 'rejected');
  assert.equal(accessFor(null), 'missing-profile');
});

test('only the admin sees the Admin Panel; staff and admin manage lab content', () => {
  assert.ok(navFor('admin').includes('Admin Panel'));
  assert.ok(!navFor('staff').includes('Admin Panel'));
  assert.ok(!navFor('student').includes('Admin Panel'));
  assert.ok(navFor('staff').includes('Manage Lab Content'));
  assert.ok(navFor('admin').includes('Manage Lab Content'));
  assert.ok(!navFor('student').includes('Manage Lab Content'));
});

test('the manual question builder appears only for labs with built-in manuals', () => {
  assert.ok(navFor('student', { hasManuals: true }).includes('Build Question Bank'));
  assert.ok(!navFor('student').includes('Build Question Bank'));
  assert.ok(navFor('student').includes('Practice Test'));
});

test('staff requests need a name, a valid email and an 8-character password', () => {
  assert.ok(staffRequestInput.safeParse({ displayName: 'Asha Rao', email: 'Asha@Example.com ', password: 'longenough', labId: '7d0f4f6e-8a3b-4c1d-9e2f-1a2b3c4d5e6f' }).success);
  assert.equal(staffRequestInput.parse({ displayName: 'Asha Rao', email: ' Asha@Example.com', password: 'longenough', labId: '7d0f4f6e-8a3b-4c1d-9e2f-1a2b3c4d5e6f' }).email, 'asha@example.com');
  assert.ok(!staffRequestInput.safeParse({ displayName: 'A', email: 'a@b.co', password: 'longenough', labId: '7d0f4f6e-8a3b-4c1d-9e2f-1a2b3c4d5e6f' }).success);
  assert.ok(!staffRequestInput.safeParse({ displayName: 'Asha Rao', email: 'not-an-email', password: 'longenough', labId: '7d0f4f6e-8a3b-4c1d-9e2f-1a2b3c4d5e6f' }).success);
  assert.ok(!staffRequestInput.safeParse({ displayName: 'Asha Rao', email: 'a@b.co', password: 'short', labId: '7d0f4f6e-8a3b-4c1d-9e2f-1a2b3c4d5e6f' }).success);
});

test('staff requests must name a lab', () => {
  assert.ok(!staffRequestInput.safeParse({ displayName: 'Asha Rao', email: 'a@b.co', password: 'longenough' }).success);
  assert.ok(!staffRequestInput.safeParse({ displayName: 'Asha Rao', email: 'a@b.co', password: 'longenough', labId: 'not-a-lab' }).success);
});

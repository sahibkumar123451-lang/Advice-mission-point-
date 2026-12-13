import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAvatarPreset,
  isOfflineGrantStillValid,
  isValidMobileNumber,
  normalizeMobileNumber,
  type OfflineSessionGrant,
} from './studentAuth.ts';
import { setActiveNotesStudentScope, getActiveNotesStudentScope } from './notesIndexedDb.ts';
import { setActiveNotesDraftScope } from './selfNotesLogic.ts';

test('normalizeMobileNumber cleans +91, leading 0, and formatting symbols', () => {
  assert.equal(normalizeMobileNumber('+91 98765-43210'), '9876543210');
  assert.equal(normalizeMobileNumber('09876543210'), '9876543210');
  assert.equal(normalizeMobileNumber('91234 56789'), '9123456789');
  assert.equal(isValidMobileNumber('+91 9876543210'), true);
  assert.equal(isValidMobileNumber('12345'), false);
});

test('isOfflineGrantStillValid enforces device binding and expiry', () => {
  const now = Date.parse('2026-12-13T10:00:00.000Z');
  const validGrant: OfflineSessionGrant = {
    studentDocId: 'stu-123',
    studentId: 'ACC-1001',
    deviceId: 'dev-abc',
    passwordVersion: 1,
    issuedAt: '2026-12-13T09:00:00.000Z',
    expiresAt: '2026-12-20T09:00:00.000Z',
    signature: 'sig-hex',
  };

  assert.equal(isOfflineGrantStillValid(validGrant, 'dev-abc', now), true);
  assert.equal(isOfflineGrantStillValid(validGrant, 'dev-other', now), false);
  assert.equal(
    isOfflineGrantStillValid(
      { ...validGrant, expiresAt: '2026-12-13T09:30:00.000Z' },
      'dev-abc',
      now,
    ),
    false,
  );
  assert.equal(
    isOfflineGrantStillValid({ ...validGrant, signature: '' }, 'dev-abc', now),
    false,
  );
});

test('getAvatarPreset falls back safely to Scholar Blue', () => {
  assert.equal(getAvatarPreset('book-teal').id, 'book-teal');
  assert.equal(getAvatarPreset('unknown-avatar').id, 'scholar-blue');
});

test('per-student notes scope isolates different students safely', () => {
  setActiveNotesStudentScope('stu-alpha');
  assert.equal(getActiveNotesStudentScope(), 'stu-alpha');

  setActiveNotesStudentScope('stu-beta');
  assert.equal(getActiveNotesStudentScope(), 'stu-beta');

  setActiveNotesStudentScope(null);
  assert.equal(getActiveNotesStudentScope(), 'guest');

  setActiveNotesDraftScope('stu-alpha');
});

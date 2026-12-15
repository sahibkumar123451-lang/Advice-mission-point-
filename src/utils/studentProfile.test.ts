import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateStudentFullName,
  validateStudentClassLevel,
} from './studentProfile';

test('validateStudentFullName rejects empty, too short, numeric, or junk inputs', () => {
  assert.equal(validateStudentFullName('').valid, false);
  assert.equal(validateStudentFullName('   ').valid, false);
  assert.equal(validateStudentFullName('A').valid, false);
  assert.equal(validateStudentFullName('Ab').valid, false);
  assert.equal(validateStudentFullName('12345').valid, false);
  assert.equal(validateStudentFullName('Rahul 123').valid, false);
  assert.equal(validateStudentFullName('@@@').valid, false);
  assert.equal(validateStudentFullName('aaaa').valid, false);
  assert.equal(validateStudentFullName('a b c').valid, false);
});

test('validateStudentFullName accepts reasonable English and Hindi full names', () => {
  assert.equal(validateStudentFullName('Rahul Kumar').valid, true);
  assert.equal(validateStudentFullName('  Aman   Verma  ').normalized, 'Aman Verma');
  assert.equal(validateStudentFullName('S. K. Jha').valid, true);
  assert.equal(validateStudentFullName('Priya').valid, true);
  assert.equal(validateStudentFullName('राहुल कुमार').valid, true);
});

test('validateStudentClassLevel validates non-empty class selection', () => {
  assert.equal(validateStudentClassLevel(''), false);
  assert.equal(validateStudentClassLevel('   '), false);
  assert.equal(validateStudentClassLevel('Class 12'), true);
});

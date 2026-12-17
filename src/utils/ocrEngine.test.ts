import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanOcrExtractedText } from './ocrEngine.ts';

test('cleanOcrExtractedText fixes hyphenated line wraps and collapses duplicate newlines', () => {
  const input = `This is a struc-
ture of the cell.

|
~

It has several impor-
tant components.`;

  const cleaned = cleanOcrExtractedText(input);
  assert.ok(cleaned.includes('structure of the cell.'));
  assert.ok(cleaned.includes('important components.'));
  assert.ok(!cleaned.includes('|'));
  assert.ok(!cleaned.includes('~'));
});

test('cleanOcrExtractedText preserves bullet points, numbered lists, and Devanagari Hindi text', () => {
  const input = `1. First point of chapter
2. Second point of notes
• Note about exam
यह एक हिंदी वाक्य है।
दूसरा वाक्य यहाँ है।`;

  const cleaned = cleanOcrExtractedText(input);
  assert.ok(cleaned.includes('1. First point of chapter'));
  assert.ok(cleaned.includes('2. Second point of notes'));
  assert.ok(cleaned.includes('• Note about exam'));
  assert.ok(cleaned.includes('यह एक हिंदी वाक्य है।'));
  assert.ok(cleaned.includes('दूसरा वाक्य यहाँ है।'));
});

test('cleanOcrExtractedText handles empty or whitespace input safely', () => {
  assert.equal(cleanOcrExtractedText(''), '');
  assert.equal(cleanOcrExtractedText('   \n\n   '), '');
});

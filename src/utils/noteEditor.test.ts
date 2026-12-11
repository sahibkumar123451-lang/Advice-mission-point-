import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExportMarkdown,
  countNoteWords,
  extractPlainTextFromHtml,
  hasUnsavedNoteChanges,
  resolveEditorKeyboardAction,
  sanitizeNoteHtml,
} from './noteEditor';

test('sanitizeNoteHtml removes scripts and inline event handlers while keeping rich formatting', () => {
  const dirty = '<h1>Heading</h1><p onclick="alert(1)"><strong>Bold</strong> text</p><script>evil()</script><a href="javascript:void(0)">Link</a>';
  const clean = sanitizeNoteHtml(dirty);
  assert.equal(clean.includes('<script>'), false);
  assert.equal(clean.includes('onclick'), false);
  assert.equal(clean.includes('javascript:'), false);
  assert.equal(clean.includes('<h1>Heading</h1>'), true);
  assert.equal(clean.includes('<strong>Bold</strong>'), true);
});

test('physical keyboard shortcut resolver maps standard editor commands', () => {
  assert.deepEqual(resolveEditorKeyboardAction({ key: 'b', ctrlKey: true }), {
    type: 'format',
    command: 'bold',
  });
  assert.deepEqual(resolveEditorKeyboardAction({ key: 'i', metaKey: true }), {
    type: 'format',
    command: 'italic',
  });
  assert.deepEqual(resolveEditorKeyboardAction({ key: 'u', ctrlKey: true }), {
    type: 'format',
    command: 'underline',
  });
  assert.deepEqual(resolveEditorKeyboardAction({ key: 's', ctrlKey: true }), {
    type: 'save',
  });
  assert.deepEqual(resolveEditorKeyboardAction({ key: 'z', ctrlKey: true }), {
    type: 'history',
    command: 'undo',
  });
  assert.deepEqual(resolveEditorKeyboardAction({ key: 'z', ctrlKey: true, shiftKey: true }), {
    type: 'history',
    command: 'redo',
  });
  assert.deepEqual(resolveEditorKeyboardAction({ key: 'Tab' }), {
    type: 'indent',
    shift: false,
  });
  assert.deepEqual(resolveEditorKeyboardAction({ key: 'Escape' }), {
    type: 'escape',
  });
  assert.equal(resolveEditorKeyboardAction({ key: 'a' }), null);
});

test('plain text extraction, word count, dirty check, and markdown export work accurately', () => {
  const html = '<h2>Newton First Law</h2><p>Law of <strong>inertia</strong> explains motion.</p>';
  const plain = extractPlainTextFromHtml(html);
  assert.equal(plain, 'Newton First Law\nLaw of inertia explains motion.');
  assert.equal(countNoteWords(plain), 8);

  const original = {
    title: 'Physics Note',
    subject: 'Physics',
    classLevel: 'Class 12',
    htmlContent: html,
  };
  assert.equal(hasUnsavedNoteChanges(original, { ...original }), false);
  assert.equal(hasUnsavedNoteChanges(original, { ...original, title: 'Physics Note Updated' }), true);

  const md = buildExportMarkdown({
    ...original,
    plainText: plain,
    updatedAt: '2026-12-11T00:00:00.000Z',
  });
  assert.equal(md.includes('# Physics Note'), true);
  assert.equal(md.includes('Class: Class 12 | Subject: Physics'), true);
});

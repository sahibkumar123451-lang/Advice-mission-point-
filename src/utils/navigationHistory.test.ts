import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUrlForScreen,
  createNavigationHistory,
  getCurrentScreen,
  getScreenParentFallback,
  parseScreenFromSearch,
  popScreenHistory,
  pushScreenHistory,
  shouldShowBackButton,
} from './navigationHistory';

test('home screen hides back button while secondary screens show it', () => {
  assert.equal(shouldShowBackButton('home'), false);
  assert.equal(shouldShowBackButton('notes-home'), true);
  assert.equal(shouldShowBackButton('document-editor'), true);
  assert.equal(shouldShowBackButton('terms'), true);
  assert.equal(shouldShowBackButton('privacy'), true);
});

test('navigation history stack pushes, deduplicates, and pops step-by-step', () => {
  let nav = createNavigationHistory('home');
  assert.equal(getCurrentScreen(nav), 'home');

  nav = pushScreenHistory(nav, 'notes-home');
  nav = pushScreenHistory(nav, 'written-notes');
  assert.deepEqual(nav.stack, ['home', 'notes-home', 'written-notes']);

  // Duplicate target does not double-push
  nav = pushScreenHistory(nav, 'written-notes');
  assert.deepEqual(nav.stack, ['home', 'notes-home', 'written-notes']);

  const firstPop = popScreenHistory(nav);
  assert.equal(firstPop.navigated, true);
  assert.equal(getCurrentScreen(firstPop.nextState), 'notes-home');

  const secondPop = popScreenHistory(firstPop.nextState);
  assert.equal(secondPop.navigated, true);
  assert.equal(getCurrentScreen(secondPop.nextState), 'home');

  const rootPop = popScreenHistory(secondPop.nextState);
  assert.equal(rootPop.navigated, false);
  assert.equal(getCurrentScreen(rootPop.nextState), 'home');
});

test('parent fallback routing maps nested editor and notes screens accurately', () => {
  assert.equal(getScreenParentFallback('document-editor'), 'self-create-notes');
  assert.equal(getScreenParentFallback('self-create-notes'), 'notes-home');
  assert.equal(getScreenParentFallback('pdf-notes'), 'notes-home');
  assert.equal(getScreenParentFallback('about'), 'home');
  assert.equal(getScreenParentFallback('privacy'), 'home');
});

test('URL search query round-trips app screens safely', () => {
  assert.equal(buildUrlForScreen('home'), '/');
  assert.equal(buildUrlForScreen('written-notes'), '/?view=written-notes');
  assert.equal(parseScreenFromSearch('?view=written-notes'), 'written-notes');
  assert.equal(parseScreenFromSearch('?view=nonexistent'), 'home');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { getSeoMetaForScreen } from './seoConfig';

test('public screens allow search indexing while admin and private personal workspaces apply noindex', () => {
  const homeSeo = getSeoMetaForScreen('home', false);
  assert.equal(homeSeo.robots.startsWith('index, follow'), true);
  assert.equal(homeSeo.title.includes('Advice Coaching Classes'), true);

  const termsSeo = getSeoMetaForScreen('terms', false);
  assert.equal(termsSeo.robots.startsWith('index, follow'), true);

  const adminSeo = getSeoMetaForScreen('home', true);
  assert.equal(adminSeo.robots, 'noindex, nofollow');

  const profileSeo = getSeoMetaForScreen('student-profile', false);
  assert.equal(profileSeo.robots, 'noindex, nofollow');

  const editorSeo = getSeoMetaForScreen('document-editor', false);
  assert.equal(editorSeo.robots, 'noindex, nofollow');
});

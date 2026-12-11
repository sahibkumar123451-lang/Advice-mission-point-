import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOfflineSiteSnapshot,
  serializeOfflineSiteSnapshot,
} from './offlineCache';
import { DEFAULT_SITE_DATA } from './seedData';

test('serializeOfflineSiteSnapshot and parseOfflineSiteSnapshot roundtrip preserved coaching data', () => {
  const sample = {
    ...DEFAULT_SITE_DATA,
    coaching: {
      ...DEFAULT_SITE_DATA.coaching,
      name: 'Advice Coaching Classes',
      tagline: 'TO STRUGGLE, TAKE SUCCESS.',
      phone: '+91 7079197844',
    },
    socialLinks: {
      ...DEFAULT_SITE_DATA.socialLinks,
      whatsapp: 'https://wa.me/917079197844',
    },
  };

  const json = serializeOfflineSiteSnapshot(sample);
  const restored = parseOfflineSiteSnapshot(json);

  assert.ok(restored);
  assert.equal(restored.coaching.name, 'Advice Coaching Classes');
  assert.equal(restored.coaching.tagline, 'TO STRUGGLE, TAKE SUCCESS.');
  assert.equal(restored.coaching.phone, '+91 7079197844');
  assert.equal(restored.socialLinks.whatsapp, 'https://wa.me/917079197844');
});

test('parseOfflineSiteSnapshot safely rejects invalid or corrupt offline strings', () => {
  assert.equal(parseOfflineSiteSnapshot(null), null);
  assert.equal(parseOfflineSiteSnapshot(''), null);
  assert.equal(parseOfflineSiteSnapshot('{not-valid-json'), null);
  assert.equal(parseOfflineSiteSnapshot('"plain string"'), null);
});

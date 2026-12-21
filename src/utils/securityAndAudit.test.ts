import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ADMIN_LOGIN_MAX_ATTEMPTS,
  ADMIN_SESSION_IDLE_TIMEOUT_MS,
  ADMIN_SESSION_MAX_AGE_MS,
  authenticateAdminLogin,
  hashAdminPasscodeScrypt,
  refreshAdminSessionToken,
  resetAdminRateLimitsForTests,
  verifyAdminSessionToken,
  verifyClaimedAdminPasscodeLogin,
} from '../server/adminAuth.ts';
import { loginAdminWithPasscode } from './adminSessionClient.ts';
import {
  buildKnowledgeItem,
  buildKnowledgeSearchIndex,
  deduplicateKnowledgeItems,
  findDuplicateKnowledgeIds,
  parseBackupRestoreDataset,
  parseCsvDataset,
  parseDirectBulkText,
  parseJsonDataset,
  parseJsonlDataset,
  searchAiKnowledgeBase,
  type CloudAiKnowledgeItem,
} from './aiKnowledgeStore.ts';
import {
  computeSyncRetryDelayMs,
  createEmptySelfNote,
  enqueueSyncOperation,
  reconcileRemoteWithLocalNotes,
  type SelfNoteDocument,
} from './selfNotesLogic.ts';
import {
  flushSelfNoteSyncQueue,
  pullStudentNotesFromServer,
  saveSelfNoteLocallyAndQueue,
  setActiveNotesStudentScope,
} from './notesIndexedDb.ts';

function createMemoryLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
  };
}

test('adminAuth rejects unset ADMIN_PASSCODE with 503 and zero hardcoded fallback', async () => {
  resetAdminRateLimitsForTests();
  const prevPass = process.env.ADMIN_PASSCODE;
  delete process.env.ADMIN_PASSCODE;

  try {
    const res = await authenticateAdminLogin({
      clientKey: '10.0.0.10',
      isHttps: true,
      passcode: 'Advice@1234',
    });
    assert.equal(res.status, 503);
    assert.equal(res.ok, false);
    assert.equal(res.code, 'PASSCODE_NOT_CONFIGURED');
  } finally {
    if (prevPass !== undefined) process.env.ADMIN_PASSCODE = prevPass;
  }
});

test('adminAuth normalizes NFC/whitespace and verifies scrypt claimed passcodes safely', async () => {
  resetAdminRateLimitsForTests();
  const prevPass = process.env.ADMIN_PASSCODE;
  process.env.ADMIN_PASSCODE = '  hariomkumar@000  ';

  try {
    const envOk = await authenticateAdminLogin({
      clientKey: '198.51.100.21',
      isHttps: false,
      passcode: 'hariomkumar@000',
    });
    assert.equal(envOk.status, 200);
    assert.equal(envOk.ok, true);

    const record = hashAdminPasscodeScrypt('hariomkumar@000');
    assert.ok(record.salt.length === 32);
    assert.ok(record.hash.length === 64);

    const wrongClaim = verifyClaimedAdminPasscodeLogin({
      clientKey: '198.51.100.22',
      isHttps: true,
      passcode: 'wrongpass',
      record,
    });
    assert.equal(wrongClaim.status, 401);
    assert.equal(wrongClaim.code, 'INVALID_PASSCODE');

    const okClaim = verifyClaimedAdminPasscodeLogin({
      clientKey: '198.51.100.22',
      isHttps: true,
      passcode: ' hariomkumar@000 ',
      record,
    });
    assert.equal(okClaim.status, 200);
    assert.equal(okClaim.ok, true);
    assert.ok(okClaim.cookieHeader?.includes('acc_admin_session='));
  } finally {
    resetAdminRateLimitsForTests();
    if (prevPass === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevPass;
  }
});

test('loginAdminWithPasscode checks Cloud Firestore fallback on 503 PASSCODE_NOT_CONFIGURED even when canClaimBootstrap is true', async () => {
  let cloudChecked = false;
  let claimedPasscode = '';

  const cloudMatchRes = await loginAdminWithPasscode('hariomkumar@000', {
    postBackendLogin: async () => ({
      kind: 'json',
      status: 503,
      body: {
        ok: false,
        code: 'PASSCODE_NOT_CONFIGURED',
        canClaimBootstrap: true,
      },
    }),
    verifyCloudPasscode: async (clean) => {
      cloudChecked = true;
      return { ok: true, proofHash: `cloud-proof-${clean}` };
    },
    claimServerBootstrap: async (clean) => {
      claimedPasscode = clean;
      return { ok: true, proofHash: `claimed-proof-${clean}` };
    },
  });

  assert.equal(cloudChecked, true);
  assert.equal(cloudMatchRes.ok, true);
  assert.equal(cloudMatchRes.proofHash, 'cloud-proof-hariomkumar@000');
  assert.equal(claimedPasscode, 'hariomkumar@000');

  const cloudMissRes = await loginAdminWithPasscode('hariomkumar@000', {
    postBackendLogin: async () => ({
      kind: 'json',
      status: 503,
      body: {
        ok: false,
        code: 'PASSCODE_NOT_CONFIGURED',
        canClaimBootstrap: true,
      },
    }),
    verifyCloudPasscode: async () => ({
      ok: false,
      error: 'Incorrect admin passcode. Please try again.',
    }),
    claimServerBootstrap: async () => ({ ok: true }),
  });

  assert.equal(cloudMissRes.ok, false);
  assert.equal(cloudMissRes.notConfigured, true);
  assert.equal(cloudMissRes.canClaimBootstrap, true);
});

test('adminAuth enforces brute-force lockout after 5 failures, timing-safe login, HMAC cookie, and idle/max TTL expiry', async () => {
  resetAdminRateLimitsForTests();
  const prevPass = process.env.ADMIN_PASSCODE;
  process.env.ADMIN_PASSCODE = 'StrongAuditPass#2026';

  const baseNow = 1_780_000_000_000;
  try {
    for (let i = 1; i < ADMIN_LOGIN_MAX_ATTEMPTS; i += 1) {
      const failRes = await authenticateAdminLogin({
        clientKey: '203.0.113.42',
        isHttps: true,
        passcode: `wrong-${i}`,
        now: baseNow + i * 1000,
      });
      assert.equal(failRes.status, 401);
      assert.equal(failRes.code, 'INVALID_PASSCODE');
      assert.equal(failRes.attemptsRemaining, ADMIN_LOGIN_MAX_ATTEMPTS - i);
    }

    // 5th failure triggers 429 lockout
    const lockRes = await authenticateAdminLogin({
      clientKey: '203.0.113.42',
      isHttps: true,
      passcode: 'wrong-5',
      now: baseNow + 6000,
    });
    assert.equal(lockRes.status, 429);
    assert.equal(lockRes.code, 'RATE_LIMITED');
    assert.ok((lockRes.retryAfterSeconds || 0) >= 890);

    // Even the correct passcode is blocked while locked out
    const blockedCorrect = await authenticateAdminLogin({
      clientKey: '203.0.113.42',
      isHttps: true,
      passcode: 'StrongAuditPass#2026',
      now: baseNow + 10_000,
    });
    assert.equal(blockedCorrect.status, 429);

    // Different IP succeeds with signed HttpOnly cookie
    const okRes = await authenticateAdminLogin({
      clientKey: '203.0.113.99',
      isHttps: true,
      passcode: 'StrongAuditPass#2026',
      now: baseNow + 10_000,
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.ok, true);
    assert.ok(okRes.cookieHeader?.includes('HttpOnly'));
    assert.ok(okRes.cookieHeader?.includes('SameSite=Lax'));
    assert.ok(okRes.cookieHeader?.includes('Secure'));

    const match = /acc_admin_session=([^;]+)/.exec(okRes.cookieHeader || '');
    assert.ok(match);
    const token = decodeURIComponent(match[1]);

    // Valid token check & refresh
    const valid = verifyAdminSessionToken(token, baseNow + 20_000);
    assert.equal(valid.valid, true);
    assert.ok(valid.payload);

    // Tampered token rejected
    const tampered = `${token.slice(0, -3)}xyz`;
    assert.equal(verifyAdminSessionToken(tampered, baseNow + 20_000).valid, false);

    // Idle timeout expiry
    const idleExpired = verifyAdminSessionToken(
      token,
      baseNow + 10_000 + ADMIN_SESSION_IDLE_TIMEOUT_MS + 1000,
    );
    assert.equal(idleExpired.valid, false);
    assert.equal(idleExpired.expired, true);

    // Sliding refresh extends activity within max TTL, then max TTL still expires
    const refreshed = refreshAdminSessionToken(valid.payload, baseNow + 1_000_000);
    assert.equal(verifyAdminSessionToken(refreshed.token, baseNow + 1_001_000).valid, true);
    assert.equal(
      verifyAdminSessionToken(refreshed.token, baseNow + 10_000 + ADMIN_SESSION_MAX_AGE_MS + 1).expired,
      true,
    );
  } finally {
    if (prevPass === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = prevPass;
  }
});

test('adminAuth verifies Google admin tokens via server verifier and blocks unauthorized accounts', async () => {
  resetAdminRateLimitsForTests();

  try {
    const allowed = await authenticateAdminLogin({
      clientKey: '198.51.100.5',
      isHttps: true,
      idToken: 'fake-google-id-token-string-1234567890',
      verifyIdToken: async () => ({ ok: true, email: 'sahibkumar123451@gmail.com' }),
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.method, 'google');
    assert.equal(allowed.email, 'sahibkumar123451@gmail.com');

    const denied = await authenticateAdminLogin({
      clientKey: '198.51.100.6',
      isHttps: true,
      idToken: 'fake-google-id-token-string-0987654321',
      verifyIdToken: async () => ({
        ok: false,
        error: 'Google account is not an authorized administrator.',
      }),
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.code, 'UNAUTHORIZED_EMAIL');
  } finally {
    resetAdminRateLimitsForTests();
  }
});

test('static security invariants confirm zero hardcoded admin SHA-256 hash and strict Firestore Rules guards', () => {
  const rootDir = process.cwd();
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  const logic = fs.readFileSync(path.join(rootDir, 'src/utils/coachingLogic.ts'), 'utf8');

  const oldHardcodedHash = '2f8f390e55a606cfac21a4b4ed46b6a7fb673bc46fde638e9488ce9627eca1d1';
  assert.equal(rules.includes(oldHardcodedHash), false);
  assert.equal(logic.includes(oldHardcodedHash), false);
  assert.equal(rules.includes('defaultAdminPassHash'), false);
  assert.ok(rules.includes('resource.data.published == true || isAdmin()'));
  assert.ok(rules.includes('resource.data.approvedForPublic == true'));
  assert.ok(rules.includes('match /studentNotes/{uid}/items/{noteId}'));
  assert.ok(rules.includes('request.auth.uid == uid'));
  assert.ok(rules.includes('ownerUid == request.auth.uid'));
});

test('large knowledge database supports bulk TXT/JSON/CSV/restore parsing, deduplication, and fast indexed multilingual retrieval across 2500+ items', () => {
  const bulkText = `
Coaching timing kya hai? = Subah 5:30 AM se raat 9:00 PM tak batches chalte hain.
Q: Surendra Sir ka address kya hai?
A: Advice Coaching Classes, Ramauli, Darbhanga, Bihar mein hai.
प्रश्न: फीस कितनी है?
उत्तर: कक्षा 6 से 12 के अनुसार बहुत ही किफायती मासिक शुल्क है।

यह एक बड़ा ज्ञान अनुच्छेद है जिसमें बिहार बोर्ड की परीक्षा तैयारी और साप्ताहिक टेस्ट के नियम लिखे हैं।
`;
  const parsedDirect = parseDirectBulkText(bulkText, 'Direct Bulk', 'Coaching');
  assert.equal(parsedDirect.length, 4);

  const parsedJson = parseJsonDataset(
    JSON.stringify([{ question: 'Test Series kab hoti hai?', answer: 'Har Sunday ko Saptahik Test hota hai.', category: 'Exams & Results' }]),
  );
  assert.equal(parsedJson.length, 1);

  const parsedJsonl = parseJsonlDataset(
    '{"question":"Physics teacher?","answer":"Hariom Kumar aur Surendra Sir Physics padhate hain."}\n{"bad json\n',
  );
  assert.equal(parsedJsonl.length, 1);

  const parsedCsv = parseCsvDataset('question,answer,category\n"Biology notes, Hindi","Class 12 Biology notes available hain.",Subjects');
  assert.equal(parsedCsv.length, 1);

  const restored = parseBackupRestoreDataset(
    JSON.stringify([{ question: 'Restore Item', answer: 'Restored cleanly from JSON backup.', category: 'Custom' }]),
    'backup.json',
  );
  assert.equal(restored.length, 1);

  // Deduplication & duplicate scanning
  const dupCopy: CloudAiKnowledgeItem = { ...parsedDirect[0], id: 'ak_dup_copy_001', updatedAt: '2025-01-01T00:00:00.000Z' };
  const combinedWithDup = [...parsedDirect, dupCopy];
  const dupIds = findDuplicateKnowledgeIds(combinedWithDup);
  assert.deepEqual(dupIds, ['ak_dup_copy_001']);

  const deduped = deduplicateKnowledgeItems([dupCopy, ...parsedCsv], parsedDirect);
  assert.equal(deduped.duplicates, 1);
  assert.equal(deduped.unique.length, 1);

  // Benchmark 2,500+ entries with inverted index + Hinglish/Hindi synonym queries
  const largeDb: CloudAiKnowledgeItem[] = [];
  for (let i = 0; i < 2500; i += 1) {
    largeDb.push(
      buildKnowledgeItem({
        id: `ak_bench_${i}`,
        questionText: `Practice Topic Number ${i} Chapter ${i % 15}`,
        answerText: `Detailed classroom revision explanation for topic ${i} in Bihar Board preparation.`,
        category: 'Subjects',
        keywordsText: `topic${i}, chapter${i % 15}`,
      }),
    );
  }
  largeDb.push(
    buildKnowledgeItem({
      id: 'ak_target_photosynthesis',
      questionText: 'प्रकाश संश्लेषण (Photosynthesis) क्या है?',
      answerText: 'पौधे सूर्य के प्रकाश और क्लोरोफिल की मदद से अपना भोजन बनाते हैं, इसे प्रकाश संश्लेषण कहते हैं।',
      category: 'Subjects',
      keywordsText: 'photosynthesis, prakash sanshleshan, science, biology',
    }),
    ...parsedDirect,
  );

  const t0 = performance.now();
  const idx = buildKnowledgeSearchIndex(largeDb);
  assert.equal(idx.docs.length, largeDb.length);
  const res1 = searchAiKnowledgeBase('prakash sanshleshan kya hota hai', largeDb);
  const res2 = searchAiKnowledgeBase('shulk fees kitni h', largeDb);
  const res3 = searchAiKnowledgeBase('tymng kab se hai coaching ka', largeDb);
  const elapsedMs = performance.now() - t0;

  assert.equal(res1?.item.id, 'ak_target_photosynthesis');
  assert.ok(res2?.item.answerText.includes('मासिक शुल्क'));
  assert.ok(res3?.item.answerText.includes('5:30 AM'));
  assert.ok(elapsedMs < 500, `Expected 2,500+ search benchmark under 500ms, took ${elapsedMs.toFixed(1)}ms`);
});

test('offline sync preserves queue while offline, applies exponential backoff on failure, and reconciles remote updates cleanly', async () => {
  const prevLs = (globalThis as Record<string, unknown>).localStorage;
  (globalThis as Record<string, unknown>).localStorage = createMemoryLocalStorage();

  try {
    setActiveNotesStudentScope('stu_audit_test');
    const note = createEmptySelfNote('Audit Note', '2026-12-10T10:00:00.000Z', 'sn_audit_1');
    note.content = 'Important Physics Formula F = ma';

    const saved = await saveSelfNoteLocallyAndQueue(note);
    assert.equal(saved.note.syncStatus, 'pending');
    assert.equal(saved.queue.length, 1);

    // 1. Offline flush MUST NOT mark notes synced or clear queue
    const offlineResult = await flushSelfNoteSyncQueue(1_780_000_000_000, {
      isOnline: () => false,
    });
    assert.equal(offlineResult.syncedCount, 0);
    assert.equal(offlineResult.remainingQueue.length, 1);
    assert.equal(offlineResult.notes[0].syncStatus, 'pending');

    // 2. Transient server failure records backoff & retains local data safely
    assert.equal(computeSyncRetryDelayMs(0), 1500);
    assert.equal(computeSyncRetryDelayMs(1), 3000);
    const failedResult = await flushSelfNoteSyncQueue(1_780_000_001_000, {
      isOnline: () => true,
      syncNote: async () => ({ ok: false, error: 'Temporary network error' }),
    });
    assert.equal(failedResult.failedCount, 1);
    assert.equal(failedResult.remainingQueue.length, 1);
    assert.equal(failedResult.remainingQueue[0].attempts, 1);
    assert.ok((failedResult.remainingQueue[0].nextRetryAt || 0) > 1_780_000_001_000);
    assert.equal(failedResult.notes[0].syncStatus, 'failed');
    assert.equal(failedResult.notes[0].content, 'Important Physics Formula F = ma');

    // 3. Before nextRetryAt elapses, backoff skips spamming Firestore
    const earlySkip = await flushSelfNoteSyncQueue(1_780_000_001_500, {
      isOnline: () => true,
      syncNote: async () => {
        throw new Error('Should not be invoked before backoff delay');
      },
    });
    assert.equal(earlySkip.remainingQueue.length, 1);

    // 4. After backoff elapses and server succeeds, note transitions to synced & queue clears
    const successRes = await flushSelfNoteSyncQueue(1_780_000_010_000, {
      isOnline: () => true,
      syncNote: async () => ({ ok: true }),
    });
    assert.equal(successRes.syncedCount, 1);
    assert.equal(successRes.failedCount, 0);
    assert.equal(successRes.remainingQueue.length, 0);
    assert.equal(successRes.notes[0].syncStatus, 'synced');

    // 5. Pull reconciles multi-device cloud notes while respecting pending queue
    const secondLocal = createEmptySelfNote('Offline Draft', '2026-12-10T11:00:00.000Z', 'sn_local_pending');
    await saveSelfNoteLocallyAndQueue(secondLocal);

    const remoteNote: SelfNoteDocument = {
      ...createEmptySelfNote('Other Device Note', '2026-12-10T12:00:00.000Z', 'sn_remote_2'),
      syncStatus: 'synced',
      content: 'Synced from another phone',
    };
    const reconciled = await pullStudentNotesFromServer(undefined, {
      isOnline: () => true,
      pullNotes: async () => ({ ok: true, notes: [remoteNote] }),
    });
    assert.ok(reconciled.some((n) => n.id === 'sn_local_pending' && n.syncStatus === 'pending'));
    assert.ok(reconciled.some((n) => n.id === 'sn_remote_2' && n.content === 'Synced from another phone'));

    // Pure queue/reconciliation conflict invariant
    const q = enqueueSyncOperation([], 'sn_local_pending', 'upsert');
    const rec = reconcileRemoteWithLocalNotes(
      [secondLocal],
      [{ ...secondLocal, content: 'Old remote copy', updatedAt: '2099-01-01T00:00:00.000Z', syncStatus: 'synced' }],
      q,
    );
    assert.equal(rec[0].content, secondLocal.content);
  } finally {
    if (prevLs === undefined) delete (globalThis as Record<string, unknown>).localStorage;
    else (globalThis as Record<string, unknown>).localStorage = prevLs;
  }
});

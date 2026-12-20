import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSafeLearningCandidate,
  containsPrivateOrSensitiveInfo,
  detectLearningLanguage,
  isUnsafeOrSpamText,
  mergeLearningQueueLists,
  type AiLearningQueueItem,
} from './aiLearningQueue';
import {
  appendUniqueMessage,
  createClientMessageId,
  isLikelyNetworkError,
  markUserMessageFailed,
  normalizeSubmitText,
  shouldBlockDuplicateSubmit,
  upsertReplyForUserMessage,
  type ChatMessageLike,
} from './chatSendGuard';

test('aiLearningQueue: strictly requires opt-in consent', () => {
  const denied = buildSafeLearningCandidate({
    questionText: 'कोचिंग का समय क्या है?',
    answerText: 'सुबह 6 बजे से शाम 6 बजे तक।',
    learningType: 'general_fact',
    consentGranted: false,
  });
  assert.equal(denied.accepted, false);
  if (!denied.accepted) {
    assert.equal(denied.reason, 'no_consent');
  }
});

test('aiLearningQueue: blocks PII, credentials, URLs, and HTML injection', () => {
  const sensitiveSamples = [
    'मेरा मोबाइल नंबर 9876543210 है कृपया कॉल करें',
    'Email me at student.test@example.com for notes',
    'Aadhaar number 1234 5678 9012 verify karo',
    'My password is supersecretvalue',
    'यहाँ ओटीपी 4821 आया है',
    'मेरा नाम रोहन है और मेरा घर रामौली में है',
    'Check https://evil.example/phish for free marks',
    '<script>alert(1)</script> कोचिंग फीस',
  ];

  for (const sample of sensitiveSamples) {
    assert.equal(containsPrivateOrSensitiveInfo(sample), true, `Expected PII block for: ${sample}`);
    const res = buildSafeLearningCandidate({
      questionText: sample,
      learningType: 'unanswered_question',
      consentGranted: true,
    });
    assert.equal(res.accepted, false);
    if (!res.accepted) {
      assert.equal(res.reason, 'pii_detected');
    }
  }
});

test('aiLearningQueue: blocks spam and abusive text', () => {
  assert.equal(isUnsafeOrSpamText('aaaaaaaaaaaaa'), true);
  assert.equal(isUnsafeOrSpamText('12345'), true);
  const bad = buildSafeLearningCandidate({
    questionText: 'aaaaaaaaaaaaaaa',
    learningType: 'language_pattern',
    consentGranted: true,
  });
  assert.equal(bad.accepted, false);
  if (!bad.accepted) {
    assert.equal(bad.reason, 'unsafe_or_spam');
  }
});

test('aiLearningQueue: accepts clean general Hindi/Hinglish/English candidates as pending', () => {
  const hi = buildSafeLearningCandidate({
    questionText: 'रविवार को टेस्ट कितने बजे होता है?',
    answerText: 'हर रविवार सुबह 8 बजे साप्ताहिक टेस्ट होता है।',
    learningType: 'general_fact',
    consentGranted: true,
  });
  assert.equal(hi.accepted, true);
  if (hi.accepted) {
    assert.equal(hi.item.status, 'pending');
    assert.equal(hi.item.hitCount, 1);
    assert.equal(hi.item.language, 'hi');
    assert.equal(hi.item.sourceSummary, 'anonymous_chat');
    assert.equal(hi.item.category, 'Exams & Results');
    assert.ok(hi.item.confidenceScore >= 70);
  }

  assert.equal(detectLearningLanguage('class 10 ki fees kitni hai?'), 'hinglish');
  assert.equal(detectLearningLanguage('What is Newton second law?'), 'en');
  assert.equal(detectLearningLanguage('बिहार की राजधानी क्या है?'), 'hi');
});

test('aiLearningQueue: mergeLearningQueueLists prefers newer cloud copy by hash', () => {
  const localItem: AiLearningQueueItem = {
    id: 'lq_1',
    candidateQuestion: 'बिहार की राजधानी क्या है?',
    candidateAnswer: '',
    category: 'General Knowledge',
    learningType: 'unanswered_question',
    language: 'hi',
    sourceSummary: 'anonymous_unanswered',
    normalizedHash: 'kh_abc12345',
    hitCount: 1,
    confidenceScore: 50,
    status: 'pending',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  const cloudItem: AiLearningQueueItem = {
    ...localItem,
    id: 'lq_cloud',
    candidateAnswer: 'पटना',
    status: 'approved',
    updatedAt: '2026-12-02T10:00:00.000Z',
  };
  const merged = mergeLearningQueueLists([cloudItem], [localItem]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].status, 'approved');
  assert.equal(merged[0].candidateAnswer, 'पटना');
});

test('chatSendGuard: blocks rapid duplicate sends and allows after window', () => {
  const guard = { textNorm: normalizeSubmitText('  भारत   की राजधानी '), atMs: 1000 };
  assert.equal(shouldBlockDuplicateSubmit(guard, 'भारत की राजधानी', 1500), true);
  assert.equal(shouldBlockDuplicateSubmit(guard, 'भारत की राजधानी', 2499), true);
  assert.equal(shouldBlockDuplicateSubmit(guard, 'भारत की राजधानी', 2600), false);
  assert.equal(shouldBlockDuplicateSubmit(guard, 'कुछ नया सवाल', 1100), false);
  assert.equal(shouldBlockDuplicateSubmit(guard, '   ', 1100), true);
});

test('chatSendGuard: appendUniqueMessage prevents duplicate bubbles', () => {
  const id = createClientMessageId('u');
  const msg: ChatMessageLike = { id, role: 'user', text: 'नमस्ते' };
  const once = appendUniqueMessage([], msg);
  const twice = appendUniqueMessage(once, msg);
  assert.equal(twice.length, 1);
  assert.equal(twice[0].id, id);
});

test('chatSendGuard: retry replaces failed reply without duplicating user bubble', () => {
  const userMsg: ChatMessageLike = { id: 'u-1', role: 'user', text: 'फीस कितनी है?', status: 'sent' };
  const errReply: ChatMessageLike = {
    id: 'a-err',
    role: 'assistant',
    replyToId: 'u-1',
    text: 'नेटवर्क त्रुटि',
  };
  let list = appendUniqueMessage([], userMsg);
  list = upsertReplyForUserMessage(list, 'u-1', errReply);
  list = markUserMessageFailed(list, 'u-1');
  assert.equal(list.length, 2);
  assert.equal(list[0].status, 'failed');

  const okReply: ChatMessageLike = {
    id: 'a-ok',
    role: 'assistant',
    replyToId: 'u-1',
    text: 'फीस कक्षा अनुसार है।',
  };
  list = upsertReplyForUserMessage(list, 'u-1', okReply);
  assert.equal(list.length, 2);
  assert.equal(list[0].status, 'sent');
  assert.equal(list[1].id, 'a-ok');
  assert.equal(list[1].text, 'फीस कक्षा अनुसार है।');
});

test('chatSendGuard: detects likely network errors accurately', () => {
  assert.equal(isLikelyNetworkError(new Error('TypeError: Failed to fetch')), true);
  assert.equal(isLikelyNetworkError(new Error('Request timeout reached')), true);
  assert.equal(isLikelyNetworkError(new Error('Syntax error in query')), false);
});

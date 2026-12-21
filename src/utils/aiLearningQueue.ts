import { computeKnowledgeHash, normalizeForKnowledge } from './aiKnowledgeStore';

export type LearningCandidateType = 'general_fact' | 'language_pattern' | 'unanswered_question';
export type LearningLanguage = 'hi' | 'en' | 'hinglish';
export type LearningQueueStatus = 'pending' | 'approved' | 'rejected';
export type LearningSourceSummary = 'anonymous_chat' | 'anonymous_pattern' | 'anonymous_unanswered';

export interface AiLearningQueueItem {
  id: string;
  candidateQuestion: string;
  candidateAnswer: string;
  category: string;
  learningType: LearningCandidateType;
  language: LearningLanguage;
  sourceSummary: LearningSourceSummary;
  normalizedHash: string;
  hitCount: number;
  confidenceScore: number;
  status: LearningQueueStatus;
  createdAt: string;
  updatedAt: string;
}

const CONSENT_STORAGE_KEY = 'acc_ai_learning_consent_v1';
const LOCAL_QUEUE_KEY = 'acc_ai_learning_queue_v1';
const MAX_LOCAL_QUEUE = 120;

/**
 * Default is strictly opt-in (false) to respect user consent and privacy.
 */
export function loadAiLearningConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(CONSENT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAiLearningConsent(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/**
 * Detect language style across Devanagari Hindi, English, and Hinglish.
 */
export function detectLearningLanguage(text: string): LearningLanguage {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasLatin = /[a-zA-Z]{2,}/.test(text);
  if (hasDevanagari && hasLatin) return 'hinglish';
  if (hasDevanagari) return 'hi';
  const hinglishCue =
    /\b(kya|kaun|kon|kab|kaha|kahan|kaise|kitna|kitne|kyu|kyon|hai|hain|tha|the|thi|mujhe|mera|meri|mere|batao|bataiye|samjhao|aaj|kal|padhai|coaching|fees|sir|ji|nahi|haan|karo|hota|hoti|milega|chahiye)\b/i;
  if (hinglishCue.test(text)) return 'hinglish';
  return 'en';
}

const PII_PATTERNS: RegExp[] = [
  // Emails
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/i,
  // Phone numbers (Indian 10-digit, +91, spaced/dashed digits)
  /(?:\+?91[\s-]?)?[6-9]\d{9}\b/,
  /\b\d{3}[\s-]\d{3}[\s-]\d{4}\b/,
  // Aadhaar-like 12 digits or long numeric IDs / bank / card numbers
  /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/,
  /\b\d{9,18}\b/,
  // PAN card pattern
  /\b[A-Z]{5}\d{4}[A-Z]\b/i,
  // UPI handles
  /\b[a-zA-Z0-9._-]{2,}@(?:upi|ybl|oksbi|okhdfcbank|okaxis|okicici|paytm|ibl|axl)\b/i,
  // Passwords, OTP, PIN, secrets, credentials
  /\b(password|passcode|otp|pin|cvv|secret|api[_\s-]?key|token|login|account\s*no|bank\s*account|aadhaar|aadhar|pan\s*card)\b/i,
  /(पासवर्ड|ओटीपी|पिन\s*कोड|आधार|पैन\s*कार्ड|बैंक\s*खाता|एटीएम|सीवीवी|मोबाइल\s*नंबर|फ़ोन\s*नंबर|फोन\s*नंबर|ईमेल|एडमिन\s*कोड|एडमिन\s*पासवर्ड)/u,
  // Personal self-disclosure / private info about individuals
  /\b(my\s+name\s+is|i\s+am\s+\w+\s+years?\s+old|i\s+live\s+(?:in|at)|my\s+home|my\s+address|my\s+phone|my\s+number|my\s+email|my\s+father|my\s+mother|my\s+sister|my\s+brother|my\s+friend|my\s+crush|my\s+girlfriend|my\s+boyfriend|call\s+me|whatsapp\s+me|dm\s+me|my\s+password|i\s+failed|my\s+marks|my\s+roll\s*no|student\s*id)\b/i,
  /(मेरा\s+नाम|मेरी\s+उम्र|मेरा\s+घर|मेरा\s+पता|मेरा\s+नंबर|मेरा\s+मोबाइल|मेरा\s+ईमेल|मेरे\s+पापा|मेरी\s+माँ|मेरी\s+मम्मी|मेरे\s+भाई|मेरी\s+बहन|मेरा\s+दोस्त|मेरा\s+रोल\s*नंबर|मेरा\s+रिजल्ट|मुझे\s+कॉल\s+करो|मेरी\s+निजी\s+बात)/u,
  // URLs / HTML / script injection
  /https?:\/\/\S+/i,
  /www\.\S+/i,
  /<\s*\/?\s*(script|iframe|img|svg|object|embed|style|a)\b/i,
  /javascript:/i,
];

const UNSAFE_OR_SPAM_PATTERNS: RegExp[] = [
  /\b(fuck|shit|bitch|asshole|bastard|sex|porn|nude|kill|suicide|bomb|hack|ddos)\b/i,
  /(गाली|बकवास|चूतिया|मादरचोद|बहनचोद|हरामी|साला\s+कमीना|मर\s+जाओ|आत्महत्या)/u,
  /(.)\1{7,}/,
];

export function containsPrivateOrSensitiveInfo(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return false;
  for (const pat of PII_PATTERNS) {
    if (pat.test(cleaned)) return true;
  }
  return false;
}

export function isUnsafeOrSpamText(text: string, minLetters = 4): boolean {
  const cleaned = text.trim();
  if (!cleaned) return true;
  for (const pat of UNSAFE_OR_SPAM_PATTERNS) {
    if (pat.test(cleaned)) return true;
  }
  // Too few alphabetic/Devanagari characters (just symbols/numbers)
  const letterMatches = cleaned.match(/[a-zA-Z\u0900-\u097F]/g) || [];
  if (letterMatches.length < minLetters) return true;
  return false;
}

function guessCategoryFromText(text: string): string {
  const lower = text.toLowerCase();
  if (/(fee|fees|शुल्क|फीस|batch|बैच|timing|टाइमिंग|समय|admission|एडमिशन|प्रवेश)/.test(lower)) {
    return 'Fees & Batch';
  }
  if (/(exam|test|परीक्षा|टेस्ट|result|रिजल्ट|board|बोर्ड|marks|नंबर)/.test(lower)) {
    return 'Exams & Results';
  }
  if (/(math|ganit|गणित|science|विज्ञान|english|अंग्रेजी|hindi|हिंदी|physics|chemistry|biology|history|geography|grammar|संज्ञा|क्रिया|ओम|न्यूटन)/.test(lower)) {
    return 'Subjects';
  }
  if (/(coaching|कोचिंग|surendra|सुरेंद्र|ramauli|रामौली|advice|एडवाइस)/.test(lower)) {
    return 'Coaching';
  }
  if (/(india|भारत|bihar|बिहार|patna|पटना|capital|राजधानी|pm|प्रधानमंत्री|president|राष्ट्रपति)/.test(lower)) {
    return 'General Knowledge';
  }
  if (/(settings|सेटिंग्स|rating|रेटिंग|notes|नोट्स|pdf|पीडीएफ|profile|प्रोफाइल|app|ऐप|install|इनस्टॉल)/.test(lower)) {
    return 'Website';
  }
  return 'General';
}

export interface SanitizeCandidateInput {
  questionText: string;
  answerText?: string;
  learningType: LearningCandidateType;
  consentGranted: boolean;
}

export type SanitizeCandidateResult =
  | { accepted: true; item: AiLearningQueueItem }
  | { accepted: false; reason: 'no_consent' | 'too_short' | 'pii_detected' | 'unsafe_or_spam' };

/**
 * Gatekeeper that strictly verifies consent, strips private/PII content, blocks spam/unverified claims,
 * and emits an anonymized Learning Queue candidate ready for Admin review.
 */
export function buildSafeLearningCandidate(
  input: SanitizeCandidateInput,
): SanitizeCandidateResult {
  if (!input.consentGranted) {
    return { accepted: false, reason: 'no_consent' };
  }

  const q = input.questionText.replace(/\s+/g, ' ').trim().slice(0, 400);
  const a = (input.answerText || '').replace(/\s+/g, ' ').trim().slice(0, 2000);
  const combined = `${q} ${a}`.trim();

  if (q.length < 4 || (a.length < 2 && q.length < 6)) {
    return { accepted: false, reason: 'too_short' };
  }
  if (containsPrivateOrSensitiveInfo(combined)) {
    return { accepted: false, reason: 'pii_detected' };
  }
  if (isUnsafeOrSpamText(q, 3) || (a && isUnsafeOrSpamText(a, 2))) {
    return { accepted: false, reason: 'unsafe_or_spam' };
  }

  const language = detectLearningLanguage(combined);
  const category = guessCategoryFromText(combined);
  const sourceSummary: LearningSourceSummary =
    input.learningType === 'unanswered_question'
      ? 'anonymous_unanswered'
      : input.learningType === 'language_pattern'
        ? 'anonymous_pattern'
        : 'anonymous_chat';

  const normalizedHash = computeKnowledgeHash(q, a || input.learningType);
  const now = new Date().toISOString();
  const safeId = `lq_${normalizedHash.replace(/^kh_/, '')}_${Date.now().toString(36).slice(-4)}`;

  // Conservative confidence heuristic: general facts taught explicitly rate higher, unanswered questions lower
  let confidenceScore = 50;
  if (input.learningType === 'general_fact' && a.length >= 10) {
    confidenceScore = 72;
  } else if (input.learningType === 'language_pattern') {
    confidenceScore = 60;
  } else if (input.learningType === 'unanswered_question') {
    confidenceScore = 45;
  }
  if (q.length >= 18) confidenceScore = Math.min(90, confidenceScore + 8);

  return {
    accepted: true,
    item: {
      id: safeId,
      candidateQuestion: q,
      candidateAnswer: a,
      category,
      learningType: input.learningType,
      language,
      sourceSummary,
      normalizedHash,
      hitCount: 1,
      confidenceScore,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
  };
}

export function loadLocalLearningQueue(): AiLearningQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is AiLearningQueueItem =>
        Boolean(x && typeof x.id === 'string' && typeof x.candidateQuestion === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveLocalLearningQueue(items: AiLearningQueueItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_QUEUE_KEY, JSON.stringify(items.slice(0, MAX_LOCAL_QUEUE)));
  } catch {
    // ignore storage errors
  }
}

/**
 * Deduplicate and upsert a candidate into the local Learning Queue.
 * Increments hitCount when the exact normalized candidate appears again.
 */
export function upsertLocalLearningQueueItem(item: AiLearningQueueItem): {
  items: AiLearningQueueItem[];
  isNew: boolean;
  entry: AiLearningQueueItem;
} {
  const existing = loadLocalLearningQueue();
  const targetNorm = normalizeForKnowledge(item.candidateQuestion);
  const idx = existing.findIndex(
    (x) =>
      x.normalizedHash === item.normalizedHash ||
      normalizeForKnowledge(x.candidateQuestion) === targetNorm,
  );

  if (idx >= 0) {
    const prev = existing[idx];
    const updated: AiLearningQueueItem = {
      ...prev,
      hitCount: Math.min(100000, (prev.hitCount || 1) + 1),
      confidenceScore: Math.min(98, Math.max(prev.confidenceScore || 50, item.confidenceScore) + 2),
      updatedAt: new Date().toISOString(),
    };
    const next = [updated, ...existing.filter((_, i) => i !== idx)];
    saveLocalLearningQueue(next);
    return { items: next, isNew: false, entry: updated };
  }

  const next = [item, ...existing].slice(0, MAX_LOCAL_QUEUE);
  saveLocalLearningQueue(next);
  return { items: next, isNew: true, entry: item };
}

export function updateLocalLearningQueueStatus(
  id: string,
  status: LearningQueueStatus,
  patch?: { candidateQuestion?: string; candidateAnswer?: string; category?: string },
): AiLearningQueueItem[] {
  const existing = loadLocalLearningQueue();
  const now = new Date().toISOString();
  const next = existing.map((item) =>
    item.id === id
      ? {
          ...item,
          ...patch,
          status,
          updatedAt: now,
        }
      : item,
  );
  saveLocalLearningQueue(next);
  return next;
}

export function removeLocalLearningQueueItem(id: string): AiLearningQueueItem[] {
  const next = loadLocalLearningQueue().filter((x) => x.id !== id);
  saveLocalLearningQueue(next);
  return next;
}

export function mergeLearningQueueLists(
  cloudItems: AiLearningQueueItem[],
  localItems: AiLearningQueueItem[],
): AiLearningQueueItem[] {
  const map = new Map<string, AiLearningQueueItem>();
  for (const item of localItems) map.set(item.normalizedHash || item.id, item);
  for (const item of cloudItems) map.set(item.normalizedHash || item.id, item);
  return Array.from(map.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

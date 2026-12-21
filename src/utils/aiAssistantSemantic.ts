import type { SiteData } from '../types/coaching';
import type { AssistantLang } from './assistantVoice';
import {
  buildLearnedFactRecord,
  buildQaLearnedFactRecord,
  isTeachableFactStatement,
  matchLearnedFact,
  parseSaveCommand,
} from './assistantMemory';
import { matchReasoningAndConcepts, matchWebsiteFeature } from './chatbotExtras';
import {
  matchPracticalCalculators,
  matchWorldAndWebKnowledge,
} from './worldAndWebKnowledge';
import { matchEncyclopediaKnowledge } from './encyclopediaKnowledge';
import {
  extractSearchTokensForCloud,
  searchAiKnowledgeBaseMulti,
  type CloudAiKnowledgeItem,
  type KnowledgeMatchResult,
} from './aiKnowledgeStore';
import {
  CLARIFICATION_RESPONSE_EN,
  CLARIFICATION_RESPONSE_HI,
  KNOWLEDGE_BASE_ITEMS,
  UNKNOWN_QUERY_RESPONSE_EN,
  UNKNOWN_QUERY_RESPONSE_HI,
  detectLanguageRequest,
  isAffirmativeFollowUp,
  matchBasicMath,
  matchGeneralKnowledge,
  matchGreetingOrConversation,
  normalizeQueryText,
  searchKnowledgeBaseFast,
  stripLanguageDirective,
  type AssistantContext,
  type KnowledgeItem,
  type ProcessedQueryResult,
} from './chatbotKnowledgeBase';

export type ModelLoadStatus = 'idle' | 'loading' | 'ready' | 'error' | 'offline';

let extractorInstance: ((input: string, opts: { pooling: 'mean'; normalize: true }) => Promise<{ data: Float32Array }>) | null = null;
let modelLoadingPromise: Promise<boolean> | null = null;
let itemEmbeddingsCache: Map<string, number[]> = new Map();
let modelStatus: ModelLoadStatus = 'idle';

export function getSemanticModelStatus(): ModelLoadStatus {
  return modelStatus;
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function loadSemanticModel(): Promise<boolean> {
  if (extractorInstance) return true;
  if (modelLoadingPromise) return modelLoadingPromise;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    modelStatus = 'offline';
    return false;
  }

  modelStatus = 'loading';
  modelLoadingPromise = (async () => {
    try {
      const { pipeline, env } = await import('@xenova/transformers');
      env.allowLocalModels = false;
      env.useBrowserCache = true;

      const extractor = (await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        quantized: true,
      })) as unknown as (
        input: string,
        opts: { pooling: 'mean'; normalize: true },
      ) => Promise<{ data: Float32Array }>;

      const embeddings = new Map<string, number[]>();
      for (const item of KNOWLEDGE_BASE_ITEMS) {
        const text = `${item.titleEn} ${item.keywords.slice(0, 10).join(' ')} ${item.semanticSummary}`;
        const out = await extractor(text, { pooling: 'mean', normalize: true });
        embeddings.set(item.id, Array.from(out.data));
      }
      extractorInstance = extractor;
      itemEmbeddingsCache = embeddings;
      modelStatus = 'ready';
      return true;
    } catch {
      modelStatus = 'error';
      return false;
    } finally {
      modelLoadingPromise = null;
    }
  })();

  return modelLoadingPromise;
}

function buildResultFromItem(
  item: KnowledgeItem,
  lang: AssistantLang,
  queryNorm: string,
  kind: 'exact_kb' | 'semantic_kb',
  siteData?: SiteData,
): ProcessedQueryResult {
  const built = item.buildAnswer(lang, queryNorm, siteData);
  return {
    text: built.text,
    responseLanguage: lang,
    topicId: item.id,
    kind,
    suggestedActions: built.suggestedActions || [],
    followUp: built.followUp,
  };
}

/**
 * Remove repetitive robotic openings ("जी,", "जी बिल्कुल!", "जी, इसका जवाब यह होगा")
 * so every reply reads naturally like a helpful teacher/assistant.
 */
export function stripRoboticPrefix(text: string, lang: AssistantLang): string {
  if (lang !== 'hi') return text.trim();
  let out = text.trim();
  out = out.replace(/^जी,?\s*(?:इसका जवाब यह होगा|इसका उत्तर यह है|उत्तर यह है)[:—–\-\s]*/u, '');
  out = out.replace(/^जी,\s+/u, '');
  out = out.replace(/^जी बिल्कुल[!,।]\s+/u, '');
  return out.trim() || text.trim();
}

export interface ProcessQueryOptions {
  siteData?: SiteData;
  context?: AssistantContext;
  preferredLanguage?: AssistantLang;
  enableSemanticModel?: boolean;
  knowledgeBase?: CloudAiKnowledgeItem[];
  cloudTokenSearchFn?: (tokens: string[]) => Promise<CloudAiKnowledgeItem[]>;
  isAdmin?: boolean;
}

export interface UpgradedQueryResult extends ProcessedQueryResult {
  matchedSource?: string;
  matchedScore?: number;
  matchedRecordsCount?: number;
}

const CONTEXT_FOLLOWUP_RE =
  /(?:उनका|उनकी|उनके|उन्हें|उनको|उसका|उसकी|उसके|उसे|उसको|इसका|इसकी|इसके|इसे|इसको|वहाँ|वहां|उसी|उसमें|इसमें|और\s+बता|आगे\s+बता|unka|unki|unke|unhe|uska|uski|uske|use|iska|iski|iske|ise|wahan|wahin|their|there|his|her|its|more\s+about\s+it|tell\s+me\s+more)\b/i;

const TOPIC_ANCHOR_HINT: Record<string, string> = {
  teacher_surendra_sir: 'सुरेंद्र सर',
  developer_hariom_kumar: 'हरिओम कुमार',
  classes_and_curriculum: 'कक्षा 6 से 12 विषय',
  fees_and_admission: 'फीस बैच एडमिशन',
  contact_and_location: 'रामौली दरभंगा पता संपर्क',
  notes_and_pdfs: 'नोट्स पीडीएफ',
  app_and_offline_pwa: 'वेब ऐप ऑफलाइन',
};

const CONTEXT_EXTRACT_STOPWORDS = new Set([
  'है', 'हैं', 'था', 'थे', 'थी', 'हूँ', 'हो', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'और', 'या', 'भी',
  'तो', 'ही', 'ने', 'कि', 'यह', 'वह', 'ये', 'वे', 'इस', 'उस', 'क्या', 'कौन', 'कब', 'कहाँ', 'कैसे', 'कितना',
  'बताओ', 'बताइए', 'समझाओ', 'समझाइए', 'होता', 'होती', 'कहते', 'मतलब', 'बारे', 'जी',
  'kya', 'kaun', 'kab', 'kaha', 'kaise', 'hai', 'hain', 'ka', 'ke', 'ki', 'ko', 'se', 'me', 'mein',
  'what', 'who', 'where', 'when', 'how', 'why', 'is', 'are', 'the', 'of', 'in', 'on', 'and', 'tell', 'about',
]);

function enrichQueryWithConversationContext(
  query: string,
  recentTurns?: Array<{ role: 'user' | 'assistant'; text: string }>,
  lastTopicId?: string,
): string {
  const words = query.trim().split(/\s+/).filter(Boolean);
  const needsContext = CONTEXT_FOLLOWUP_RE.test(query) || words.length <= 3;
  if (!needsContext) return query;

  const extraTerms: string[] = [];
  if (lastTopicId && TOPIC_ANCHOR_HINT[lastTopicId]) {
    extraTerms.push(TOPIC_ANCHOR_HINT[lastTopicId]);
  }

  if (recentTurns && recentTurns.length > 0) {
    const prevUserTurns = recentTurns.filter((t) => t.role === 'user').slice(-2).reverse();
    for (const turn of prevUserTurns) {
      const tokens = turn.text
        .toLowerCase()
        .replace(/[?!.,।;:'"()[\]{}]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !CONTEXT_EXTRACT_STOPWORDS.has(w));
      for (const t of tokens.slice(0, 4)) {
        if (!query.toLowerCase().includes(t) && !extraTerms.includes(t)) {
          extraTerms.push(t);
        }
      }
      if (extraTerms.length >= 5) break;
    }
  }

  if (extraTerms.length === 0) return query;
  return `${query} ${extraTerms.slice(0, 5).join(' ')}`.trim();
}

const SHORT_VALUE_TRANSLATIONS: Record<string, { hi: string; en: string; emoji?: string }> = {
  red: { hi: 'लाल', en: 'red', emoji: '🎨' },
  लाल: { hi: 'लाल', en: 'red', emoji: '🎨' },
  blue: { hi: 'नीला', en: 'blue', emoji: '💙' },
  नीला: { hi: 'नीला', en: 'blue', emoji: '💙' },
  green: { hi: 'हरा', en: 'green', emoji: '💚' },
  हरा: { hi: 'हरा', en: 'green', emoji: '💚' },
  yellow: { hi: 'पीला', en: 'yellow', emoji: '💛' },
  पीला: { hi: 'पीला', en: 'yellow', emoji: '💛' },
  black: { hi: 'काला', en: 'black', emoji: '🖤' },
  काला: { hi: 'काला', en: 'black', emoji: '🖤' },
  white: { hi: 'सफेद', en: 'white', emoji: '🤍' },
  सफेद: { hi: 'सफेद', en: 'white', emoji: '🤍' },
  pink: { hi: 'गुलाबी', en: 'pink', emoji: '🌸' },
  गुलाबी: { hi: 'गुलाबी', en: 'pink', emoji: '🌸' },
  orange: { hi: 'नारंगी', en: 'orange', emoji: '🧡' },
  purple: { hi: 'बैंगनी', en: 'purple', emoji: '💜' },
  rose: { hi: 'गुलाब', en: 'rose', emoji: '🌹' },
  गुलाब: { hi: 'गुलाब', en: 'rose', emoji: '🌹' },
  lotus: { hi: 'कमल', en: 'lotus', emoji: '🪷' },
  कमल: { hi: 'कमल', en: 'lotus', emoji: '🪷' },
  sunflower: { hi: 'सूरजमुखी', en: 'sunflower', emoji: '🌻' },
  jasmine: { hi: 'चमेली', en: 'jasmine', emoji: '🌼' },
  mango: { hi: 'आम', en: 'mango', emoji: '🥭' },
  आम: { hi: 'आम', en: 'mango', emoji: '🥭' },
  apple: { hi: 'सेब', en: 'apple', emoji: '🍎' },
  banana: { hi: 'केला', en: 'banana', emoji: '🍌' },
  lion: { hi: 'शेर', en: 'lion', emoji: '🦁' },
  tiger: { hi: 'बाघ', en: 'tiger', emoji: '🐯' },
  peacock: { hi: 'मोर', en: 'peacock', emoji: '🦚' },
  cricket: { hi: 'क्रिकेट', en: 'cricket', emoji: '🏏' },
  football: { hi: 'फुटबॉल', en: 'football', emoji: '⚽' },
  math: { hi: 'गणित', en: 'Mathematics', emoji: '📐' },
  maths: { hi: 'गणित', en: 'Mathematics', emoji: '📐' },
  science: { hi: 'विज्ञान', en: 'Science', emoji: '🔬' },
  hindi: { hi: 'हिंदी', en: 'Hindi', emoji: '📖' },
  english: { hi: 'अंग्रेज़ी', en: 'English', emoji: '📚' },
};

const FAVOURITE_SLOT_RULES: Array<[RegExp, string, string, boolean]> = [
  [/\bcolou?rs?\b|रंग|कलर/i, 'रंग', 'colour', false],
  [/\bflowers?\b|फूल|पुष्प/i, 'फूल', 'flower', false],
  [/\bfruits?\b|फल/i, 'फल', 'fruit', false],
  [/\banimals?\b|जानवर|पशु/i, 'जानवर', 'animal', false],
  [/\bbirds?\b|पक्षी|चिड़िया/i, 'पक्षी', 'bird', false],
  [/\b(?:sports?|games?)\b|खेल/i, 'खेल', 'sport', false],
  [/\bsubjects?\b|विषय/i, 'विषय', 'subject', false],
  [/\bhobb(?:y|ies)\b|शौक/i, 'शौक', 'hobby', false],
  [/\bcit(?:y|ies)\b|शहर|नगर/i, 'शहर', 'city', false],
  [/\b(?:food|dish)\b|खाना|भोजन/i, 'भोजन', 'food', false],
  [/\bbooks?\b|किताब|पुस्तक/i, 'किताब', 'book', true],
];

/**
 * Turns shorthand Q&A training entries (e.g., "What is your favrate colour =red")
 * into complete, natural conversational answers instead of echoing raw question text or fragments.
 */
export function synthesizeTrainedQaReply(
  questionText: string,
  answerText: string,
  lang: AssistantLang,
  matchedBy?: KnowledgeMatchResult['matchedBy'],
): string {
  const ans = answerText.trim();
  if (!ans) return '';
  const cleanAns = ans.replace(/[।.?!\s]+$/, '').trim();
  const q = (questionText || '').trim();
  if (!cleanAns) return ans;

  const hasSentenceVerb =
    /(?:है|हैं|हूँ|था|थे|थी|होगा|होगी|होंगे|होता|होती|होते|करता|करती|करते|कहते|कहलाता|बनता|खुलती|खुलता|मिलता|मिलती|\bis\b|\bare\b|\bwas\b|\bwere\b|\bwill\b|\bcan\b|\bmeans\b|\bcalled\b|\blocated\b|\bbuilt\b|\bmade\b)/i.test(
      ans,
    );
  const wordCount = cleanAns.split(/\s+/).filter(Boolean).length;

  if (
    matchedBy !== 'reverse_entity' &&
    (hasSentenceVerb || wordCount > 6 || cleanAns.length >= 50)
  ) {
    return ans;
  }

  const mappedVal = SHORT_VALUE_TRANSLATIONS[cleanAns.toLowerCase()];
  const valHi = mappedVal ? mappedVal.hi : cleanAns;
  const valEn = mappedVal ? mappedVal.en : cleanAns;
  const emojiSuffix = mappedVal?.emoji ? ` ${mappedVal.emoji}` : '';

  // 1. "What is your favrate <slot> = value" natural reply
  if (/(?:fav(?:ou?rite|rate|rite|ret|orite)|पसंदीदा|प्रिय)/i.test(q)) {
    for (const [slotRe, slotHi, slotEn, isFem] of FAVOURITE_SLOT_RULES) {
      if (slotRe.test(q)) {
        return lang === 'en'
          ? `My favourite ${slotEn} is ${valEn}${emojiSuffix}.`
          : `${isFem ? 'मेरी' : 'मेरा'} पसंदीदा ${slotHi} ${valHi} है${emojiSuffix}।`;
      }
    }
  }

  // 2. Concise entity or Q&A subject synthesis (never raw "(question)" echo!)
  let subject = q
    .replace(/[?？।.!]+$/g, '')
    .replace(/^(?:tell\s+me\s+)?(?:what\s+(?:is|are)\s+(?:the\s+|an?\s+)?|who\s+(?:is|was)\s+(?:the\s+)?|where\s+is\s+(?:the\s+)?)/i, '')
    .replace(/\s+(?:कौन\s+हैं|कौन\s+है|कौन\s+थे|क्या\s+हैं|क्या\s+है|कहाँ\s+है|कब\s+है|किसे\s+कहते\s+हैं|बताओ|बताइए|बताएँ)$/u, '')
    .trim();

  if (subject.length >= 3 && subject.length <= 90) {
    const isYour = /^(?:your|tumhara|tumhari|aapka|aapki|तुम्हारा|तुम्हारी|आपका|आपकी)\b/i.test(subject);
    if (isYour) {
      subject =
        lang === 'en'
          ? subject.replace(/^(?:your|tumhara|tumhari|aapka|aapki|तुम्हारा|तुम्हारी|आपका|आपकी)\b/i, 'My')
          : subject.replace(/^(?:your|tumhara|tumhari|aapka|aapki|तुम्हारा|तुम्हारी)\b/i, 'मेरा').replace(/^आपका/i, 'मेरा').replace(/^आपकी/i, 'मेरी');
    }

    if (lang === 'en') {
      const capSub = subject.charAt(0).toUpperCase() + subject.slice(1);
      return `${capSub} is ${valEn}${emojiSuffix}.`;
    }

    if (/[\u0900-\u097F]/.test(subject)) {
      const isPluralOrHonorific = /(?:प्रधानमंत्री|राष्ट्रपति|मुख्यमंत्री|सर|जी|जनक|लेखक|हैं)/.test(q);
      return `${subject} ${valHi} ${isPluralOrHonorific ? 'हैं' : 'है'}${emojiSuffix}।`;
    }
    return `${subject} — ${valHi}${emojiSuffix}।`;
  }

  return ans;
}

function formatSingleKnowledgeReply(hit: KnowledgeMatchResult, lang: AssistantLang): string {
  return synthesizeTrainedQaReply(
    hit.item.questionText,
    hit.item.answerText,
    lang,
    hit.matchedBy,
  );
}

/**
 * Synthesize multiple closely related retrieved records cleanly without duplicating facts.
 */
export function synthesizeKnowledgeHits(hits: KnowledgeMatchResult[], lang: AssistantLang = 'hi'): string {
  if (hits.length === 0) return '';
  const top = hits[0];
  if (hits.length === 1 || (top.matchedBy === 'exact' && top.score >= 55)) {
    return formatSingleKnowledgeReply(top, lang);
  }

  const primaryText = formatSingleKnowledgeReply(top, lang);
  const extras: string[] = [];
  const seenPrefixes = new Set<string>([primaryText.slice(0, 60).toLowerCase()]);

  for (let i = 1; i < hits.length && extras.length < 2; i += 1) {
    const candidate = hits[i];
    if (candidate.score < Math.max(24, top.score * 0.72)) continue;
    const ans = candidate.item.answerText.trim();
    const sig = ans.slice(0, 60).toLowerCase();
    if (seenPrefixes.has(sig) || primaryText.includes(ans.slice(0, 40))) continue;
    seenPrefixes.add(sig);
    extras.push(ans);
  }

  if (extras.length === 0) return primaryText;
  return [primaryText, ...extras].join('\n\n');
}

async function fetchLiveKnowledge(
  rawQuery: string,
  lang: AssistantLang,
): Promise<{ text: string; title: string } | null> {
  // Skip live HTTP call during offline mode or Node unit tests without a browser origin
  if (typeof window === 'undefined' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return null;
  }
  const cleaned = rawQuery.trim();
  if (cleaned.length < 3 || cleaned.length > 160) return null;

  const tryFetchOnce = async (timeoutMs: number): Promise<{ text: string; title: string } | null> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `/api/knowledge?lang=${encodeURIComponent(lang)}&q=${encodeURIComponent(cleaned)}`;
      const res = await fetch(url, {
        signal: controller.signal,
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      if (!res.ok) return null;
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (!ctype.includes('application/json')) return null;

      const data = (await res.json()) as { summary?: string; title?: string };
      const summary = typeof data?.summary === 'string' ? data.summary.trim() : '';
      const title = typeof data?.title === 'string' ? data.title.trim() : '';
      if (summary.length < 20) return null;

      return { text: summary, title };
    } finally {
      window.clearTimeout(timer);
    }
  };

  try {
    return await tryFetchOnce(5500);
  } catch {
    return null;
  }
}

export async function processAssistantQuery(
  rawQuery: string,
  options: ProcessQueryOptions = {},
): Promise<UpgradedQueryResult> {
  const result = await processAssistantQueryInternal(rawQuery, options);
  return {
    ...result,
    text: stripRoboticPrefix(result.text, result.responseLanguage),
  };
}

async function processAssistantQueryInternal(
  rawQuery: string,
  options: ProcessQueryOptions = {},
): Promise<UpgradedQueryResult> {
  const trimmed = rawQuery.trim();
  const baseLang: AssistantLang =
    options.context?.responseLanguage || options.preferredLanguage || 'hi';

  if (!trimmed) {
    return {
      text: baseLang === 'en' ? CLARIFICATION_RESPONSE_EN : CLARIFICATION_RESPONSE_HI,
      responseLanguage: baseLang,
      kind: 'clarification',
      suggestedActions: [],
    };
  }

  // 1. Check teaching / save command — STRICTLY ADMIN ONLY ("कोई दूसरा यूज़र न सिखा पाए")
  const saveCmd = parseSaveCommand(trimmed);
  if (saveCmd.isSaveCommand) {
    if (!options.isAdmin) {
      return {
        text:
          baseLang === 'en'
            ? 'Sorry, only the Admin can teach or train new information to this AI. Open "Train AI Model" with the Admin Password to add new Q&A.'
            : 'माफ़ कीजिए, केवल Admin ही इस AI को नई जानकारी सिखा सकते हैं। कोई भी अन्य यूज़र AI को ट्रेन नहीं कर सकता—सिखाने के लिए "Train AI Model" में Admin Password डालें।',
        responseLanguage: baseLang,
        kind: 'save_prompt',
        suggestedActions: [],
        pendingFactToSave: undefined,
      };
    }

    const candidateFact =
      saveCmd.inlineFact.length >= 4
        ? saveCmd.inlineFact
        : options.context?.pendingFactToSave?.trim() ||
          [...(options.context?.recentTurns || [])]
            .reverse()
            .find((t) => t.role === 'user' && isTeachableFactStatement(t.text))?.text ||
          '';

    if (!candidateFact || candidateFact.length < 2) {
      return {
        text:
          baseLang === 'en'
            ? 'Please share the fact first and write advice.ai.save, or add "question = answer" entries inside Train AI Model.'
            : 'जी, पहले वह जानकारी लिखिए जिसे आप सिखाना चाहते हैं और फिर advice.ai.save लिखिए, या "Train AI Model" में जाकर "सवाल = जवाब" पेस्ट कर दीजिए।',
        responseLanguage: baseLang,
        kind: 'save_prompt',
        suggestedActions: [],
      };
    }

    const record = saveCmd.questionHint
      ? buildQaLearnedFactRecord(saveCmd.questionHint, candidateFact)
      : buildLearnedFactRecord(candidateFact);
    return {
      text:
        baseLang === 'en'
          ? `Got it! Saved permanently for everyone: "${record.factText}". ✨`
          : `मैंने यह बात अच्छी तरह समझकर स्थायी रूप से सेव कर ली है: "${record.factText}"। अब कोई भी इस बारे में पूछेगा, तो मैं समझकर सही जवाब दे दूँगा। ✨`,
      responseLanguage: baseLang,
      kind: 'save_confirmed',
      suggestedActions: [],
      factToPersist: record,
      pendingFactToSave: undefined,
    };
  }

  // 2. Detect explicit response language switch request (default is ALWAYS natural pure Hindi!)
  const langCmd = detectLanguageRequest(trimmed);
  if (langCmd.requested === 'other') {
    return {
      text:
        baseLang === 'en'
          ? 'Right now I respond in Hindi (default) and English. Please ask in Hindi or say "Reply in English".'
          : 'जी, अभी मैं हिंदी (मुख्य भाषा) और अंग्रेज़ी में ही जवाब दे सकता हूँ। कृपया अपना सवाल हिंदी में पूछिए।',
      responseLanguage: baseLang,
      kind: 'language_switch',
      suggestedActions: [],
    };
  }

  const activeLang: AssistantLang = langCmd.requested || baseLang;

  if (langCmd.requested && langCmd.isCommandOnly) {
    return {
      text:
        activeLang === 'en'
          ? 'Sure! I will reply in English from now on. How can I help you?'
          : 'जी बिल्कुल! अब से मैं आपसे सहज और साफ हिंदी में बात करूँगा। बताइए, क्या मदद करूँ?',
      responseLanguage: activeLang,
      kind: 'language_switch',
      suggestedActions: [],
    };
  }

  const effectiveQuery = langCmd.requested ? stripLanguageDirective(trimmed) || trimmed : trimmed;
  const queryNorm = normalizeQueryText(effectiveQuery);

  // 3. Affirmative reply to previous single optional follow-up suggestion
  if (options.context?.lastFollowUpTopicId && isAffirmativeFollowUp(effectiveQuery)) {
    const followItem = KNOWLEDGE_BASE_ITEMS.find(
      (i) => i.id === options.context?.lastFollowUpTopicId,
    );
    if (followItem) {
      const syntheticNorm = options.context.lastFollowUpQuestion
        ? normalizeQueryText(options.context.lastFollowUpQuestion)
        : queryNorm;
      return buildResultFromItem(followItem, activeLang, syntheticNorm, 'exact_kb', options.siteData);
    }
  }

  // 4. Warm natural greetings & everyday conversation
  const greetingReply = matchGreetingOrConversation(effectiveQuery, activeLang);
  if (greetingReply) {
    return {
      text: greetingReply,
      responseLanguage: activeLang,
      kind: 'chitchat',
      suggestedActions: [],
    };
  }

  // 5. Recall admin-trained permanent AI Knowledge Base FIRST (highest curated pure-JS authority!)
  const enrichedQuery = enrichQueryWithConversationContext(
    effectiveQuery,
    options.context?.recentTurns,
    options.context?.lastTopicId,
  );
  const hasKb = Boolean(options.knowledgeBase && options.knowledgeBase.length > 0);
  if ((hasKb || options.cloudTokenSearchFn) && !isTeachableFactStatement(effectiveQuery)) {
    const kbContextHint = options.context?.lastTopicId || undefined;
    let hits = hasKb
      ? searchAiKnowledgeBaseMulti(enrichedQuery, options.knowledgeBase!, {
          limit: 3,
          minScore: 22,
          contextHint: kbContextHint,
          recentTurns: options.context?.recentTurns,
        })
      : [];

    // Scalable fallback: if local KB cache missed and cloud token lookup is configured, query Firestore by tokens
    if (hits.length === 0 && options.cloudTokenSearchFn) {
      try {
        const cloudTokens = extractSearchTokensForCloud(enrichedQuery, '');
        if (cloudTokens.length > 0) {
          const cloudCandidates = await options.cloudTokenSearchFn(cloudTokens);
          if (cloudCandidates.length > 0) {
            hits = searchAiKnowledgeBaseMulti(enrichedQuery, cloudCandidates, {
              limit: 3,
              minScore: 22,
              contextHint: kbContextHint,
              recentTurns: options.context?.recentTurns,
            });
          }
        }
      } catch {
        // Ignore cloud lookup failure gracefully and fall through
      }
    }

    if (hits.length > 0) {
      const top = hits[0];
      return {
        text: synthesizeKnowledgeHits(hits, activeLang),
        responseLanguage: activeLang,
        kind: 'learned_memory',
        matchedSource: `Training DB (${top.item.category})`,
        matchedScore: top.score,
        matchedRecordsCount: hits.length,
        suggestedActions: [],
      };
    }
  }

  // 5b. Recall user-taught learned facts (saved on own phone via advice.ai.save / याद रखो!)
  if (options.context?.learnedFacts && options.context.learnedFacts.length > 0 && !isTeachableFactStatement(effectiveQuery)) {
    const matchedFact =
      matchLearnedFact(effectiveQuery, options.context.learnedFacts) ||
      (enrichedQuery !== effectiveQuery
        ? matchLearnedFact(enrichedQuery, options.context.learnedFacts)
        : null);
    if (matchedFact) {
      const naturalFactReply = synthesizeTrainedQaReply(
        matchedFact.questionHint,
        matchedFact.factText,
        activeLang,
      );
      return {
        text: naturalFactReply,
        responseLanguage: activeLang,
        kind: 'learned_memory',
        matchedSource: 'Personal Memory (advice.ai.save)',
        suggestedActions: [],
      };
    }
  }

  // 6. Basic offline arithmetic & practical calculators (percentages, marks division, interest, units, age)
  const mathReply = matchBasicMath(effectiveQuery, activeLang);
  if (mathReply) {
    return {
      text: mathReply,
      responseLanguage: activeLang,
      kind: 'general_knowledge',
      suggestedActions: [],
    };
  }

  const calcReply = matchPracticalCalculators(effectiveQuery, queryNorm, activeLang);
  if (calcReply) {
    return {
      text: calcReply,
      responseLanguage: activeLang,
      kind: 'general_knowledge',
      suggestedActions: [],
    };
  }

  // 7. Curated offline General Knowledge (PM, President, CM, capitals, symbols, date, time, solar system, etc.)
  const gkReply = matchGeneralKnowledge(effectiveQuery, activeLang);
  if (gkReply) {
    return {
      text: gkReply,
      responseLanguage: activeLang,
      kind: 'general_knowledge',
      suggestedActions: [],
    };
  }

  // 7b. Offline reasoning, comparisons, averages, even/odd, prime check, grammar & Class 6–12 core concepts
  const reasoningReply = matchReasoningAndConcepts(effectiveQuery, queryNorm, activeLang);
  if (reasoningReply) {
    return {
      text: reasoningReply,
      responseLanguage: activeLang,
      kind: 'general_knowledge',
      suggestedActions: [],
    };
  }

  // 8. Only Admin can teach new declarative statements directly in chat
  if (options.isAdmin && isTeachableFactStatement(effectiveQuery)) {
    return {
      text:
        activeLang === 'en'
          ? `Thank you! To save this permanently for everyone, write advice.ai.save in your next message.`
          : `जी, बहुत अच्छी जानकारी है! अगर आप इसे सभी छात्रों के लिए हमेशा के लिए सेव करना चाहते हैं, तो अगले संदेश में advice.ai.save लिख दीजिए।`,
      responseLanguage: activeLang,
      kind: 'save_prompt',
      suggestedActions: [],
      pendingFactToSave: effectiveQuery,
    };
  }

  // 8b. Deep understanding of EVERY website feature (Rating, Settings, Notifications, Camera, Offline Storage, Share, Typing Assets, Updates, Profile, Self Notes Backup, Videos, About cards, Assistant guide)
  const featureHit = matchWebsiteFeature(queryNorm, activeLang);
  if (featureHit) {
    return {
      text: featureHit.text,
      responseLanguage: activeLang,
      topicId: featureHit.topicId,
      kind: 'exact_kb',
      suggestedActions: featureHit.suggestedActions,
      followUp: featureHit.followUp,
    };
  }

  const worldHit =
    matchWorldAndWebKnowledge(effectiveQuery, queryNorm, activeLang) ||
    matchWorldAndWebKnowledge(queryNorm, queryNorm, activeLang);

  // 9. Fast hybrid keyword + fuzzy + context coaching knowledge base search
  const fastResult = searchKnowledgeBaseFast(enrichedQuery, {
    ...options.context,
    responseLanguage: activeLang,
  });

  const isCoachingMentioned =
    /(advice|एडवाइस|coaching|कोचिंग|surendra|सुरेंद्र|hariom|हरिओम|ramauli|रामौली|fee|fees|फीस|शुल्क|batch|बैच|admission|एडमिशन|classes\s+are\s+taught|कौन.?कौन.?सी\s+कक्षा|this\s+website|यह\s+वेबसाइट|यह\s+ऐप|pdf|नोट्स|notes)/i.test(
      `${effectiveQuery} ${queryNorm}`,
    );

  if (isCoachingMentioned && fastResult.item && fastResult.score >= 12) {
    return buildResultFromItem(fastResult.item, activeLang, queryNorm, 'exact_kb', options.siteData);
  }

  // 9b. Rich Web, Internet, Cyber Safety, Financial/Duniya-dari, Bihar/World GK & Practical Life Wisdom
  if (worldHit) {
    return {
      text: worldHit,
      responseLanguage: activeLang,
      kind: 'general_knowledge',
      suggestedActions: [],
    };
  }

  // 9c. Comprehensive Offline Encyclopedia (All Indian States/UTs Capitals, 40+ World Countries, Science Formulas, Polity, Tech & Days)
  const encyclopediaHit =
    matchEncyclopediaKnowledge(effectiveQuery, queryNorm, activeLang) ||
    matchEncyclopediaKnowledge(queryNorm, queryNorm, activeLang);
  if (encyclopediaHit) {
    return {
      text: encyclopediaHit,
      responseLanguage: activeLang,
      kind: 'general_knowledge',
      suggestedActions: [],
    };
  }

  if (fastResult.item && fastResult.score >= 22) {
    return buildResultFromItem(fastResult.item, activeLang, queryNorm, 'exact_kb', options.siteData);
  }

  // 9d. Light semantic summary + keyword overlap check for rephrased/colloquial questions
  if (fastResult.item && fastResult.score >= 15) {
    const semSummaryNorm = normalizeQueryText(
      `${fastResult.item.titleEn} ${fastResult.item.titleHi} ${fastResult.item.semanticSummary}`,
    );
    const queryTokens = queryNorm.split(/\s+/).filter((t) => t.length >= 3);
    const overlapCount = queryTokens.filter((t) => semSummaryNorm.includes(t)).length;
    if (overlapCount >= 2) {
      return buildResultFromItem(fastResult.item, activeLang, queryNorm, 'semantic_kb', options.siteData);
    }
  }

  // 10. Optional lazy-loaded semantic model (when online & cached)
  if (extractorInstance && itemEmbeddingsCache.size > 0) {
    try {
      const output = await extractorInstance(effectiveQuery, { pooling: 'mean', normalize: true });
      const queryVec = Array.from(output.data);
      let bestSim = -1;
      let bestItem: KnowledgeItem | null = null;
      for (const item of KNOWLEDGE_BASE_ITEMS) {
        const itemVec = itemEmbeddingsCache.get(item.id);
        if (!itemVec) continue;
        const sim = cosineSimilarity(queryVec, itemVec);
        if (sim > bestSim) {
          bestSim = sim;
          bestItem = item;
        }
      }
      if (bestItem && bestSim >= 0.45) {
        return buildResultFromItem(bestItem, activeLang, queryNorm, 'semantic_kb', options.siteData);
      }
    } catch {
      // Fall back cleanly
    }
  } else if (options.enableSemanticModel && modelStatus === 'idle' && !fastResult.item) {
    void loadSemanticModel();
  }

  // 11. Short ambiguous input -> warm polite clarification
  if (queryNorm.split(/\s+/).length <= 1 && queryNorm.length <= 3) {
    return {
      text: activeLang === 'en' ? CLARIFICATION_RESPONSE_EN : CLARIFICATION_RESPONSE_HI,
      responseLanguage: activeLang,
      kind: 'clarification',
      suggestedActions: [],
    };
  }

  // 11b. Live zero-key Hindi/English general knowledge lookup (Wikipedia) before giving up
  const isCoachingSpecificAsk =
    /(फीस|शुल्क|हॉस्टल|बस|गाड़ी|वाहन|कैंटीन|यूनिफॉर्म|ड्रेस|बैच|एडमिशन|प्रवेश|नामांकन|सुरेंद्र सर|हरिओम|एडवाइस कोचिंग|fee|fees|hostel|bus|transport|canteen|uniform|batch|timing|admission|advice coaching|surendra sir|hariom)/i.test(
      effectiveQuery,
    );
  if (!isCoachingSpecificAsk && queryNorm.length >= 4) {
    const wikiHit = await fetchLiveKnowledge(effectiveQuery, activeLang);
    if (wikiHit) {
      return {
        text: activeLang === 'en' ? wikiHit.text : `जी, ${wikiHit.text}`,
        responseLanguage: activeLang,
        kind: 'general_knowledge',
        suggestedActions: [],
      };
    }
  }

  // 12. Honest, polite unknown reply — invite teaching via advice.ai.save
  return {
    text: activeLang === 'en' ? UNKNOWN_QUERY_RESPONSE_EN : UNKNOWN_QUERY_RESPONSE_HI,
    responseLanguage: activeLang,
    kind: 'unknown',
    suggestedActions: [{ label: activeLang === 'en' ? 'Open Contact' : 'संपर्क खोलें', action: 'nav_contact' }],
  };
}

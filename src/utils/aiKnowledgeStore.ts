import { unzipSync } from 'fflate';
import type { AiKnowledgeContentType, CloudAiKnowledgeItem } from './firebaseClient';
import { expandTokenSynonyms, extractMemoryKeywords } from './assistantMemory';

export type { AiKnowledgeContentType, CloudAiKnowledgeItem };

const IDB_NAME = 'acc_ai_knowledge_idb_v1';
const IDB_STORE = 'items';
const IDB_VERSION = 1;
const LAST_SYNC_STORAGE_KEY = 'acc_ai_knowledge_last_sync_v1';

export const KNOWLEDGE_CATEGORIES = [
  'Coaching',
  'Fees & Batch',
  'Subjects',
  'Exams & Results',
  'General Knowledge',
  'Website',
  'FAQ',
  'Document',
  'Custom',
] as const;

export function collapseExtraLetters(input: string): string {
  return input
    .replace(/([a-z])\1{2,}/gi, '$1$1')
    .replace(/([\u0900-\u097F])\1{2,}/g, '$1$1');
}

export function normalizeForKnowledge(input: string): string {
  return collapseExtraLetters((input || '').toLowerCase())
    .replace(/[?!.,।;:'"()[\]{}\\/|`~^*_+=<>-]+/g, ' ')
    .replace(/\bprime\s*minister\b|\bपी\s*एम\b/g, 'pm')
    .replace(/\bchief\s*minister\b|\bसी\s*एम\b/g, 'cm')
    .replace(/प्रधान\s+मंत्री|प्रधनमंत्री|प्रथम\s*मंत्री/g, 'प्रधानमंत्री')
    .replace(/मुख्य\s+मंत्री|मुख्यामंत्री/g, 'मुख्यमंत्री')
    .replace(/राष्ट्र\s+पति|राश्ट्रपति/g, 'राष्ट्रपति')
    .replace(/\bpradhan\s*mantri\b/g, 'pradhanmantri')
    .replace(/\bmukhya\s*mantri\b/g, 'mukhyamantri')
    .replace(/हमारे\s+देश/g, 'भारत देश')
    .replace(/हमारे\s+राज्य/g, 'राज्य')
    .replace(/नरेन्द्र/g, 'नरेंद्र')
    .replace(/\bnarendra\s+modi\b/g, 'नरेंद्र मोदी')
    .replace(/\bmodi\b/g, 'मोदी')
    .replace(/इंडिया/g, 'भारत')
    .replace(/\bindia\b|\bbharat\b|\bhindustan\b/g, 'भारत')
    .replace(/\bnew\s+delhi\b|नई\s+दिल्ली/g, 'नई दिल्ली')
    .replace(/\bdelhi\b|दिल्ली/g, 'दिल्ली')
    .replace(/\bpatna\b|पटना/g, 'पटना')
    .replace(/\bramouli\b|\bramoli\b|\bramaulii\b/g, 'ramauli')
    .replace(/\bsurinder\b|\bsurr?endr\b|\bsurr?endra\b|\bsurandra\b|\bsurr?endar\b|\bsurndra\b|\bsurendara\b/g, 'surendra')
    .replace(/सुरेन्द्र/g, 'सुरेंद्र')
    .replace(/\bhari\s+om\b/g, 'hariom')
    .replace(/\bfee+s+\b|\bfess+\b|\bfis+\b|\bphiss?\b|\bshulk\b|शुल्क|फीस/g, 'fees')
    .replace(/\btim+i?ng+s?\b|\btyming\b|\btimng\b|\btime\s*table\b|समय|टाइमिंग/g, 'timing')
    .replace(/\badm+is+i?o+n\b|\badmison\b|\badmishn\b|दाखिला|प्रवेश/g, 'admission')
    .replace(/\bsyl+a+b+u+s+\b|\bsilebas\b|पाठ्यक्रम/g, 'syllabus')
    .replace(/\bex+a+m+s?\b|\bpari+ksha\b|परीक्षा|एग्जाम/g, 'exam')
    .replace(/\bteach+e+r+s?\b|\bguru\b|शिक्षक/g, 'teacher')
    .replace(/\bsir\b|सर/g, 'sir')
    .replace(/\bcontac+t+\b|\bnum+b+e+r+\b|\bmobil+e+\b|संपर्क|नंबर/g, 'contact')
    .replace(/\badd?res+s?\b|\blo+ca+ti+on\b|पता/g, 'address')
    .replace(/\bcapital\b|\brajdhani\b|\brajdani\b|कैपिटल/g, 'राजधानी')
    .replace(/\bfav(?:ou?rite|rate|rite|ret|orite)s?\b/g, 'favourite')
    .replace(/\bcolou?rs?\b/g, 'color')
    .replace(/\bflowers?\b/g, 'flower')
    .replace(/\bganit\b|\bmaths\b/g, 'math')
    .replace(/\bvigyan\b/g, 'science')
    .replace(/\bitihas\b/g, 'history')
    .replace(/\bbhugol\b/g, 'geography')
    .replace(/\bsamvidhan\b/g, 'constitution')
    .replace(/\brasayan\b/g, 'chemistry')
    .replace(/\bjeev\s*vigyan\b|\bjiv\s*vigyan\b/g, 'biology')
    .replace(/\bbhautik\b/g, 'physics')
    .replace(/\bvyakaran\b/g, 'grammar')
    .replace(/\bsutra\b|\bfarmula\b/g, 'formula')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Lightweight bilingual stemmer for English inflections and common Hindi suffixes
 * so plural/oblique variations align during pure-JS BM25 & TF-IDF scoring.
 */
export function stemKnowledgeToken(token: string): string {
  const t = token.trim().toLowerCase();
  if (t.length <= 3) return t;
  if (/^[a-z]+$/.test(t)) {
    if (t.endsWith('ies') && t.length > 5) return `${t.slice(0, -3)}y`;
    if (t.endsWith('ing') && t.length > 6) return t.slice(0, -3);
    if (t.endsWith('ed') && t.length > 5) return t.slice(0, -2);
    if (t.endsWith('es') && t.length > 5) return t.slice(0, -2);
    if (t.endsWith('s') && !t.endsWith('ss') && t.length > 4) return t.slice(0, -1);
    return t;
  }
  if (/[\u0900-\u097F]/.test(t) && t.length > 4) {
    if (/(?:ियों|ाओं)$/.test(t)) return t.slice(0, -3);
    if (/(?:ों|ें|याँ)$/.test(t)) return t.slice(0, -2);
  }
  return t;
}

export const KNOWLEDGE_STOPWORDS = new Set([
  'kya', 'hai', 'hain', 'hota', 'hoti', 'hote', 'kaise', 'kab', 'kahan', 'kaun', 'kis', 'kisi',
  'kitna', 'kitni', 'kitne', 'ka', 'ke', 'ki', 'ko', 'se', 'me', 'mein', 'par', 'pe', 'aur',
  'ya', 'to', 'toh', 'bhi', 'ek', 'ye', 'yeh', 'wo', 'woh', 'is', 'are', 'am', 'was', 'were',
  'what', 'when', 'where', 'who', 'which', 'how', 'why', 'the', 'for', 'of', 'in', 'on', 'to',
  'do', 'does', 'did', 'can', 'will', 'please', 'batao', 'bataiye', 'bataye', 'ji', 'naam', 'name',
  'tell', 'give', 'about', 'hume', 'hamare', 'hamara', 'humare', 'abhi', 'current', 'present',
  'your', 'yours', 'my', 'mine', 'tumhara', 'tumhari', 'aapka', 'aapki',
  'क्या', 'है', 'हैं', 'था', 'थे', 'थी', 'होता', 'होती', 'होते', 'कैसे', 'कब', 'कहाँ', 'कौन',
  'किस', 'किसे', 'किसको', 'कितना', 'कितनी', 'कितने', 'का', 'के', 'की', 'को', 'से', 'में', 'पर',
  'और', 'या', 'तो', 'भी', 'एक', 'यह', 'वह', 'इस', 'उस', 'बताओ', 'बताइए', 'बताएँ', 'नाम',
  'जी', 'अभी', 'वर्तमान', 'हमारे', 'हमारा', 'तुम्हारा', 'तुम्हारी', 'तुम्हारे', 'आपका', 'आपकी', 'आपके',
]);

/**
 * Extract bounded canonical search tokens (<= 36) stored alongside each Firestore record
 * so server-side `array-contains-any` lookup scales to 100k+ records cleanly.
 */
export function extractSearchTokensForCloud(
  questionText: string,
  answerText: string,
  keywordsText = '',
): string[] {
  const combined = `${normalizeForKnowledge(questionText)} ${normalizeForKnowledge(keywordsText)} ${normalizeForKnowledge(answerText.slice(0, 320))}`;
  const rawTokens = combined.split(/\s+/).filter((t) => t.length >= 2 && t.length <= 48);
  const out = new Set<string>();

  for (const raw of rawTokens) {
    if (KNOWLEDGE_STOPWORDS.has(raw)) continue;
    out.add(raw);
    const stem = stemKnowledgeToken(raw);
    if (stem.length >= 2 && !KNOWLEDGE_STOPWORDS.has(stem)) {
      out.add(stem);
    }
    for (const syn of expandTokenSynonyms(raw)) {
      const cleanSyn = syn.trim().toLowerCase();
      if (cleanSyn.length >= 2 && cleanSyn.length <= 48 && !KNOWLEDGE_STOPWORDS.has(cleanSyn) && !/\s/.test(cleanSyn)) {
        out.add(cleanSyn);
      }
    }
    if (out.size >= 36) break;
  }

  if (out.size === 0) {
    for (const fallback of rawTokens.slice(0, 12)) {
      out.add(fallback);
    }
  }

  return Array.from(out).slice(0, 36);
}

/**
 * Fast deterministic non-crypto fingerprint for duplicate detection across thousands of records.
 */
export function computeKnowledgeHash(questionText: string, answerText: string): string {
  const sig = `${normalizeForKnowledge(questionText)}::${normalizeForKnowledge(answerText.slice(0, 600))}`;
  let h1 = 0xdeadbeef ^ sig.length;
  let h2 = 0x41c6ce57 ^ sig.length;
  for (let i = 0; i < sig.length; i += 1) {
    const ch = sig.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `kh_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildKnowledgeItem(input: {
  id?: string;
  questionText: string;
  answerText: string;
  category?: string;
  keywordsText?: string;
  sourceName?: string;
  contentType?: AiKnowledgeContentType;
  importBatchId?: string;
}): CloudAiKnowledgeItem {
  const questionText = input.questionText.trim().slice(0, 500);
  const answerText = input.answerText.trim().slice(0, 8000);
  const autoKeywords = extractMemoryKeywords(
    `${questionText} ${input.keywordsText || ''} ${answerText.slice(0, 500)}`,
  );
  const mergedKeywords = Array.from(
    new Set([
      ...(input.keywordsText || '')
        .split(/[,\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 2),
      ...autoKeywords,
    ]),
  )
    .join(' ')
    .slice(0, 800);

  const searchTokens = extractSearchTokensForCloud(questionText, answerText, mergedKeywords);
  const now = new Date().toISOString();
  const normalizedHash = computeKnowledgeHash(questionText, answerText);
  const id =
    input.id && /^[a-zA-Z0-9_-]{4,128}$/.test(input.id)
      ? input.id
      : `ak_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    questionText,
    answerText,
    category: (input.category?.trim() || 'Coaching').slice(0, 80),
    keywordsText: mergedKeywords,
    sourceName: (input.sourceName?.trim() || 'Manual').slice(0, 160),
    contentType: input.contentType || 'qa',
    normalizedHash,
    searchTokens,
    ...(input.importBatchId ? { importBatchId: input.importBatchId.slice(0, 80) } : {}),
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Filter incoming items against existing hashes and internal duplicates.
 */
export function deduplicateKnowledgeItems(
  incoming: CloudAiKnowledgeItem[],
  existing: CloudAiKnowledgeItem[],
): { unique: CloudAiKnowledgeItem[]; duplicates: number } {
  const seen = new Set<string>(
    existing.map((e) => e.normalizedHash || computeKnowledgeHash(e.questionText, e.answerText)),
  );
  const unique: CloudAiKnowledgeItem[] = [];
  let duplicates = 0;

  for (const item of incoming) {
    const h = item.normalizedHash || computeKnowledgeHash(item.questionText, item.answerText);
    if (!item.answerText.trim() || item.answerText.trim().length < 2) continue;
    if (seen.has(h)) {
      duplicates += 1;
      continue;
    }
    seen.add(h);
    unique.push({ ...item, normalizedHash: h });
  }

  return { unique, duplicates };
}

export async function deduplicateKnowledgeItemsAsync(
  incoming: CloudAiKnowledgeItem[],
  existing: CloudAiKnowledgeItem[],
  onProgress?: (processed: number, total: number) => void,
): Promise<{ unique: CloudAiKnowledgeItem[]; duplicates: number }> {
  const seen = new Set<string>(
    existing.map((e) => e.normalizedHash || computeKnowledgeHash(e.questionText, e.answerText)),
  );
  const unique: CloudAiKnowledgeItem[] = [];
  let duplicates = 0;

  for (let i = 0; i < incoming.length; i += 1) {
    const item = incoming[i];
    const h = item.normalizedHash || computeKnowledgeHash(item.questionText, item.answerText);
    if (!item.answerText.trim() || item.answerText.trim().length < 2) continue;
    if (seen.has(h)) {
      duplicates += 1;
      continue;
    }
    seen.add(h);
    unique.push({ ...item, normalizedHash: h });

    if (i > 0 && i % 5000 === 0) {
      onProgress?.(i, incoming.length);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  onProgress?.(incoming.length, incoming.length);
  return { unique, duplicates };
}

/**
 * Return IDs of duplicate knowledge records (retaining the newest record per normalizedHash).
 */
export function findDuplicateKnowledgeIds(items: CloudAiKnowledgeItem[]): string[] {
  const sorted = [...items].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  for (const item of sorted) {
    const hash = item.normalizedHash || computeKnowledgeHash(item.questionText, item.answerText);
    if (seen.has(hash)) {
      duplicateIds.push(item.id);
    } else {
      seen.add(hash);
    }
  }
  return duplicateIds;
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

function charTrigrams(text: string): Set<string> {
  const clean = ` ${text.trim()} `;
  const set = new Set<string>();
  if (clean.length < 3) {
    if (clean.trim()) set.add(clean.trim());
    return set;
  }
  for (let i = 0; i <= clean.length - 3; i += 1) {
    set.add(clean.slice(i, i + 3));
  }
  return set;
}

function trigramSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const g of a) {
    if (b.has(g)) common += 1;
  }
  return common / Math.max(1, Math.min(a.size, b.size));
}

export interface KnowledgeMatchResult {
  item: CloudAiKnowledgeItem;
  score: number;
  matchedBy?: 'exact' | 'bm25_tfidf' | 'reverse_entity' | 'fuzzy_synonym' | 'context';
}

interface IndexedKnowledgeDoc {
  item: CloudAiKnowledgeItem;
  iqNorm: string;
  iaNorm: string;
  ikNorm: string;
  dl: number;
  tfQ: Map<string, number>;
  tfA: Map<string, number>;
  tfAll: Map<string, number>;
  combinedTokens: string[];
  tokenSet: Set<string>;
}

interface KnowledgeSearchIndex {
  docs: IndexedKnowledgeDoc[];
  postings: Map<string, number[]>;
  idfMap: Map<string, number>;
  avgdl: number;
  totalTokens: number;
  rebuildMs: number;
}

const knowledgeIndexCache = new WeakMap<CloudAiKnowledgeItem[], KnowledgeSearchIndex>();

function addWeightedTerms(text: string, targetTf: Map<string, number>, targetAll: Map<string, number>, weight = 1) {
  if (!text) return 0;
  const parts = text.split(/\s+/).filter((w) => w.length >= 2);
  for (const raw of parts) {
    targetTf.set(raw, (targetTf.get(raw) || 0) + weight);
    targetAll.set(raw, (targetAll.get(raw) || 0) + weight);
    const stem = stemKnowledgeToken(raw);
    if (stem !== raw && stem.length >= 2) {
      targetTf.set(stem, (targetTf.get(stem) || 0) + weight * 0.6);
      targetAll.set(stem, (targetAll.get(stem) || 0) + weight * 0.6);
    }
  }
  return parts.length;
}

/**
 * Build (or retrieve cached) BM25 + TF-IDF inverted index for fast search across thousands+ items.
 */
export function buildKnowledgeSearchIndex(items: CloudAiKnowledgeItem[]): KnowledgeSearchIndex {
  const cached = knowledgeIndexCache.get(items);
  if (cached) return cached;

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const docs: IndexedKnowledgeDoc[] = [];
  const postings = new Map<string, number[]>();
  let totalDl = 0;
  let totalTokens = 0;

  for (const item of items) {
    if (item.active === false) continue;
    const iqNorm = normalizeForKnowledge(item.questionText);
    const iaNorm = normalizeForKnowledge(item.answerText.slice(0, 700));
    const ikNorm = normalizeForKnowledge(item.keywordsText);

    const tfQ = new Map<string, number>();
    const tfA = new Map<string, number>();
    const tfAll = new Map<string, number>();

    const lenQ = addWeightedTerms(iqNorm, tfQ, tfAll, 1.8);
    const lenK = addWeightedTerms(ikNorm, tfQ, tfAll, 1.1);
    const lenA = addWeightedTerms(iaNorm, tfA, tfAll, 1.0);
    const dl = Math.max(1, lenQ + Math.round(lenK * 0.5) + lenA);
    totalDl += dl;

    const combinedTokens = Array.from(tfAll.keys());
    totalTokens += combinedTokens.length;
    const idx = docs.length;

    docs.push({
      item,
      iqNorm,
      iaNorm,
      ikNorm,
      dl,
      tfQ,
      tfA,
      tfAll,
      combinedTokens,
      tokenSet: new Set(combinedTokens),
    });

    for (const tok of combinedTokens) {
      let arr = postings.get(tok);
      if (!arr) {
        arr = [];
        postings.set(tok, arr);
      }
      arr.push(idx);
    }
  }

  const N = Math.max(1, docs.length);
  const idfMap = new Map<string, number>();
  for (const [tok, docList] of postings.entries()) {
    const df = docList.length;
    const baseIdf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
    idfMap.set(tok, KNOWLEDGE_STOPWORDS.has(tok) ? baseIdf * 0.2 : Math.max(0.5, baseIdf));
  }

  const avgdl = Math.max(4, totalDl / N);
  const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const index: KnowledgeSearchIndex = {
    docs,
    postings,
    idfMap,
    avgdl,
    totalTokens,
    rebuildMs: Math.max(0, Math.round((endedAt - startedAt) * 100) / 100),
  };

  knowledgeIndexCache.set(items, index);
  return index;
}

export function getKnowledgeIndexStats(items: CloudAiKnowledgeItem[]): {
  docCount: number;
  vocabSize: number;
  totalTokens: number;
  rebuildMs: number;
} {
  const index = buildKnowledgeSearchIndex(items);
  return {
    docCount: index.docs.length,
    vocabSize: index.postings.size,
    totalTokens: index.totalTokens,
    rebuildMs: index.rebuildMs,
  };
}

export interface SearchAiKnowledgeOptions {
  limit?: number;
  minScore?: number;
  contextHint?: string;
  recentTurns?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

/**
 * Multi-signal Pure-JS Knowledge Retrieval Engine:
 * Combines Exact/Phrase + BM25 + Cosine TF-IDF + Fuzzy Edit-Distance + Char Trigrams
 * + Bilingual Synonyms + Reverse Entity Lookup + Conversation Context.
 */
export function searchAiKnowledgeBaseMulti(
  rawQuery: string,
  items: CloudAiKnowledgeItem[],
  options: SearchAiKnowledgeOptions = {},
): KnowledgeMatchResult[] {
  if (!items || items.length === 0) return [];
  const limit = Math.max(1, Math.min(8, options.limit ?? 4));
  const minScore = options.minScore ?? 18;

  const qNorm = normalizeForKnowledge(rawQuery);
  if (qNorm.length < 2) return [];

  const rawTokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
  const stemmedRaw = rawTokens.map(stemKnowledgeToken);
  const expandedTokens = extractMemoryKeywords(qNorm);

  const contentTokens = rawTokens.filter((t) => !KNOWLEDGE_STOPWORDS.has(t));
  const scoringTokens = contentTokens.length > 0 ? contentTokens : rawTokens;
  const synonymExpanded = scoringTokens.flatMap((t) => expandTokenSynonyms(t));
  const qTokens = Array.from(
    new Set([...scoringTokens, ...stemmedRaw, ...expandedTokens, ...synonymExpanded]),
  ).filter((t) => t.length >= 2);

  // Extract conversation context keywords from recent user/assistant turns
  const contextText = [
    options.contextHint || '',
    ...(options.recentTurns || []).slice(-4).map((t) => t.text.slice(0, 180)),
  ]
    .filter(Boolean)
    .join(' ');
  const ctxNorm = contextText ? normalizeForKnowledge(contextText) : '';
  const ctxTokens = ctxNorm
    ? Array.from(
        new Set(
          ctxNorm
            .split(/\s+/)
            .filter((t) => t.length >= 3 && !KNOWLEDGE_STOPWORDS.has(t)),
        ),
      ).slice(0, 16)
    : [];

  const qGrams = charTrigrams(qNorm);
  const index = buildKnowledgeSearchIndex(items);
  const { docs, postings, idfMap, avgdl } = index;
  if (docs.length === 0) return [];

  const getIdf = (tok: string): number => {
    if (KNOWLEDGE_STOPWORDS.has(tok)) return 0.25;
    return idfMap.get(tok) ?? Math.min(4.2, Math.max(1.0, Math.log(1 + docs.length)));
  };

  // Query TF-IDF vector for cosine similarity
  const queryVec = new Map<string, number>();
  let queryVecNormSq = 0;
  for (const tok of scoringTokens) {
    const w = getIdf(tok);
    queryVec.set(tok, (queryVec.get(tok) || 0) + w);
  }
  for (const tok of qTokens) {
    if (!queryVec.has(tok) && !KNOWLEDGE_STOPWORDS.has(tok)) {
      queryVec.set(tok, getIdf(tok) * 0.55);
    }
  }
  for (const val of queryVec.values()) {
    queryVecNormSq += val * val;
  }
  const queryVecNorm = Math.sqrt(Math.max(1e-6, queryVecNormSq));

  // Candidate pre-selection via inverted postings when KB has > 250 docs
  const candidateCounts = new Map<number, number>();
  for (const tok of [...qTokens, ...ctxTokens.slice(0, 6)]) {
    const exactList = postings.get(tok);
    if (exactList) {
      const w = getIdf(tok);
      for (const docIdx of exactList) {
        candidateCounts.set(docIdx, (candidateCounts.get(docIdx) || 0) + w);
      }
    }
  }

  let candidateIndices: number[];
  if (docs.length <= 280) {
    candidateIndices = docs.map((_, i) => i);
  } else {
    if (candidateCounts.size < 40 && postings.size <= 60000) {
      for (const tok of scoringTokens) {
        if (tok.length < 3 || KNOWLEDGE_STOPWORDS.has(tok)) continue;
        const prefix = tok.slice(0, 3);
        for (const [vocabTok, docList] of postings.entries()) {
          if (vocabTok.startsWith(prefix) || vocabTok.includes(tok)) {
            for (const docIdx of docList) {
              candidateCounts.set(docIdx, (candidateCounts.get(docIdx) || 0) + 0.65);
            }
            if (candidateCounts.size >= 520) break;
          }
        }
        if (candidateCounts.size >= 520) break;
      }
    }
    const ranked = Array.from(candidateCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 480)
      .map(([docIdx]) => docIdx);
    candidateIndices =
      ranked.length >= 25
        ? ranked
        : Array.from(new Set([...ranked, ...docs.slice(0, 260).map((_, i) => i)]));
  }

  const results: KnowledgeMatchResult[] = [];
  const k1 = 1.4;
  const b = 0.65;

  for (const docIdx of candidateIndices) {
    const docEntry = docs[docIdx];
    const { item, iqNorm, iaNorm, dl, tfQ, tfA, tfAll, combinedTokens, tokenSet } = docEntry;

    let score = 0;
    let matchedBy: KnowledgeMatchResult['matchedBy'] = 'bm25_tfidf';

    // 1. Exact or strong phrase match on question OR reverse entity lookup inside answer
    if (iqNorm.length >= 4) {
      if (qNorm === iqNorm) {
        score += 68;
        matchedBy = 'exact';
      } else if (qNorm.includes(iqNorm) || iqNorm.includes(qNorm)) {
        score += 36;
        matchedBy = 'exact';
      }
    }

    // Reverse entity lookup: e.g. user asks "नरेंद्र मोदी कौन हैं?" while KB holds Q="भारत के प्रधानमंत्री कौन हैं?" A="नरेंद्र मोदी।"
    const contentPhrase = scoringTokens.join(' ');
    let isReverseEntityHit = false;
    if (contentPhrase.length >= 3 && iaNorm.length >= 2) {
      if (iaNorm === contentPhrase || iaNorm.includes(contentPhrase)) {
        score += 30;
        isReverseEntityHit = true;
        if (matchedBy !== 'exact') matchedBy = 'reverse_entity';
      }
    }

    // 2. BM25 scoring across all expanded tokens (Question tokens get stronger weight via tfQ)
    let bm25Score = 0;
    const lenNorm = 1 - b + b * (dl / avgdl);
    for (const tok of qTokens) {
      const tfTotal = tfAll.get(tok);
      if (!tfTotal) continue;
      const idf = getIdf(tok);
      const qBoost = tfQ.get(tok) ? 1.35 : tfA.get(tok) ? 1.0 : 0.9;
      const num = tfTotal * (k1 + 1);
      const den = tfTotal + k1 * lenNorm;
      bm25Score += idf * (num / den) * qBoost;
    }
    score += Math.min(36, bm25Score * 2.4);

    // 3. Cosine TF-IDF similarity
    let dot = 0;
    let docNormSq = 0;
    for (const tok of combinedTokens) {
      const dw = (tfAll.get(tok) || 0) * getIdf(tok);
      docNormSq += dw * dw;
      const qw = queryVec.get(tok);
      if (qw) dot += qw * dw;
    }
    const cosine = docNormSq > 0 ? dot / (queryVecNorm * Math.sqrt(docNormSq)) : 0;
    score += cosine * 24;

    // 4. Character trigram similarity computed lazily for top candidate docs only (lakhs-scale memory safe)
    if (iqNorm.length >= 3) {
      const triQ = trigramSimilarity(qGrams, charTrigrams(iqNorm));
      const triA =
        contentPhrase.length >= 4
          ? trigramSimilarity(charTrigrams(contentPhrase), charTrigrams(iaNorm.slice(0, 220)))
          : 0;
      const tri = Math.max(triQ, triA * 0.85);
      if (tri >= 0.36) {
        score += tri * 24;
      }
    }

    // 5. Synonym + Stem + Fuzzy edit-distance concept overlap
    let matchedContentConcepts = 0;
    for (const rawTok of scoringTokens) {
      const tokAlts = Array.from(
        new Set([rawTok, stemKnowledgeToken(rawTok), ...expandTokenSynonyms(rawTok)]),
      ).filter((t) => t.length >= 2);

      let hit = false;
      let fuzzyHit = false;

      for (const alt of tokAlts) {
        if (tokenSet.has(alt)) {
          hit = true;
          break;
        }
        // Check substring containment inside normalized question/answer for inflected phrases
        if (alt.length >= 4 && (iqNorm.includes(alt) || iaNorm.includes(alt))) {
          hit = true;
          break;
        }
      }

      if (!hit && rawTok.length >= 4) {
        for (const cand of combinedTokens) {
          if (cand.length < 4 || KNOWLEDGE_STOPWORDS.has(cand)) continue;
          if (cand.includes(rawTok) || rawTok.includes(cand)) {
            fuzzyHit = true;
            break;
          }
          const maxDist = Math.max(rawTok.length, cand.length) >= 7 ? 2 : 1;
          if (Math.abs(rawTok.length - cand.length) <= maxDist && editDistance(rawTok, cand) <= maxDist) {
            fuzzyHit = true;
            break;
          }
        }
      }

      if (hit) {
        matchedContentConcepts += 1;
        score += 5.5;
      } else if (fuzzyHit) {
        matchedContentConcepts += 0.85;
        score += 4.5;
        if (matchedBy === 'bm25_tfidf') matchedBy = 'fuzzy_synonym';
      }
    }

    if (scoringTokens.length > 0) {
      const coverage = matchedContentConcepts / scoringTokens.length;
      score += coverage * 20;
    }

    // 6. Conversational context bonus (helps follow-ups like "उसकी राजधानी क्या है?" or "और उनके बारे में?")
    if (ctxTokens.length > 0) {
      let ctxOverlap = 0;
      for (const cTok of ctxTokens) {
        if (tokenSet.has(cTok) || item.category.toLowerCase().includes(cTok)) {
          ctxOverlap += 1;
        }
      }
      if (ctxOverlap > 0) {
        score += Math.min(18, ctxOverlap * 6.5);
        if (isReverseEntityHit === false && matchedContentConcepts === 0 && ctxOverlap >= 2) {
          matchedBy = 'context';
        }
      }
    }

    // Anti-hallucination precision gate: require at least minimal content or reverse/context evidence
    const hasEvidence =
      matchedBy === 'exact' ||
      isReverseEntityHit ||
      matchedContentConcepts >= 0.85 ||
      (cosine >= 0.25 && bm25Score >= 1.5);

    if (hasEvidence && score >= minScore) {
      results.push({ item, score: Math.round(score * 100) / 100, matchedBy });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

/**
 * Single best hit convenience wrapper (100% backward compatible).
 */
export function searchAiKnowledgeBase(
  rawQuery: string,
  items: CloudAiKnowledgeItem[],
  contextHint?: string,
  recentTurns?: Array<{ role: 'user' | 'assistant'; text: string }>,
): KnowledgeMatchResult | null {
  const hits = searchAiKnowledgeBaseMulti(rawQuery, items, {
    limit: 1,
    minScore: 18,
    contextHint,
    recentTurns,
  });
  return hits[0] ?? null;
}

/* =========================== Dataset Parsers =========================== */

function coerceEntryToItem(
  entry: unknown,
  sourceName: string,
  defaultCategory: string,
  contentType: AiKnowledgeContentType,
): CloudAiKnowledgeItem | null {
  if (typeof entry === 'string') {
    const clean = entry.trim();
    if (clean.length < 4) return null;
    const sep = clean.match(/^(.+?)\s*(?:=>|->|=)\s*(.+)$/);
    if (sep) {
      return buildKnowledgeItem({
        questionText: sep[1],
        answerText: sep[2],
        category: defaultCategory,
        sourceName,
        contentType,
      });
    }
    return buildKnowledgeItem({
      questionText: clean.split(/\s+/).slice(0, 8).join(' '),
      answerText: clean,
      category: defaultCategory,
      sourceName,
      contentType: 'knowledge',
    });
  }

  if (!entry || typeof entry !== 'object') return null;
  const obj = entry as Record<string, unknown>;
  const q = String(
    obj.question ?? obj.questionText ?? obj.q ?? obj.prompt ?? obj.title ?? obj.input ?? obj['प्रश्न'] ?? '',
  ).trim();
  const a = String(
    obj.answer ??
      obj.answerText ??
      obj.a ??
      obj.completion ??
      obj.response ??
      obj.content ??
      obj.text ??
      obj.output ??
      obj['उत्तर'] ??
      '',
  ).trim();
  if (a.length < 2) return null;

  const category = String(obj.category ?? obj.subject ?? defaultCategory ?? 'Dataset').trim() || 'Dataset';
  const kwRaw = obj.keywords ?? obj.keywordsText ?? obj.tags ?? '';
  const keywordsText = Array.isArray(kwRaw) ? kwRaw.map(String).join(', ') : String(kwRaw);

  return buildKnowledgeItem({
    questionText: q || a.split(/\s+/).slice(0, 8).join(' '),
    answerText: a,
    category,
    keywordsText,
    sourceName,
    contentType,
  });
}

export function parseJsonDataset(
  rawText: string,
  sourceName = 'dataset.json',
  defaultCategory = 'Dataset',
): CloudAiKnowledgeItem[] {
  const parsed = JSON.parse(rawText);
  const arr = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.items)
      ? parsed.items
      : Array.isArray(parsed?.data)
        ? parsed.data
        : [parsed];
  const out: CloudAiKnowledgeItem[] = [];
  for (const row of arr) {
    const item = coerceEntryToItem(row, sourceName, defaultCategory, 'dataset');
    if (item) out.push(item);
  }
  return out;
}

export function parseJsonlDataset(
  rawText: string,
  sourceName = 'dataset.jsonl',
  defaultCategory = 'Dataset',
): CloudAiKnowledgeItem[] {
  const out: CloudAiKnowledgeItem[] = [];
  const lines = rawText.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      const item = coerceEntryToItem(obj, sourceName, defaultCategory, 'dataset');
      if (item) out.push(item);
    } catch {
      // Skip malformed line gracefully
    }
  }
  return out;
}

/**
 * RFC-4180 aware CSV parser supporting quoted commas and multiline fields.
 */
export function parseCsvRows(rawText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < rawText.length; i += 1) {
    const ch = rawText[i];
    const next = rawText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(field.trim());
      field = '';
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function parseCsvDataset(
  rawText: string,
  sourceName = 'dataset.csv',
  defaultCategory = 'Dataset',
): CloudAiKnowledgeItem[] {
  const rows = parseCsvRows(rawText);
  if (rows.length === 0) return [];

  const firstLower = rows[0].map((c) => c.toLowerCase());
  const hasHeader = firstLower.some((c) =>
    ['question', 'q', 'prompt', 'answer', 'a', 'response', 'content', 'category', 'keywords', 'प्रश्न', 'उत्तर'].includes(c),
  );

  const findIdx = (names: string[], fallback: number): number => {
    if (!hasHeader) return fallback;
    const idx = firstLower.findIndex((h) => names.includes(h));
    return idx >= 0 ? idx : -1;
  };

  const qIdx = findIdx(['question', 'questiontext', 'q', 'prompt', 'title', 'input', 'प्रश्न'], 0);
  const aIdx = findIdx(['answer', 'answertext', 'a', 'response', 'completion', 'content', 'output', 'उत्तर'], 1);
  const cIdx = findIdx(['category', 'topic', 'subject'], 2);
  const kIdx = findIdx(['keywords', 'keywordstext', 'tags'], 3);

  const start = hasHeader ? 1 : 0;
  const out: CloudAiKnowledgeItem[] = [];

  for (let i = start; i < rows.length; i += 1) {
    const r = rows[i];
    const q = qIdx >= 0 ? (r[qIdx] || '') : '';
    const a = aIdx >= 0 ? (r[aIdx] || '') : '';
    if (a.trim().length < 2) continue;
    out.push(
      buildKnowledgeItem({
        questionText: q || a.split(/\s+/).slice(0, 8).join(' '),
        answerText: a,
        category: (cIdx >= 0 ? r[cIdx] : '') || defaultCategory,
        keywordsText: kIdx >= 0 ? (r[kIdx] || '') : '',
        sourceName,
        contentType: 'dataset',
      }),
    );
  }

  return out;
}

/**
 * Split long plain-text or PDF-extracted knowledge into clean searchable chunks (<= 1100 chars).
 */
export function chunkKnowledgeText(
  rawText: string,
  sourceName: string,
  category = 'Document',
  contentType: AiKnowledgeContentType = 'knowledge',
  maxChunkLen = 1000,
): CloudAiKnowledgeItem[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (cleaned.length < 4) return [];

  const paragraphs = cleaned.split(/\n\n+/);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;
    if ((current + '\n\n' + p).trim().length <= maxChunkLen) {
      current = (current ? `${current}\n\n${p}` : p).trim();
    } else {
      if (current) chunks.push(current);
      if (p.length <= maxChunkLen) {
        current = p;
      } else {
        for (let i = 0; i < p.length; i += maxChunkLen) {
          chunks.push(p.slice(i, i + maxChunkLen).trim());
        }
        current = '';
      }
    }
  }
  if (current) chunks.push(current);

  const baseTitle = sourceName.replace(/\.(pdf|txt|md|docx)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Document';

  return chunks
    .filter((c) => c.length >= 6)
    .map((chunk, idx) => {
      const firstLine = chunk.split(/\n/)[0].trim().slice(0, 120);
      const qTitle = chunks.length === 1 ? baseTitle : `${baseTitle} (${idx + 1}): ${firstLine.slice(0, 80)}`;
      return buildKnowledgeItem({
        questionText: qTitle,
        answerText: chunk,
        category,
        keywordsText: baseTitle,
        sourceName,
        contentType,
      });
    });
}

const Q_PREFIX_RE = /^(?:(?:\d+\s*[.):\-]\s*))?(?:q\d*|question|ques|प्रश्न|सवाल)\s*[:：\-–.]\s*(.*)$/i;
const A_PREFIX_RE = /^(?:a\d*|ans|answer|उत्तर|जवाब)\s*[:：\-–.]\s*(.*)$/i;

/**
 * Parse bulk pasted text supporting thousands of stacked or multi-line entries:
 * 1) "प्रश्न: ...\nउत्तर: ..." / "Q: ...\nA: ..." (supports multi-line questions & multi-line answers)
 * 2) Numbered pairs like "1. प्रश्न: ...\nउत्तर: ..."
 * 3) Single-line "Question = Answer", "Question => Answer", "Question -> Answer", "Question | Answer"
 * 4) Unstructured plain text paragraphs auto-chunked into clean searchable knowledge records
 */
export function parseDirectBulkText(
  rawText: string,
  sourceName = 'Direct Bulk Text',
  defaultCategory = 'Coaching',
  contentType: AiKnowledgeContentType = 'qa',
): CloudAiKnowledgeItem[] {
  const normalized = (rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (normalized.length < 4) return [];

  const out: CloudAiKnowledgeItem[] = [];
  const plainLines: string[] = [];
  const lines = normalized.split('\n');

  let currentQuestionLines: string[] | null = null;
  let currentAnswerLines: string[] | null = null;

  const flushQaPair = () => {
    if (!currentQuestionLines) return;
    const q = currentQuestionLines.join(' ').replace(/\s+/g, ' ').trim();
    const a = currentAnswerLines ? currentAnswerLines.join('\n').trim() : '';
    currentQuestionLines = null;
    currentAnswerLines = null;

    if (q.length >= 2 && a.length >= 2) {
      out.push(
        buildKnowledgeItem({
          questionText: q,
          answerText: a,
          category: defaultCategory,
          sourceName,
          contentType,
        }),
      );
    } else if (q.length >= 6) {
      plainLines.push(q);
    }
  };

  const flushPlain = () => {
    const joined = plainLines.join('\n').trim();
    plainLines.length = 0;
    if (joined.length >= 6) {
      out.push(...chunkKnowledgeText(joined, sourceName, defaultCategory, contentType === 'pdf' ? 'pdf' : 'knowledge', 1000));
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      if (currentAnswerLines && currentAnswerLines.length > 0) {
        // Blank line closes the current Q&A block cleanly so following paragraphs stay separate
        flushQaPair();
      } else if (currentQuestionLines && !currentAnswerLines) {
        // Blank line between Q: and A: — wait for A: line
      } else if (plainLines.length > 0 && plainLines[plainLines.length - 1] !== '') {
        plainLines.push('');
      }
      continue;
    }

    const qMatch = line.match(Q_PREFIX_RE);
    if (qMatch) {
      flushQaPair();
      flushPlain();
      const firstQPart = qMatch[1].trim();
      currentQuestionLines = firstQPart ? [firstQPart] : [];
      currentAnswerLines = null;
      continue;
    }

    const aMatch = line.match(A_PREFIX_RE);
    if (aMatch && currentQuestionLines !== null) {
      const firstAPart = aMatch[1].trim();
      currentAnswerLines = firstAPart ? [firstAPart] : [];
      continue;
    }

    // Inline separator (Question => Answer / -> / = / |) when not currently reading a multi-line A:
    if (currentQuestionLines === null && currentAnswerLines === null) {
      const sepMatch = line.match(/^(.+?)\s*(?:=>|->|\||=)\s*(.+)$/);
      if (sepMatch && sepMatch[1].trim().length >= 2 && sepMatch[2].trim().length >= 2) {
        flushPlain();
        out.push(
          buildKnowledgeItem({
            questionText: sepMatch[1].trim(),
            answerText: sepMatch[2].trim(),
            category: defaultCategory,
            sourceName,
            contentType,
          }),
        );
        continue;
      }
    }

    if (currentAnswerLines !== null) {
      currentAnswerLines.push(line);
      continue;
    }

    if (currentQuestionLines !== null) {
      // Line right after `प्रश्न:` without explicit `उत्तर:` prefix — if already have Q text ending in `?` or `।`, treat as answer
      const prevQ = currentQuestionLines.join(' ');
      if (prevQ.length >= 4 && /[?？।]$/.test(prevQ)) {
        currentAnswerLines = [line];
      } else if (currentQuestionLines.length === 0) {
        currentQuestionLines.push(line);
      } else {
        currentAnswerLines = [line];
      }
      continue;
    }

    plainLines.push(line);
  }

  flushQaPair();
  flushPlain();
  return out;
}

/**
 * Non-blocking chunked bulk text parser for lakhs-scale datasets (yields every 2,500 lines).
 */
export async function parseDirectBulkTextAsync(
  rawText: string,
  sourceName = 'Direct Bulk Text',
  defaultCategory = 'Coaching',
  contentType: AiKnowledgeContentType = 'qa',
  onProgress?: (parsedLines: number, totalLines: number) => void,
): Promise<CloudAiKnowledgeItem[]> {
  const normalized = (rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (normalized.length < 4) return [];

  const out: CloudAiKnowledgeItem[] = [];
  const plainLines: string[] = [];
  const lines = normalized.split('\n');

  let currentQuestionLines: string[] | null = null;
  let currentAnswerLines: string[] | null = null;

  const flushQaPair = () => {
    if (!currentQuestionLines) return;
    const q = currentQuestionLines.join(' ').replace(/\s+/g, ' ').trim();
    const a = currentAnswerLines ? currentAnswerLines.join('\n').trim() : '';
    currentQuestionLines = null;
    currentAnswerLines = null;

    if (q.length >= 2 && a.length >= 2) {
      out.push(
        buildKnowledgeItem({
          questionText: q,
          answerText: a,
          category: defaultCategory,
          sourceName,
          contentType,
        }),
      );
    } else if (q.length >= 6) {
      plainLines.push(q);
    }
  };

  const flushPlain = () => {
    const joined = plainLines.join('\n').trim();
    plainLines.length = 0;
    if (joined.length >= 6) {
      out.push(...chunkKnowledgeText(joined, sourceName, defaultCategory, contentType === 'pdf' ? 'pdf' : 'knowledge', 1000));
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();

    if (!line) {
      if (currentAnswerLines && currentAnswerLines.length > 0) {
        flushQaPair();
      } else if (currentQuestionLines && !currentAnswerLines) {
        // wait for answer line
      } else if (plainLines.length > 0 && plainLines[plainLines.length - 1] !== '') {
        plainLines.push('');
      }
    } else {
      const qMatch = line.match(Q_PREFIX_RE);
      if (qMatch) {
        flushQaPair();
        flushPlain();
        const firstQPart = qMatch[1].trim();
        currentQuestionLines = firstQPart ? [firstQPart] : [];
        currentAnswerLines = null;
      } else {
        const aMatch = line.match(A_PREFIX_RE);
        if (aMatch && currentQuestionLines !== null) {
          const firstAPart = aMatch[1].trim();
          currentAnswerLines = firstAPart ? [firstAPart] : [];
        } else if (currentQuestionLines === null && currentAnswerLines === null) {
          const sepMatch = line.match(/^(.+?)\s*(?:=>|->|\||=)\s*(.+)$/);
          if (sepMatch && sepMatch[1].trim().length >= 2 && sepMatch[2].trim().length >= 2) {
            flushPlain();
            out.push(
              buildKnowledgeItem({
                questionText: sepMatch[1].trim(),
                answerText: sepMatch[2].trim(),
                category: defaultCategory,
                sourceName,
                contentType,
              }),
            );
          } else {
            plainLines.push(line);
          }
        } else if (currentAnswerLines !== null) {
          currentAnswerLines.push(line);
        } else if (currentQuestionLines !== null) {
          if (currentQuestionLines.length === 0) {
            currentQuestionLines.push(line);
          } else {
            currentAnswerLines = [line];
          }
        }
      }
    }

    if (i > 0 && i % 2500 === 0) {
      onProgress?.(i, lines.length);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  flushQaPair();
  flushPlain();
  onProgress?.(lines.length, lines.length);
  return out;
}

/**
 * Automatically chooses structured Q&A parsing when text contains Q&A markers (`प्रश्न:` / `Q:` / `=>`)
 * or paragraph chunking for long articles/documents.
 */
export function parseSmartTextDataset(
  rawText: string,
  sourceName: string,
  defaultCategory = 'Document',
  contentType: AiKnowledgeContentType = 'knowledge',
): CloudAiKnowledgeItem[] {
  const hasQaStructure =
    /(?:^|\n)\s*(?:\d+\s*[.):\-]\s*)?(?:प्रश्न|सवाल|q\d*|question)\s*[:：\-–.]/im.test(rawText) ||
    /(?:^|\n)[^\n]{3,}\s*(?:=>|->)\s*[^\n]{2,}/m.test(rawText) ||
    /(?:^|\n)[^=\n]{2,}\s*=\s*[^=\n]{2,}/m.test(rawText);

  if (hasQaStructure) {
    const parsed = parseDirectBulkText(rawText, sourceName, defaultCategory, contentType);
    if (parsed.length > 0) return parsed;
  }
  return chunkKnowledgeText(rawText, sourceName, defaultCategory, contentType, 1000);
}

/**
 * Parse a backup dataset (JSON or CSV) for non-destructive restoration.
 */
export function parseBackupRestoreDataset(
  rawText: string,
  fileName = 'backup.json',
  defaultCategory = 'Custom',
): CloudAiKnowledgeItem[] {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return [];
  if (fileName.toLowerCase().endsWith('.csv') && !trimmed.startsWith('[') && !trimmed.startsWith('{')) {
    return parseCsvDataset(trimmed, fileName, defaultCategory);
  }
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    return parseJsonDataset(trimmed, fileName, defaultCategory);
  }
  if (trimmed.includes('\n')) {
    const jsonl = parseJsonlDataset(trimmed, fileName, defaultCategory);
    if (jsonl.length > 0) return jsonl;
  }
  return parseCsvDataset(trimmed, fileName, defaultCategory);
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function extractTextFromWordXml(xmlText: string): string {
  const withBreaks = xmlText
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<w:tab[^>]*\/>/g, ' ')
    .replace(/<\/w:tc>/g, ' ')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<[^>]+>/g, '');

  return decodeXmlEntities(withBreaks)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Pure-JS DOCX parser using fflate ZIP extraction + WordprocessingML `<w:p>` paragraph decoding.
 * Works offline in all browsers and Node.js without external APIs or native dependencies.
 */
export function extractDocxTextFromBuffer(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const files = unzipSync(bytes);
  const decoder = new TextDecoder('utf-8');
  const sections: string[] = [];

  const mainXml = files['word/document.xml'];
  if (mainXml) {
    const text = extractTextFromWordXml(decoder.decode(mainXml));
    if (text) sections.push(text);
  }

  const extras = Object.keys(files)
    .filter((name) => /^word\/(header|footer|footnotes)\d*\.xml$/i.test(name))
    .sort();
  for (const name of extras) {
    const extraText = extractTextFromWordXml(decoder.decode(files[name]));
    if (extraText) sections.push(extraText);
  }

  return sections.join('\n\n').trim();
}

export async function extractDocxTextFromFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  return extractDocxTextFromBuffer(buf);
}

/**
 * Extract real readable text from an uploaded PDF file in the browser via pdfjs-dist.
 */
export async function extractPdfTextFromFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const pdfjs = await import('pdfjs-dist');
  try {
    const workerModule = await import('pdfjs-dist/build/pdf.worker.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
  } catch {
    pdfjs.GlobalWorkerOptions.workerSrc = '';
  }

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) });
  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 250);
  const pageTexts: string[] = [];

  for (let p = 1; p <= maxPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? String(item.str) : ''))
      .filter(Boolean);
    const pageStr = strings.join(' ').replace(/\s+/g, ' ').trim();
    if (pageStr) pageTexts.push(pageStr);
  }

  return pageTexts.join('\n\n');
}

/* =========================== Export Helpers =========================== */

export function exportKnowledgeAsJson(items: CloudAiKnowledgeItem[]): string {
  return JSON.stringify(
    items.map((x) => ({
      question: x.questionText,
      answer: x.answerText,
      category: x.category,
      keywords: x.keywordsText,
      source: x.sourceName,
      type: x.contentType,
    })),
    null,
    2,
  );
}

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function exportKnowledgeAsCsv(items: CloudAiKnowledgeItem[]): string {
  const lines = ['question,answer,category,keywords,source,type'];
  for (const x of items) {
    lines.push(
      [
        escapeCsvCell(x.questionText),
        escapeCsvCell(x.answerText),
        escapeCsvCell(x.category),
        escapeCsvCell(x.keywordsText),
        escapeCsvCell(x.sourceName),
        escapeCsvCell(x.contentType),
      ].join(','),
    );
  }
  return lines.join('\n');
}

/* =========================== Delta Sync & IndexedDB Cache =========================== */

export function loadAiKnowledgeLastSyncIso(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = localStorage.getItem(LAST_SYNC_STORAGE_KEY);
    return raw && Date.parse(raw) > 0 ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function saveAiKnowledgeLastSyncIso(iso: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (iso && Date.parse(iso) > 0) {
      localStorage.setItem(LAST_SYNC_STORAGE_KEY, iso);
    }
  } catch {
    // ignore storage errors
  }
}

export function computeLatestKnowledgeTimestamp(items: CloudAiKnowledgeItem[]): string | undefined {
  let latest = '';
  for (const x of items) {
    if (x.updatedAt && x.updatedAt > latest) {
      latest = x.updatedAt;
    }
  }
  return latest || undefined;
}

function openKnowledgeDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadCachedAiKnowledge(): Promise<CloudAiKnowledgeItem[]> {
  const db = await openKnowledgeDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as CloudAiKnowledgeItem[]) : [];
        resolve(rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveCachedAiKnowledgeBulk(items: CloudAiKnowledgeItem[]): Promise<void> {
  if (!items || items.length === 0) return;
  const db = await openKnowledgeDb();
  if (!db) return;
  const BATCH_SIZE = 1000;
  for (let start = 0; start < items.length; start += BATCH_SIZE) {
    const slice = items.slice(start, start + BATCH_SIZE);
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        for (const item of slice) {
          store.put(item);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export async function deleteCachedAiKnowledge(id: string): Promise<void> {
  const db = await openKnowledgeDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function mergeKnowledgeLists(
  cloudItems: CloudAiKnowledgeItem[],
  cachedItems: CloudAiKnowledgeItem[],
): CloudAiKnowledgeItem[] {
  const map = new Map<string, CloudAiKnowledgeItem>();
  for (const item of cachedItems) map.set(item.id, item);
  for (const item of cloudItems) map.set(item.id, item);
  return Array.from(map.values())
    .filter((x) => x.active !== false)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

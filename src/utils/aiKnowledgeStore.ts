import type { AiKnowledgeContentType, CloudAiKnowledgeItem } from './firebaseClient';
import { extractMemoryKeywords } from './assistantMemory';

export type { AiKnowledgeContentType, CloudAiKnowledgeItem };

const IDB_NAME = 'acc_ai_knowledge_idb_v1';
const IDB_STORE = 'items';
const IDB_VERSION = 1;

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

/**
 * Collapse excessive repeated characters (e.g. "hellloooo" -> "hello", "feeeesss" -> "fees")
 * while keeping normal double letters (e.g. "good", "fees", "book").
 */
export function collapseExtraLetters(input: string): string {
  return input
    .replace(/([a-z])\1{2,}/gi, '$1$1')
    .replace(/([\u0900-\u097F])\1{2,}/g, '$1$1');
}

export function normalizeForKnowledge(input: string): string {
  return collapseExtraLetters(input.toLowerCase())
    .replace(/[?!.,।;:'"()[\]{}\\/|`~^*_+=<>-]+/g, ' ')
    .replace(/\bramouli\b|\bramoli\b|\bramaulii\b/g, 'ramauli')
    .replace(/\bsurinder\b|\bsurr?endr\b|\bsurr?endra\b|\bsurandra\b|\bsurr?endar\b|\bsurndra\b|\bsurendara\b/g, 'surendra')
    .replace(/सुरेन्द्र/g, 'सुरेंद्र')
    .replace(/\bhari\s+om\b/g, 'hariom')
    .replace(/\bfee+s+\b|\bfess+\b|\bfis+\b|\bphiss?\b|\bshulk\b|शुल्क|फीस/g, 'fees')
    .replace(/\btim+i?ng+s?\b|\btyming\b|\btimng\b|\btime\s*table\b|समय|टाइमिंग/g, 'timing')
    .replace(/\badm+is+i?o+n\b|\badmison\b|\badmishn\b|दाखिला|प्रवेश/g, 'admission')
    .replace(/\bsyl+a+b+u+s+\b|\bsilebas\b|पाठ्यक्रम/g, 'syllabus')
    .replace(/\bex+a+m+s?\b|\bpari+ksha\b|परीक्षा|एग्जाम/g, 'exam')
    .replace(/\bteach+e+r+s?\b|\bsir\b|\bguru\b|शिक्षक|सर/g, 'teacher')
    .replace(/\bcontac+t+\b|\bnum+b+e+r+\b|\bmobil+e+\b|संपर्क|नंबर/g, 'contact')
    .replace(/\badd?res+s?\b|\blo+ca+ti+on\b|पता/g, 'address')
    .replace(/\s+/g, ' ')
    .trim();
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
}): CloudAiKnowledgeItem {
  const questionText = input.questionText.trim().slice(0, 500);
  const answerText = input.answerText.trim().slice(0, 8000);
  const autoKeywords = extractMemoryKeywords(`${questionText} ${input.keywordsText || ''} ${answerText.slice(0, 500)}`);
  const mergedKeywords = Array.from(
    new Set(
      [
        ...(input.keywordsText || '')
          .split(/[,\s]+/)
          .map((s) => s.trim().toLowerCase())
          .filter((s) => s.length >= 2),
        ...autoKeywords,
      ],
    ),
  )
    .join(' ')
    .slice(0, 800);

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
  const seen = new Set<string>(existing.map((e) => e.normalizedHash || computeKnowledgeHash(e.questionText, e.answerText)));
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
}

interface IndexedKnowledgeDoc {
  item: CloudAiKnowledgeItem;
  iqNorm: string;
  iaNorm: string;
  combinedTokens: string[];
  tokenSet: Set<string>;
  qGrams: Set<string>;
}

interface KnowledgeSearchIndex {
  docs: IndexedKnowledgeDoc[];
  postings: Map<string, number[]>;
}

const knowledgeIndexCache = new WeakMap<CloudAiKnowledgeItem[], KnowledgeSearchIndex>();

export function buildKnowledgeSearchIndex(items: CloudAiKnowledgeItem[]): KnowledgeSearchIndex {
  const cached = knowledgeIndexCache.get(items);
  if (cached) return cached;

  const docs: IndexedKnowledgeDoc[] = [];
  const postings = new Map<string, number[]>();

  for (const item of items) {
    if (!item.active) continue;
    const iqNorm = normalizeForKnowledge(item.questionText);
    const iaNorm = normalizeForKnowledge(item.answerText.slice(0, 600));
    const ikNorm = normalizeForKnowledge(item.keywordsText);
    const combinedTokens = Array.from(
      new Set(`${iqNorm} ${ikNorm} ${iaNorm.slice(0, 260)}`.split(/\s+/).filter((w) => w.length >= 2)),
    );
    const idx = docs.length;
    docs.push({
      item,
      iqNorm,
      iaNorm,
      combinedTokens,
      tokenSet: new Set(combinedTokens),
      qGrams: charTrigrams(iqNorm),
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

  const index = { docs, postings };
  knowledgeIndexCache.set(items, index);
  return index;
}

const KNOWLEDGE_STOPWORDS = new Set([
  'kya', 'hai', 'hain', 'hota', 'hoti', 'hote', 'kaise', 'kab', 'kahan', 'kaun', 'kis', 'kisi',
  'kitna', 'kitni', 'kitne', 'ka', 'ke', 'ki', 'ko', 'se', 'me', 'mein', 'par', 'pe', 'aur',
  'ya', 'to', 'toh', 'bhi', 'ek', 'ye', 'yeh', 'wo', 'woh', 'is', 'are', 'am', 'was', 'were',
  'what', 'when', 'where', 'who', 'which', 'how', 'why', 'the', 'for', 'of', 'in', 'on', 'to',
  'do', 'does', 'did', 'can', 'will', 'please', 'batao', 'bataiye', 'bataye', 'ji', 'sir',
  'क्या', 'है', 'हैं', 'होता', 'होती', 'होते', 'कैसे', 'कब', 'कहाँ', 'कौन', 'कितना', 'कितनी',
  'का', 'के', 'की', 'को', 'से', 'में', 'पर', 'और', 'या', 'तो', 'भी', 'एक', 'यह', 'वह',
]);

/**
 * Multi-signal semantic + fuzzy + synonym + trigram search across thousands of trained records.
 * Uses a WeakMap-cached inverted token index + IDF weighting to evaluate large datasets in milliseconds.
 */
export function searchAiKnowledgeBase(
  rawQuery: string,
  items: CloudAiKnowledgeItem[],
  contextHint?: string,
): KnowledgeMatchResult | null {
  if (!items || items.length === 0) return null;

  const qNorm = normalizeForKnowledge(rawQuery);
  if (qNorm.length < 2) return null;

  const expandedTokens = extractMemoryKeywords(qNorm);
  const rawTokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
  const contentTokens = rawTokens.filter((t) => !KNOWLEDGE_STOPWORDS.has(t));
  const scoringTokens = contentTokens.length > 0 ? contentTokens : rawTokens;
  const qTokens = Array.from(new Set([...scoringTokens, ...expandedTokens.slice(0, 18)]));
  const qGrams = charTrigrams(qNorm);
  const ctxNorm = contextHint ? normalizeForKnowledge(contextHint) : '';

  const index = buildKnowledgeSearchIndex(items);
  const { docs, postings } = index;
  if (docs.length === 0) return null;

  // Compute inverse document frequency for weighted matching
  const tokenWeight = (tok: string): number => {
    if (KNOWLEDGE_STOPWORDS.has(tok)) return 0.25;
    const df = postings.get(tok)?.length || 0;
    return Math.min(4.2, Math.max(1.0, Math.log(1 + docs.length / (1 + df))));
  };

  // Candidate pre-selection via inverted postings when knowledge base is large
  const candidateCounts = new Map<number, number>();
  for (const tok of qTokens) {
    const exactList = postings.get(tok);
    if (exactList) {
      const w = tokenWeight(tok);
      for (const docIdx of exactList) {
        candidateCounts.set(docIdx, (candidateCounts.get(docIdx) || 0) + w);
      }
    }
  }

  let candidateIndices: number[];
  if (docs.length <= 250) {
    candidateIndices = docs.map((_, i) => i);
  } else {
    // Include fuzzy/prefix token postings if direct overlap is sparse
    if (candidateCounts.size < 40) {
      for (const tok of scoringTokens) {
        if (tok.length < 4 || KNOWLEDGE_STOPWORDS.has(tok)) continue;
        const prefix = tok.slice(0, 3);
        for (const [vocabTok, docList] of postings.entries()) {
          if (vocabTok.startsWith(prefix) || vocabTok.includes(tok)) {
            for (const docIdx of docList) {
              candidateCounts.set(docIdx, (candidateCounts.get(docIdx) || 0) + 0.6);
            }
          }
        }
      }
    }
    const ranked = Array.from(candidateCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 320)
      .map(([docIdx]) => docIdx);
    candidateIndices =
      ranked.length >= 20
        ? ranked
        : Array.from(new Set([...ranked, ...docs.slice(0, 200).map((_, i) => i)]));
  }

  let best: KnowledgeMatchResult | null = null;

  for (const docIdx of candidateIndices) {
    const docEntry = docs[docIdx];
    const { item, iqNorm, iaNorm, combinedTokens, tokenSet, qGrams: itemGrams } = docEntry;

    let score = 0;

    // 1. Exact or strong substring match against the stored question / answer
    if (iqNorm.length >= 4) {
      if (qNorm === iqNorm) score += 62;
      else if (qNorm.includes(iqNorm) || iqNorm.includes(qNorm)) score += 34;
    } else if (iaNorm.length >= 6 && iaNorm.includes(qNorm)) {
      score += 24;
    }

    // 2. Character trigram similarity (catches Devanagari matra typos & partial Hinglish)
    if (iqNorm.length >= 3) {
      const tri = trigramSimilarity(qGrams, itemGrams);
      if (tri >= 0.42) score += tri * 26;
    }

    // 3. IDF-weighted token & typo-tolerant edit-distance overlap
    let matchedContent = 0;
    for (const tok of rawTokens) {
      const isStop = KNOWLEDGE_STOPWORDS.has(tok);
      const w = tokenWeight(tok);
      if (tokenSet.has(tok)) {
        if (!isStop) matchedContent += 1;
        score += isStop ? 1.5 : (iqNorm.includes(tok) ? 8 : 6) * w;
        continue;
      }
      if (!isStop && tok.length >= 4) {
        let fuzzyFound = false;
        for (const cand of combinedTokens) {
          if (cand.length < 4 || KNOWLEDGE_STOPWORDS.has(cand)) continue;
          if (cand.includes(tok) || tok.includes(cand)) {
            fuzzyFound = true;
            break;
          }
          const maxDist = Math.max(tok.length, cand.length) >= 7 ? 2 : 1;
          if (Math.abs(tok.length - cand.length) <= maxDist && editDistance(tok, cand) <= maxDist) {
            fuzzyFound = true;
            break;
          }
        }
        if (fuzzyFound) {
          matchedContent += 1;
          score += 7.5;
        }
      }
    }

    // 4. Expanded synonym match bonus
    let synBonus = 0;
    for (const syn of qTokens) {
      if (!KNOWLEDGE_STOPWORDS.has(syn) && tokenSet.has(syn) && !rawTokens.includes(syn)) {
        synBonus += 4;
      }
    }
    score += Math.min(synBonus, 16);

    // 5. Coverage ratio bonus & gentle context continuity
    if (scoringTokens.length > 0) {
      const coverage = matchedContent / scoringTokens.length;
      score += coverage * 18;
    }
    if (ctxNorm && (item.category.toLowerCase().includes(ctxNorm) || iqNorm.includes(ctxNorm))) {
      score += 4;
    }

    if (score >= 18 && (!best || score > best.score)) {
      best = { item, score };
    }
  }

  return best;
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
    obj.question ?? obj.questionText ?? obj.q ?? obj.prompt ?? obj.title ?? obj.input ?? '',
  ).trim();
  const a = String(
    obj.answer ?? obj.answerText ?? obj.a ?? obj.completion ?? obj.response ?? obj.content ?? obj.text ?? obj.output ?? '',
  ).trim();
  if (a.length < 2) return null;

  const category = String(obj.category ?? defaultCategory ?? 'Dataset').trim() || 'Dataset';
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
    ['question', 'q', 'prompt', 'answer', 'a', 'response', 'content', 'category', 'keywords'].includes(c),
  );

  const findIdx = (names: string[], fallback: number): number => {
    if (!hasHeader) return fallback;
    const idx = firstLower.findIndex((h) => names.includes(h));
    return idx >= 0 ? idx : -1;
  };

  const qIdx = findIdx(['question', 'questiontext', 'q', 'prompt', 'title', 'input'], 0);
  const aIdx = findIdx(['answer', 'answertext', 'a', 'response', 'completion', 'content', 'output'], 1);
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

  const baseTitle = sourceName.replace(/\.(pdf|txt|md)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Document';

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

/**
 * Parse direct bulk text input supporting:
 * 1) "Question = Answer", "Question => Answer", or "Question -> Answer" lines
 * 2) "Q: ... \n A: ..." or "प्रश्न: ... \n उत्तर: ..." blocks
 * 3) Long plain paragraphs auto-chunked safely into knowledge entries
 */
export function parseDirectBulkText(
  rawText: string,
  sourceName = 'Direct Bulk Text',
  defaultCategory = 'Coaching',
): CloudAiKnowledgeItem[] {
  const normalized = (rawText || '').replace(/\r\n/g, '\n').trim();
  if (normalized.length < 4) return [];

  const out: CloudAiKnowledgeItem[] = [];
  const plainLines: string[] = [];
  const lines = normalized.split('\n');

  let pendingQuestion: string | null = null;

  const flushPlain = () => {
    const joined = plainLines.join('\n').trim();
    plainLines.length = 0;
    if (joined.length >= 6) {
      out.push(...chunkKnowledgeText(joined, sourceName, defaultCategory, 'knowledge', 1000));
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (pendingQuestion !== null) {
        pendingQuestion = null;
      }
      if (plainLines.length > 0 && plainLines[plainLines.length - 1] !== '') {
        plainLines.push('');
      }
      continue;
    }

    // Q: / Question: / प्रश्न:
    const qMatch = line.match(/^(?:q|question|ques|प्रश्न)\s*[:.-]\s*(.+)$/i);
    if (qMatch) {
      flushPlain();
      pendingQuestion = qMatch[1].trim();
      continue;
    }

    // A: / Answer: / उत्तर:
    const aMatch = line.match(/^(?:a|ans|answer|उत्तर|जवाब)\s*[:.-]\s*(.+)$/i);
    if (aMatch && pendingQuestion) {
      out.push(
        buildKnowledgeItem({
          questionText: pendingQuestion,
          answerText: aMatch[1].trim(),
          category: defaultCategory,
          sourceName,
          contentType: 'qa',
        }),
      );
      pendingQuestion = null;
      continue;
    }

    // Single-line Question = Answer / => / ->
    const sepMatch = line.match(/^(.+?)\s*(?:=>|->|=)\s*(.+)$/);
    if (sepMatch && sepMatch[1].trim().length >= 2 && sepMatch[2].trim().length >= 2) {
      flushPlain();
      pendingQuestion = null;
      out.push(
        buildKnowledgeItem({
          questionText: sepMatch[1].trim(),
          answerText: sepMatch[2].trim(),
          category: defaultCategory,
          sourceName,
          contentType: 'qa',
        }),
      );
      continue;
    }

    if (pendingQuestion) {
      out.push(
        buildKnowledgeItem({
          questionText: pendingQuestion,
          answerText: line,
          category: defaultCategory,
          sourceName,
          contentType: 'qa',
        }),
      );
      pendingQuestion = null;
      continue;
    }

    plainLines.push(line);
  }

  flushPlain();
  return out;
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

/**
 * Extract real readable text from an uploaded PDF file in the browser via pdfjs-dist.
 */
export async function extractPdfTextFromFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const pdfjs = await import('pdfjs-dist');
  // Use matching CDN worker URL only when needed; fall back to fake worker if offline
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

/* =========================== IndexedDB Cache =========================== */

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
  const db = await openKnowledgeDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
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

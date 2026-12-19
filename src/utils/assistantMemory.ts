export interface LearnedFact {
  id: string;
  factText: string;
  questionHint: string;
  keywordsText: string;
  createdAt: string;
}

const STORAGE_KEY = 'acc_assistant_learned_facts_v1';

// Cross-script synonym groups so Hindi/Hinglish/English questions match learned facts seamlessly
const SYNONYM_GROUPS: string[][] = [
  ['सुरेंद्र', 'सुरेन्द्र', 'surendra', 'surinder', 'surendar'],
  ['सर', 'sir'],
  ['हरिओम', 'hariom', 'hari'],
  ['पापा', 'पिता', 'पिताजी', 'बाबूजी', 'फादर', 'papa', 'pita', 'pitaji', 'father', 'dad', 'bapu'],
  ['माँ', 'माता', 'माताजी', 'मम्मी', 'मदर', 'maa', 'mata', 'mataji', 'mummy', 'mother', 'mom'],
  ['भाई', 'भैया', 'ब्रदर', 'bhai', 'bhaiya', 'brother'],
  ['बहन', 'दीदी', 'सिस्टर', 'behen', 'bahan', 'didi', 'sister'],
  ['दादा', 'दादाजी', 'dada', 'dadaji', 'grandfather'],
  ['पत्नी', 'वाइफ', 'मैडम', 'patni', 'wife', 'madam'],
  ['बेटा', 'पुत्र', 'beta', 'putra', 'son'],
  ['बेटी', 'पुत्री', 'beti', 'putri', 'daughter'],
  ['दोस्त', 'मित्र', 'dost', 'mitra', 'friend'],
  ['घर', 'निवास', 'पता', 'गांव', 'गाँव', 'ghar', 'pata', 'gaon', 'village', 'address', 'home'],
  ['रामौली', 'ramoli', 'ramouli', 'ramauli'],
  ['दरभंगा', 'darbhanga'],
  ['बिहार', 'bihar'],
  ['जन्मदिन', 'बर्थडे', 'जन्म', 'janmdin', 'birthday', 'born', 'janm'],
  ['समय', 'टाइमिंग', 'टाइम', 'खुलने', 'खुलता', 'खुलती', 'बंद', 'time', 'timing', 'open', 'close', 'samay'],
  ['फीस', 'शुल्क', 'पैसा', 'रुपये', 'fee', 'fees', 'shulk', 'paisa', 'rupees'],
  ['फोन', 'मोबाइल', 'नंबर', 'कॉल', 'phone', 'mobile', 'number', 'call', 'whatsapp'],
  ['छुट्टी', 'अवकाश', 'बंद', 'रविवार', 'holiday', 'chhutti', 'sunday'],
  ['बैच', 'batch', 'class', 'कक्षा'],
  ['नाम', 'naam', 'name'],
  ['उम्र', 'साल', 'उमर', 'age', 'umr', 'umar'],
  ['स्कूल', 'विद्यालय', 'school'],
  ['कॉलेज', 'महाविद्यालय', 'college'],
  ['विषय', 'subject', 'vishay'],
  ['कोचिंग', 'संस्थान', 'coaching', 'advice', 'एडवाइस'],
  ['नोट्स', 'notes', 'note'],
  ['प्रधानमंत्री', 'पीएम', 'pradhanmantri', 'pm', 'prime'],
  ['मुख्यमंत्री', 'सीएम', 'mukhyamantri', 'cm'],
  ['राष्ट्रपति', 'rashtrapati', 'president'],
];

const STOP_WORDS = new Set([
  'है', 'हैं', 'था', 'थे', 'थी', 'हूँ', 'हो', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'और', 'या', 'भी',
  'तो', 'ही', 'ने', 'कि', 'यह', 'वह', 'ये', 'वे', 'इस', 'उस', 'इन', 'उन', 'एक', 'जो', 'कर', 'किया', 'करते',
  'क्या', 'कौन', 'कब', 'कहाँ', 'कहा', 'कैसे', 'कितना', 'कितने', 'कितनी', 'क्यों', 'बताओ', 'बताइए', 'बताएं',
  'नाम', 'वाला', 'वाले', 'वाली', 'अपना', 'अपने', 'उसका', 'उनका', 'मेरा', 'मेरी', 'तुम', 'आप', 'हम', 'श्री',
  'hai', 'hain', 'tha', 'the', 'thi', 'hun', 'ho', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein', 'main', 'par',
  'aur', 'ya', 'bhi', 'to', 'hi', 'ne', 'ye', 'wo', 'woh', 'is', 'us', 'ek', 'jo', 'kya', 'kaun', 'kon', 'kab',
  'kaha', 'kahan', 'kaise', 'kitna', 'kitne', 'kyu', 'kyon', 'batao', 'bataiye', 'naam', 'name', 'what', 'who',
  'where', 'when', 'how', 'why', 'tell', 'please', 'pls', 'ji', 'shri', 'mr', 'mrs', 'his', 'her', 'their',
  'are', 'was', 'were', 'the', 'for', 'and', 'with', 'about', 'from', 'that', 'this', 'dot', 'save', 'advice',
]);

function normalizeForMemory(input: string): string {
  return input
    .toLowerCase()
    .replace(/[?!.,।;:'"()[\]{}]/g, ' ')
    .replace(/\bramouli\b|\bramoli\b|\bramaulii\b/g, 'ramauli')
    .replace(/\bsurinder\b|\bsurendr\b|\bsurandra\b|\bsurendar\b/g, 'surendra')
    .replace(/\bsurendra\b/g, 'सुरेंद्र')
    .replace(/सुरेन्द्र/g, 'सुरेंद्र')
    .replace(/\bhari\s+om\b/g, 'hariom')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandTokenSynonyms(token: string): string[] {
  const results = new Set<string>([token]);
  for (const group of SYNONYM_GROUPS) {
    if (group.includes(token)) {
      for (const word of group) {
        results.add(word);
      }
    }
  }
  return Array.from(results);
}

export function extractMemoryKeywords(text: string): string[] {
  const norm = normalizeForMemory(text);
  const rawTokens = norm.split(/\s+/).filter((w) => w.length >= 2);
  const out = new Set<string>();

  for (const tok of rawTokens) {
    if (STOP_WORDS.has(tok)) continue;
    out.add(tok);
    for (const syn of expandTokenSynonyms(tok)) {
      if (syn.length >= 2 && !STOP_WORDS.has(syn)) {
        out.add(syn);
      }
    }
  }

  return Array.from(out).slice(0, 32);
}

/**
 * Detects `advice.ai.save` and common voice-typed variants like
 * `advice.ay dot sev`, `advice ai save`, `advice dot ai dot save`, `इसे सेव करो`.
 */
export function parseSaveCommand(rawText: string): {
  isSaveCommand: boolean;
  inlineFact: string;
} {
  const cleaned = rawText.trim();
  const patterns: RegExp[] = [
    /(?:advice\s*(?:\.|dot)?\s*(?:ai|ay|a\.?i\.?)\s*(?:\.|dot)?\s*(?:save|sev|सेव))/gi,
    /(?:सेव|save)\s*(?:करो|कर दो|कर लीजिए|कर लो)?\s*(?:advice\s*(?:\.|dot)?\s*(?:ai|ay))/gi,
    /^(?:इसे|यह जानकारी|ये जानकारी|यह बात|ये बात|इस जानकारी को)\s*(?:सेव|याद)\s*(?:करो|कर लो|कर दो|रखो|रख लो|कर लीजिए)[।.!\s]*$/i,
    /^(?:सेव कर लो|सेव करो|याद कर लो|याद रख लो|remember this|save this)[।.!\s]*$/i,
  ];

  let matched = false;
  let remaining = cleaned;
  for (const pat of patterns) {
    if (pat.test(remaining)) {
      matched = true;
      remaining = remaining.replace(pat, ' ').replace(/\s+/g, ' ').trim();
    }
    pat.lastIndex = 0;
  }

  // Remove stray punctuation left around inline facts
  remaining = remaining.replace(/^[,.\-–—:|।]+|[,.\-–—:|।]+$/g, '').trim();

  return {
    isSaveCommand: matched,
    inlineFact: remaining,
  };
}

/**
 * Detects whether a user message looks like an informative statement worth offering to remember.
 */
export function isTeachableFactStatement(rawText: string): boolean {
  const text = rawText.trim();
  if (text.length < 10 || text.length > 500) return false;

  // Reject questions right away
  if (/[?？]/.test(text)) return false;
  if (
    /(?:^|\s)(क्या|कौन|कब|कहाँ|कहा|कैसे|कितना|कितने|कितनी|क्यों|बताओ|बताइए|बताएं|batao|bataiye|what|who|where|when|how|why|kya|kaun|kon|kab|kaha|kahan|kaise|kitna|kitne|kyu|kyon)(?:\s|$)/i.test(
      text,
    )
  ) {
    return false;
  }

  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 3) return false;

  // Must look like a declarative statement ("... है", "... हैं", "... नाम ... है", "... is ...", "... खुलता है")
  return /(?:है|हैं|होता|होती|होते|रहता|रहती|रहे|नाम|खुलता|खुलती|मिलता|मिलती|\bis\b|\bare\b|\bname\b|\bwas\b|\blives\b|\bopens\b|\bcloses\b)/i.test(
    text,
  );
}

export function buildLearnedFactRecord(factText: string): LearnedFact {
  const cleanFact = factText.trim().slice(0, 600);
  const keywords = extractMemoryKeywords(cleanFact);
  const id = `fact_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // Extract a friendly short hint (first ~7 words)
  const hint = cleanFact.split(/\s+/).slice(0, 7).join(' ').slice(0, 240);

  return {
    id,
    factText: cleanFact,
    questionHint: hint,
    keywordsText: keywords.join(' ').slice(0, 400),
    createdAt: new Date().toISOString(),
  };
}

export function loadLocalLearnedFacts(): LearnedFact[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is LearnedFact =>
        Boolean(x && typeof x.id === 'string' && typeof x.factText === 'string' && x.factText.trim().length >= 4),
    );
  } catch {
    return [];
  }
}

export function saveLocalLearnedFacts(facts: LearnedFact[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(facts.slice(0, 150)));
  } catch {
    // ignore storage errors
  }
}

export function mergeLearnedFacts(localFacts: LearnedFact[], cloudFacts: LearnedFact[]): LearnedFact[] {
  const map = new Map<string, LearnedFact>();
  const seenText = new Set<string>();

  for (const item of [...cloudFacts, ...localFacts]) {
    const normKey = normalizeForMemory(item.factText);
    if (!normKey || seenText.has(normKey)) continue;
    seenText.add(normKey);
    map.set(item.id, item);
  }

  return Array.from(map.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 150);
}

export function addLocalLearnedFact(fact: LearnedFact): LearnedFact[] {
  const existing = loadLocalLearnedFacts();
  const merged = mergeLearnedFacts([fact], existing);
  saveLocalLearnedFacts(merged);
  return merged;
}

export function removeLocalLearnedFact(id: string): LearnedFact[] {
  const next = loadLocalLearnedFacts().filter((f) => f.id !== id);
  saveLocalLearnedFacts(next);
  return next;
}

/**
 * Search saved learned facts using synonym-aware token overlap.
 */
export function matchLearnedFact(
  rawQuery: string,
  facts: LearnedFact[],
): LearnedFact | null {
  if (!facts || facts.length === 0) return null;
  const qNorm = normalizeForMemory(rawQuery);
  const qRawTokens = qNorm
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  if (qRawTokens.length === 0) return null;

  // Build expanded token set per query word so e.g. "pita" matches "पापा"
  const qGroups = qRawTokens.map((tok) => new Set(expandTokenSynonyms(tok)));

  let bestFact: LearnedFact | null = null;
  let bestScore = 0;

  for (const fact of facts) {
    const fTextNorm = normalizeForMemory(fact.factText);
    const fKeySet = new Set(
      `${fact.keywordsText} ${normalizeForMemory(fact.factText)}`
        .split(/\s+/)
        .filter((w) => w.length >= 2),
    );

    // Exact substring match gets top boost
    let score = 0;
    let matchedConcepts = 0;

    for (const group of qGroups) {
      let groupMatched = false;
      for (const word of group) {
        if (fKeySet.has(word) || (word.length >= 3 && fTextNorm.includes(word))) {
          groupMatched = true;
          break;
        }
      }
      if (groupMatched) {
        matchedConcepts += 1;
        score += 10;
      }
    }

    const ratio = matchedConcepts / qGroups.length;
    // Require strong concept match so unrelated questions never hit a wrong learned fact
    if (matchedConcepts >= 2 && ratio >= 0.55) {
      const totalScore = score + ratio * 12;
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestFact = fact;
      }
    } else if (qGroups.length === 1 && matchedConcepts === 1 && qRawTokens[0].length >= 4) {
      const singleScore = 10;
      if (singleScore > bestScore) {
        bestScore = singleScore;
        bestFact = fact;
      }
    }
  }

  return bestFact;
}

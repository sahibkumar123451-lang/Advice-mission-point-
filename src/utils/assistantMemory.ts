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
  ['सुरेंद्र', 'सुरेन्द्र', 'surendra', 'surinder', 'surendar', 'surndra'],
  ['सर', 'sir', 'ji'],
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
  ['घर', 'निवास', 'पता', 'गांव', 'गाँव', 'स्थान', 'जगह', 'ghar', 'pata', 'gaon', 'village', 'address', 'home', 'location', 'place'],
  ['रामौली', 'ramoli', 'ramouli', 'ramauli'],
  ['दरभंगा', 'darbhanga'],
  ['बिहार', 'bihar'],
  ['भारत', 'इंडिया', 'हिंदुस्तान', 'देश', 'bharat', 'india', 'hindustan', 'desh', 'country', 'nation'],
  ['राजधानी', 'कैपिटल', 'rajdhani', 'rajdani', 'capital'],
  ['जन्मदिन', 'बर्थडे', 'जन्म', 'janmdin', 'birthday', 'born', 'janm'],
  ['समय', 'टाइमिंग', 'टाइम', 'खुलने', 'खुलता', 'खुलती', 'बंद', 'time', 'timing', 'timng', 'open', 'close', 'samay', 'kholne', 'band'],
  ['सुबह', 'सवेरे', 'morning', 'subah', 'savere'],
  ['शाम', 'संध्या', 'evening', 'shaam', 'sham'],
  ['दोपहर', 'afternoon', 'dopahar'],
  ['फीस', 'शुल्क', 'पैसा', 'रुपये', 'मुद्रा', 'fee', 'fees', 'fess', 'shulk', 'paisa', 'rupees', 'currency', 'rupee'],
  ['फोन', 'मोबाइल', 'नंबर', 'कॉल', 'संपर्क', 'phone', 'mobile', 'number', 'call', 'whatsapp', 'sampark', 'contact'],
  ['छुट्टी', 'अवकाश', 'बंद', 'रविवार', 'holiday', 'chhutti', 'chuti', 'sunday', 'ravivar'],
  ['सोमवार', 'monday', 'somwar'],
  ['मंगलवार', 'tuesday', 'mangalwar'],
  ['बुधवार', 'wednesday', 'budhwar'],
  ['गुरुवार', 'बृहस्पतिवार', 'thursday', 'guruwar'],
  ['शुक्रवार', 'friday', 'shukrawar'],
  ['शनिवार', 'saturday', 'shaniwar'],
  ['बैच', 'कक्षा', 'batch', 'class', 'kaksha'],
  ['नाम', 'naam', 'name'],
  ['उम्र', 'साल', 'उमर', 'age', 'umr', 'umar'],
  ['स्कूल', 'विद्यालय', 'school'],
  ['कॉलेज', 'महाविद्यालय', 'college'],
  ['विषय', 'subject', 'vishay'],
  ['अंग्रेजी', 'अंग्रेज़ी', 'इंग्लिश', 'english', 'angrezi'],
  ['गणित', 'मैथ', 'math', 'maths', 'ganit'],
  ['विज्ञान', 'साइंस', 'science', 'vigyan'],
  ['हिंदी', 'हिन्दी', 'hindi'],
  ['परीक्षा', 'एग्जाम', 'टेस्ट', 'exam', 'test', 'pariksha'],
  ['रिजल्ट', 'परिणाम', 'अंक', 'नंबर', 'result', 'marks', 'number', 'parinam'],
  ['किताब', 'पुस्तक', 'बुक', 'book', 'kitab'],
  ['होमवर्क', 'गृहकार्य', 'homework', 'task'],
  ['एडमिशन', 'प्रवेश', 'नामांकन', 'admission', 'pravesh', 'join'],
  ['कोचिंग', 'संस्थान', 'एडवाइस', 'coaching', 'advice', 'institute'],
  ['नोट्स', 'notes', 'note'],
  ['प्रधानमंत्री', 'पीएम', 'pradhanmantri', 'pm', 'prime'],
  ['मुख्यमंत्री', 'सीएम', 'mukhyamantri', 'cm', 'chief'],
  ['राष्ट्रपति', 'rashtrapati', 'president'],
  ['वर्तमान', 'अभी', 'मौजूदा', 'current', 'present', 'vartaman', 'abhi'],
  ['जनसंख्या', 'आबादी', 'population', 'jansankhya', 'aabadi'],
  ['क्षेत्रफल', 'area', 'kshetrafal'],
  ['राजपाल', 'राज्यपाल', 'गवर्नर', 'governor', 'rajyapal'],
  ['वेबसाइट', 'वेब', 'साइट', 'website', 'web', 'site', 'webpage'],
  ['इंटरनेट', 'नेट', 'internet', 'net', 'online', 'ऑनलाइन'],
  ['कंप्यूटर', 'लैपटॉप', 'पीसी', 'computer', 'laptop', 'pc'],
  ['ऐप', 'एप्लीकेशन', 'सॉफ्टवेयर', 'app', 'application', 'software'],
  ['आज', 'today', 'aaj'],
  ['कल', 'बीता', 'आगामी', 'tomorrow', 'yesterday', 'kal'],
  ['साप्ताहिक', 'सप्ताह', 'हफ्ता', 'weekly', 'week', 'saptahik', 'hafta'],
  ['नियम', 'कानून', 'शर्तें', 'rule', 'rules', 'niyam', 'regulation'],
  ['शुरू', 'प्रारंभ', 'स्टार्ट', 'start', 'begin', 'shuru'],
  ['खाना', 'भोजन', 'नाश्ता', 'food', 'meal', 'lunch', 'dinner', 'khana'],
  ['पानी', 'जल', 'water', 'pani', 'jal'],
  ['बिजली', 'विद्युत', 'करंट', 'electricity', 'power', 'current', 'bijli'],
  ['संचालक', 'मालिक', 'अध्यक्ष', 'प्रिंसिपल', 'डायरेक्टर', 'owner', 'director', 'founder', 'principal', 'head', 'sanchalak'],
  ['कार्यक्रम', 'समारोह', 'उत्सव', 'पर्व', 'मेला', 'event', 'program', 'function', 'celebration', 'karyakram'],
  ['तारीख', 'दिनांक', 'तिथि', 'date', 'tarikh', 'dinank'],
  ['योजना', 'स्कीम', 'सुविधा', 'scheme', 'facility', 'plan', 'yojana', 'suvidha'],
  ['लाइब्रेरी', 'पुस्तकालय', 'library'],
  ['प्रयोगशाला', 'लैब', 'lab', 'laboratory'],
  ['पसंदीदा', 'प्रिय', 'favourite', 'favorite', 'favrate', 'favrite', 'fav', 'best'],
  ['रंग', 'कलर', 'color', 'colour'],
  ['फूल', 'पुष्प', 'flower', 'phool'],
  ['लाल', 'red', 'laal', 'lal'],
  ['नीला', 'blue', 'neela', 'nila'],
  ['हरा', 'green', 'hara'],
  ['पीला', 'yellow', 'peela', 'pila'],
  ['काला', 'black', 'kala', 'kaala'],
  ['सफेद', 'white', 'safed'],
  ['गुलाबी', 'pink', 'gulabi'],
  ['गुलाब', 'rose', 'gulab'],
  ['कमल', 'lotus', 'kamal'],
  ['सूरजमुखी', 'sunflower'],
  ['चमेली', 'jasmine', 'chameli'],
  ['फल', 'fruit', 'phal'],
  ['आम', 'mango', 'aam'],
  ['सेब', 'apple', 'seb'],
  ['केला', 'banana', 'kela'],
  ['जानवर', 'पशु', 'animal', 'janwar'],
  ['शेर', 'lion', 'sher'],
  ['बाघ', 'tiger', 'bagh'],
  ['पक्षी', 'चिड़िया', 'bird', 'pakshi'],
  ['मोर', 'peacock', 'mor'],
  ['खेल', 'sport', 'game', 'khel'],
  ['क्रिकेट', 'cricket'],
  ['फुटबॉल', 'football'],
  ['शौक', 'आदत', 'hobby', 'shauk'],
  ['शहर', 'नगर', 'city', 'shahar'],
];

const SYNONYM_INDEX_MAP: Map<string, string[]> = (() => {
  const map = new Map<string, Set<string>>();
  for (const group of SYNONYM_GROUPS) {
    for (const word of group) {
      let bucket = map.get(word);
      if (!bucket) {
        bucket = new Set<string>([word]);
        map.set(word, bucket);
      }
      for (const peer of group) {
        bucket.add(peer);
      }
    }
  }
  const out = new Map<string, string[]>();
  for (const [k, set] of map.entries()) {
    out.set(k, Array.from(set));
  }
  return out;
})();

const STOP_WORDS = new Set([
  'है', 'हैं', 'था', 'थे', 'थी', 'हूँ', 'हो', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'और', 'या', 'भी',
  'तो', 'ही', 'ने', 'कि', 'यह', 'वह', 'ये', 'वे', 'इस', 'उस', 'इन', 'उन', 'एक', 'जो', 'कर', 'किया', 'करते',
  'क्या', 'कौन', 'कब', 'कहाँ', 'कहा', 'कैसे', 'कितना', 'कितने', 'कितनी', 'क्यों', 'बताओ', 'बताइए', 'बताएं', 'बताएँ',
  'नाम', 'वाला', 'वाले', 'वाली', 'अपना', 'अपने', 'उसका', 'उनका', 'मेरा', 'मेरी', 'तुम', 'आप', 'हम', 'हमारे', 'श्री',
  'तुम्हारा', 'तुम्हारी', 'तुम्हारे', 'आपका', 'आपकी', 'आपके',
  'होने', 'होगा', 'होगी', 'होंगे', 'रहा', 'रही', 'रहे', 'गया', 'गयी', 'गई', 'करना', 'चाहिए', 'लिए', 'बारे',
  'hai', 'hain', 'tha', 'the', 'thi', 'hun', 'ho', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein', 'main', 'par',
  'aur', 'ya', 'bhi', 'to', 'hi', 'ne', 'ye', 'wo', 'woh', 'is', 'us', 'ek', 'jo', 'kya', 'kaun', 'kon', 'kab',
  'kaha', 'kahan', 'kaise', 'kitna', 'kitne', 'kyu', 'kyon', 'batao', 'bataiye', 'naam', 'name', 'what', 'who',
  'where', 'when', 'how', 'why', 'tell', 'please', 'pls', 'ji', 'shri', 'mr', 'mrs', 'his', 'her', 'their', 'our',
  'your', 'yours', 'my', 'mine', 'tumhara', 'tumhari', 'aapka', 'aapki',
  'are', 'was', 'were', 'the', 'for', 'and', 'with', 'about', 'from', 'that', 'this', 'dot', 'save', 'advice',
  'hota', 'hoti', 'hote', 'lagta', 'milega', 'milegi', 'hone', 'wala', 'wale', 'wali', 'hoga', 'hogi', 'honge',
  'raha', 'rahi', 'rahe', 'gaya', 'gayi', 'karna', 'karte', 'karti', 'karo', 'bare', 'baare', 'liye', 'chahiye',
]);

function normalizeForMemory(input: string): string {
  return input
    .toLowerCase()
    .replace(/[?!.,।;:'"()[\]{}]/g, ' ')
    .replace(/\bprime\s*minister\b|\bपी\s*एम\b/g, 'pradhanmantri')
    .replace(/\bchief\s*minister\b|\bसी\s*एम\b/g, 'mukhyamantri')
    .replace(/\bfav(?:ou?rite|rate|rite|ret|orite)s?\b/g, 'favourite')
    .replace(/\bcolou?rs?\b/g, 'color')
    .replace(/\bflowers?\b/g, 'flower')
    .replace(/\bfriends?\b/g, 'friend')
    .replace(/\bramouli\b|\bramoli\b|\bramaulii\b/g, 'ramauli')
    .replace(/\bsurinder\b|\bsurendr\b|\bsurandra\b|\bsurendar\b|\bsurndra\b/g, 'surendra')
    .replace(/\bsurendra\b/g, 'सुरेंद्र')
    .replace(/सुरेन्द्र/g, 'सुरेंद्र')
    .replace(/\bhari\s+om\b/g, 'hariom')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

export function expandTokenSynonyms(token: string): string[] {
  return SYNONYM_INDEX_MAP.get(token) || [token];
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

  return Array.from(out).slice(0, 36);
}

function stemMemoryToken(tok: string): string {
  const t = tok.trim().toLowerCase();
  if (t.length <= 3) return t;
  if (/^[a-z]+$/.test(t)) {
    if (t.endsWith('ing') && t.length > 6) return t.slice(0, -3);
    if (t.endsWith('ies') && t.length > 5) return `${t.slice(0, -3)}y`;
    if (t.endsWith('ed') && t.length > 5) return t.slice(0, -2);
    if (t.endsWith('s') && !t.endsWith('ss') && t.length > 4) return t.slice(0, -1);
    return t;
  }
  if (/[\u0900-\u097F]/.test(t) && t.length >= 4) {
    if (/(?:ियों|ाओं)$/.test(t)) return t.slice(0, -3);
    if (/(?:ता|ती|ते|ना|नी|ने|गा|गी|गे|ों|ें|याँ)$/.test(t)) return t.slice(0, -2);
  }
  return t;
}

/**
 * Detects `advice.ai.save`, voice-typed variants (`advice.ay dot sev`, `इसे सेव करो`),
 * AND natural explicit teaching phrases like `याद रखो कि ...`, `सीख लो: ...`,
 * `अगर कोई पूछे ... तो बताना ...`, `remember that ...`.
 */
export function parseSaveCommand(rawText: string): {
  isSaveCommand: boolean;
  inlineFact: string;
  questionHint?: string;
} {
  const cleaned = rawText.trim();

  // Pattern A: Explicit Q&A teaching: "अगर कोई पूछे X तो बताना Y" / "if anyone asks X say Y"
  const conditionalQaMatch =
    cleaned.match(
      /^(?:अगर|यदि)\s+(?:कोई|कोइ)?\s*(?:तुमसे|आपसे)?\s*पूछे\s*(?:कि)?\s*[:\-–—]?\s*(.+?)\s*(?:तो|तो\s+उसे|तो\s+जवाब\s+देना|तो\s+बताना|तो\s+कहना)\s*(?:बताना|कहना|जवाब\s+देना)?\s*(?:कि)?\s*[:\-–—]?\s*(.+)$/i,
    ) ||
    cleaned.match(
      /^if\s+(?:anyone|someone)\s+asks?\s+(.+?)\s*(?:,|then)?\s*(?:tell|say|answer|reply)\s*(?:that)?\s*[:\-–—]?\s*(.+)$/i,
    );
  if (conditionalQaMatch) {
    const qHint = conditionalQaMatch[1].replace(/^["'“‘]+|["'”’]+$/g, '').trim();
    const ans = conditionalQaMatch[2].replace(/^["'“‘]+|["'”’]+$/g, '').trim();
    if (qHint.length >= 3 && ans.length >= 2) {
      return {
        isSaveCommand: true,
        inlineFact: ans,
        questionHint: qHint,
      };
    }
  }

  // Pattern B: Direct explicit teaching prefix ("याद रखो कि ...", "सीख लो: ...", "remember that ...")
  const explicitPrefixMatch = cleaned.match(
    /^(?:यह\s+बात\s+|ये\s+बात\s+|मेरी\s+बात\s+|कृपया\s+)?(?:याद\s+रखो|याद\s+रखना|याद\s+कर\s+लो|सीख\s+लो|सेव\s+करो|सेव\s+कर\s+लो|नोट\s+कर\s+लो|remember(?:\s+this)?|learn\s+this)\s*(?:कि|that)?\s*[:\-–—,]?\s*(.+)$/i,
  );
  if (explicitPrefixMatch) {
    const body = explicitPrefixMatch[1].replace(/^[,.\-–—:|।]+|[,.\-–—:|।]+$/g, '').trim();
    if (body.length >= 3) {
      return {
        isSaveCommand: true,
        inlineFact: body,
      };
    }
  }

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

  if (/[?？]/.test(text)) return false;
  if (
    /(?:^|\s)(क्या|कौन|कब|कहाँ|कहा|कैसे|कितना|कितने|कितनी|क्यों|बताओ|बताइए|बताएं|बताएँ|समझाओ|समझाइए|लिखो|लिखिए|परिभाषा|उदाहरण|अर्थ|मतलब|तुलना|अंतर|हल|सॉल्व|batao|bataiye|samjhao|samjhaiye|explain|define|meaning|difference|compare|solve|calculate|what|who|where|when|how|why|kya|kaun|kon|kab|kaha|kahan|kaise|kitna|kitne|kyu|kyon|paribhasha|udaharana?|arth|matlab|antar)(?:\s|$)/i.test(
      text,
    )
  ) {
    return false;
  }

  // Do not treat common study/GK lookup phrases as taught facts
  if (
    /(के बारे में|का नियम|के नियम|की खोज|का सिद्धांत|का सूत्र|का पहाड़ा|का वर्ग|का वर्गमूल|का औसत|सम है या विषम|के प्रकार|की राजधानी|के जनक|about|formula|law of|theory of|capital of|average of|table of|square of|square root)/i.test(
      text,
    )
  ) {
    return false;
  }

  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 3) return false;

  return /(?:है|हैं|होता|होती|होते|रहता|रहती|रहे|नाम|खुलता|खुलती|मिलता|मिलती|\bis\b|\bare\b|\bname\b|\bwas\b|\blives\b|\bopens\b|\bcloses\b)/i.test(
    text,
  );
}

export function buildLearnedFactRecord(factText: string): LearnedFact {
  const cleanFact = factText.trim().slice(0, 600);
  const keywords = extractMemoryKeywords(cleanFact);
  const id = `fact_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const hint = cleanFact.split(/\s+/).slice(0, 7).join(' ').slice(0, 240);

  return {
    id,
    factText: cleanFact,
    questionHint: hint,
    keywordsText: keywords.join(' ').slice(0, 400),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Build a Q&A training record from the Admin-only AI trainer in Settings.
 * Keywords combine BOTH the question and answer so natural variations match easily.
 */
export function buildQaLearnedFactRecord(questionHint: string, answerText: string): LearnedFact {
  const cleanAnswer = answerText.trim().slice(0, 600);
  const cleanQuestion = questionHint.trim().slice(0, 240);
  const keywords = extractMemoryKeywords(`${cleanQuestion} ${cleanAnswer}`);
  const id = `fact_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    factText: cleanAnswer,
    questionHint: cleanQuestion || cleanAnswer.split(/\s+/).slice(0, 7).join(' ').slice(0, 240),
    keywordsText: keywords.join(' ').slice(0, 400),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Parse bulk lines for the Admin AI trainer.
 * Supports either `सवाल = जवाब`, `सवाल -> जवाब`, `सवाल => जवाब`, or plain single-line facts.
 */
export function parseBulkTrainingLines(rawText: string): LearnedFact[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 4);

  const records: LearnedFact[] = [];
  for (const line of lines.slice(0, 100)) {
    const sepMatch = line.match(/^(.+?)\s*(?:=>|->|=)\s*(.+)$/);
    if (sepMatch) {
      const q = sepMatch[1].trim();
      const a = sepMatch[2].trim();
      if (q.length >= 2 && a.length >= 2) {
        records.push(buildQaLearnedFactRecord(q, a));
        continue;
      }
    }
    records.push(buildLearnedFactRecord(line));
  }
  return records;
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
        Boolean(x && typeof x.id === 'string' && typeof x.factText === 'string' && x.factText.trim().length >= 2),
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
  const seenKey = new Set<string>();

  for (const item of [...cloudFacts, ...localFacts]) {
    const normKey = `${normalizeForMemory(item.questionHint)}::${normalizeForMemory(item.factText)}`;
    if (!item.factText.trim() || seenKey.has(normKey)) continue;
    seenKey.add(normKey);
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
 * Search saved learned facts using cross-script synonyms, questionHint boost,
 * and typo-tolerant fuzzy edit-distance matching.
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

  const qGroups = qRawTokens.map((tok) => {
    const syms = expandTokenSynonyms(tok);
    const stem = stemMemoryToken(tok);
    if (stem.length >= 3) syms.push(stem);
    return new Set(syms);
  });

  let bestFact: LearnedFact | null = null;
  let bestScore = 0;

  for (const fact of facts) {
    const fHintNorm = normalizeForMemory(fact.questionHint || '');
    const fTextNorm = normalizeForMemory(fact.factText);
    const fRawTokens = `${fact.keywordsText} ${fHintNorm} ${fTextNorm}`
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    const fTokens = Array.from(
      new Set([
        ...fRawTokens,
        ...fRawTokens.map((w) => stemMemoryToken(w)).filter((w) => w.length >= 3),
      ]),
    );
    const fKeySet = new Set(fTokens);

    let score = 0;
    let matchedConcepts = 0;
    let maxMatchedTokenLen = 0;

    // Exact phrase match against admin-taught questionHint gets big boost
    if (fHintNorm.length >= 5 && (qNorm === fHintNorm || qNorm.includes(fHintNorm) || fHintNorm.includes(qNorm))) {
      score += 30;
    }

    for (const group of qGroups) {
      let groupMatched = false;
      let isFuzzy = false;
      let longest = 0;
      for (const word of group) {
        if (fKeySet.has(word) || (word.length >= 3 && (fHintNorm.includes(word) || fTextNorm.includes(word)))) {
          groupMatched = true;
          longest = Math.max(longest, word.length);
          break;
        }
        // Typo-tolerant fuzzy match for words >= 4 chars
        if (word.length >= 4) {
          for (const fTok of fTokens) {
            if (fTok.length < 4) continue;
            const maxDist = Math.max(word.length, fTok.length) >= 7 ? 2 : 1;
            if (Math.abs(word.length - fTok.length) <= maxDist && editDistance(word, fTok) <= maxDist) {
              groupMatched = true;
              isFuzzy = true;
              longest = Math.max(longest, word.length);
              break;
            }
          }
          if (groupMatched) break;
        }
      }
      if (groupMatched) {
        matchedConcepts += 1;
        maxMatchedTokenLen = Math.max(maxMatchedTokenLen, longest);
        score += isFuzzy ? 7 : 10;
      }
    }

    const ratio = matchedConcepts / qGroups.length;
    if (matchedConcepts >= 2 && ratio >= 0.5) {
      const totalScore = score + ratio * 12;
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestFact = fact;
      }
    } else if (qGroups.length === 1 && matchedConcepts === 1 && qRawTokens[0].length >= 4) {
      const singleScore = score >= 10 ? score : 9;
      if (singleScore > bestScore) {
        bestScore = singleScore;
        bestFact = fact;
      }
    } else if (
      qGroups.length === 2 &&
      matchedConcepts === 1 &&
      maxMatchedTokenLen >= 5 &&
      score >= 10
    ) {
      // Allow high-specificity entity match when second token is a question context word
      if (score > bestScore) {
        bestScore = score;
        bestFact = fact;
      }
    } else if (score >= 30 && score > bestScore) {
      bestScore = score;
      bestFact = fact;
    }
  }

  return bestFact;
}

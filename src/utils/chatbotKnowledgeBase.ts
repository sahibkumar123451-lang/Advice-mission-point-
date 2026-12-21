import type { SiteData } from '../types/coaching';
import type { AssistantLang } from './assistantVoice';
import { CURRENT_APP_UPDATE } from './seedData';

export type ChatbotActionType =
  | 'nav_home'
  | 'nav_notes'
  | 'nav_about'
  | 'nav_contact'
  | 'nav_settings'
  | 'nav_self_notes'
  | 'call_teacher'
  | 'whatsapp_teacher'
  | 'open_maps'
  | 'open_profile';

export interface ChatbotSuggestedAction {
  label: string;
  action: ChatbotActionType;
}

export interface AssistantContext {
  responseLanguage: AssistantLang;
  lastTopicId?: string;
  lastFollowUpTopicId?: string;
  lastFollowUpQuestion?: string;
  recentTurns?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export interface KnowledgeItem {
  id: string;
  category:
    | 'coaching'
    | 'teacher'
    | 'developer'
    | 'classes'
    | 'notes'
    | 'ocr'
    | 'app_features'
    | 'admission'
    | 'location'
    | 'motto'
    | 'study_tips';
  titleHi: string;
  titleEn: string;
  keywords: string[];
  semanticSummary: string;
  buildAnswer: (
    lang: AssistantLang,
    queryNorm: string,
    siteData?: SiteData,
  ) => {
    text: string;
    suggestedActions?: ChatbotSuggestedAction[];
    followUp?: { question: string; topicId: string };
  };
}

let variantCounter = 0;
export function pickVariant(seed: string, variants: string[]): string {
  if (variants.length === 0) return '';
  if (variants.length === 1) return variants[0];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const idx = (hash + variantCounter) % variants.length;
  variantCounter = (variantCounter + 1) % 97;
  return variants[idx];
}

/**
 * Convert English office hours like "Mon–Sat: 5:30 AM – 9:00 PM" into clean pure Hindi.
 */
export function formatOfficeHoursHi(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';

  const dayMap: Array<[RegExp, string]> = [
    [/\bMon(?:day)?\b/gi, 'सोमवार'],
    [/\bTue(?:sday)?\b/gi, 'मंगलवार'],
    [/\bWed(?:nesday)?\b/gi, 'बुधवार'],
    [/\bThu(?:rsday)?\b/gi, 'गुरुवार'],
    [/\bFri(?:day)?\b/gi, 'शुक्रवार'],
    [/\bSat(?:urday)?\b/gi, 'शनिवार'],
    [/\bSun(?:day)?\b/gi, 'रविवार'],
  ];

  let out = clean;
  for (const [pat, hi] of dayMap) {
    out = out.replace(pat, hi);
  }

  out = out.replace(/(\d{1,2}(?::\d{2})?)\s*(AM|PM)/gi, (_m, time: string, mer: string) => {
    const hour = Number(time.split(':')[0]);
    const isPm = mer.toUpperCase() === 'PM';
    let part = 'सुबह';
    if (isPm) {
      if (hour === 12 || hour < 4) part = 'दोपहर';
      else if (hour < 7) part = 'शाम';
      else part = 'रात';
    } else if (hour === 12 || hour < 4) {
      part = 'रात';
    }
    return `${part} ${time}`;
  });

  out = out
    .replace(/\s*[—–-]+\s*/g, ' से ')
    .replace(/\s*·\s*/g, ' ')
    .replace(/([^\d])\s*:\s*/g, '$1: ')
    .replace(/\s+/g, ' ')
    .replace(/^से\s+|\s+से$/g, '')
    .trim();

  if (!/बजे|तक/.test(out) && /\d/.test(out)) {
    out = `${out} बजे तक`;
  }
  return out;
}

export const OUT_OF_DOMAIN_RESPONSE_HI =
  'जी सर, मैं Advice Coaching Classes की Personal AI Assistant हूँ। मेरा मुख्य काम आपको हमारी Coaching और वेबसाइट से जुड़ी जानकारी देना तथा English की पढ़ाई में सहायता करना है। अगर आपको Coaching से संबंधित कोई जानकारी चाहिए, तो आप बेझिझक मुझसे पूछ सकते हैं। मैं आपकी मदद करने की पूरी कोशिश करूँगी।';

export const OUT_OF_DOMAIN_RESPONSE_EN =
  'Hello! I am the Personal AI Assistant of Advice Coaching Classes. My role is to help you with our Coaching website features and Class 6–12 English studies. If you have any question about the coaching or English, please feel free to ask—I will be happy to help!';

export const UNKNOWN_QUERY_RESPONSE_HI = OUT_OF_DOMAIN_RESPONSE_HI;
export const UNKNOWN_QUERY_RESPONSE_EN = OUT_OF_DOMAIN_RESPONSE_EN;

export const CLARIFICATION_RESPONSE_HI =
  'जी, आपका सवाल थोड़ा अधूरा लगा। कृपया थोड़ा साफ़ लिख दीजिए—वेबसाइट की किसी सुविधा, Coaching की जानकारी, या English के किसी topic के बारे में पूछना चाहते हैं?';

export const CLARIFICATION_RESPONSE_EN =
  'I did not quite catch that. Could you share a little more detail about the coaching, website feature, or English topic you need help with?';

export function getPoliteScopeReply(seed: string, lang: AssistantLang): string {
  if (lang === 'en') {
    return pickVariant(seed, [
      OUT_OF_DOMAIN_RESPONSE_EN,
      'Sorry, I do not have information on that topic, and I never want to guess. I am dedicated to helping with Advice Coaching Classes, website features, and Class 6–12 English studies—feel free to ask anything from those areas!',
      'Thank you for asking! I only assist with Advice Coaching Classes website guidance and English education (Grammar, Translation, Vocabulary, and Class 12 chapters). Let me know how I can help with either of those.',
    ]);
  }
  return pickVariant(seed, [
    OUT_OF_DOMAIN_RESPONSE_HI,
    'माफ़ कीजिएगा सर, मुझे इस विषय की पक्की जानकारी नहीं है और मैं गलत अंदाज़ा नहीं लगाना चाहती। मैं खास तौर पर Advice Coaching Classes की वेबसाइट और Class 6 से 12 की English पढ़ाई में सहायता के लिए बनी हूँ। इन दोनों से जुड़ा कोई भी सवाल हो तो बेझिझक पूछिए, धन्यवाद!',
    'जी, मैं केवल Advice Coaching Classes, इस वेबसाइट के सभी फीचर्स और English Grammar व Class 12 English से जुड़े सवालों में आपकी मदद कर सकती हूँ। अगर आपको इनमें से किसी भी विषय पर मार्गदर्शन चाहिए, तो कृपया पूछ लीजिए।',
  ]);
}

/**
 * Normalize text for robust Hindi, English, Hinglish, extra-letter and typo-tolerant matching.
 */
export function normalizeQueryText(input: string): string {
  return input
    .toLowerCase()
    .replace(/([a-z])\1{2,}/gi, '$1$1')
    .replace(/([\u0900-\u097F])\1{2,}/g, '$1$1')
    .replace(/[?!.,।;:'"()[\]{}]/g, ' ')
    .replace(/\bramouli\b|\bramoli\b|\bramaulii\b/g, 'ramauli')
    .replace(/\bsurinder\b|\bsurr?endr\b|\bsurr?endra\b|\bsurandra\b|\bsurr?endar\b|\bsurndra\b|\bsurendara\b/g, 'surendra')
    .replace(/सुरेन्द्र/g, 'सुरेंद्र')
    .replace(/\bhari\s+om\b/g, 'hariom')
    .replace(/\bfee+s+\b|\bfess+\b|\bfis+\b|\bphiss?\b/g, 'fees')
    .replace(/\btim+i?ng+s?\b|\btyming\b|\btimng\b/g, 'timing')
    .replace(/\badm+is+i?o+n\b|\badmison\b|\badmishn\b|\bnamankan\b/g, 'admission')
    .replace(/\bwht\b|\bwot\b/g, 'what')
    .replace(/\bhw\b/g, 'how')
    .replace(/\bwhr\b|\bkha\b|\bkathe\b|\bkidhar\b/g, 'kaha')
    .replace(/\bkn\b|\bkon\b|\bkone\b/g, 'kaun')
    .replace(/\bbtao\b|\btawo\b|\bbatawa\b|\bbujhao\b|\bsmjhao\b/g, 'batao')
    .replace(/\bmtlb\b/g, 'matlab')
    .replace(/\bktna\b|\bketna\b/g, 'kitna')
    .replace(/\bktne\b/g, 'kitne')
    .replace(/\bktni\b/g, 'kitni')
    .replace(/\bkyu\b|\bkahe\b|\bkye\b/g, 'kyon')
    .replace(/\bkrta\b/g, 'karta')
    .replace(/\bkrti\b/g, 'karti')
    .replace(/\bkrte\b/g, 'karte')
    .replace(/\b(kaun|kya|kitna|kitne|kitni|kaha|kahan|kab|kyon)\s+h\b/g, '$1 hai')
    .replace(/\bh$/g, 'hai')
    .replace(/\bweb\s*site\b/g, 'website')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(norm: string): string[] {
  return norm.split(/\s+/).filter((w) => w.length > 1);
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

function isFuzzyTokenMatch(token: string, keyword: string): boolean {
  if (token === keyword) return true;
  if (token.length >= 4 && keyword.length >= 4) {
    if (
      Math.min(token.length, keyword.length) >= 5 &&
      Math.abs(token.length - keyword.length) <= 3 &&
      (keyword.includes(token) || token.includes(keyword))
    ) {
      return true;
    }
    const maxDist = Math.max(token.length, keyword.length) >= 7 ? 2 : 1;
    if (Math.abs(token.length - keyword.length) <= maxDist && editDistance(token, keyword) <= maxDist) {
      return true;
    }
  }
  return false;
}

export interface LanguageCommandResult {
  requested: 'hi' | 'en' | 'other' | null;
  languageName?: string;
  isCommandOnly: boolean;
}

/**
 * Detect explicit user requests to switch response language.
 * NEVER switches just because the question itself is written in English!
 */
export function detectLanguageRequest(rawQuery: string): LanguageCommandResult {
  const q = rawQuery.trim();
  const norm = q.toLowerCase();

  // Do NOT treat "english me kaise kahe / translate" as a language-switch command
  if (/(kaise\s+kahe|kaise\s+likhe|translate|translation|अनुवाद|इंग्लिश\s*में\s*कैसे|अंग्रेजी\s*में\s*कैसे|अंग्रेज़ी\s*में\s*कैसे|इंग्लिश\s*में\s*क्या)/i.test(q)) {
    return { requested: null, isCommandOnly: false };
  }

  const englishRequestPatterns = [
    /\b(reply|answer|respond|speak|explain|tell|write|talk|chat)\s+(?:to\s+me\s+)?(?:in|with)\s+(?:simple\s+)?english\b/i,
    /\b(?:only\s+|just\s+|switch\s+to\s+|change\s+(?:language\s+)?to\s+|use\s+)english\b/i,
    /\benglish\s+(?:me|mein|m|main)\s*(?:batao|bataiye|bolo|jawab|reply|samjhao|likho)\b/i,
    /\bin\s+english\b(?:\s+please)?\s*[.?!]*$/i,
    /(?:इंग्लिश|अंग्रेजी|अंग्रेज़ी)\s*में\s*(?:बताओ|बताइए|जवाब|बोलो|लिखो|समझाओ)/i,
  ];

  const hindiRequestPatterns = [
    /\b(reply|answer|respond|speak|explain|tell|write|talk|chat)\s+(?:to\s+me\s+)?(?:in|with)\s+(?:simple\s+)?hindi\b/i,
    /\b(?:only\s+|just\s+|switch\s+to\s+|change\s+(?:language\s+)?to\s+|use\s+)hindi\b/i,
    /\bhindi\s+(?:me|mein|m|main)\s*(?:batao|bataiye|bolo|jawab|reply|samjhao|likho)\b/i,
    /\bin\s+hindi\b(?:\s+please)?\s*[.?!]*$/i,
    /(?:हिंदी|हिन्दी)\s*में\s*(?:बताओ|बताइए|जवाब|बोलो|लिखो|समझाओ)/i,
  ];

  const otherLanguagePatterns: Array<[RegExp, string]> = [
    [/\b(?:in|reply in|speak in|answer in)\s+(bhojpuri|maithili|urdu|bengali|bangla|tamil|telugu|marathi|gujarati|punjabi|french|spanish|german|japanese|arabic)\b/i, ''],
    [/(bhojpuri|maithili|urdu|bengali|bangla|tamil|telugu|marathi|gujarati|punjabi|french|spanish|german)\s*(?:me|mein)\s*(?:batao|bataiye|jawab|bolo|reply)/i, ''],
    [/(भोजपुरी|मैथिली|उर्दू|बंगाली|मराठी|गुजराती|पंजाबी|तमिल|तेलुगू|फ्रेंच)\s*में/i, ''],
  ];

  const strippedCommandOnly = norm
    .replace(/\b(please|pls|bhai|ji|now|ab|aap|mujhe|from now on|always|only|just|reply|answer|respond|speak|talk|chat|switch|change|language|to|in|with|use|simple|me|mein|main|batao|bataiye|bolo|jawab|do|dijiye|karo|kijiye|likho|samjhao|english|hindi|eng)\b/gi, '')
    .replace(/[?!.,।;:'"()]/g, '')
    .replace(/इंग्लिश|अंग्रेजी|अंग्रेज़ी|हिंदी|हिन्दी|में|बताओ|बताइए|जवाब|दो|दीजिए|बोलो|लिखो|अब|से|कृपया/g, '')
    .trim();

  if (englishRequestPatterns.some((p) => p.test(q))) {
    return {
      requested: 'en',
      languageName: 'English',
      isCommandOnly: strippedCommandOnly.length < 2,
    };
  }

  if (hindiRequestPatterns.some((p) => p.test(q))) {
    return {
      requested: 'hi',
      languageName: 'Hindi',
      isCommandOnly: strippedCommandOnly.length < 2,
    };
  }

  for (const [pat] of otherLanguagePatterns) {
    const match = q.match(pat);
    if (match) {
      return {
        requested: 'other',
        languageName: match[1] || 'उस भाषा',
        isCommandOnly: true,
      };
    }
  }

  return { requested: null, isCommandOnly: false };
}

export function stripLanguageDirective(rawQuery: string): string {
  return rawQuery
    .replace(/\b(?:please\s+)?(?:reply|answer|respond|speak|explain|write|tell)\s+(?:to\s+me\s+)?in\s+(?:simple\s+)?(?:english|hindi)\b/gi, '')
    .replace(/\bin\s+(?:english|hindi)\s*(?:please)?\b/gi, '')
    .replace(/\b(?:english|hindi)\s+(?:me|mein|main)\s*(?:batao|bataiye|bolo|jawab\s*do|reply\s*karo|samjhao|likho)?\b/gi, '')
    .replace(/(?:इंग्लिश|अंग्रेजी|अंग्रेज़ी|हिंदी|हिन्दी)\s*में\s*(?:बताओ|बताइए|जवाब\s*दो|बोलो|लिखो|समझाओ)?/g, '')
    .replace(/[?!.,।]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAffirmativeFollowUp(rawQuery: string): boolean {
  const norm = normalizeQueryText(rawQuery);
  return /^(yes|yeah|yep|yup|ok|okay|sure|haan|han|hanji|haa|ha|ji|ji haan|ji han|batao|bataiye|bataye|please|tell me|go ahead|हां|हाँ|जी|जी हां|जी हाँ|बताओ|बताइए|ठीक है|जरूर|ज़रूर|बिल्कुल)$/.test(
    norm,
  );
}

/**
 * Warm, polite teacher-like greetings & everyday acknowledgements.
 */
export function matchGreetingOrConversation(
  rawQuery: string,
  lang: AssistantLang,
): string | null {
  const norm = normalizeQueryText(rawQuery);
  const wordCount = norm.split(/\s+/).filter(Boolean).length;

  // How are you?
  if (
    /^(how are you|how r u|how are u|kaise ho|kaise hain|aap kaise ho|aap kaise hain|kya haal hai|kya hal hai|sab thik|कैसे हो|कैसे हैं|आप कैसे हैं|क्या हाल है|आप कैसे हो)$/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'I am doing great, thank you for asking! How can I help you with the Coaching website or English today?'
      : pickVariant(norm, [
          'मैं बिल्कुल ठीक हूँ, पूछने के लिए धन्यवाद! बताइए, आज आपको हमारी वेबसाइट या English की पढ़ाई में क्या मदद चाहिए?',
          'जी, मैं बहुत अच्छी हूँ! उम्मीद है आप भी अच्छे होंगे। चलिए बताइए, आज कौन-सा feature या English topic देखें?',
        ]);
  }

  // Good morning / afternoon / evening / night
  if (/^(good morning|gm|suprabhat|सुप्रभात|गुड मॉर्निंग)$/.test(norm)) {
    return lang === 'en'
      ? 'Good morning! Wishing you a productive day. What would you like to learn or check today?'
      : 'सुप्रभात जी! आपका दिन शुभ और ज्ञानवर्धक रहे। बताइए, आज Coaching वेबसाइट या English में क्या मदद करूँ?';
  }
  if (/^(good afternoon|shubh dopahar|गुड आफ्टरनून|शुभ दोपहर)$/.test(norm)) {
    return lang === 'en'
      ? 'Good afternoon! How can I help you today?'
      : 'शुभ दोपहर जी! बताइए, आज मैं आपकी क्या सहायता कर सकती हूँ?';
  }
  if (/^(good evening|shubh sandhya|शुभ संध्या|गुड इवनिंग)$/.test(norm)) {
    return lang === 'en'
      ? 'Good evening! Ready whenever you want to revise English or check site features.'
      : 'शुभ संध्या जी! शाम की पढ़ाई के लिए तैयार हैं? बताइए, क्या पूछना चाहते हैं?';
  }
  if (/^(good night|gn|shubh ratri|शुभ रात्रि|गुड नाइट)$/.test(norm)) {
    return lang === 'en'
      ? 'Good night! Take good rest and keep up your English practice tomorrow.'
      : 'शुभ रात्रि जी! आराम से सोइए, कल फिर पढ़ाई और तैयारी में मिलते हैं।';
  }

  // Hello / Namaste / Hi
  if (/^(hello|hlo|namaste|namaskar|pranam|pranaam|नमस्ते|नमस्कार|प्रणाम|हेलो|हैलो|राम राम|राधे राधे)$/.test(norm)) {
    return lang === 'en'
      ? pickVariant(norm, [
          'Namaste! Welcome to Advice Coaching Classes. How can I help you with our website or English studies today?',
          'Hello! Glad to see you here. Ask me anything about coaching features or Class 6–12 English!',
        ])
      : pickVariant(norm, [
          'नमस्ते जी! Advice Coaching Classes में आपका स्वागत है। बताइए, वेबसाइट की किसी सुविधा या English की पढ़ाई में आपकी क्या मदद करूँ?',
          'प्रणाम सर! कैसे हैं आप? आज Coaching से जुड़ी जानकारी चाहिए या English का कोई topic समझना है?',
          'नमस्ते! मैं आपकी Personal AI Assistant हूँ। बेझिझक अपना सवाल पूछिए।',
        ]);
  }

  if (/^(hi|hii|hiii|hey|heyy|हाय|हे|हाए)$/.test(norm)) {
    return lang === 'en'
      ? pickVariant(norm, [
          'Hi! Happy to help with Advice Coaching Classes or Class 6–12 English.',
          'Hey there! Ask me about Notes, Self Notes, Settings, or any English grammar topic.',
        ])
      : pickVariant(norm, [
          'जी, नमस्ते! बताइए, वेबसाइट के किसी फीचर या English Grammar में क्या सहायता करूँ?',
          'हैलो जी! कैसे मदद कर सकती हूँ—Coaching की जानकारी या English की पढ़ाई?',
        ]);
  }

  if (
    wordCount <= 6 &&
    /^(hi|hello|hey|namaste)\s+(how are you|kaise ho|kaise hain|aap kaise hain)$/.test(norm)
  ) {
    return lang === 'en'
      ? 'Hello! I am doing great, thank you! How can I help you with Coaching or English today?'
      : 'नमस्ते जी! मैं बिल्कुल ठीक हूँ, धन्यवाद! बताइए, आज मैं आपकी क्या मदद करूँ?';
  }

  // Thank you
  if (/^(thank you|thanks|thank u|thx|tq|dhanyawad|dhanyavad|shukriya|बहुत धन्यवाद|धन्यवाद|शुक्रिया|थैंक यू|थैंक्स)$/.test(norm)) {
    return lang === 'en'
      ? pickVariant(norm, [
          'You are very welcome! Ask anytime you need help with coaching or English.',
          'My pleasure! Keep learning and shining.',
        ])
      : pickVariant(norm, [
          'जी, आपका बहुत-बहुत धन्यवाद! जब भी Coaching वेबसाइट या English में कोई सवाल हो, बेझिझक पूछिएगा।',
          'अरे, धन्यवाद कैसा जी! आपकी मदद करके बहुत अच्छा लगा। मन लगाकर पढ़ाई कीजिए!',
        ]);
  }

  // Sorry / apology
  if (/^(sorry|sry|maaf karo|maaf kijiye|galti ho gayi|माफ़ करो|माफ करो|माफ़ कीजिए|सॉरी|गलती हो गई)$/.test(norm)) {
    return lang === 'en'
      ? 'No problem at all! Let me know how I can help.'
      : 'कोई बात नहीं जी, इसमें माफ़ी की ज़रूरत नहीं। बताइए, क्या मदद करूँ?';
  }

  // Short acknowledgment
  if (/^(ok|okay|okk|acha|achha|accha|thik hai|theek hai|hmm|hm|nice|good|great|wah|अच्छा|ठीक है|ओके|बढ़िया|वाह|सही है)$/.test(norm)) {
    return lang === 'en'
      ? 'Glad to help! Let me know if you have another coaching or English question.'
      : pickVariant(norm, [
          'जी बिल्कुल! और कोई सवाल हो तो बेझिझक पूछिएगा।',
          'बहुत बढ़िया जी! मैं यहीं हूँ, जब चाहें तब पूछ लीजिए।',
        ]);
  }

  // Bye
  if (/^(bye|bye bye|goodbye|good bye|see you|alvida|tata|बाय|अलविदा|फिर मिलेंगे|चलता हूँ|जाता हूँ)$/.test(norm)) {
    return lang === 'en'
      ? 'Goodbye! Keep revising your English notes, and see you soon!'
      : 'अच्छा जी, अपना ध्यान रखिएगा और नियमित पढ़ाई करते रहिएगा। फिर मिलेंगे!';
  }

  // Who are you / your role
  if (
    wordCount <= 8 &&
    /(who are you|what is your name|your name|tum kaun ho|aap kaun ho|tera naam|aapka naam|naam kya hai|तुम कौन हो|आप कौन हो|आपका नाम क्या है|तुम्हारा नाम क्या है|तुम क्या कर सकते|तुम क्या कर सकती|what can you do)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'I am the Personal AI Assistant of Advice Coaching Classes. I do two main things: (1) guide you step-by-step through every feature of our coaching website, and (2) help you learn Class 6–12 English (Grammar, Vocabulary, Translation, Writing, and Class 12 chapters).'
      : 'जी, मैं Advice Coaching Classes की Personal AI Assistant हूँ। मेरे दो मुख्य काम हैं—(1) हमारी Coaching और वेबसाइट के हर फीचर (Notes, PDF, Self Notes, Profile, Settings, Offline Mode आदि) की आसान जानकारी देना, और (2) Class 6 से 12 तक English Grammar, Translation, Vocabulary व Class 12 Chapters समझाने में आपकी मदद करना।';
  }

  // Who created you?
  if (
    /(tumhe kisne banaya|tumko kisne banaya|aapko kisne banaya|who made you|who created you|who built you|तुम्हें किसने बनाया|तुमको किसने बनाया|आपको किसने बनाया)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'I was built by Hariom Kumar, the first student of Surendra Sir, for Advice Coaching Classes.'
      : 'जी, मुझे हरिओम कुमार ने Advice Coaching Classes के लिए बनाया है। वे सुरेंद्र सर के सबसे पहले छात्र हैं।';
  }

  return null;
}

export interface FeatureMatchResult {
  topicId: string;
  text: string;
  suggestedActions: ChatbotSuggestedAction[];
  followUp?: { question: string; topicId: string };
}

/**
 * Step-by-step accurate guide for every REAL feature in the Advice Coaching Classes PWA.
 * Never claims features that do not exist.
 */
export function matchWebsiteFeature(
  norm: string,
  lang: AssistantLang,
): FeatureMatchResult | null {
  // 1. Login / Student Account honesty
  if (/(login|log in|sign in|sign up|signup|register|password bhul|लॉगिन|साइन इन|रजिस्टर|अकाउंट कैसे)/.test(norm) && !/(admin|एडमिन)/.test(norm)) {
    return {
      topicId: 'feature_login_profile',
      text:
        lang === 'en'
          ? 'Students do not need a separate password login to browse notes! Just open Settings → Student Profile to save your name, class (6th–12th), and avatar/photo. That personalizes your greeting and keeps your notes organized. (Only the Admin Panel uses a private passcode.)'
          : 'जी, विद्यार्थियों को इस वेबसाइट पर पढ़ाई या नोट्स देखने के लिए अलग से Login/Password की ज़रूरत नहीं पड़ती! बस यह आसान कदम करें:\n1. नीचे से Settings खोलें।\n2. Student Profile पर टैप करें।\n3. अपना नाम, कक्षा (6 से 12) और पसंद का avatar या photo चुनकर Save कर लें।\n(केवल Admin Panel ही पासकोड से खुलता है।)',
      suggestedActions: [{ label: lang === 'en' ? 'Open Profile' : 'प्रोफाइल खोलें', action: 'open_profile' }],
    };
  }

  // 2. Rating, Reviews & Feedback
  if (
    /(rating|rate\s+(?:this|the|coaching|app|website|us)|star|stars|review|reviews|feedback|suggestion|suggestions|shkayat|shikayat|रेटिंग|स्टार|रिव्यू|फीडबैक|सुझाव|शिकायत|रेट कैसे)/.test(
      norm,
    )
  ) {
    return {
      topicId: 'feature_rating_feedback',
      text:
        lang === 'en'
          ? 'To rate or send feedback:\n1. Open Contact.\n2. Enter your name and select 1 to 5 stars.\n3. Add your message or email (optional) and tap Submit.\nTop approved ratings are shown publicly by Admin.'
          : 'जी, रेटिंग और सुझाव देना बहुत आसान है:\n1. नीचे से Contact (संपर्क) खोलें।\n2. अपना नाम लिखें और 1 से 5 सितारे चुनें।\n3. चाहें तो अपना संदेश या ईमेल लिखकर Submit दबा दें।\nबढ़िया रेटिंग को Admin सबके देखने के लिए प्रकाशित भी करते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Contact' : 'संपर्क खोलें', action: 'nav_contact' }],
    };
  }

  // 3. App Version & Update History
  if (
    /(?:version|app\s*version|update\s*number|update\s*no|kaun\s*sa\s*update|konsa\s*update|kya\s*update\s*hua|changelog|संस्करण|वर्ज़न|वर्जन|अपडेट\s*नंबर|कौन\s*सा\s*अपडेट|क्या\s*अपडेट\s*हुआ)/.test(
      norm,
    )
  ) {
    return {
      topicId: 'feature_app_version',
      text:
        lang === 'en'
          ? `This app is on Update #${CURRENT_APP_UPDATE.updateNumber} (v${CURRENT_APP_UPDATE.version}). Check the full update history inside Settings.`
          : `जी, अभी यह ऐप Update #${CURRENT_APP_UPDATE.updateNumber} (संस्करण ${CURRENT_APP_UPDATE.version}) पर चल रहा है। पूरा अपडेट इतिहास Settings के अंदर देखा जा सकता है।`,
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 4. Daily Updates & Notices
  if (/(daily update|daily updates|announcement|announcements|notice|notices|suchna|khabar|ghoshna|अपडेट|घोषणा|सूचना|नोटिस|खबर)/.test(norm)) {
    return {
      topicId: 'feature_daily_updates',
      text:
        lang === 'en'
          ? 'Latest coaching announcements, test dates, and batch notices appear on the Home page and inside Settings under recent notices.'
          : 'जी, कोचिंग की सभी ताज़ा सूचनाएँ, टेस्ट की जानकारी और घोषणाएँ आपको मुख्य पन्ने (Home) पर और Settings की सूचना सूची में दिख जाती हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Go to Home' : 'मुख्य पन्ना देखें', action: 'nav_home' }],
    };
  }

  // 5. Notifications
  if (/(notification|notifications|alert|alerts|नोटिफ़िकेशन|नोटिफिकेशन|अलर्ट)/.test(norm)) {
    return {
      topicId: 'feature_settings_notifications',
      text:
        lang === 'en'
          ? 'To enable class alerts: open Settings → Notifications → tap Enable. You can also send a test notification once allowed.'
          : 'जी, कक्षा के अलर्ट पाने के लिए: Settings खोलें → Notifications भाग में जाकर चालू (Enable) बटन दबाएँ। अनुमति मिलते ही आप एक टेस्ट नोटिफ़िकेशन भी भेज सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 6. Camera / OCR permission
  if (/(camera permission|camera allow|कैमरा अनुमति|कैमरा चालू|कैमरा परमिशन)/.test(norm)) {
    return {
      topicId: 'feature_settings_camera',
      text:
        lang === 'en'
          ? 'Allow camera access inside Settings → Camera (OCR Scanner). It is used only when scanning textbook/notebook pages into Self Notes.'
          : 'जी, Settings में Camera (OCR Scanner) के सामने से आप अनुमति चालू कर सकते हैं। इसका उपयोग केवल कॉपी या किताब के पन्ने स्कैन करके Self Notes में लिखावट जोड़ने के लिए होता है।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 7. Offline Mode, Persistent Storage & Sync
  if (/(offline mode|offline kaise|persistent storage|offline storage|sync now|sync|सिंक|ऑफ़लाइन|ऑफलाइन|स्थायी स्टोरेज|इंटरनेट के बिना|बिना नेट)/.test(norm)) {
    return {
      topicId: 'feature_settings_offline',
      text:
        lang === 'en'
          ? 'How Offline Mode works:\n1. Install the app from the header or Settings.\n2. Self Notes are saved automatically on your device so you can read and edit them without internet.\n3. In Settings → Offline Storage & Sync, you can check sync status, tap Sync Now, and enable Persistent Storage.\nWhen internet returns, pending notes sync automatically.'
          : 'जी, Offline Mode का इस्तेमाल बहुत आसान है:\n1. ऐप को Home Screen पर Install कर लें।\n2. आपके Self Notes बिना इंटरनेट के भी आपके फ़ोन में सुरक्षित रहते हैं और आप उन्हें कभी भी पढ़ या लिख सकते हैं।\n3. Settings में जाकर Sync Status देख सकते हैं, "Sync Now" दबा सकते हैं और Offline Storage को स्थायी (Persistent) बना सकते हैं।\nइंटरनेट आते ही पेंडिंग नोट्स अपने आप सिंक हो जाते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 8. Share Website
  if (/(share website|copy link|link share|share kaise|शेयर|साझा|लिंक कॉपी|वेबसाइट भेजो)/.test(norm)) {
    return {
      topicId: 'feature_settings_share',
      text:
        lang === 'en'
          ? 'Open Settings and tap Share Website or Copy Link to share Advice Coaching Classes with classmates.'
          : 'जी, दोस्तों को यह वेबसाइट भेजने के लिए Settings खोलें और "Share Website" या "Copy Link" बटन दबा दें।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 9. Typing Assets partner link
  if (/(typing asset|typing assets|studytype|study type|typing app|टाइपिंग|टाइपिंग एसेट्स)/.test(norm)) {
    return {
      topicId: 'feature_typing_assets',
      text:
        lang === 'en'
          ? 'Typing Assets (StudyType) is a companion typing link available inside Settings under Coaching, Share & Management.'
          : 'जी, टाइपिंग अभ्यास वाला सहयोगी लिंक आपको Settings के अंदर मिल जाता है, जहाँ से आप सीधे उसे खोल सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 10. Admin Panel
  if (/(admin panel|admin feature|admin|passcode|एडमिन|पासकोड|एडमिन पैनल)/.test(norm)) {
    return {
      topicId: 'feature_admin_panel',
      text:
        lang === 'en'
          ? 'The Admin Panel inside Settings is locked by a private passcode for authorized coaching management only. Admins can update coaching details, notes/PDFs, gallery media, daily notices, student records, approved ratings, and SEO settings.'
          : 'जी, Admin Panel Settings के अंदर दिया गया है और यह केवल निजी पासकोड से खुलता है। यहाँ से संचालक कोचिंग जानकारी, Notes/PDF, Photos/Videos, Daily Notices, Student Records, Ratings और SEO सेटिंग्स मैनेज करते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 11. Troubleshooting / Problem solving
  if (/(problem|issue|not working|error|nahi khul|nahi chal|slow|stuck|problem aa|दिक्कत|समस्या|नहीं खुल|नहीं चल|एरर|धीमा|काम नहीं)/.test(norm)) {
    return {
      topicId: 'feature_troubleshooting',
      text:
        lang === 'en'
          ? 'Quick troubleshooting steps:\n1. Refresh the page and check your internet connection.\n2. If Self Notes show pending sync, open Settings → Sync Now.\n3. If a PDF fails to open, try switching Wi-Fi/mobile data or re-opening Notes.\n4. If voice/mic does not respond, allow microphone/audio permission in your browser.\nIf the issue continues, contact Surendra Sir from the Contact page.'
          : 'जी, वेबसाइट में कोई दिक्कत आए तो ये आसान कदम आज़माएँ:\n1. पेज को एक बार Refresh करें और इंटरनेट कनेक्शन जाँचें।\n2. Self Notes में Sync पेंडिंग दिखे तो Settings → Sync Now दबाएँ।\n3. कोई PDF न खुले तो नेट बदलकर या Notes दोबारा खोलकर देखें।\n4. आवाज़ या माइक काम न करे तो ब्राउज़र में Sound/Mic अनुमति जाँचें।\nफिर भी परेशानी रहे तो Contact पन्ने से सुरेंद्र सर से संपर्क करें।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 12. Sound toggle
  if (/(sound toggle|sound off|sound on|sound setting|mute app|आवाज़ बंद|आवाज बंद|साउंड)/.test(norm)) {
    return {
      topicId: 'feature_settings_sound',
      text:
        lang === 'en'
          ? 'Toggle app sound effects in Settings, and tap the speaker icon at the top right of this chat to turn my voice on or off.'
          : 'जी, पूरे ऐप का साउंड Settings से चालू या बंद होता है। और मेरी आवाज़ चालू/बंद करने के लिए ऊपर दाईं ओर स्पीकर बटन दबाएँ।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 13. Full Settings Overview
  if (/(^|\s)(settings|setting|सेटिंग्स|सेटिंग|सैटिंग)(\s|$)/.test(norm) && !/(profile|theme|install|language)/.test(norm)) {
    return {
      topicId: 'feature_settings_overview',
      text:
        lang === 'en'
          ? 'In Settings you can: edit Student Profile, open/export Self Notes, switch Theme (Navy Blue/Dark/Light), change Language (Hindi/English), toggle Sound, enable Notifications & Camera (OCR), check Offline Storage & Sync, Install/Share the app, check Version/Notices, open Typing Assets, and unlock the passcode-protected Admin Panel.'
          : 'जी, Settings के अंदर ये सभी वास्तविक सुविधाएँ हैं:\n• Student Profile बदलना\n• Self Notes खोलना व Backup लेना\n• Theme (गहरा नीला, काला, हल्का) और Language (हिंदी/English)\n• Sound, Notifications और Camera (OCR)\n• Offline Storage & Sync Now\n• App Install, Share Link, Version इतिहास और Admin Panel।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 14. Video Notes & Classroom Gallery
  if (/(video|videos|gallery|classroom photo|campus|वीडियो|गैलरी|क्लास की फोटो|तस्वीरें|तस्वीर)/.test(norm)) {
    return {
      topicId: 'feature_video_gallery',
      text:
        lang === 'en'
          ? 'Coaching moments, classroom photos, and videos appear in the Home gallery and inside Photo Notes under the Notes section.'
          : 'जी, कोचिंग और कक्षा की तस्वीरें व वीडियो आपको मुख्य पन्ने की गैलरी और Notes के अंदर Photo Notes भाग में मिल जाते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Notes' : 'नोट्स खोलें', action: 'nav_notes' }],
    };
  }

  // 15. Self Notes tools & Backup
  if (/(backup|export note|export self|trash|restore|delete note|favorite note|duplicate note|बैकअप|रीस्टोर|डिलीट नोट|ट्रैश|पसंदीदा नोट|कॉपी एक्सपोर्ट|नोट सेव)/.test(norm)) {
    return {
      topicId: 'feature_self_notes_tools',
      text:
        lang === 'en'
          ? 'In Self Notes (My Notes), you can create, rename, duplicate, favorite, style pages, zoom in/out, restore from Trash, scan pages using offline OCR, and export a backup file from Settings.'
          : 'जी, Self Notes (My Notes) में आप:\n1. नए नोट बना सकते हैं, नाम बदल सकते हैं और duplicate बना सकते हैं।\n2. Favorites में रख सकते हैं, page styling व zoom बदल सकते हैं।\n3. Trash से हटाए हुए नोट वापस Restore कर सकते हैं।\n4. Settings से अपने नोट्स का Backup भी डाउनलोड कर सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open My Notes' : 'मेरे नोट्स खोलें', action: 'nav_self_notes' }],
    };
  }

  // 16. About section's 8 cards
  if (/(vision|teaching approach|why choose|kyu chune|kaise padhate|padhane ka tarika|विज़न|विजन|क्यों चुनें|पढ़ाने का तरीका|खासियत|विशेषता)/.test(norm)) {
    return {
      topicId: 'feature_about_cards',
      text:
        lang === 'en'
          ? 'Inside About you will find 8 sections: About Us, Our Vision, Teaching Approach, Why Choose Us, Meet Our Teacher (Surendra Sir), About Developer (Hariom Kumar), Our Motto, and Contact & Location.'
          : 'जी, About (हमारे बारे में) भाग में 8 खंड हैं—संस्था का परिचय, हमारा लक्ष्य, पढ़ाने का तरीका, हमें क्यों चुनें, सुरेंद्र सर, निर्माता हरिओम कुमार, ध्येय वाक्य और संपर्क व पता।',
      suggestedActions: [{ label: lang === 'en' ? 'Open About' : 'हमारे बारे में देखें', action: 'nav_about' }],
    };
  }

  // 17. Student Profile details
  if (/(student profile|avatar|greeting|प्रोफाइल|अवतार|अपना नाम)/.test(norm)) {
    return {
      topicId: 'feature_student_profile',
      text:
        lang === 'en'
          ? 'Save your name, class (6th–12th), and avatar/photo in Student Profile to get a personal welcome on the Home screen.'
          : 'जी, Student Profile में अपना नाम, कक्षा (6 से 12) और फोटो/अवतार जोड़ने से Home पन्ने पर आपका व्यक्तिगत स्वागत दिखता है। Settings से इसे कभी भी बदला जा सकता है।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Profile' : 'प्रोफाइल खोलें', action: 'open_profile' }],
    };
  }

  // 18. Floating AI button & voice guide
  if (/(floating|advice ai button|side wala button|tairta|नीचे खींच|तैरता बटन|बोलकर सुना|new chat|history|इतिहास|नई चैट)/.test(norm)) {
    return {
      topicId: 'feature_assistant_guide',
      text:
        lang === 'en'
          ? 'Each time you reopen this assistant, a fresh empty chat starts automatically. Older conversations stay separately in the History menu (top-left 3-line icon). You can drag the floating Advice AI button downward to hide it, and toggle voice playback with the top-right speaker icon.'
          : 'जी, हर बार जब आप इस Assistant को खोलते हैं, एक बिल्कुल नई और साफ़ चैट शुरू होती है। पुरानी बातचीत ऊपर बाईं ओर तीन-लाइन मेनू के History भाग में अलग से सुरक्षित रहती है। किनारे वाला तैरता बटन नीचे खींचकर छिपाया जा सकता है, और ऊपर दाईं ओर स्पीकर आइकन से आवाज़ चालू/बंद होती है।',
      suggestedActions: [],
    };
  }

  return null;
}

export function getVerifiedSubjectsList(siteData?: SiteData): string[] {
  const fromData = (siteData?.teacher?.subjectsTaught || [])
    .map((s) => s.trim())
    .filter(Boolean);
  if (fromData.length > 0) return fromData;
  return [];
}

export function getVerifiedPhone(siteData?: SiteData): string {
  return siteData?.coaching?.phone?.trim() || '';
}

export function getVerifiedAddress(siteData?: SiteData): string {
  const raw = siteData?.coaching?.address?.trim() || 'Ramauli, Darbhanga';
  return raw.replace(/\bramouli\b|\bramoli\b/gi, 'Ramauli');
}

function toPureHindiQuals(raw: string): string {
  return raw
    .replace(/M\.?\s*A\.?\s*\(Political Science\)/gi, 'एम ए राजनीति विज्ञान')
    .replace(/M\.?\s*A\.?/gi, 'एम ए')
    .replace(/I\.?\s*T\.?\s*I\.?/gi, 'आई टी आई')
    .replace(/C\.?\s*I\.?\s*T\.?\s*S\.?\s*\(Electrician\)/gi, 'सी आई टी एस इलेक्ट्रीशियन')
    .replace(/C\.?\s*I\.?\s*T\.?\s*S\.?/gi, 'सी आई टी एस')
    .replace(/Electrician/gi, 'इलेक्ट्रीशियन')
    .replace(/Political Science/gi, 'राजनीति विज्ञान');
}

function toPureHindiAddress(addr: string): string {
  if (/ramauli/i.test(addr) && /darbhanga/i.test(addr)) {
    return 'रामौली, दरभंगा';
  }
  return addr.replace(/ramauli/gi, 'रामौली').replace(/darbhanga/gi, 'दरभंगा').replace(/bihar/gi, 'बिहार');
}

export const KNOWLEDGE_BASE_ITEMS: KnowledgeItem[] = [
  {
    id: 'coaching_identity',
    category: 'coaching',
    titleHi: 'एडवाइस कोचिंग क्लासेस का परिचय',
    titleEn: 'About Advice Coaching Classes',
    keywords: [
      'advice', 'coaching', 'classes',
      'coaching kya hai', 'coaching ke bare', 'institute', 'sanstha',
      'संस्था', 'कोचिंग', 'परिचय', 'एडवाइस', 'kiski coaching', 'kisne shuru', 'about coaching',
    ],
    semanticSummary:
      'Advice Coaching Classes is a coaching institute in Ramauli, Darbhanga, Bihar led by Surendra Sir for students of Class 6 to Class 12 with English as the primary subject.',
    buildAnswer: (lang, _queryNorm, siteData) => {
      const addr = getVerifiedAddress(siteData);
      const addrHi = toPureHindiAddress(addr);
      const teacherName = siteData?.teacher?.name?.trim() || 'Surendra Sir';
      const classes = siteData?.coaching?.classesRangeText?.trim() || 'Class 6 to Class 12';
      const tagline = siteData?.coaching?.tagline?.trim() || 'TO STRUGGLE, TAKE SUCCESS.';

      if (lang === 'en') {
        return {
          text: `Advice Coaching Classes is a coaching institute in ${addr}, Bihar, run by ${teacherName}. It teaches students from ${classes}, with English as the primary subject. Motto: "${tagline}".`,
          suggestedActions: [{ label: 'Open About', action: 'nav_about' }],
          followUp: {
            question: 'Would you like to know more about Surendra Sir?',
            topicId: 'teacher_surendra_sir',
          },
        };
      }

      return {
        text: `जी, Advice Coaching Classes ${addrHi}, बिहार में स्थित शिक्षण संस्थान है। इसे सुरेंद्र सर चलाते हैं और यहाँ कक्षा 6 से 12 तक के विद्यार्थियों को मुख्य रूप से English बहुत सरल तरीके से पढ़ाई जाती है। संस्थान का ध्येय वाक्य है—संघर्ष करो, सफलता प्राप्त करो।`,
        suggestedActions: [{ label: 'हमारे बारे में देखें', action: 'nav_about' }],
        followUp: {
          question: 'क्या आप सुरेंद्र सर के बारे में भी जानना चाहेंगे?',
          topicId: 'teacher_surendra_sir',
        },
      };
    },
  },
  {
    id: 'teacher_surendra_sir',
    category: 'teacher',
    titleHi: 'सुरेंद्र सर (शिक्षक एवं संचालक)',
    titleEn: 'Surendra Sir — Founder & Teacher',
    keywords: [
      'surendra', 'sir', 'teacher', 'shikshak', 'director', 'founder', 'owner', 'sanchalak',
      'qualification', 'qualifications', 'degree', 'education', 'padhai', 'yogyata',
      'experience', 'anubhav', 'kon chalata', 'kaun chalata', 'kiski coaching',
      'who runs', 'who owns', 'who teaches',
      'सुरेंद्र', 'सर', 'शिक्षक', 'संचालक', 'योग्यता', 'अनुभव', 'डिग्री',
    ],
    semanticSummary:
      'Surendra Sir is the founder and teacher of Advice Coaching Classes with M.A. (Political Science), ITI, CITS (Electrician) qualifications and 8 years of teaching experience.',
    buildAnswer: (lang, queryNorm, siteData) => {
      const quals =
        siteData?.teacher?.qualifications?.trim() || 'M.A. (Political Science), ITI, CITS (Electrician)';
      const qualsHi = toPureHindiQuals(quals);
      const exp = siteData?.teacher?.experience?.trim() || '8 years';
      const expHi = exp.replace(/years?/i, 'वर्ष').replace(/yrs?/i, 'वर्ष');

      const askingQual = /(qualification|degree|padhai|yogyata|योग्यता|डिग्री|पढ़े)/.test(queryNorm);
      const askingExp = /(experience|anubhav|kitne saal|kitne varsh|kab se|अनुभव|कितने साल|कितने वर्ष)/.test(queryNorm);

      if (lang === 'en') {
        if (askingQual && !askingExp) {
          return { text: `Surendra Sir's qualifications are ${quals}.` };
        }
        if (askingExp && !askingQual) {
          return { text: `Surendra Sir has ${exp} of teaching experience.` };
        }
        return {
          text: `Surendra Sir is the founder and teacher of Advice Coaching Classes. Qualifications: ${quals}. Experience: ${exp}. He teaches English for Classes 6 to 12.`,
          suggestedActions: [{ label: 'Teacher Profile', action: 'nav_about' }],
        };
      }

      if (askingQual && !askingExp) {
        return { text: `जी, सुरेंद्र सर की योग्यता ${qualsHi} है।` };
      }
      if (askingExp && !askingQual) {
        return { text: `जी, सुरेंद्र सर के पास ${expHi} का पढ़ाने का अनुभव है।` };
      }
      return {
        text: `जी, सुरेंद्र सर Advice Coaching Classes के संस्थापक और शिक्षक हैं। उनकी योग्यता ${qualsHi} है और उनके पास ${expHi} का अनुभव है। वे कक्षा 6 से 12 तक मुख्य रूप से English पढ़ाते हैं।`,
        suggestedActions: [{ label: 'शिक्षक परिचय देखें', action: 'nav_about' }],
      };
    },
  },
  {
    id: 'classes_and_curriculum',
    category: 'classes',
    titleHi: 'कक्षाएँ और विषय',
    titleEn: 'Classes & Subjects',
    keywords: [
      'class', 'classes', 'subject', 'subjects', 'vishay', 'kaksha',
      '6th', '7th', '8th', '9th', '10th', '11th', '12th', '6 to 12', '6 se 12',
      'english', 'padhaya', 'syllabus', 'course', 'stream',
      'कक्षा', 'कक्षाएँ', 'विषय', 'पढ़ाया', 'इंग्लिश', 'अंग्रेजी', 'अंग्रेज़ी',
    ],
    semanticSummary:
      'Advice Coaching Classes teaches students from Class 6 to Class 12 with English as the primary subject.',
    buildAnswer: (lang, queryNorm, siteData) => {
      const subjects = getVerifiedSubjectsList(siteData);
      const askingSubjects = /(subject|subjects|vishay|english|विषय|इंग्लिश|अंग्रेजी|अंग्रेज़ी)/.test(queryNorm);

      if (lang === 'en') {
        const extra =
          subjects.length > 0
            ? ` Listed subjects: ${subjects.join(', ')}.`
            : ' English is the primary subject taught here. For details on any other subject, please check with Surendra Sir.';
        return {
          text: `Classes 6 to 12 are taught at Advice Coaching Classes.${askingSubjects ? extra : ''}`,
          suggestedActions: [{ label: 'Open Notes', action: 'nav_notes' }],
        };
      }

      const extra =
        subjects.length > 0
          ? ` उपलब्ध जानकारी के अनुसार यहाँ ${subjects.join(', ')} पढ़ाए जाते हैं।`
          : ' यहाँ मुख्य विषय English है। किसी अन्य विषय की पक्की जानकारी के लिए आप सुरेंद्र सर से सीधे बात कर सकते हैं।';
      return {
        text: `जी, यहाँ कक्षा 6 से 12 तक के विद्यार्थियों को पढ़ाया जाता है।${askingSubjects ? extra : ''}`,
        suggestedActions: [{ label: 'नोट्स खोलें', action: 'nav_notes' }],
      };
    },
  },
  {
    id: 'contact_and_location',
    category: 'location',
    titleHi: 'पता और संपर्क',
    titleEn: 'Location & Contact',
    keywords: [
      'address', 'location', 'located', 'situated', 'where', 'pata', 'kaha', 'kahan',
      'ramauli', 'darbhanga', 'bihar', 'phone', 'mobile', 'number', 'call', 'whatsapp',
      'email', 'mail', 'map', 'maps', 'contact', 'sampark',
      'पता', 'कहाँ', 'कहा', 'रामौली', 'दरभंगा', 'बिहार', 'फोन', 'नंबर', 'संपर्क', 'व्हाट्सएप',
    ],
    semanticSummary:
      'Advice Coaching Classes is located in Ramauli, Darbhanga, Bihar.',
    buildAnswer: (lang, queryNorm, siteData) => {
      const addr = getVerifiedAddress(siteData);
      const addrHi = toPureHindiAddress(addr);
      const phone = getVerifiedPhone(siteData);
      const email = siteData?.coaching?.email?.trim() || '';
      const hours = siteData?.coaching?.officeHours?.trim() || '';
      const askingPhone = /(phone|mobile|number|call|फोन|मोबाइल|नंबर|कॉल)/.test(queryNorm);

      const actions: ChatbotSuggestedAction[] = [];
      if (phone) actions.push({ label: lang === 'en' ? 'Call Surendra Sir' : 'कॉल करें', action: 'call_teacher' });
      actions.push({ label: lang === 'en' ? 'Open Contact' : 'संपर्क खोलें', action: 'nav_contact' });
      actions.push({ label: lang === 'en' ? 'Open Maps' : 'नक्शे पर देखें', action: 'open_maps' });

      if (lang === 'en') {
        if (askingPhone && !phone) {
          return {
            text: 'No phone number is currently saved in the app records. Please check the Contact page or visit Ramauli, Darbhanga.',
            suggestedActions: actions,
          };
        }
        const parts = [`Advice Coaching Classes is located in ${addr}, Bihar.`];
        if (phone) parts.push(`Phone: ${phone}.`);
        if (email) parts.push(`Email: ${email}.`);
        if (hours) parts.push(`Office hours: ${hours}.`);
        return { text: parts.join(' '), suggestedActions: actions };
      }

      if (askingPhone && !phone) {
        return {
          text: 'जी, अभी ऐप में कोई फोन नंबर दर्ज नहीं है। आप Contact पन्ना खोल सकते हैं या रामौली, दरभंगा आकर सुरेंद्र सर से मिल सकते हैं।',
          suggestedActions: actions,
        };
      }

      const partsHi = [`जी, Advice Coaching Classes ${addrHi}, बिहार में स्थित है।`];
      if (phone) partsHi.push(`फोन नंबर: ${phone}।`);
      if (email) partsHi.push(`ईमेल: ${email}।`);
      if (hours) partsHi.push(`समय: ${formatOfficeHoursHi(hours)}।`);
      return { text: partsHi.join(' '), suggestedActions: actions };
    },
  },
  {
    id: 'fees_and_admission',
    category: 'admission',
    titleHi: 'फीस, समय और प्रवेश',
    titleEn: 'Fees, Timings & Admission',
    keywords: [
      'fee', 'fees', 'rupees', 'paisa', 'shulk', 'admission', 'join', 'pravesh',
      'batch', 'timing', 'timings', 'time', 'schedule', 'samay', 'kitna', 'kab',
      'फीस', 'प्रवेश', 'एडमिशन', 'बैच', 'समय', 'टाइमिंग',
    ],
    semanticSummary:
      'Exact fee structure, batch timings, and admission dates are not listed in the app data.',
    buildAnswer: (lang, _queryNorm, siteData) => {
      const phone = getVerifiedPhone(siteData);
      const hours = siteData?.coaching?.officeHours?.trim() || '';
      const actions: ChatbotSuggestedAction[] = [];
      if (phone) actions.push({ label: lang === 'en' ? 'Call Surendra Sir' : 'कॉल करें', action: 'call_teacher' });
      actions.push({ label: lang === 'en' ? 'Open Contact' : 'संपर्क देखें', action: 'nav_contact' });

      if (lang === 'en') {
        const extra = hours ? ` Recorded office hours: ${hours}.` : '';
        return {
          text: `Exact fees, batch timings, and admission dates are not saved in the app data right now.${extra} Please contact Surendra Sir directly for accurate details.`,
          suggestedActions: actions,
        };
      }

      const extraHi = hours ? ` अभी दर्ज समय: ${formatOfficeHoursHi(hours)}।` : '';
      return {
        text: `जी, अभी ऐप के डेटा में सटीक फीस, बैच का समय या प्रवेश की तारीख दर्ज नहीं है।${extraHi} सही जानकारी के लिए कृपया सीधे सुरेंद्र सर से संपर्क करें।`,
        suggestedActions: actions,
      };
    },
  },
  {
    id: 'notes_and_pdf_resources',
    category: 'notes',
    titleHi: 'नोट्स, पीडीएफ और सेल्फ नोट्स',
    titleEn: 'Notes, PDFs & Self Notes',
    keywords: [
      'note', 'notes', 'pdf', 'pdfs', 'photo', 'photos', 'study material', 'material',
      'download', 'self note', 'self notes', 'my notes', 'notebook', 'create note',
      'नोट्स', 'पीडीएफ', 'फोटो', 'सामग्री', 'सेल्फ नोट', 'माई नोट्स', 'नोटबुक',
    ],
    semanticSummary:
      'Students can view PDF notes, photo notes, and personal offline self-notes inside the Notes section.',
    buildAnswer: (lang, queryNorm, siteData) => {
      const pubNotes = (siteData?.learningHub || []).filter((n) => n.published);
      const pdfCount = pubNotes.filter((n) => n.resourceKind === 'pdf' || Boolean(n.pdfUrl)).length;
      const photoCount = (siteData?.gallery || []).filter(
        (g) => g.published && g.mediaType === 'image',
      ).length;
      const askingSelfNote = /(self note|my notes|notebook|create note|सेल्फ नोट|माई नोट्स|नोटबुक)/.test(queryNorm);

      if (lang === 'en') {
        if (askingSelfNote) {
          return {
            text: 'How to use Self Notes (My Notes):\n1. Open Notes → My Notes.\n2. Tap Create Note to write, edit, favorite, or style your page.\n3. Notes save automatically offline on your device and sync when online.\nYou can also scan text from a photo using OCR.',
            suggestedActions: [{ label: 'Open My Notes', action: 'nav_self_notes' }],
          };
        }
        return {
          text: `How to use Notes & PDFs:\n1. Open the Notes section from navigation.\n2. Pick PDF Notes, Photo Notes, or My Notes (Self Notes).\n3. Tap any PDF or photo note to read or download it.${pdfCount > 0 ? ` Currently ${pdfCount} PDF(s) and ${photoCount} photo note(s) are published.` : ''}`,
          suggestedActions: [{ label: 'Open Notes', action: 'nav_notes' }],
        };
      }

      if (askingSelfNote) {
        return {
          text: 'जी, Self Notes (My Notes) आपकी अपनी डिजिटल कॉपी है। इसे ऐसे इस्तेमाल करें:\n1. Notes → My Notes खोलें।\n2. नया नोट बनाने के लिए Create Note दबाएँ।\n3. लिखने पर नोट अपने आप ऑफ़लाइन सुरक्षित हो जाता है और नेट मिलने पर सिंक होता है।\nआप फोटो से अक्षर निकालने (OCR) की सुविधा भी इस्तेमाल कर सकते हैं।',
          suggestedActions: [{ label: 'मेरे नोट्स खोलें', action: 'nav_self_notes' }],
        };
      }
      const countsHi =
        pdfCount > 0 || photoCount > 0
          ? ` अभी यहाँ ${pdfCount} PDF और ${photoCount} फोटो नोट्स उपलब्ध हैं।`
          : '';
      return {
        text: `जी, Notes और PDF देखने का तरीका:\n1. नेविगेशन से Notes भाग खोलें।\n2. अपनी पसंद से PDF Notes, Photo Notes या My Notes (Self Notes) चुनें।\n3. किसी भी PDF या फोटो पर टैप करके आसानी से पढ़ें।${countsHi}`,
        suggestedActions: [{ label: 'नोट्स खोलें', action: 'nav_notes' }],
      };
    },
  },
  {
    id: 'ocr_scanner_guide',
    category: 'ocr',
    titleHi: 'फोटो से लिखावट स्कैन करना (OCR)',
    titleEn: 'Offline OCR Scanner',
    keywords: [
      'ocr', 'scan', 'scanner', 'camera', 'photo to text', 'image to text', 'text scan',
      'photo se text', 'स्कैन', 'स्कैनर', 'कैमरा', 'ओसीआर', 'फोटो से टेक्स्ट', 'अक्षर',
    ],
    semanticSummary:
      'Offline OCR feature extracts text from photos and inserts it into a note.',
    buildAnswer: (lang) => {
      if (lang === 'en') {
        return {
          text: 'To scan text from a photo into Self Notes:\n1. Open Notes → My Notes and open/create a note.\n2. Tap the OCR / Scan button.\n3. Select or capture a clear photo of printed text.\n4. Insert the extracted text straight into your note.',
          suggestedActions: [{ label: 'Open Notes', action: 'nav_notes' }],
        };
      }
      return {
        text: 'जी, फोटो से लिखावट निकालकर नोट में जोड़ना बहुत आसान है:\n1. Notes → My Notes खोलकर कोई नोट चुनें या नया बनाएँ।\n2. OCR / Scan बटन दबाएँ।\n3. किसी साफ़ पेज की फोटो चुनें या कैमरे से खींचें।\n4. निकली हुई लिखावट तुरंत आपके नोट में जुड़ जाती है।',
        suggestedActions: [{ label: 'नोट्स खोलें', action: 'nav_notes' }],
      };
    },
  },
  {
    id: 'developer_hariom_kumar',
    category: 'developer',
    titleHi: 'वेबसाइट के निर्माता — हरिओम कुमार',
    titleEn: 'Website Developer — Hariom Kumar',
    keywords: [
      'hariom', 'kumar', 'developer', 'creator', 'made by', 'kisne banayi', 'kisne banaya',
      'who built', 'who made', 'who created', 'first student', 'pehla student',
      '387', 'matric', 'commerce', 'bseb', '2027', '2028',
      'हरिओम', 'कुमार', 'डेवलपर', 'किसने बनाई', 'किसने बनाया', 'पहला छात्र', 'कॉमर्स', 'मैट्रिक',
    ],
    semanticSummary:
      'Website developed by Hariom Kumar, the first student of Surendra Sir, studying Class 11 Commerce (BSEB), scored 387 marks in Matric, Class 12 in 2027, board exam in February 2028.',
    buildAnswer: (lang, queryNorm) => {
      const askingStudies = /(padhai|padhta|study|studying|class|marks|number|result|387|commerce|matric|पढ़|पढ़ाई|अंक|नंबर|मैट्रिक|कॉमर्स)/.test(queryNorm);
      if (lang === 'en') {
        return {
          text: askingStudies
            ? 'Hariom Kumar is studying Class 11 (Commerce, BSEB). He scored 387 marks in Matric, will enter Class 12 in 2027, and will take the Class 12 board exam in February 2028.'
            : 'This website was developed by Hariom Kumar, the first student of Surendra Sir. He is studying Class 11 (Commerce, BSEB), scored 387 marks in Matric, enters Class 12 in 2027, and takes his Class 12 board exam in February 2028.',
          suggestedActions: [{ label: 'Developer Info', action: 'nav_about' }],
        };
      }
      return {
        text: askingStudies
          ? 'जी, हरिओम कुमार अभी बिहार बोर्ड से कक्षा 11 (Commerce) में पढ़ रहे हैं। उनके मैट्रिक में 387 अंक आए थे। वे 2027 में 12वीं में जाएँगे और फरवरी 2028 में बोर्ड परीक्षा देंगे।'
          : 'जी, यह वेबसाइट हरिओम कुमार ने बनाई है। वे सुरेंद्र सर के सबसे पहले छात्र हैं। अभी वे बिहार बोर्ड से कक्षा 11 (Commerce) पढ़ रहे हैं, उनके मैट्रिक में 387 अंक आए थे, और वे फरवरी 2028 में 12वीं की बोर्ड परीक्षा देंगे।',
        suggestedActions: [{ label: 'हमारे बारे में देखें', action: 'nav_about' }],
      };
    },
  },
  {
    id: 'study_tips',
    category: 'study_tips',
    titleHi: 'English पढ़ने के आसान उपाय',
    titleEn: 'English Study Tips',
    keywords: [
      'padhai kaise', 'kaise padhe', 'study tip', 'tips', 'english kaise sikhe', 'yaad kaise',
      'exam ki taiyari', 'topper', 'पढ़ाई कैसे', 'कैसे पढ़ें', 'याद कैसे', 'परीक्षा की तैयारी',
      'अंग्रेज़ी कैसे सीखें', 'अंग्रेजी कैसे सीखें', 'मन लगाकर',
    ],
    semanticSummary: 'Practical, gentle study tips for English students.',
    buildAnswer: (lang, queryNorm) => {
      const askingEnglish = /(english|अंग्रेज़ी|अंग्रेजी|इंग्लिश)/.test(queryNorm);
      if (lang === 'en') {
        return {
          text: askingEnglish
            ? 'Read one short English paragraph aloud every day, note 5 new words with Hindi meanings, and revise one grammar rule (like Tenses or Articles) with 3 small sentences.'
            : 'Study in calm 30-minute blocks, write important points in your Self Notes, and revise the same evening without stress.',
        };
      }
      return {
        text: askingEnglish
          ? 'जी, English सीखना बहुत आसान है! रोज़ बस 5 नए शब्द और उनके हिंदी अर्थ लिखें, एक छोटा paragraph ज़ोर से पढ़ें और किसी एक grammar topic (जैसे Tense या Article) के 3 छोटे वाक्य बनाएँ। धीरे-धीरे आपका आत्मविश्वास अपने आप बढ़ जाएगा।'
          : 'जी, पढ़ाई को बोझ समझकर नहीं बल्कि छोटे-छोटे कदमों में कीजिए—रोज़ 30 मिनट ध्यान से पढ़ें, मुख्य बातें अपने Self Notes में लिखें और सोने से पहले एक बार दोहरा लें।',
      };
    },
  },
  {
    id: 'app_features_and_usage',
    category: 'app_features',
    titleHi: 'वेबसाइट और ऐप की सुविधाएँ',
    titleEn: 'Using the Website & App Features',
    keywords: [
      'app', 'website', 'feature', 'features', 'suvidha', 'install', 'pwa', 'download app',
      'home screen', 'theme', 'navy', 'dark', 'light', 'profile', 'student profile',
      'settings', 'offline', 'use', 'how to use', 'kaise chalaye',
      'ऐप', 'वेबसाइट', 'फीचर', 'सुविधा', 'इंस्टॉल', 'थीम', 'प्रोफाइल', 'सेटिंग्स', 'ऑफ़लाइन', 'इस्तेमाल',
    ],
    semanticSummary:
      'Explains how to install the app, switch themes, edit Student Profile, and use website features.',
    buildAnswer: (lang, queryNorm) => {
      const askingInstall = /(install|download app|pwa|home screen|इंस्टॉल|डाउनलोड)/.test(queryNorm);
      const askingTheme = /(theme|color|navy|dark|light|थीम|रंग|डार्क|लाइट)/.test(queryNorm);
      const askingProfile = /(profile|avatar|account|प्रोफाइल|नाम बदल)/.test(queryNorm);

      if (lang === 'en') {
        if (askingInstall) {
          return {
            text: 'To install this app on your phone: tap the Install App button in the top header or inside Settings. It will appear directly on your home screen.',
            suggestedActions: [{ label: 'Open Settings', action: 'nav_settings' }],
          };
        }
        if (askingTheme) {
          return {
            text: 'The default theme is Navy Blue. Switch between Navy Blue, Dark, and Light themes from the header or Settings.',
            suggestedActions: [{ label: 'Open Settings', action: 'nav_settings' }],
          };
        }
        if (askingProfile) {
          return {
            text: 'Open Settings → Student Profile to save your name, class (6th–12th), and avatar/photo.',
            suggestedActions: [{ label: 'Open Profile', action: 'open_profile' }],
          };
        }
        return {
          text: 'Available features: Home (updates & gallery), Notes (PDFs, Photo Notes & My Notes with OCR), About (Surendra Sir & coaching info), Contact (call, map & ratings), Settings (theme, language, profile, offline sync & Admin Panel), and this Personal AI Assistant for Website & English help.',
          suggestedActions: [{ label: 'Open Notes', action: 'nav_notes' }],
        };
      }

      if (askingInstall) {
        return {
          text: 'जी, इस ऐप को फ़ोन में Install करने का आसान तरीका:\n1. ऊपर पट्टी पर या Settings में "Install App" बटन दबाएँ।\n2. Confirm करें—अब यह सीधे आपकी Home Screen से ऐप की तरह खुलेगा और ऑफ़लाइन भी काम करेगा।',
          suggestedActions: [{ label: 'सेटिंग्स खोलें', action: 'nav_settings' }],
        };
      }
      if (askingTheme) {
        return {
          text: 'जी, ऐप का मुख्य रंग गहरा नीला (Navy Blue) है। आप ऊपर पट्टी या Settings से इसे कभी भी Navy Blue, Dark या Light कर सकते हैं।',
          suggestedActions: [{ label: 'सेटिंग्स खोलें', action: 'nav_settings' }],
        };
      }
      if (askingProfile) {
        return {
          text: 'जी, अपना नाम, कक्षा और तस्वीर बदलने के लिए Settings से Student Profile खोल लीजिए।',
          suggestedActions: [{ label: 'प्रोफाइल खोलें', action: 'open_profile' }],
        };
      }
      return {
        text: 'जी, हमारी वेबसाइट में ये सभी वास्तविक सुविधाएँ उपलब्ध हैं:\n• Home: ताज़ा सूचनाएँ और गैलरी\n• Notes: PDF Notes, Photo Notes और Self Notes (ऑफ़लाइन व OCR सहित)\n• About: सुरेंद्र सर, हरिओम कुमार और कोचिंग परिचय\n• Contact: पता, नक्शा, संपर्क व रेटिंग\n• Settings: Theme, Language, Profile, Offline Sync व Admin Panel।',
        suggestedActions: [{ label: 'नोट्स खोलें', action: 'nav_notes' }],
      };
    },
  },
  {
    id: 'motto_and_vision',
    category: 'motto',
    titleHi: 'संस्थान का ध्येय वाक्य',
    titleEn: 'Coaching Motto',
    keywords: [
      'motto', 'tagline', 'vision', 'struggle', 'success', 'dhyey',
      'ध्येय', 'मोटो', 'टैगलाइन', 'संघर्ष', 'सफलता',
    ],
    semanticSummary: 'The motto of Advice Coaching Classes is TO STRUGGLE, TAKE SUCCESS.',
    buildAnswer: (lang, _queryNorm, siteData) => {
      const motto = siteData?.coaching?.tagline?.trim() || 'TO STRUGGLE, TAKE SUCCESS.';
      return {
        text:
          lang === 'en'
            ? `The motto of Advice Coaching Classes is "${motto}".`
            : `जी, Advice Coaching Classes का ध्येय वाक्य है—संघर्ष करो, सफलता प्राप्त करो ("${motto}")।`,
      };
    },
  },
];

export function hasUnsupportedFacilityQuery(norm: string): boolean {
  const unsupported = [
    'swimming pool', 'hostel', 'gym', 'bus', 'transport', 'mess', 'canteen',
    'scholarship', 'online payment', 'fee payment', 'live class', 'zoom class',
    'हॉस्टल', 'बस सेवा', 'कैंटीन', 'ऑनलाइन पेमेंट', 'लाइव क्लास', 'जिम', 'स्विमिंग पूल',
  ];
  return unsupported.some((u) => norm.includes(u));
}

export function isOutOfDomainQuery(_rawQuery: string, _hasActiveContext = false): boolean {
  return false;
}

export function searchKnowledgeBaseFast(
  rawQuery: string,
  context?: AssistantContext,
): { item: KnowledgeItem | null; score: number } {
  const norm = normalizeQueryText(rawQuery);
  if (!norm) return { item: null, score: 0 };

  if (/(surendra sir ka kaun|surendra sir ka kon|सुरेंद्र सर का कौन|सर का कौन है|sir ka kaun hai|sir ka kon hai)/.test(norm)) {
    const dev = KNOWLEDGE_BASE_ITEMS.find((i) => i.id === 'developer_hariom_kumar');
    if (dev) return { item: dev, score: 40 };
  }

  if (hasUnsupportedFacilityQuery(norm)) {
    return { item: null, score: 0 };
  }

  // Context-aware follow-up resolution inside the current isolated session
  if (context?.lastTopicId === 'teacher_surendra_sir') {
    if (/(qualification|degree|experience|anubhav|subject|योग्यता|अनुभव|डिग्री|कितने साल)/.test(norm)) {
      const teacher = KNOWLEDGE_BASE_ITEMS.find((i) => i.id === 'teacher_surendra_sir');
      if (teacher) return { item: teacher, score: 35 };
    }
  }
  if (context?.lastTopicId === 'developer_hariom_kumar') {
    if (/(study|studying|padhai|padhta|class|marks|number|result|board|exam|पढ़|अंक|नंबर|परीक्षा)/.test(norm)) {
      const dev = KNOWLEDGE_BASE_ITEMS.find((i) => i.id === 'developer_hariom_kumar');
      if (dev) return { item: dev, score: 35 };
    }
  }

  const tokens = tokenize(norm);
  let bestItem: KnowledgeItem | null = null;
  let bestScore = 0;

  for (const item of KNOWLEDGE_BASE_ITEMS) {
    let score = 0;

    for (const kw of item.keywords) {
      const kwNorm = normalizeQueryText(kw);
      if (!kwNorm) continue;
      if (norm === kwNorm) {
        score += 24;
      } else if (kwNorm.includes(' ') && norm.includes(kwNorm)) {
        score += 14;
      } else if (!kwNorm.includes(' ') && kwNorm.length >= 3) {
        const isAsciiKw = /^[a-z0-9]+$/.test(kwNorm);
        const matchedSingle = isAsciiKw
          ? tokens.includes(kwNorm)
          : kwNorm.length >= 4 && norm.includes(kwNorm);
        if (matchedSingle) {
          score += kwNorm === 'coaching' || kwNorm === 'classes' || kwNorm === 'advice' ? 2 : 7;
        }
      }
    }

    const fastStopwords = new Set([
      'का', 'की', 'के', 'को', 'में', 'पर', 'से', 'है', 'हैं', 'था', 'थे', 'थी', 'क्या', 'कौन', 'कब', 'कैसे',
      'और', 'यह', 'वह', 'एवं', 'भी', 'तक', 'लिए', 'साथ', 'बारे', 'the', 'and', 'for', 'are', 'who',
      'what', 'when', 'how', 'from', 'with', 'about', 'that', 'this',
    ]);
    for (const token of tokens) {
      if (token === 'advice' || token === 'coaching' || token === 'classes') continue;
      for (const kw of item.keywords) {
        const kwNorm = normalizeQueryText(kw);
        if (!kwNorm || kwNorm.includes(' ')) continue;
        if (isFuzzyTokenMatch(token, kwNorm)) {
          score += token === kwNorm ? 5 : 3;
        }
      }
      if (token.length >= 3 && !fastStopwords.has(token)) {
        if (normalizeQueryText(item.titleHi).includes(token)) score += 2;
        if (normalizeQueryText(item.titleEn).includes(token)) score += 2;
      }
    }

    if (item.id === 'developer_hariom_kumar') {
      if (
        /(hariom|developer|kisne banayi|kisne banaya|who made|who built|first student|pehla student|387|commerce|2028)/.test(norm) ||
        (/(matric|10th|मैट्रिक)/.test(norm) && /(marks|number|result|kitne|kitna|अंक|नंबर)/.test(norm))
      ) {
        score += 22;
      }
    }
    if (item.id === 'teacher_surendra_sir') {
      if (/(surendra|teacher|shikshak|qualification|experience|anubhav|founder|owner|kon chalata|kaun chalata|सुरेंद्र|शिक्षक|योग्यता|अनुभव)/.test(norm)) {
        score += 18;
      }
    }
    if (item.id === 'coaching_identity') {
      if (/(advice coaching|एडवाइस कोचिंग|coaching kya hai|about coaching|coaching ke bare)/.test(norm)) {
        score += 20;
      }
    }
    if (item.id === 'classes_and_curriculum') {
      const withoutBrand = norm.replace(/advice\s+coaching\s+classes|एडवाइस\s+कोचिंग\s+क्लासेस/g, ' ');
      if (/(class|classes|kaksha|subject|subjects|vishay|6 to 12|6 se 12|10th|11th|12th|कक्षा|विषय)/.test(withoutBrand)) {
        score += 14;
      }
    }
    if (item.id === 'contact_and_location') {
      if (/(address|location|located|situated|where|pata|kaha|kahan|ramauli|darbhanga|phone|number|call|whatsapp|map|contact|पता|रामौली|दरभंगा|फोन|नंबर|संपर्क)/.test(norm)) {
        score += 18;
      }
    }
    if (item.id === 'fees_and_admission') {
      if (/(fee|fees|admission|batch|timing|time|schedule|shulk|namankan|फीस|प्रवेश|एडमिशन|नामांकन|बैच|समय)/.test(norm)) {
        score += 18;
      }
    }
    if (item.id === 'ocr_scanner_guide') {
      if (/(ocr|scan|scanner|photo se text|photo to text|ओसीआर|स्कैन)/.test(norm)) {
        score += 20;
      }
    }
    if (item.id === 'notes_and_pdf_resources') {
      if (/(pdf|notes|note|photo notes|my notes|self note|नोट्स|पीडीएफ|सेल्फ नोट)/.test(norm)) {
        score += 16;
      }
    }
    if (item.id === 'motto_and_vision') {
      if (/(motto|tagline|struggle|success|dhyey|मोटो|ध्येय|संघर्ष)/.test(norm)) {
        score += 18;
      }
    }
    if (item.id === 'study_tips') {
      if (/(padhai kaise|kaise padhe|english kaise sikhe|yaad kaise|study tip|पढ़ाई कैसे|कैसे पढ़ें|याद कैसे|अंग्रेज़ी कैसे सीखें|अंग्रेजी कैसे सीखें)/.test(norm)) {
        score += 18;
      }
    }
    if (item.id === 'app_features_and_usage') {
      if (/(install|pwa|theme|navy|dark|light|profile|settings|इंस्टॉल|थीम|प्रोफाइल)/.test(norm)) {
        score += 16;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return { item: bestItem, score: bestScore };
}

export interface ProcessedQueryResult {
  text: string;
  responseLanguage: AssistantLang;
  topicId?: string;
  kind:
    | 'exact_kb'
    | 'semantic_kb'
    | 'english_edu'
    | 'chitchat'
    | 'language_switch'
    | 'out_of_domain'
    | 'clarification'
    | 'unknown';
  suggestedActions: ChatbotSuggestedAction[];
  autoNavigateAction?: ChatbotActionType;
  followUp?: { question: string; topicId: string };
}

/**
 * Understand natural Hindi, Hinglish, and English commands asking to jump directly
 * to a real page/feature in Advice Coaching Classes (never fires on "how to" questions).
 */
export function matchDirectNavigationIntent(
  rawQuery: string,
  queryNorm: string,
  lang: AssistantLang,
): {
  topicId: string;
  text: string;
  suggestedActions: ChatbotSuggestedAction[];
  autoNavigateAction: ChatbotActionType;
} | null {
  const combined = `${rawQuery.toLowerCase()} ${queryNorm}`;

  // Skip informational "how to / kya hai / kaise" queries so we explain instead of jumping away
  if (/(kaise|kese|kya\s+hai|kya\s+hota|how\s+to|how\s+do|what\s+is|समझा|बताओ|कैसे\s*इस्तेमाल|कैसे\s*बना)/.test(combined)) {
    return null;
  }

  const hasGoVerb =
    /(khol\s*do|kholo|khol\s*de|khol\s*dijiye|kholna|le\s*chalo|le\s*jao|dikhao|chalo|open\s+|go\s+to|take\s+me\s+to|navigate\s+to|show\s+me|खोल\s*दो|खोलो|खोलिए|ले\s*चलो|ले\s*जाओ|दिखाओ|जाना\s*है)/i.test(
      combined,
    );
  if (!hasGoVerb) return null;

  const targets: Array<{
    topicId: string;
    match: RegExp;
    action: ChatbotActionType;
    hi: string;
    en: string;
    btnHi: string;
    btnEn: string;
  }> = [
    {
      topicId: 'nav_direct_self_notes',
      match: /(self\s*notes?|my\s*notes?|meri\s*copy|apni\s*copy|personal\s*notes?|माई\s*नोट्स|मेरी\s*कॉपी|सेल्फ\s*नोट्स)/i,
      action: 'nav_self_notes',
      hi: 'जी बिल्कुल! मैं आपको अभी आपकी डिजिटल कॉपी (**My Notes / Self Notes**) पर ले जा रही हूँ।',
      en: 'Sure! Taking you straight to your digital notebook (**My Notes / Self Notes**).',
      btnHi: 'My Notes खोलें',
      btnEn: 'Open My Notes',
    },
    {
      topicId: 'nav_direct_notes',
      match: /(\bnotes?\b|\bpdfs?\b|study\s*material|padhai\s*material|video\s*class|नोट्स|पीडीएफ)/i,
      action: 'nav_notes',
      hi: 'जी बिल्कुल! मैं आपको अभी **Notes और PDF** पेज पर ले जा रही हूँ, वहाँ आपको Class 12 English के नोट्स, PDF और वीडियो मिल जाएँगे।',
      en: 'Sure! Opening the **Notes & PDFs** section for you right now.',
      btnHi: 'Notes खोलें',
      btnEn: 'Open Notes',
    },
    {
      topicId: 'nav_direct_settings',
      match: /(settings?|theme|dark\s*mode|light\s*mode|offline\s*mode|notification|सेटिंग्स|थीम|ऑफलाइन)/i,
      action: 'nav_settings',
      hi: 'जी, मैं आपको अभी **Settings** पेज पर ले जा रही हूँ। वहाँ से आप थीम, भाषा, नोटिफिकेशन और ऑफ़लाइन मोड सेट कर सकते हैं।',
      en: 'Sure! Taking you to **Settings** where you can change theme, language, notifications, and offline options.',
      btnHi: 'Settings खोलें',
      btnEn: 'Open Settings',
    },
    {
      topicId: 'nav_direct_contact',
      match: /(contact|phone|number|enquiry|feedback|rating|review|सुझाव|रेटिंग|संपर्क|नंबर)/i,
      action: 'nav_contact',
      hi: 'जी बिल्कुल! मैं आपको **Contact** पेज पर ले जा रही हूँ। वहाँ से आप सीधे संपर्क, पूछताछ या रेटिंग-सुझाव भेज सकते हैं।',
      en: 'Sure! Opening the **Contact** page where you can reach Surendra Sir or submit feedback/ratings.',
      btnHi: 'Contact खोलें',
      btnEn: 'Open Contact',
    },
    {
      topicId: 'nav_direct_about',
      match: /(about|surendra\s*sir|hariom|developer|teacher\s*profile|हमारे\s*बारे|अबाउट|परिचय)/i,
      action: 'nav_about',
      hi: 'जी, मैं आपको **About** पेज पर ले जा रही हूँ—वहाँ Advice Coaching Classes, सुरेंद्र सर और वेबसाइट डेवलपर हरिओम कुमार की पूरी जानकारी है।',
      en: 'Sure! Opening the **About** page with full details about Advice Coaching Classes, Surendra Sir, and developer Hariom Kumar.',
      btnHi: 'About खोलें',
      btnEn: 'Open About',
    },
    {
      topicId: 'nav_direct_home',
      match: /(\bhome\b|main\s*page|start\s*page|updates?|gallery|photo|होम|मुख्य\s*पेज|अपडेट|गैलरी)/i,
      action: 'nav_home',
      hi: 'जी बिल्कुल! मैं आपको **Home** पेज पर ले जा रही हूँ। वहाँ आपको ताज़ा अपडेट, मुख्य झलकियाँ और सभी सेक्शन तुरंत मिल जाएँगे।',
      en: 'Sure! Taking you back to the **Home** page right now.',
      btnHi: 'Home खोलें',
      btnEn: 'Open Home',
    },
    {
      topicId: 'nav_direct_profile',
      match: /(profile|student\s*profile|account|login|नाम\s*बदल|प्रोफाइल|लॉगिन)/i,
      action: 'open_profile',
      hi: 'जी, मैं आपके लिए **Student Profile** विंडो खोल रही हूँ—वहाँ से आप अपना नाम और कक्षा अपडेट कर सकते हैं।',
      en: 'Sure! Opening your **Student Profile** panel right now.',
      btnHi: 'Profile खोलें',
      btnEn: 'Open Profile',
    },
    {
      topicId: 'nav_direct_maps',
      match: /(google\s*map|location|map|rasta|address|पता|नक्शा|लोकेशन|मैप)/i,
      action: 'open_maps',
      hi: 'जी, नीचे बटन दबाते ही Ramauli, Darbhanga का **Google Maps** रास्ता खुल जाएगा।',
      en: 'Tap the button below to open Ramauli, Darbhanga on **Google Maps**.',
      btnHi: 'Google Maps खोलें',
      btnEn: 'Open Google Maps',
    },
  ];

  for (const t of targets) {
    if (t.match.test(combined)) {
      return {
        topicId: t.topicId,
        text: lang === 'en' ? t.en : t.hi,
        suggestedActions: [{ label: lang === 'en' ? t.btnEn : t.btnHi, action: t.action }],
        autoNavigateAction: t.action,
      };
    }
  }

  return null;
}


import type { SiteData } from '../types/coaching';
import type { AssistantLang } from './assistantVoice';
import type { LearnedFact } from './assistantMemory';
import {
  formatOfficeHoursHi,
  matchExpandedGkAndMath,
  matchRichConversation,
  pickVariant,
} from './chatbotExtras';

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
  pendingFactToSave?: string;
  learnedFacts?: LearnedFact[];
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

export const OUT_OF_DOMAIN_RESPONSE_HI =
  'जी, माफ़ कीजिएगा, मुझे अभी इस विषय की पक्की जानकारी नहीं है। कोचिंग से जुड़ी जानकारी के लिए आप सुरेंद्र सर से संपर्क कर सकते हैं।';

export const OUT_OF_DOMAIN_RESPONSE_EN =
  'I am sorry, I do not have confirmed information about that topic right now. For coaching details, please check with Surendra Sir.';

export const UNKNOWN_QUERY_RESPONSE_HI =
  'माफ़ कीजिएगा, अभी मेरे पास इस सवाल की पक्की जानकारी नहीं है, और मैं गलत अंदाज़ा नहीं लगाऊँगा। मैं मुख्य रूप से Advice Coaching Classes, पढ़ाई और सामान्य ज्ञान के लिए बना हूँ—कोचिंग से जुड़ी जानकारी के लिए आप सुरेंद्र सर से संपर्क कर सकते हैं।';

export const UNKNOWN_QUERY_RESPONSE_EN =
  'I am sorry, I do not know the exact answer to that right now, and I prefer not to guess. I am mainly built for Advice Coaching Classes, studies, and verified general knowledge — for official coaching details, please check with Surendra Sir.';

export const CLARIFICATION_RESPONSE_HI =
  'लगता है आपका सवाल पूरा समझ नहीं आया। थोड़ा और साफ़ लिख दीजिए, मैं तुरंत मदद करूँगा।';

export const CLARIFICATION_RESPONSE_EN =
  'I did not quite catch that. Could you share a little more detail so I can help properly?';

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
    .replace(/\bka\s+hot\s*ba\b|\bkaisen\s+ba\b|\bka\s+ba\b/g, 'kya hai')
    .replace(/\bkaise\s+hola\b/g, 'kaise hota hai')
    .replace(/\bhot\s*ba\b|\bhola\b|\bbanela\b|\bhavela\b/g, 'hota hai')
    .replace(/\bkaam\s+karela\b|\bkam\s+karela\b/g, 'kaam karta hai')
    .replace(/\bkhulela\b/g, 'khulta hai')
    .replace(/\bkrta\b/g, 'karta')
    .replace(/\bkrti\b/g, 'karti')
    .replace(/\bkrte\b/g, 'karte')
    .replace(/\b(kaun|kya|kitna|kitne|kitni|kaha|kahan|kab|kyon)\s+h\b/g, '$1 hai')
    .replace(/\bh$/g, 'hai')
    .replace(/\bweb\s*site\b/g, 'website')
    .replace(/\bclr\b/g, 'colour')
    .replace(/\bflwr\b/g, 'flower')
    .replace(/\bpradhan\s*mantri\b/g, 'pradhanmantri')
    .replace(/\bmukhya\s*mantri\b/g, 'mukhyamantri')
    .replace(/\brashtra\s*pati\b/g, 'rashtrapati')
    .replace(/\braj\s*dhani\b|\brajdani\b/g, 'rajdhani')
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

  const englishRequestPatterns = [
    /\b(reply|answer|respond|speak|explain|tell|write|talk|chat)\s+(?:to\s+me\s+)?(?:in|with)\s+(?:simple\s+)?english\b/i,
    /\b(?:only\s+|just\s+|switch\s+to\s+|change\s+(?:language\s+)?to\s+|use\s+)english\b/i,
    /\benglish\s+(?:me|mein|m|main)\s*(?:batao|bataiye|bolo|jawab|reply|samjhao|likho)?\b/i,
    /\bin\s+english\b(?:\s+please)?\s*[.?!]*$/i,
    /इंग्लिश\s*में|अंग्रेजी\s*में|अंग्रेज़ी\s*में/i,
  ];

  const hindiRequestPatterns = [
    /\b(reply|answer|respond|speak|explain|tell|write|talk|chat)\s+(?:to\s+me\s+)?(?:in|with)\s+(?:simple\s+)?hindi\b/i,
    /\b(?:only\s+|just\s+|switch\s+to\s+|change\s+(?:language\s+)?to\s+|use\s+)hindi\b/i,
    /\bhindi\s+(?:me|mein|m|main)\s*(?:batao|bataiye|bolo|jawab|reply|samjhao|likho)?\b/i,
    /\bin\s+hindi\b(?:\s+please)?\s*[.?!]*$/i,
    /हिंदी\s*में|हिन्दी\s*में/i,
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
 * Warm, gentle, loving everyday conversation in pure Hindi (default) or English when requested.
 * Never guesses Good Night / शुभ रात्रि from the clock!
 */
export function matchGreetingOrConversation(
  rawQuery: string,
  lang: AssistantLang,
): string | null {
  const norm = normalizeQueryText(rawQuery);
  const wordCount = norm.split(/\s+/).filter(Boolean).length;

  // How is your day going / aaj ka din kaisa gaya
  if (
    /(aaj ka din kaisa|din kaisa gaya|din kaisa raha|din kaisa chal|how is your day|how was your day|आज का दिन कैसा|दिन कैसा गया|दिन कैसा रहा)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'My day is going well, thank you for asking! How has your day been?'
      : 'मेरा दिन अच्छा जा रहा है, पूछने के लिए धन्यवाद। आप बताइए, आपका दिन कैसा रहा?';
  }

  // User replying their day went good / bad
  if (
    wordCount <= 8 &&
    /(mera din acha|mera din accha|din acha gaya|din accha raha|accha gaya|acha gaya|bahut acha|badhiya hai|thik hai|sab badhiya|मेरा दिन अच्छा|बहुत अच्छा|बढ़िया है|सब ठीक है|ठीक हूँ)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'That makes me so happy to hear! Tell me, how can I help you today?'
      : 'वाह, यह सुनकर मुझे बहुत खुशी हुई! ऐसे ही खुश रहिए और मन लगाकर आगे बढ़िए। बताइए, अब मैं आपकी क्या मदद करूँ?';
  }

  // Feeling sad / tired / stressed / not feeling like studying
  if (
    /(mood kharab|man nahi lag|padhai me man|udaas|sad|tired|thak gaya|bored|bor ho raha|tension|मूड खराब|मन नहीं लग|पढ़ाई में मन नहीं|उदास|थक गया|बोर हो रहा|टेंशन)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'I understand, it is completely okay to feel tired sometimes. Take a short break, drink a glass of water, and start with just ten minutes of an easy topic. I am right here with you.'
      : 'जी, मैं समझ सकता हूँ। कभी-कभी मन थोड़ा भारी या थका हुआ लगना बिल्कुल सामान्य बात है। थोड़ा आराम कीजिए, एक गिलास पानी पीजिए और मुस्कुराइए। जब मन हल्का लगे, तब बस दस मिनट आसान पढ़ाई से शुरुआत कीजिए। आप बहुत अच्छा कर सकते हैं!';
  }

  // What are you doing?
  if (
    wordCount <= 7 &&
    /(kya kar rahe ho|kya kar rhe ho|what are you doing|kya chal raha|क्या कर रहे हो|क्या कर रहे हैं|क्या चल रहा)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'I am here and ready to help with your questions or studies. What would you like to know?'
      : 'मैं यहीं आपके सवालों के जवाब देने के लिए तैयार हूँ। बताइए, आज क्या जानना या पूछना चाहते हैं?';
  }

  // Have you eaten? (friendly everyday chat)
  if (
    wordCount <= 7 &&
    /(khana khaya|khana khaye|kha liya|lunch|dinner|breakfast|खाना खाया|खाना खाए|खाना खा लिए)/.test(norm)
  ) {
    return lang === 'en'
      ? 'Thank you for asking! As a digital assistant I do not need food, but please make sure you eat on time and take care of yourself.'
      : 'पूछने के लिए धन्यवाद! मैं एक डिजिटल सहायक हूँ, इसलिए मुझे खाने की आवश्यकता नहीं होती। आप अपना ध्यान रखिए और समय पर भोजन ज़रूर कीजिए।';
  }

  // Where do you live?
  if (
    wordCount <= 7 &&
    /(kaha rehte ho|kahan rahte ho|where do you live|कहाँ रहते हो|कहाँ रहते हैं)/.test(norm)
  ) {
    return lang === 'en'
      ? 'I live right inside the Advice Coaching Classes app so you can reach me anytime.'
      : 'जी, मैं इसी एडवाइस कोचिंग क्लासेस ऐप में रहता हूँ, ताकि जब भी आपको कोई जानकारी चाहिए हो, मैं तुरंत मदद कर सकूँ।';
  }

  // Compliments
  if (
    wordCount <= 8 &&
    /(tum acche ho|tum ache ho|bahut acche|bahut ache|good boy|nice ai|smart|love you|pyara|pyare|तुम अच्छे हो|बहुत अच्छे हो|अच्छा लगा|प्यारा|बहुत बढ़िया)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'Thank you for the compliment! Glad I could be helpful. Let me know whenever you need anything else.'
      : 'धन्यवाद! यह सुनकर अच्छा लगा कि मेरी मदद आपके काम आई। आगे भी कोई सवाल हो तो बेझिझक पूछिए।';
  }

  // How are you?
  if (
    /^(how are you|how r u|how are u|kaise ho|kaise hain|aap kaise ho|aap kaise hain|kya haal hai|kya hal hai|sab thik|कैसे हो|कैसे हैं|आप कैसे हैं|क्या हाल है|आप कैसे हो)$/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'I am doing very well, thank you for asking! How are you today?'
      : 'जी, मैं बिल्कुल ठीक और खुश हूँ! बहुत अच्छा लगा कि आपने मेरा हाल पूछा। आप बताइए, आप कैसे हैं और आज मैं आपकी क्या मदद करूँ?';
  }

  // Good morning
  if (/^(good morning|gm|suprabhat|सुप्रभात|गुड मॉर्निंग)$/.test(norm)) {
    return lang === 'en'
      ? 'Good morning! Wishing you a bright and joyful day ahead. How can I help you?'
      : 'सुप्रभात जी! आपका आज का दिन खुशियों और सफलता से भरा रहे। बताइए, मैं आपकी क्या सेवा कर सकता हूँ?';
  }

  // Good afternoon
  if (/^(good afternoon|shubh dopahar|गुड आफ्टरनून|शुभ दोपहर)$/.test(norm)) {
    return lang === 'en'
      ? 'Good afternoon! Hope your day is going smoothly. How can I help?'
      : 'शुभ दोपहर जी! उम्मीद है आपका दिन बहुत अच्छा चल रहा होगा। बताइए, क्या मदद करूँ?';
  }

  // Good evening
  if (/^(good evening|shubh sandhya|शुभ संध्या|गुड इवनिंग)$/.test(norm)) {
    return lang === 'en'
      ? 'Good evening! Hope you had a wonderful day. How can I help you?'
      : 'शुभ संध्या जी! उम्मीद है आपका आज का दिन अच्छा रहा होगा। बताइए, कैसे मदद करूँ?';
  }

  // Good night — ONLY if user explicitly wrote good night
  if (/^(good night|gn|shubh ratri|शुभ रात्रि|गुड नाइट)$/.test(norm)) {
    return lang === 'en'
      ? 'Good night! Sleep peacefully and wake up refreshed tomorrow.'
      : 'शुभ रात्रि जी! आराम से सोइए और मीठे सपने देखिए। कल फिर मिलेंगे।';
  }

  // Hello / Namaste
  if (/^(hello|hlo|namaste|namaskar|pranam|pranaam|नमस्ते|नमस्कार|प्रणाम|हेलो|हैलो|राम राम|राधे राधे)$/.test(norm)) {
    return lang === 'en'
      ? pickVariant(norm, [
          'Hello! Very happy to hear from you. How are you, and how can I help?',
          'Namaste! Glad you are here. Tell me, what can I help you with today?',
        ])
      : pickVariant(norm, [
          'नमस्ते जी! आप कैसे हैं? बताइए, आज मैं आपकी क्या मदद कर सकता हूँ?',
          'प्रणाम जी! स्वागत है आपका। कहिए, आज किस विषय पर जानकारी चाहिए?',
          'नमस्ते जी! आज क्या पूछना या समझना चाहते हैं? बेझिझक लिखिए।',
        ]);
  }

  // Hi / Hey
  if (/^(hi|hii|hiii|hey|heyy|हाय|हे|हाए)$/.test(norm)) {
    return lang === 'en'
      ? pickVariant(norm, [
          'Hi! So glad you dropped by. How is your day going?',
          'Hey there! Happy to chat with you. How can I help?',
        ])
      : pickVariant(norm, [
          'नमस्ते जी! कैसे हैं आप और आपका आज का दिन कैसा चल रहा है? बताइए, मैं क्या मदद करूँ?',
          'जी कहिए! बड़ी खुशी हुई आपको देखकर। आज क्या पूछना या जानना चाहते हैं?',
        ]);
  }

  // Hello + how are you combined
  if (
    wordCount <= 6 &&
    /^(hi|hello|hey|namaste)\s+(how are you|kaise ho|kaise hain|aap kaise hain)$/.test(norm)
  ) {
    return lang === 'en'
      ? 'Hello! I am doing wonderfully, thank you! How are you and how can I help?'
      : 'नमस्ते जी! मैं बिल्कुल ठीक हूँ, धन्यवाद! आप कैसे हैं? बताइए, आज आपकी क्या मदद करूँ?';
  }

  // Thank you
  if (/^(thank you|thanks|thank u|thx|tq|dhanyawad|dhanyavad|shukriya|बहुत धन्यवाद|धन्यवाद|शुक्रिया|थैंक यू|थैंक्स)$/.test(norm)) {
    return lang === 'en'
      ? 'You are always welcome! Feel free to ask anything whenever you like.'
      : 'अरे, इसमें धन्यवाद की कोई बात नहीं जी! आपकी मदद करके मुझे बहुत खुशी हुई। कोई भी सवाल हो तो बेझिझक पूछिए।';
  }

  // Welcome
  if (/^(welcome|you are welcome|your welcome|swagat hai|स्वागत है)$/.test(norm)) {
    return lang === 'en'
      ? 'Thank you! I am glad to help.'
      : 'आपका बहुत-बहुत धन्यवाद जी! मैं हमेशा आपकी मदद के लिए हाज़िर हूँ।';
  }

  // Bye
  if (/^(bye|bye bye|goodbye|good bye|see you|alvida|tata|बाय|अलविदा|फिर मिलेंगे|चलता हूँ|जाता हूँ)$/.test(norm)) {
    return lang === 'en'
      ? 'Goodbye! Take great care of yourself and keep shining in your studies.'
      : 'अच्छा जी, अपना पूरा ध्यान रखिएगा और खूब मन लगाकर पढ़ाई कीजिएगा। फिर जल्दी मिलेंगे!';
  }

  // Who are you / your name
  if (
    wordCount <= 7 &&
    /(who are you|what is your name|your name|tum kaun ho|aap kaun ho|tera naam|aapka naam|naam kya hai|तुम कौन हो|आप कौन हो|आपका नाम क्या है|तुम्हारा नाम क्या है|तुम क्या हो)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'I am Advice Assistant, the digital assistant for Advice Coaching Classes. I can help with coaching info, app features, studies, reasoning, general knowledge, and facts you teach me.'
      : 'जी, मैं एडवाइस असिस्टेंट हूँ—एडवाइस कोचिंग क्लासेस का डिजिटल सहायक। मैं कोचिंग की जानकारी, पढ़ाई, सामान्य ज्ञान, वेबसाइट की सुविधाओं और आपके द्वारा सिखाई गई बातों के आधार पर आपकी मदद करता हूँ।';
  }

  // Who created you? (specifically the AI assistant -> Hariom Kumar!)
  if (
    /(tumhe kisne banaya|tumko kisne banaya|aapko kisne banaya|who made you|who created you|who built you|तुम्हें किसने बनाया|तुमको किसने बनाया|आपको किसने बनाया|तुम्हारा निर्माता)/.test(
      norm,
    )
  ) {
    return lang === 'en'
      ? 'I was built by Hariom Kumar, the first student of Surendra Sir, for Advice Coaching Classes.'
      : 'जी, मुझे हरिओम कुमार ने एडवाइस कोचिंग क्लासेस के लिए बनाया है। वे सुरेंद्र सर के सबसे पहले छात्र हैं।';
  }

  return matchRichConversation(norm, lang);
}

/**
 * Built-in verified offline General Knowledge (GK) in warm pure Hindi.
 */
export function matchGeneralKnowledge(
  rawQuery: string,
  lang: AssistantLang,
): string | null {
  const norm = normalizeQueryText(rawQuery);

  const gkEntries: Array<{ test: RegExp; hi: string; en: string }> = [
    {
      test: /(bharat ka pradhanmantri|bharat ke pradhanmantri|pradhanmantri kaun|india prime minister|prime minister of india|pm of india|pm kaun|भारत का प्रधानमंत्री|भारत के प्रधानमंत्री|प्रधानमंत्री कौन|प्रधानमंत्री का नाम)/,
      hi: 'जी, भारत के माननीय प्रधानमंत्री श्री नरेन्द्र मोदी जी हैं।',
      en: 'The Prime Minister of India is Shri Narendra Modi.',
    },
    {
      test: /(bharat ka rashtrapati|bharat ke rashtrapati|rashtrapati kaun|president of india|भारत का राष्ट्रपति|भारत के राष्ट्रपति|राष्ट्रपति कौन)/,
      hi: 'जी, भारत की माननीय राष्ट्रपति श्रीमती द्रौपदी मुर्मू जी हैं।',
      en: 'The President of India is Smt. Droupadi Murmu.',
    },
    {
      test: /(bharat ki rajdhani|capital of india|भारत की राजधानी)/,
      hi: 'जी, भारत की राजधानी नई दिल्ली है।',
      en: 'The capital of India is New Delhi.',
    },
    {
      test: /(bihar ka mukhyamantri|bihar ke mukhyamantri|mukhyamantri kaun|chief minister of bihar|cm of bihar|बिहार का मुख्यमंत्री|बिहार के मुख्यमंत्री|मुख्यमंत्री कौन)/,
      hi: 'जी, बिहार के माननीय मुख्यमंत्री श्री नीतीश कुमार जी हैं।',
      en: 'The Chief Minister of Bihar is Shri Nitish Kumar.',
    },
    {
      test: /(bihar ki rajdhani|capital of bihar|बिहार की राजधानी)/,
      hi: 'जी, बिहार की राजधानी पटना है।',
      en: 'The capital of Bihar is Patna.',
    },
    {
      test: /(rashtriya pakshi|national bird|राष्ट्रीय पक्षी)/,
      hi: 'जी, भारत का राष्ट्रीय पक्षी मोर है।',
      en: 'The national bird of India is the Peacock.',
    },
    {
      test: /(rashtriya pashu|national animal|राष्ट्रीय पशु)/,
      hi: 'जी, भारत का राष्ट्रीय पशु बाघ है।',
      en: 'The national animal of India is the Bengal Tiger.',
    },
    {
      test: /(rashtriya phool|national flower|राष्ट्रीय फूल)/,
      hi: 'जी, भारत का राष्ट्रीय फूल कमल है।',
      en: 'The national flower of India is the Lotus.',
    },
    {
      test: /(rashtriya phal|national fruit|राष्ट्रीय फल)/,
      hi: 'जी, भारत का राष्ट्रीय फल आम है।',
      en: 'The national fruit of India is the Mango.',
    },
    {
      test: /(rashtriya gaan|national anthem|राष्ट्रगान|राष्ट्रीय गान)/,
      hi: 'जी, भारत का राष्ट्रगान "जन गण मन" है, जिसे गुरुदेव रबीन्द्रनाथ टैगोर जी ने लिखा था।',
      en: 'The national anthem of India is "Jana Gana Mana", written by Rabindranath Tagore.',
    },
    {
      test: /(rashtriya geet|national song|राष्ट्रीय गीत|राष्ट्रगीत)/,
      hi: 'जी, भारत का राष्ट्रीय गीत "वन्दे मातरम्" है, जिसे बंकिम चंद्र चट्टोपाध्याय जी ने लिखा था।',
      en: 'The national song of India is "Vande Mataram", written by Bankim Chandra Chattopadhyay.',
    },
    {
      test: /(rashtriya mudra|national currency|bharat ki mudra|राष्ट्रीय मुद्रा|भारत की मुद्रा)/,
      hi: 'जी, भारत की राष्ट्रीय मुद्रा भारतीय रुपया है।',
      en: 'The currency of India is the Indian Rupee.',
    },
    {
      test: /(bharat kab aazad|independence day|swatantrata diwas|भारत कब आज़ाद|भारत कब आजाद|स्वतंत्रता दिवस)/,
      hi: 'जी, भारत 15 अगस्त 1947 को आज़ाद हुआ था। इसलिए हर साल 15 अगस्त को हम स्वतंत्रता दिवस मनाते हैं।',
      en: 'India gained independence on 15 August 1947, celebrated every year as Independence Day.',
    },
    {
      test: /(republic day|gantantra diwas|ganatantra diwas|गणतंत्र दिवस|संविधान कब लागू)/,
      hi: 'जी, भारत का संविधान 26 जनवरी 1950 को लागू हुआ था। इसीलिए हर साल 26 जनवरी को हम गणतंत्र दिवस मनाते हैं।',
      en: 'India celebrates Republic Day every year on 26 January, when the Constitution came into force in 1950.',
    },
    {
      test: /(mahatma gandhi|rashtrapita|father of nation|राष्ट्रपिता|महात्मा गांधी)/,
      hi: 'जी, महात्मा गांधी जी को हमारे देश में राष्ट्रपिता कहा जाता है। उनका पूरा नाम मोहनदास करमचंद गांधी था।',
      en: 'Mahatma Gandhi is honored as the Father of the Nation in India.',
    },
    {
      test: /(saurmandal|solar system|kitne grah|how many planets|कितने ग्रह|सौरमंडल)/,
      hi: 'जी, हमारे सौरमंडल में कुल 8 ग्रह हैं—बुध, शुक्र, पृथ्वी, मंगल, बृहस्पति, शनि, अरुण और वरुण।',
      en: 'There are 8 planets in our solar system: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, and Neptune.',
    },
    {
      test: /(pani ka sutra|water formula|jal ka sutra|पानी का सूत्र|जल का सूत्र)/,
      hi: 'जी, पानी का रासायनिक सूत्र एच टू ओ है, यानी इसमें हाइड्रोजन के दो और ऑक्सीजन का एक परमाणु होता है।',
      en: 'The chemical formula of water is H2O.',
    },
    {
      test: /(ek saal me kitne din|days in a year|1 saal me kitne din|एक साल में कितने दिन|साल में कितने दिन)/,
      hi: 'जी, एक सामान्य साल में 365 दिन और लीप वर्ष में 366 दिन होते हैं।',
      en: 'A normal year has 365 days and a leap year has 366 days.',
    },
    {
      test: /(kitne rajya|states in india|भारत में कितने राज्य)/,
      hi: 'जी, भारत में वर्तमान में कुल 28 राज्य और 8 केंद्र शासित प्रदेश हैं।',
      en: 'India has 28 states and 8 union territories.',
    },
    {
      test: /(teacher'?s day|shikshak diwas|शिक्षक दिवस)/,
      hi: 'जी, भारत में हर साल 5 सितंबर को डॉ. सर्वपल्ली राधाकृष्णन जी के जन्मदिवस पर शिक्षक दिवस मनाया जाता है।',
      en: 'Teachers’ Day in India is celebrated every year on 5 September.',
    },
    {
      test: /(duniya ka sabse bada|largest country|sabse bada desh|सबसे बड़ा देश)/,
      hi: 'जी, क्षेत्रफल के हिसाब से दुनिया का सबसे बड़ा देश रूस है।',
      en: 'By land area, Russia is the largest country in the world.',
    },
    {
      test: /(aaj ki tarikh|aaj ka din kaunsa|what date is today|today date|आज की तारीख|आज कौन सा दिन|आज का वार)/,
      hi: (() => {
        const now = new Date();
        const formatted = now.toLocaleDateString('hi-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
        return `जी, आज ${formatted} है।`;
      })(),
      en: (() => {
        const now = new Date();
        const formatted = now.toLocaleDateString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
        return `Today is ${formatted}.`;
      })(),
    },
    {
      test: /(abhi kitna baja|time kya hua|what time is it|अभी कितना बजा|समय क्या हुआ|टाइम क्या हुआ)/,
      hi: (() => {
        const now = new Date();
        const formatted = now.toLocaleTimeString('hi-IN', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
        return `जी, अभी लगभग ${formatted} हो रहे हैं।`;
      })(),
      en: (() => {
        const now = new Date();
        const formatted = now.toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
        return `The current time is around ${formatted}.`;
      })(),
    },
  ];

  for (const entry of gkEntries) {
    if (entry.test.test(norm)) {
      return lang === 'en' ? entry.en : entry.hi;
    }
  }
  return matchExpandedGkAndMath(rawQuery, norm, lang);
}

/**
 * Simple offline arithmetic evaluator (e.g. "12 + 8", "50 का 20%", "24 * 6").
 */
export function matchBasicMath(rawQuery: string, lang: AssistantLang): string | null {
  const cleaned = rawQuery
    .toLowerCase()
    .replace(/जोड़|plus|add/g, '+')
    .replace(/घटाओ|minus/g, '-')
    .replace(/गुणा|multiply|into|×/g, '*')
    .replace(/भाग|divide|÷/g, '/');

  // Percentage: e.g. "500 का 20%" or "20% of 500"
  const pctHi = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:का|ka)\s*(\d+(?:\.\d+)?)\s*%/);
  if (pctHi) {
    const base = Number(pctHi[1]);
    const pct = Number(pctHi[2]);
    const ans = (base * pct) / 100;
    const ansStr = Number.isInteger(ans) ? String(ans) : ans.toFixed(2);
    return lang === 'en'
      ? `${pct}% of ${base} is ${ansStr}.`
      : `जी, ${base} का ${pct} प्रतिशत ${ansStr} होता है।`;
  }

  const exprMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*([+\-*/])\s*(\d+(?:\.\d+)?)/);
  if (!exprMatch) return null;

  const a = Number(exprMatch[1]);
  const op = exprMatch[2];
  const b = Number(exprMatch[3]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;

  let result: number;
  let opWordHi = '';
  if (op === '+') {
    result = a + b;
    opWordHi = 'जोड़';
  } else if (op === '-') {
    result = a - b;
    opWordHi = 'घटाव';
  } else if (op === '*') {
    result = a * b;
    opWordHi = 'गुणा';
  } else {
    if (b === 0) {
      return lang === 'en'
        ? 'Division by zero is not possible.'
        : 'जी, किसी भी संख्या को शून्य से भाग नहीं दिया जा सकता।';
    }
    result = a / b;
    opWordHi = 'भाग';
  }

  const ansStr = Number.isInteger(result) ? String(result) : result.toFixed(2);
  return lang === 'en'
    ? `The answer is ${ansStr}.`
    : `जी, ${a} और ${b} का ${opWordHi} ${ansStr} होता है।`;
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
      'advice', 'coaching', 'classes', 'mission point', 'advice mission point',
      'coaching kya hai', 'coaching ke bare', 'institute', 'sanstha',
      'संस्था', 'कोचिंग', 'परिचय', 'एडवाइस', 'kiski coaching', 'kisne shuru', 'about coaching',
    ],
    semanticSummary:
      'Advice Coaching Classes is a coaching institute in Ramauli, Darbhanga, Bihar led by Surendra Sir for students of Class 6 to Class 12 with English as the primary subject.',
    buildAnswer: (lang, queryNorm, siteData) => {
      const addr = getVerifiedAddress(siteData);
      const addrHi = toPureHindiAddress(addr);
      const teacherName = siteData?.teacher?.name?.trim() || 'Surendra Sir';
      const classes = siteData?.coaching?.classesRangeText?.trim() || 'Class 6 to Class 12';
      const tagline = siteData?.coaching?.tagline?.trim() || 'TO STRUGGLE, TAKE SUCCESS.';
      const askingAlias = queryNorm.includes('mission point') || queryNorm.includes('पुराना नाम');

      if (lang === 'en') {
        if (askingAlias) {
          return {
            text: `Yes, Advice Mission Point is the earlier name of Advice Coaching Classes. Both refer to the same coaching institute in ${addr}, run by ${teacherName}.`,
            suggestedActions: [{ label: 'Open About', action: 'nav_about' }],
          };
        }
        return {
          text: `Advice Coaching Classes is a coaching institute located in ${addr}, Bihar. It is run by ${teacherName} and provides academic coaching for ${classes}, with English as the primary subject. Its motto is "${tagline}".`,
          suggestedActions: [{ label: 'Open About', action: 'nav_about' }],
          followUp: {
            question: 'Would you like to know more about Surendra Sir?',
            topicId: 'teacher_surendra_sir',
          },
        };
      }

      if (askingAlias) {
        return {
          text: `जी हाँ, एडवाइस मिशन पॉइंट इस कोचिंग का पुराना नाम है। अब इसे सब लोग एडवाइस कोचिंग क्लासेस के नाम से जानते हैं। यह ${addrHi}, बिहार में स्थित है और इसे सुरेंद्र सर बड़े मन से चलाते हैं।`,
          suggestedActions: [{ label: 'हमारे बारे में देखें', action: 'nav_about' }],
          followUp: {
            question: 'क्या आप यहाँ पढ़ाई जाने वाली कक्षाओं के बारे में भी जानना चाहेंगे?',
            topicId: 'classes_and_curriculum',
          },
        };
      }

      return {
        text: `जी, एडवाइस कोचिंग क्लासेस ${addrHi}, बिहार में स्थित एक बहुत ही अच्छा शिक्षण संस्थान है। इसे सुरेंद्र सर चलाते हैं और यहाँ कक्षा 6 से 12 तक के विद्यार्थियों को बड़े ध्यान से पढ़ाया जाता है। यहाँ मुख्य रूप से अंग्रेज़ी विषय पर ज़ोर दिया जाता है। संस्थान का ध्येय वाक्य है—संघर्ष करो, सफलता प्राप्त करो।`,
        suggestedActions: [{ label: 'हमारे बारे में देखें', action: 'nav_about' }],
        followUp: {
          question: 'क्या आप सुरेंद्र सर के बारे में और जानना चाहेंगे?',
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
      'Surendra Sir is the founder and teacher of Advice Coaching Classes with M.A. (Political Science), ITI, CITS (Electrician) qualifications and 8 years of teaching experience, teaching English for Classes 6 to 12.',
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
          return {
            text: `Surendra Sir's qualifications are ${quals}.`,
            followUp: {
              question: 'Would you like to know about his teaching experience?',
              topicId: 'teacher_surendra_sir',
            },
          };
        }
        if (askingExp && !askingQual) {
          return {
            text: `Surendra Sir has ${exp} of teaching experience.`,
            followUp: {
              question: 'Would you like to know his qualifications and subject focus?',
              topicId: 'classes_and_curriculum',
            },
          };
        }
        return {
          text: `Surendra Sir is the founder and teacher of Advice Coaching Classes. His qualifications are ${quals}, and he has ${exp} of teaching experience. He focuses on teaching English for Classes 6 to 12.`,
          suggestedActions: [{ label: 'Teacher Profile', action: 'nav_about' }],
          followUp: {
            question: 'Would you like to know how to contact the coaching?',
            topicId: 'contact_and_location',
          },
        };
      }

      if (askingQual && !askingExp) {
        return {
          text: `जी, सुरेंद्र सर की योग्यता ${qualsHi} है।`,
          followUp: {
            question: 'क्या आप उनके पढ़ाने के अनुभव के बारे में भी जानना चाहेंगे?',
            topicId: 'teacher_surendra_sir',
          },
        };
      }
      if (askingExp && !askingQual) {
        return {
          text: `जी, सुरेंद्र सर के पास ${expHi} का पढ़ाने का बहुत अच्छा अनुभव है।`,
          followUp: {
            question: 'क्या आप उनकी योग्यता और मुख्य विषय के बारे में जानना चाहेंगे?',
            topicId: 'classes_and_curriculum',
          },
        };
      }
      return {
        text: `जी, सुरेंद्र सर एडवाइस कोचिंग क्लासेस के संस्थापक और मार्गदर्शक शिक्षक हैं। उनकी योग्यता ${qualsHi} है और उनके पास ${expHi} का पढ़ाने का अनुभव है। वे कक्षा 6 से 12 तक के विद्यार्थियों को मुख्य रूप से अंग्रेज़ी बहुत सरल भाषा में पढ़ाते हैं।`,
        suggestedActions: [{ label: 'शिक्षक परिचय देखें', action: 'nav_about' }],
        followUp: {
          question: 'क्या आप कोचिंग का पता या संपर्क जानकारी जानना चाहेंगे?',
          topicId: 'contact_and_location',
        },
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
      const askingSubjects = /(subject|subjects|vishay|english|विषय|इंग्लिश|अंग्रेजी|अंग्रेज़ी|कौन-से विषय|कौन से विषय)/.test(
        queryNorm,
      );

      if (lang === 'en') {
        if (askingSubjects) {
          const extra =
            subjects.length > 0
              ? ` Listed subjects: ${subjects.join(', ')}.`
              : ' English is confirmed as the primary subject taught here. For details on any other subject, please confirm directly with Surendra Sir.';
          return {
            text: `Classes 6 to 12 are taught at Advice Coaching Classes.${extra}`,
            suggestedActions: [{ label: 'Open Notes', action: 'nav_notes' }],
          };
        }
        return {
          text: `Advice Coaching Classes teaches students from Class 6 to Class 12, with English as the primary subject.`,
          followUp: {
            question: 'Would you like to know about the subjects taught here?',
            topicId: 'classes_and_curriculum',
          },
        };
      }

      if (askingSubjects) {
        const extra =
          subjects.length > 0
            ? ` उपलब्ध जानकारी के अनुसार यहाँ ${subjects.join(', ')} पढ़ाए जाते हैं।`
            : ' यहाँ मुख्य विषय अंग्रेज़ी है। किसी अन्य विषय की पक्की जानकारी के लिए आप सुरेंद्र सर से सीधे बात कर सकते हैं।';
        return {
          text: `जी, यहाँ कक्षा 6 से 12 तक के विद्यार्थियों को पढ़ाया जाता है।${extra}`,
          suggestedActions: [{ label: 'नोट्स देखें', action: 'nav_notes' }],
          followUp: {
            question: 'क्या आप नोट्स और पीडीएफ के बारे में भी जानना चाहेंगे?',
            topicId: 'notes_and_pdf_resources',
          },
        };
      }
      return {
        text: `जी, यहाँ कक्षा 6 से 12 तक के विद्यार्थियों को पढ़ाया जाता है।`,
        followUp: {
          question: 'क्या आप यहाँ पढ़ाए जाने वाले विषयों के बारे में भी जानना चाहते हैं?',
          topicId: 'classes_and_curriculum',
        },
      };
    },
  },
  {
    id: 'contact_and_location',
    category: 'location',
    titleHi: 'पता और संपर्क',
    titleEn: 'Location & Contact',
    keywords: [
      'address', 'location', 'located', 'situated', 'where', 'place', 'pata', 'kaha', 'kahan',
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
            text: 'No phone number is currently saved in the app records. You can check the Contact page or visit the coaching center in Ramauli, Darbhanga.',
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
          text: 'जी, अभी ऐप में कोई फोन नंबर दर्ज नहीं है। आप नीचे दिए बटन से संपर्क पन्ना खोल सकते हैं या रामौली, दरभंगा आकर सुरेंद्र सर से मिल सकते हैं।',
          suggestedActions: actions,
        };
      }

      const partsHi = [`जी, एडवाइस कोचिंग क्लासेस ${addrHi}, बिहार में स्थित है।`];
      if (phone) partsHi.push(`फोन नंबर है: ${phone}।`);
      if (email) partsHi.push(`ईमेल पता है: ${email}।`);
      if (hours) partsHi.push(`समय: ${formatOfficeHoursHi(hours)}।`);
      if (!phone) partsHi.push('संपर्क के बाकी विकल्प देखने के लिए आप संपर्क पन्ना खोल सकते हैं।');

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
        const extra = hours ? ` Recorded office hours are: ${hours}.` : '';
        return {
          text: `Exact fees, batch timings, and admission dates are not currently saved in the app data.${extra} Please contact Surendra Sir directly for accurate details.`,
          suggestedActions: actions,
        };
      }

      const extraHi = hours ? ` अभी यहाँ दर्ज समय: ${formatOfficeHoursHi(hours)}।` : '';
      return {
        text: `जी, अभी ऐप के डेटा में सटीक फीस, बैच का समय या प्रवेश की तारीख दर्ज नहीं है।${extraHi} सटीक जानकारी के लिए कृपया सीधे सुरेंद्र सर से संपर्क करें।`,
        suggestedActions: actions,
      };
    },
  },
  {
    id: 'notes_and_pdf_resources',
    category: 'notes',
    titleHi: 'नोट्स, पीडीएफ और फोटो नोट्स',
    titleEn: 'Notes, PDFs & Photo Notes',
    keywords: [
      'note', 'notes', 'pdf', 'pdfs', 'photo', 'photos', 'study material', 'material',
      'download', 'self note', 'self notes', 'my notes', 'notebook', 'create note',
      'नोट्स', 'पीडीएफ', 'फोटो', 'सामग्री', 'सेल्फ नोट', 'माई नोट्स', 'नोटबुक',
    ],
    semanticSummary:
      'Students can view available PDF notes, photo notes, and personal offline self-notes inside the Notes section.',
    buildAnswer: (lang, queryNorm, siteData) => {
      const pubNotes = (siteData?.learningHub || []).filter((n) => n.published);
      const pdfCount = pubNotes.filter((n) => n.resourceKind === 'pdf' || Boolean(n.pdfUrl)).length;
      const photoCount = (siteData?.gallery || []).filter(
        (g) => g.published && g.mediaType === 'image',
      ).length;
      const askingSelfNote = /(self note|my notes|notebook|create note|सेल्फ नोट|माई नोट्स|नोटबुक)/.test(
        queryNorm,
      );

      if (lang === 'en') {
        if (askingSelfNote) {
          return {
            text: 'My Notes is your personal notebook inside the app. You can create, edit, favorite, and save notes directly on your device so they remain available offline.',
            suggestedActions: [{ label: 'Open My Notes', action: 'nav_self_notes' }],
          };
        }
        return {
          text: `In the Notes section, you can access PDF Notes, Photo Notes, My Notes, and Create Notes.`,
          suggestedActions: [{ label: 'Open Notes', action: 'nav_notes' }],
        };
      }

      if (askingSelfNote) {
        return {
          text: 'जी, मेरे नोट्स आपकी अपनी डिजिटल कॉपी है। इसमें आप अपने खुद के नोट्स लिख सकते हैं, सुधार सकते हैं और अपने फ़ोन में सुरक्षित रख सकते हैं ताकि बिना इंटरनेट के भी पढ़ सकें।',
          suggestedActions: [{ label: 'मेरे नोट्स खोलें', action: 'nav_self_notes' }],
          followUp: {
            question: 'क्या आप फोटो से अक्षर निकालने वाली सुविधा के बारे में जानना चाहेंगे?',
            topicId: 'ocr_scanner_guide',
          },
        };
      }
      const countsHi =
        pdfCount > 0 || photoCount > 0
          ? ` अभी यहाँ ${pdfCount} पीडीएफ और ${photoCount} फोटो नोट्स उपलब्ध हैं।`
          : '';
      return {
        text: `जी, ऐप के नोट्स भाग में आपको पीडीएफ नोट्स, फोटो नोट्स, मेरे नोट्स और नए नोट्स लिखने की सुविधा मिलती है।${countsHi}`,
        suggestedActions: [{ label: 'नोट्स खोलें', action: 'nav_notes' }],
        followUp: {
          question: 'क्या आप फोटो से अक्षर निकालने वाली सुविधा के बारे में जानना चाहेंगे?',
          topicId: 'ocr_scanner_guide',
        },
      };
    },
  },
  {
    id: 'ocr_scanner_guide',
    category: 'ocr',
    titleHi: 'फोटो से लिखावट स्कैन करना',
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
          text: 'The app includes an offline OCR option inside the Notes / Create Note flow. You can select or capture a clear photo of printed text, extract the text on your device, and insert it directly into your note.',
          suggestedActions: [{ label: 'Open Notes', action: 'nav_notes' }],
        };
      }
      return {
        text: 'जी, हमारे ऐप के नोट्स और नए नोट्स बनाने वाले भाग में बिना इंटरनेट के भी फोटो से लिखावट पढ़ने की सुविधा है। आप किसी भी साफ़ फोटो को चुनिए या कैमरे से खींचिए, लिखा हुआ पाठ तुरंत आपके नोट में आ जाएगा।',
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
      const askingStudies = /(padhai|padhta|study|studying|class|marks|number|result|387|commerce|matric|पढ़|पढ़ाई|अंक|नंबर|मैट्रिक|कॉमर्स)/.test(
        queryNorm,
      );
      const askingRelation = /(surendra sir ka|first student|relation|rishta|कौन है|पहला छात्र)/.test(
        queryNorm,
      );

      if (lang === 'en') {
        if (askingStudies && !askingRelation) {
          return {
            text: 'Hariom Kumar is currently studying in Class 11 (Commerce stream) under the Bihar Board (BSEB). He scored 387 marks in Class 10 (Matric), will enter Class 12 in 2027, and will take the Class 12 board exam in February 2028.',
            suggestedActions: [{ label: 'Developer Info', action: 'nav_about' }],
          };
        }
        return {
          text: 'This website was developed by Hariom Kumar, who is the first student of Surendra Sir. He is studying in Class 11 (Commerce, BSEB) and scored 387 marks in his Matric exam. He will move to Class 12 in 2027 and appear for the Class 12 board exam in February 2028.',
          suggestedActions: [{ label: 'Developer Info', action: 'nav_about' }],
        };
      }

      if (askingStudies && !askingRelation) {
        return {
          text: 'जी, हरिओम कुमार अभी बिहार बोर्ड से कक्षा ग्यारहवीं में कॉमर्स विषय की पढ़ाई कर रहे हैं। उनके मैट्रिक यानी दसवीं की परीक्षा में 387 अंक आए थे। वे 2027 में बारहवीं कक्षा में जाएँगे और फरवरी 2028 में अपनी बारहवीं की बोर्ड परीक्षा देंगे।',
          suggestedActions: [{ label: 'हमारे बारे में देखें', action: 'nav_about' }],
        };
      }

      return {
        text: 'जी, यह वेबसाइट हरिओम कुमार ने बनाई है। वे सुरेंद्र सर के सबसे पहले छात्र हैं। अभी वे बिहार बोर्ड से कक्षा ग्यारहवीं में कॉमर्स पढ़ रहे हैं और उनके मैट्रिक में 387 अंक आए थे। वे 2027 में बारहवीं में जाएँगे और फरवरी 2028 में अपनी बोर्ड परीक्षा देंगे।',
        suggestedActions: [{ label: 'हमारे बारे में देखें', action: 'nav_about' }],
      };
    },
  },
  {
    id: 'study_tips',
    category: 'study_tips',
    titleHi: 'मन लगाकर पढ़ाई करने के उपाय',
    titleEn: 'Study Tips & Encouragement',
    keywords: [
      'padhai kaise', 'kaise padhe', 'study tip', 'tips', 'english kaise sikhe', 'yaad kaise',
      'exam ki taiyari', 'topper', 'पढ़ाई कैसे', 'कैसे पढ़ें', 'याद कैसे', 'परीक्षा की तैयारी',
      'अंग्रेज़ी कैसे सीखें', 'अंग्रेजी कैसे सीखें', 'मन लगाकर',
    ],
    semanticSummary: 'Practical, gentle study tips for school students.',
    buildAnswer: (lang, queryNorm) => {
      const askingEnglish = /(english|अंग्रेज़ी|अंग्रेजी|इंग्लिश)/.test(queryNorm);
      if (lang === 'en') {
        return {
          text: askingEnglish
            ? 'Read a short English paragraph aloud every day, note down five new words with Hindi meanings, and practice small sentences regularly.'
            : 'Study in short focused blocks of 30 minutes, revise your notes the same evening, and practice past questions without stress.',
        };
      }
      if (askingEnglish) {
        return {
          text: 'जी, अंग्रेज़ी सीखना बहुत आसान है। रोज़ बस पाँच नए शब्द और उनके हिंदी अर्थ लिखिए, छोटे-छोटे वाक्य बोलने का अभ्यास कीजिए और रोज़ दस मिनट एक छोटा पाठ ज़ोर से पढ़िए। धीरे-धीरे आपका आत्मविश्वास अपने आप बढ़ जाएगा।',
        };
      }
      return {
        text: 'जी, बहुत अच्छा सवाल पूछा आपने। पढ़ाई को बोझ समझकर नहीं बल्कि छोटे-छोटे कदमों में कीजिए—हर दिन आधा घंटा बिना फ़ोन के पढ़िए, कठिन बातों को अपनी कॉपी में आसान शब्दों में लिखिए और सोने से पहले एक बार दोहरा लीजिए। आपकी मेहनत एक दिन ज़रूर रंग लाएगी।',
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
      'Explains how to install the app, switch themes, edit Student Profile, and use offline notes.',
    buildAnswer: (lang, queryNorm) => {
      const askingInstall = /(install|download app|pwa|home screen|इंस्टॉल|डाउनलोड)/.test(queryNorm);
      const askingTheme = /(theme|color|navy|dark|light|थीम|रंग|डार्क|लाइट)/.test(queryNorm);
      const askingProfile = /(profile|avatar|account|प्रोफाइल|नाम बदल)/.test(queryNorm);

      if (lang === 'en') {
        if (askingInstall) {
          return {
            text: 'You can install this app from the Install App button in the top header or inside Settings.',
            suggestedActions: [{ label: 'Open Settings', action: 'nav_settings' }],
          };
        }
        if (askingTheme) {
          return {
            text: 'The default theme is Navy Blue. You can switch between Navy Blue, Dark, and Light themes from the top header or inside Settings.',
            suggestedActions: [{ label: 'Open Settings', action: 'nav_settings' }],
          };
        }
        return {
          text: 'Use About for coaching details, Notes for PDF/Photo/My Notes, Settings for themes & profile, and Contact to reach Surendra Sir.',
          suggestedActions: [{ label: 'Open Notes', action: 'nav_notes' }],
        };
      }

      if (askingInstall) {
        return {
          text: 'जी, इस ऐप को अपने फ़ोन में रखने के लिए ऊपर पट्टी पर या सेटिंग्स में दिए गए इंस्टॉल बटन को दबाइए। इसके बाद यह सीधे आपकी होम स्क्रीन से खुल जाएगा।',
          suggestedActions: [{ label: 'सेटिंग्स खोलें', action: 'nav_settings' }],
        };
      }
      if (askingTheme) {
        return {
          text: 'जी, ऐप का मुख्य रंग गहरा नीला है। आप ऊपर पट्टी या सेटिंग्स से जब चाहें इसे गहरा नीला, काला या हल्का रंग कर सकते हैं।',
          suggestedActions: [{ label: 'सेटिंग्स खोलें', action: 'nav_settings' }],
        };
      }
      if (askingProfile) {
        return {
          text: 'जी, अपना नाम, कक्षा और तस्वीर बदलने के लिए ऊपर से या सेटिंग्स से अपनी प्रोफाइल खोल लीजिए। आपके सभी नोट्स आपके फ़ोन में सुरक्षित रहते हैं।',
          suggestedActions: [{ label: 'प्रोफाइल खोलें', action: 'open_profile' }],
        };
      }
      return {
        text: 'जी, यहाँ मुख्य पन्ने पर कोचिंग की जानकारी है, नोट्स में पीडीएफ और अपनी कॉपी मिलती है, हमारे बारे में भाग में सुरेंद्र सर व हरिओम कुमार की जानकारी है, और सेटिंग्स से आप रंग व प्रोफाइल बदल सकते हैं।',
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
      if (lang === 'en') {
        return {
          text: `The motto of Advice Coaching Classes is "${motto}".`,
        };
      }
      return {
        text: `जी, एडवाइस कोचिंग क्लासेस का बहुत ही प्रेरणादायक ध्येय वाक्य है—संघर्ष करो, सफलता प्राप्त करो। यानी सच्ची मेहनत से हर सपना पूरा हो सकता है।`,
      };
    },
  },
];

export function isOutOfDomainQuery(_rawQuery: string, _hasActiveContext = false): boolean {
  // Warm general-purpose companion mode: never harshly reject everyday or GK questions!
  return false;
}

export function searchKnowledgeBaseFast(
  rawQuery: string,
  context?: AssistantContext,
): { item: KnowledgeItem | null; score: number } {
  const norm = normalizeQueryText(rawQuery);
  if (!norm) return { item: null, score: 0 };

  if (
    /(surendra sir ka kaun|surendra sir ka kon|सुरेंद्र सर का कौन|सर का कौन है|sir ka kaun hai|sir ka kon hai)/.test(
      norm,
    )
  ) {
    const dev = KNOWLEDGE_BASE_ITEMS.find((i) => i.id === 'developer_hariom_kumar');
    if (dev) return { item: dev, score: 40 };
  }

  // Unsupported facilities check (never hallucinate hostel, bus, swimming pool, etc.)
  const unsupported = ['swimming pool', 'hostel', 'gym', 'bus', 'transport', 'mess', 'canteen', 'scholarship', 'हॉस्टल', 'बस सेवा', 'कैंटीन'];
  if (unsupported.some((u) => norm.includes(u))) {
    return { item: null, score: 0 };
  }

  // Context-aware follow-up resolution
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
          if (kwNorm === 'coaching' || kwNorm === 'classes' || kwNorm === 'advice') {
            score += 2;
          } else {
            score += 7;
          }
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
        /(hariom|developer|kisne banayi|kisne banaya|who made|who built|first student|pehla student|387|commerce|2028)/.test(
          norm,
        ) ||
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
    if (item.id === 'classes_and_curriculum') {
      if (/(class|classes|kaksha|subject|subjects|vishay|6 to 12|6 se 12|10th|11th|12th|कक्षा|विषय)/.test(norm)) {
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
    | 'learned_memory'
    | 'save_prompt'
    | 'save_confirmed'
    | 'general_knowledge'
    | 'chitchat'
    | 'language_switch'
    | 'out_of_domain'
    | 'clarification'
    | 'unknown';
  suggestedActions: ChatbotSuggestedAction[];
  followUp?: { question: string; topicId: string };
  pendingFactToSave?: string;
  factToPersist?: LearnedFact;
}

import type { AssistantLang } from './assistantVoice';
import type { ChatbotSuggestedAction } from './chatbotKnowledgeBase';
import { CURRENT_APP_UPDATE } from './seedData';

/**
 * Deterministic yet lively reply selector so repeated chats feel natural
 * and warm instead of repeating the exact same robotic sentence.
 */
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

  // Convert "5:30 AM" / "9:00 PM" neatly into pure Hindi morning/afternoon/evening/night phrasing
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

  // Replace ASCII dashes between days or times with natural Hindi "से"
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

export interface FeatureMatchResult {
  topicId: string;
  text: string;
  suggestedActions: ChatbotSuggestedAction[];
  followUp?: { question: string; topicId: string };
}

/**
 * Rich, natural understanding of EVERY feature across the Advice Coaching Classes PWA:
 * Rating & Feedback, Settings (every sub-option), Daily Updates, Student Profile,
 * Videos & Gallery, Self Notes & Backup, Floating Advice AI / Voice / Save, and About 8 cards.
 */
export function matchWebsiteFeature(
  norm: string,
  lang: AssistantLang,
): FeatureMatchResult | null {
  // 1. Rating, Reviews & Feedback (avoid colliding with heart rate / interest rate / GDP rate)
  if (
    /(rating|rate\s+(?:this|the|coaching|app|website|us)|star|stars|review|reviews|feedback|suggestion|suggestions|shkayat|shikayat|ray|raay|रेटिंग|रैटिंग|स्टार|रिव्यू|फीडबैक|सुझाव|राय|शिकायत|फीडबेक|रेट कैसे)/.test(
      norm,
    ) &&
    !/(heart\s*rate|interest\s*rate|birth\s*rate|literacy\s*rate)/.test(norm)
  ) {
    return {
      topicId: 'feature_rating_feedback',
      text:
        lang === 'en'
          ? 'You can rate Advice Coaching Classes from 1 to 5 stars and share suggestions inside the Contact page. Just enter your name, pick your stars, write an optional message or email, and submit. Admin reviews and approves top ratings to display publicly.'
          : pickVariant(norm, [
              'जी, आप संपर्क वाले पन्ने पर जाकर अपनी रेटिंग और सुझाव आसानी से दे सकते हैं। वहाँ अपना नाम लिखिए, एक से पाँच सितारों में से अपनी पसंद चुनिए और चाहें तो अपना अनुभव या ईमेल भी लिखकर भेज दीजिए। बढ़िया रेटिंग को एडमिन सबके देखने के लिए प्रकाशित भी करते हैं।',
              'जी बिल्कुल! वेबसाइट को रेटिंग देने या सुझाव भेजने के लिए नीचे से संपर्क भाग खोल लीजिए। वहाँ नाम और सितारे चुनना ज़रूरी है, और साथ में अपना संदेश लिखकर तुरंत भेजा जा सकता है। आपकी राय हमारे लिए बहुत उपयोगी है।',
            ]),
      suggestedActions: [
        { label: lang === 'en' ? 'Open Contact & Rate' : 'संपर्क खोलकर रेटिंग दें', action: 'nav_contact' },
      ],
    };
  }

  // 1b. App Version, Update Number & What Was Updated (must run before generic Daily Updates)
  if (
    /(?:version|app\s*version|update\s*number|update\s*no|kaun\s*sa\s*update|konsa\s*update|kya\s*kya\s*update|kya\s*update\s*hua|changelog|संस्करण|वर्ज़न|वर्जन|अपडेट\s*नंबर|कौन\s*सा\s*अपडेट|क्या\s*अपडेट\s*हुआ|क्या\s*क्या\s*अपडेट)/.test(
      norm,
    )
  ) {
    return {
      topicId: 'feature_app_version',
      text:
        lang === 'en'
          ? `Currently this app is on Update #${CURRENT_APP_UPDATE.updateNumber} (v${CURRENT_APP_UPDATE.version}). Key updates: ${CURRENT_APP_UPDATE.changesEn.slice(0, 3).join(' ')} You can view the full update history inside Settings.`
          : `अभी यह ऐप अपडेट #${CURRENT_APP_UPDATE.updateNumber} (संस्करण ${CURRENT_APP_UPDATE.version}) पर चल रहा है। मुख्य बदलाव: ${CURRENT_APP_UPDATE.changesHi.slice(0, 3).join(' ')} पूरा अपडेट इतिहास सेटिंग्स के अंदर देखा जा सकता है।`,
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 2. Daily Updates & Announcements / Notices
  if (
    /(daily update|daily updates|update|updates|announcement|announcements|notice|notices|suchna|khabar|news|ghoshna|अपडेट|घोषणा|सूचना|नोटिस|खबर|ताज़ा खबर|ताजा खबर)/.test(
      norm,
    )
  ) {
    return {
      topicId: 'feature_daily_updates',
      text:
        lang === 'en'
          ? 'Latest coaching announcements, batch notices, and test updates appear in the Updates section and on the Home page as well as recent notices inside Settings.'
          : 'जी, कोचिंग से जुड़ी सभी ताज़ा सूचनाएँ, कक्षाओं के नए नियम, टेस्ट की तारीखें और घोषणाएँ आपको मुख्य पन्ने पर और सेटिंग्स की सूचना सूची में तुरंत मिल जाती हैं।',
      suggestedActions: [
        { label: lang === 'en' ? 'Go to Home' : 'मुख्य पन्ना देखें', action: 'nav_home' },
      ],
    };
  }

  // 3. Notifications / Camera permission / Offline Storage / Share / Typing Assets / Admin Panel / Version
  if (
    /(notification|notifications|alert|alerts|नोटिफ़िकेशन|नोटिफिकेशन|अलर्ट)/.test(norm)
  ) {
    return {
      topicId: 'feature_settings_notifications',
      text:
        lang === 'en'
          ? 'To turn on class alerts, open Settings and tap Enable under Notifications. Once granted, you can even send a test alert to verify it works.'
          : 'जी, कक्षा की सूचनाएँ समय पर पाने के लिए सेटिंग्स में जाकर नोटिफ़िकेशन के सामने वाला चालू बटन दबा दीजिए। अनुमति मिलते ही आप टेस्ट सूचना भेजकर उसकी जाँच भी कर सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  if (/(camera permission|camera allow|कैमरा अनुमति|कैमरा चालू|कैमरा परमिशन)/.test(norm)) {
    return {
      topicId: 'feature_settings_camera',
      text:
        lang === 'en'
          ? 'You can allow camera access inside Settings under Camera (OCR Scanner). It is used only when scanning study pages into Self Notes.'
          : 'जी, सेटिंग्स में कैमरा वाले भाग में जाकर आप अनुमति चालू कर सकते हैं। इसका उपयोग केवल किताब या कॉपी के पन्ने से लिखावट स्कैन करके नोट्स बनाने के लिए किया जाता है।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  if (/(persistent storage|offline storage|sync now|sync|सिंक|ऑफ़लाइन स्टोरेज|स्थायी स्टोरेज|इंटरनेट के बिना)/.test(norm)) {
    return {
      topicId: 'feature_settings_offline',
      text:
        lang === 'en'
          ? 'Your Self Notes and cached study materials are safely stored offline on your device. Inside Settings you can check sync status, tap Sync Now, and make Offline Storage persistent so your notes stay safe.'
          : 'जी, आपके अपने नोट्स और सहेजी हुई पढ़ाई सामग्री बिना इंटरनेट के भी आपके फ़ोन में सुरक्षित रहती है। सेटिंग्स में जाकर आप सिंक की स्थिति देख सकते हैं, तुरंत सिंक कर सकते हैं और ऑफ़लाइन स्टोरेज को स्थायी भी बना सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  if (/(share website|copy link|link share|share kaise|शेयर|साझा|लिंक कॉपी|वेबसाइट भेजो)/.test(norm)) {
    return {
      topicId: 'feature_settings_share',
      text:
        lang === 'en'
          ? 'To share Advice Coaching Classes with friends, open Settings and tap Share Website or Copy Link.'
          : 'जी, अपने दोस्तों या सहपाठियों को यह वेबसाइट भेजने के लिए सेटिंग्स में जाकर साझा करें या लिंक कॉपी करें वाला बटन दबा दीजिए। आप आसानी से यह लिंक सबके साथ बाँट सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  if (/(typing asset|typing assets|studytype|study type|typing app|टाइपिंग|टाइपिंग एसेट्स)/.test(norm)) {
    return {
      topicId: 'feature_typing_assets',
      text:
        lang === 'en'
          ? 'Typing Assets (StudyType — Type • Learn • Improve) is a partner typing app linked inside Settings under Coaching, Share & Management.'
          : 'जी, टाइपिंग सीखने और गति बढ़ाने वाला सहयोगी ऐप आपको सेटिंग्स के अंदर मिल जाता है। वहाँ से आप सीधे उसे खोल या अपने फ़ोन में रख सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  if (/(admin panel|admin|passcode|ai training|train ai|एडमिन|पासकोड|प्रशिक्षण|एडमिन पैनल)/.test(norm)) {
    return {
      topicId: 'feature_admin_panel',
      text:
        lang === 'en'
          ? 'The Admin Panel inside Settings is protected by a private passcode for authorized coaching management only. Once unlocked, admins can manage content, students, ratings, SEO, and private AI training.'
          : 'जी, एडमिन पैनल सेटिंग्स के अंदर दिया गया है और यह केवल सुरक्षा पासकोड से खुलता है। यहाँ से संचालक छात्र विवरण, रेटिंग, दैनिक सूचनाएँ और निजी प्रशिक्षण जैसी व्यवस्थाएँ सँभाल सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }


  if (/(sound toggle|sound off|sound on|sound setting|mute app|आवाज़ बंद|आवाज बंद|साउंड)/.test(norm)) {
    return {
      topicId: 'feature_settings_sound',
      text:
        lang === 'en'
          ? 'You can toggle app UI sound inside Settings, and toggle the AI voice speaker icon at the top right of this chat anytime.'
          : 'जी, पूरे ऐप की ध्वनि सेटिंग आप सेटिंग्स से चालू या बंद कर सकते हैं। और मेरी आवाज़ चालू या बंद करने के लिए ऊपर दाईं ओर बने स्पीकर बटन को दबा दीजिए।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 4. Full Settings Overview
  if (/(^|\s)(settings|setting|सेटिंग्स|सेटिंग|सैटिंग)(\s|$)/.test(norm) && !/(profile|theme|install|language)/.test(norm)) {
    return {
      topicId: 'feature_settings_overview',
      text:
        lang === 'en'
          ? 'Inside Settings you can edit your Student Profile, open/export Self Notes, switch Theme (Navy Blue, Dark, Light), change Language (Hindi/English), toggle Sound, enable Notifications & Camera for OCR, manage Offline Storage & Sync, Install/Share the app, check Version/Notices, open Typing Assets, and access the passcode-protected Admin Panel.'
          : 'जी, सेटिंग्स वाले भाग में आपको बहुत सारी उपयोगी सुविधाएँ एक साथ मिलती हैं—छात्र प्रोफाइल बदलना, मेरी कॉपी खोलना व बैकअप लेना, रंग (गहरा नीला, काला, हल्का) और भाषा बदलना, आवाज़ चालू-बंद करना, नोटिफ़िकेशन व कैमरा अनुमति देना, ऑफ़लाइन स्टोरेज व सिंक देखना, ऐप डाउनलोड और लिंक साझा करना, संस्करण की जानकारी, सहयोगी टाइपिंग ऐप और सुरक्षित एडमिन पैनल।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Settings' : 'सेटिंग्स खोलें', action: 'nav_settings' }],
    };
  }

  // 5. Video Notes & Classroom Gallery
  if (/(video|videos|gallery|classroom photo|campus|वीडियो|गैलरी|क्लास की फोटो|तस्वीरें|तस्वीर)/.test(norm)) {
    return {
      topicId: 'feature_video_gallery',
      text:
        lang === 'en'
          ? 'Coaching moments, classroom photos, and study videos can be viewed on the Home screen gallery and inside Photo Notes under the Notes section.'
          : 'जी, कोचिंग और कक्षा की तस्वीरें आपको मुख्य पन्ने पर और नोट्स के फोटो नोट्स भाग में दिख जाती हैं, जहाँ आप उन्हें बड़ा करके भी देख सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Notes' : 'नोट्स खोलें', action: 'nav_notes' }],
    };
  }

  // 6. Self Notes Backup / Restore / Trash / Favorite / Styling
  if (/(backup|export note|export self|trash|restore|delete note|favorite note|duplicate note|बैकअप|रीस्टोर|डिलीट नोट|ट्रैश|पसंदीदा नोट|कॉपी एक्सपोर्ट|नोट सेव)/.test(norm)) {
    return {
      topicId: 'feature_self_notes_tools',
      text:
        lang === 'en'
          ? 'In My Notes (Self Notes), you can create, rename, duplicate, favorite, customize page styling, zoom in/out, restore trashed notes, and export a backup file straight from Settings.'
          : 'जी, मेरी कॉपी यानी सेल्फ नोट में आप अपने नोट्स लिख सकते हैं, उनका नाम बदल सकते हैं, दूसरी कॉपी बना सकते हैं, पसंदीदा में रख सकते हैं, पेज सजा सकते हैं, हटाए हुए नोट वापस ला सकते हैं और सेटिंग्स से उनका सुरक्षित बैकअप भी डाउनलोड कर सकते हैं।',
      suggestedActions: [{ label: lang === 'en' ? 'Open My Notes' : 'मेरे नोट्स खोलें', action: 'nav_self_notes' }],
    };
  }

  // 7. Advice Assistant / Floating Button / Voice / Self-learning guide
  if (/(floating|advice ai button|advice.ai.save|sikha|yaad kaise rakhte|how do you learn|side wala button|tairta|नीचे खींच|सिखाएं|सिखाएँ|कैसे सीखते|तैरता बटन|बोलकर सुना)/.test(norm)) {
    return {
      topicId: 'feature_assistant_guide',
      text:
        lang === 'en'
          ? 'I can speak answers automatically, replay via Listen, copy text, switch language from the 3-line menu, and remember new facts when you follow them with advice.ai.save. You can also drag the floating Advice AI button downward whenever you want to hide it.'
          : 'जी, मैं हर जवाब पढ़कर भी सुनाता हूँ और आप चाहें तो सुनें या रोकें बटन दबा सकते हैं। ऊपर बाईं ओर तीन लाइन वाले मेन्यू से भाषा बदली जा सकती है और याद की गई बातें देखी जा सकती हैं। कोई नई जानकारी सिखाने के लिए बात लिखकर अगले संदेश में बस advice.ai.save लिख दीजिए। किनारे तैरने वाले बटन को नीचे की ओर खींचकर आप जब चाहें हटा भी सकते हैं।',
      suggestedActions: [],
    };
  }

  // 8. Student Profile details
  if (/(student profile|avatar|greeting|प्रोफाइल|अवतार|अपना नाम|स्वागत)/.test(norm)) {
    return {
      topicId: 'feature_student_profile',
      text:
        lang === 'en'
          ? 'Add your name, class (6th to 12th), and avatar or photo in Student Profile to get a personal welcome on the Home screen. You can edit it anytime from Settings.'
          : 'जी, अपनी छात्र प्रोफाइल में आप अपना नाम, कक्षा 6 से 12 तक में से अपनी कक्षा और अपनी पसंद का चित्र या फोटो जोड़ सकते हैं। इससे मुख्य पन्ने पर आपका व्यक्तिगत स्वागत दिखता है और सेटिंग्स से इसे कभी भी बदला जा सकता है।',
      suggestedActions: [{ label: lang === 'en' ? 'Open Profile' : 'प्रोफाइल खोलें', action: 'open_profile' }],
    };
  }

  // 9. About section's 8 cards (Vision, Teaching Approach, Why Choose Us)
  if (/(vision|teaching approach|why choose|kyu chune|kaise padhate|padhane ka tarika|विज़न|विजन|क्यों चुनें|पढ़ाने का तरीका|खासियत|विशेषता)/.test(norm)) {
    return {
      topicId: 'feature_about_cards',
      text:
        lang === 'en'
          ? 'Inside About you will find 8 detailed sections: About Us, Our Vision, Teaching Approach, Why Choose Us, Meet Our Teacher (Surendra Sir), About Developer (Hariom Kumar), Our Motto, and Contact & Location.'
          : 'जी, हमारे बारे में वाले भाग में आठ अलग-अलग जानकारी खंड हैं—संस्था का परिचय, हमारा लक्ष्य, पढ़ाने का सरल तरीका, हमें क्यों चुनें, सुरेंद्र सर का परिचय, निर्माता हरिओम कुमार का परिचय, ध्येय वाक्य और संपर्क व पता। यहाँ हर विषय को सरल और समझदार तरीके से पढ़ाया जाता है।',
      suggestedActions: [{ label: lang === 'en' ? 'Open About' : 'हमारे बारे में देखें', action: 'nav_about' }],
    };
  }

  return null;
}

/**
 * Richer everyday warm human conversation: varied greetings, jokes, motivation/shayari,
 * sorry, okay, boredom, sleep/health care.
 */
export function matchRichConversation(
  norm: string,
  lang: AssistantLang,
): string | null {
  // Joke / चुटकुला
  if (/(joke|chutkula|hansao|funny|चुटकुला|हँसाओ|हंसाओ|मज़ाक|मजाक)/.test(norm)) {
    if (lang === 'en') {
      return 'Why did the math book look sad? Because it had too many problems! Keep smiling!';
    }
    return pickVariant(norm, [
      'सुनिए एक हल्का-फुल्का चुटकुला—शिक्षक ने छात्र से पूछा: बताओ, सबसे पुरानी चीज़ क्या है? छात्र ने जवाब दिया: जी, हमारी किताब, क्योंकि वह हर साल नई मिलती है पर ज्ञान सदियों पुराना होता है!',
      'लीजिए एक मज़ेदार चुटकुला—पिताजी बोले, बेटा परीक्षा कैसी रही? बेटा बोला, बहुत आसान थी, इसलिए बाकी बच्चों का भला सोचकर मैंने कुछ सवाल उनके लिए छोड़ दिए!',
    ]);
  }

  // Motivation / Shayari / हौसला
  if (/(motivation|motivate|shayari|suvichar|quote|himmat|hausla|inspire|मोटिवेशन|शायरी|सुविचार|हौसला|हिम्मत|प्रेरणा)/.test(norm)) {
    if (lang === 'en') {
      return 'Remember: small daily steps build great futures. Keep struggling with patience, and success will surely follow!';
    }
    return pickVariant(norm, [
      'कोशिश करने वालों की कभी हार नहीं होती। आज की नियमित मेहनत ही कल आपकी सबसे बड़ी कामयाबी बनेगी। खुद पर भरोसा रखिए!',
      'सफ़र कितना भी लंबा हो, शुरुआत हमेशा एक छोटे कदम से होती है। निरंतर अभ्यास करते रहिए, परिणाम ज़रूर अच्छा मिलेगा।',
      'संघर्ष करो, सफलता प्राप्त करो—चमकते वही हैं जो मेहनत से नहीं घबराते। आप अपनी तैयारी से बहुत आगे बढ़ सकते हैं!',
    ]);
  }

  // Sorry / apology
  if (/^(sorry|sry|maaf karo|maaf kijiye|galti ho gayi|माफ़ करो|माफ करो|माफ़ कीजिए|सॉरी|गलती हो गई)$/.test(norm)) {
    return lang === 'en'
      ? 'No need to apologize at all! Everything is completely fine.'
      : pickVariant(norm, [
          'अरे कोई बात नहीं जी, इसमें माफ़ी की बिल्कुल ज़रूरत नहीं है! सब ठीक है।',
          'बिल्कुल चिंता मत कीजिए जी, आपसे कोई बात बुरी नहीं लगी। बताइए, अब क्या मदद करूँ?',
        ]);
  }

  // Short acknowledgment ("achha", "theek hai", "ok", "hm", "nice")
  if (/^(ok|okay|okk|acha|achha|accha|thik hai|theek hai|hmm|hm|nice|good|great|wah|अच्छा|ठीक है|ओके|बढ़िया|वाह|सही है)$/.test(norm)) {
    return lang === 'en'
      ? 'Glad to hear! Let me know anytime you want to chat or ask something.'
      : pickVariant(norm, [
          'जी बिल्कुल! और कुछ पूछना हो या बात करनी हो तो बेझिझक बताइएगा।',
          'बहुत बढ़िया जी! मैं यहीं हूँ, जब चाहें तब पूछ लीजिए।',
          'जी! मुस्कुराते रहिए और कोई भी सवाल आए तो तुरंत कहिए।',
        ]);
  }

  return null;
}

/**
 * Expanded offline General Knowledge (Bihar, Darbhanga, India, Science, History, Civics, Geography)
 * plus Square, Square Root, and Multiplication Table!
 */
export function matchExpandedGkAndMath(
  rawQuery: string,
  norm: string,
  lang: AssistantLang,
): string | null {
  // Math extras: Table / पहाड़ा (e.g., "7 का पहाड़ा" or "table of 7")
  const tableMatch = rawQuery.match(/(\d{1,2})\s*(?:का|ka)\s*(?:पहाड़ा|pahada)|table\s+of\s+(\d{1,2})/i);
  if (tableMatch) {
    const n = Number(tableMatch[1] || tableMatch[2]);
    if (n >= 1 && n <= 30) {
      const nums = Array.from({ length: 10 }, (_, i) => n * (i + 1)).join(', ');
      return lang === 'en'
        ? `Table of ${n}: ${nums}.`
        : `जी, ${n} का पहाड़ा इस प्रकार है: ${nums}।`;
    }
  }

  // Math extras: Square root / वर्गमूल (check BEFORE square so "वर्गमूल" never matches "वर्ग"!)
  const sqrtMatch = rawQuery.match(/(\d+(?:\.\d+)?)\s*(?:का|ka)\s*(?:वर्गमूल|vargmul)|square\s+root\s+of\s+(\d+(?:\.\d+)?)/i);
  if (sqrtMatch) {
    const n = Number(sqrtMatch[1] || sqrtMatch[2]);
    if (n >= 0) {
      const ans = Math.sqrt(n);
      const ansStr = Number.isInteger(ans) ? String(ans) : ans.toFixed(2);
      return lang === 'en' ? `The square root of ${n} is ${ansStr}.` : `जी, ${n} का वर्गमूल ${ansStr} होता है।`;
    }
  }

  // Math extras: Square / वर्ग (e.g., "12 का वर्ग" / "square of 12")
  const sqMatch = rawQuery.match(/(\d+(?:\.\d+)?)\s*(?:का|ka)\s*(?:वर्ग(?!मूल)|varg(?!mul))|square\s+of\s+(\d+(?:\.\d+)?)/i);
  if (sqMatch) {
    const n = Number(sqMatch[1] || sqMatch[2]);
    const ans = n * n;
    const ansStr = Number.isInteger(ans) ? String(ans) : ans.toFixed(2);
    return lang === 'en' ? `The square of ${n} is ${ansStr}.` : `जी, ${n} का वर्ग ${ansStr} होता है।`;
  }

  const extras: Array<{ test: RegExp; hi: string; en: string }> = [
    {
      test: /(darbhanga|दरभंगा).*(kaha|bihar|district|jila|कहाँ|कहा|जिला|बिहार)/,
      hi: 'जी, दरभंगा बिहार राज्य का एक प्रसिद्ध और ऐतिहासिक जिला है, जिसे मिथिलांचल का प्रमुख सांस्कृतिक केंद्र भी कहा जाता है।',
      en: 'Darbhanga is a historic district in Bihar and a major cultural center of Mithilanchal.',
    },
    {
      test: /(bihar me kitne jile|bihar ke jile|districts in bihar|बिहार में कितने जिले|बिहार के जिले)/,
      hi: 'जी, बिहार राज्य में कुल 38 जिले हैं।',
      en: 'Bihar has 38 districts.',
    },
    {
      test: /(bharat ke pahle pradhanmantri|first prime minister of india|भारत के पहले प्रधानमंत्री|प्रथम प्रधानमंत्री)/,
      hi: 'जी, भारत के पहले प्रधानमंत्री पंडित जवाहरलाल नेहरू जी थे।',
      en: 'India’s first Prime Minister was Pandit Jawaharlal Nehru.',
    },
    {
      test: /(bharat ke pahle rashtrapati|first president of india|भारत के पहले राष्ट्रपति|प्रथम राष्ट्रपति)/,
      hi: 'जी, भारत के पहले राष्ट्रपति डॉ. राजेंद्र प्रसाद जी थे, जो हमारे अपने बिहार राज्य से ही थे।',
      en: 'India’s first President was Dr. Rajendra Prasad, who hailed from Bihar.',
    },
    {
      test: /(samvidhan kisne likha|father of constitution|bhimrao|ambedkar|संविधान किसने लिखा|संविधान निर्माता|अंबेडकर)/,
      hi: 'जी, भारत के संविधान का निर्माण संविधान सभा ने किया था और इसकी प्रारूप समिति के अध्यक्ष डॉ. भीमराव अंबेडकर जी थे।',
      en: 'Dr. B. R. Ambedkar was the chairman of the Drafting Committee of the Indian Constitution.',
    },
    {
      test: /(missile man|apj abdul kalam|मिसाइल मैन|अब्दुल कलाम)/,
      hi: 'जी, डॉ. ए. पी. जे. अब्दुल कलाम जी को भारत का मिसाइल मैन कहा जाता है। वे हमारे देश के महान वैज्ञानिक और राष्ट्रपति भी थे।',
      en: 'Dr. A. P. J. Abdul Kalam is known as the Missile Man of India.',
    },
    {
      test: /(rashtriya vriksh|national tree|राष्ट्रीय वृक्ष|राष्ट्रीय पेड़)/,
      hi: 'जी, भारत का राष्ट्रीय वृक्ष बरगद है।',
      en: 'The national tree of India is the Banyan tree.',
    },
    {
      test: /(rashtriya nadi|bharat ki sabse lambi nadi|longest river in india|राष्ट्रीय नदी|सबसे लंबी नदी)/,
      hi: 'जी, गंगा नदी भारत की राष्ट्रीय नदी है और यह भारत में बहने वाली सबसे लंबी नदी भी है।',
      en: 'The Ganga is the national river and longest river flowing through India.',
    },
    {
      test: /(sabse uncha parvat|mount everest|माउंट एवरेस्ट|सबसे ऊँचा पर्वत|सबसे ऊंचा पर्वत)/,
      hi: 'जी, दुनिया की सबसे ऊँची पर्वत चोटी माउंट एवरेस्ट है, जिसकी ऊँचाई लगभग 8848 मीटर है।',
      en: 'Mount Everest is the highest mountain peak in the world.',
    },
    {
      test: /(sabse bada mahasagar|largest ocean|सबसे बड़ा महासागर)/,
      hi: 'जी, प्रशांत महासागर दुनिया का सबसे बड़ा और गहरा महासागर है।',
      en: 'The Pacific Ocean is the largest and deepest ocean on Earth.',
    },
    {
      test: /(sabse bada grah|largest planet|सबसे बड़ा ग्रह)/,
      hi: 'जी, सौरमंडल का सबसे बड़ा ग्रह बृहस्पति है।',
      en: 'Jupiter is the largest planet in our solar system.',
    },
    {
      test: /(lal grah|red planet|लाल ग्रह)/,
      hi: 'जी, मंगल ग्रह को लाल ग्रह कहा जाता है।',
      en: 'Mars is known as the Red Planet.',
    },
    {
      test: /(kitne mahadeep|continents|कितने महाद्वीप)/,
      hi: 'जी, पृथ्वी पर कुल 7 महाद्वीप हैं—एशिया, अफ्रीका, उत्तरी अमेरिका, दक्षिणी अमेरिका, अंटार्कटिका, यूरोप और ऑस्ट्रेलिया।',
      en: 'There are 7 continents on Earth.',
    },
    {
      test: /(insan ke sharir me kitni haddiyan|human bones|कितनी हड्डियाँ|कितनी हड्डियां)/,
      hi: 'जी, एक वयस्क इंसान के शरीर में कुल 206 हड्डियाँ होती हैं।',
      en: 'An adult human body has 206 bones.',
    },
    {
      test: /(prakash sanshleshan|photosynthesis|प्रकाश संश्लेषण)/,
      hi: 'जी, प्रकाश संश्लेषण वह प्रक्रिया है जिसमें हरे पौधे सूरज की रोशनी, पानी और हवा की सहायता से अपना भोजन खुद बनाते हैं और हमें ऑक्सीजन देते हैं।',
      en: 'Photosynthesis is the process by which green plants make their own food using sunlight, water, and carbon dioxide.',
    },
    {
      test: /(computer ka pita|father of computer|charles babbage|कंप्यूटर का जनक|कंप्यूटर के पिता)/,
      hi: 'जी, चार्ल्स बैबेज को कंप्यूटर का जनक कहा जाता है।',
      en: 'Charles Babbage is considered the father of the computer.',
    },
    {
      test: /(children'?s day|bal diwas|बाल दिवस)/,
      hi: 'जी, हर साल 14 नवंबर को पंडित जवाहरलाल नेहरू जी के जन्मदिन पर बाल दिवस मनाया जाता है।',
      en: 'Children’s Day in India is celebrated every year on 14 November.',
    },
    {
      test: /(gandhi jayanti|गांधी जयंती)/,
      hi: 'जी, हर साल 2 अक्टूबर को महात्मा गांधी जी के जन्मदिन के रूप में गांधी जयंती मनाई जाती है।',
      en: 'Gandhi Jayanti is celebrated every year on 2 October.',
    },
  ];

  for (const entry of extras) {
    if (entry.test.test(norm)) {
      return lang === 'en' ? entry.en : entry.hi;
    }
  }
  return null;
}

/**
 * Offline reasoning, comparison, number properties, averages, grammar basics,
 * and Class 6–12 core science/civics/commerce explanations in clear, respectful Hindi.
 */
export function matchReasoningAndConcepts(
  rawQuery: string,
  norm: string,
  lang: AssistantLang,
): string | null {
  // 1. Even / Odd check (e.g., "17 सम है या विषम", "is 24 even or odd")
  const evenOddMatch = rawQuery.match(
    /(-?\d+)\s*(?:सम|विषम|even|odd)|(?:even\s+or\s+odd|odd\s+or\s+even)\s*(-?\d+)/i,
  );
  if (evenOddMatch && /(सम|विषम|even|odd)/i.test(rawQuery)) {
    const n = Number(evenOddMatch[1] ?? evenOddMatch[2]);
    if (Number.isFinite(n)) {
      const isEven = n % 2 === 0;
      if (lang === 'en') {
        return `${n} is an ${isEven ? 'even' : 'odd'} number because when divided by 2, the remainder is ${Math.abs(n % 2)}.`;
      }
      return isEven
        ? `जी, ${n} एक सम संख्या है, क्योंकि इसे 2 से भाग देने पर शेषफल 0 बचता है।`
        : `जी, ${n} एक विषम संख्या है, क्योंकि इसे 2 से भाग देने पर शेषफल 1 बचता है।`;
    }
  }

  // 2. Compare two numbers (e.g., "25 और 40 में कौन बड़ा है", "which is greater 18 or 12", "छोटा कौन")
  if (
    /(बड़ा|बड़ी|बडा|छोटा|छोटी|greater|bigger|larger|smaller|compare|तुलना|अंतर)/i.test(rawQuery) &&
    !/(ग्रह|महासागर|देश|राज्य|नदी|पर्वत|इंसान|शरीर|planet|ocean|country|state|river|mountain)/i.test(rawQuery)
  ) {
    const nums = rawQuery.match(/-?\d+(?:\.\d+)?/g)?.map(Number).filter(Number.isFinite) || [];
    if (nums.length >= 2) {
      const a = nums[0];
      const b = nums[1];
      const diff = Math.abs(a - b);
      const diffStr = Number.isInteger(diff) ? String(diff) : diff.toFixed(2);
      if (a === b) {
        return lang === 'en'
          ? `Both numbers (${a} and ${b}) are equal.`
          : `जी, दोनों संख्याएँ (${a} और ${b}) बिल्कुल बराबर हैं।`;
      }
      const larger = Math.max(a, b);
      const smaller = Math.min(a, b);
      if (/(छोटा|छोटी|smaller)/i.test(rawQuery) && !/(बड़ा|बड़ी|बडा|greater|bigger|larger)/i.test(rawQuery)) {
        return lang === 'en'
          ? `Between ${a} and ${b}, ${smaller} is smaller (by ${diffStr}).`
          : `जी, ${a} और ${b} में ${smaller} छोटा है (दोनों में ${diffStr} का अंतर है)।`;
      }
      return lang === 'en'
        ? `Between ${a} and ${b}, ${larger} is greater than ${smaller} by ${diffStr}.`
        : `जी, ${a} और ${b} में ${larger} बड़ा है। यह ${smaller} से ${diffStr} अधिक है।`;
    }
  }

  // 3. Average / औसत (e.g., "10, 20, 30 का औसत", "average of 4, 8, 12")
  if (/(औसत|ausat|average|mean)/i.test(rawQuery)) {
    const nums = rawQuery.match(/-?\d+(?:\.\d+)?/g)?.map(Number).filter(Number.isFinite) || [];
    if (nums.length >= 2 && nums.length <= 20) {
      const sum = nums.reduce((acc, v) => acc + v, 0);
      const avg = sum / nums.length;
      const avgStr = Number.isInteger(avg) ? String(avg) : avg.toFixed(2);
      const sumStr = Number.isInteger(sum) ? String(sum) : sum.toFixed(2);
      return lang === 'en'
        ? `Average of ${nums.join(', ')} is ${avgStr} (Sum = ${sumStr}, Count = ${nums.length}).`
        : `जी, ${nums.join(', ')} का औसत ${avgStr} होगा। (कुल योग ${sumStr} ÷ ${nums.length} संख्याएँ = ${avgStr})`;
    }
  }

  // 4. Prime number check (e.g., "17 अभाज्य है या भाज्य", "is 29 prime")
  if (/(अभाज्य|भाज्य|prime|composite)/i.test(rawQuery)) {
    const nMatch = rawQuery.match(/(\d+)/);
    if (nMatch) {
      const n = Number(nMatch[1]);
      if (Number.isInteger(n) && n >= 0 && n <= 100000) {
        if (n < 2) {
          return lang === 'en'
            ? `${n} is neither prime nor composite.`
            : `जी, ${n} न तो अभाज्य संख्या है और न ही भाज्य संख्या।`;
        }
        let factor = 0;
        for (let i = 2; i * i <= n; i += 1) {
          if (n % i === 0) {
            factor = i;
            break;
          }
        }
        if (factor === 0) {
          return lang === 'en'
            ? `${n} is a prime number because it is divisible only by 1 and ${n}.`
            : `जी, ${n} एक अभाज्य संख्या है, क्योंकि यह केवल 1 और स्वयं ${n} से ही पूरी तरह विभाजित होती है।`;
        }
        return lang === 'en'
          ? `${n} is a composite number (divisible by ${factor}).`
          : `जी, ${n} एक भाज्य संख्या है, क्योंकि यह ${factor} से भी विभाजित होती है (जैसे ${factor} × ${n / factor} = ${n})।`;
      }
    }
  }

  // 5. Simple Percentage Increase/Decrease or Time-Speed-Distance hint? No, keep rock-solid concepts below.
  const concepts: Array<{ test: RegExp; hi: string; en: string }> = [
    // Hindi Grammar
    {
      test: /(संज्ञा|sangya|\bnoun\b)/i,
      hi: 'जी, किसी व्यक्ति, वस्तु, स्थान, प्राणी या भाव के नाम को संज्ञा कहते हैं। जैसे—राम, पटना, किताब, गाय, ईमानदारी। इसके मुख्य पाँच भेद हैं—व्यक्तिवाचक, जातिवाचक, भाववाचक, समूहवाचक और द्रव्यवाचक।',
      en: 'A noun (संज्ञा) is the name of a person, place, thing, animal, or feeling—for example: Ram, Patna, book, honesty.',
    },
    {
      test: /(सर्वनाम|sarvanam|\bpronoun\b)/i,
      hi: 'जी, संज्ञा के स्थान पर जिन शब्दों का प्रयोग किया जाता है, उन्हें सर्वनाम कहते हैं। जैसे—मैं, तुम, वह, यह, आप, हम, कौन। इससे वाक्य में एक ही नाम बार-बार नहीं दोहराना पड़ता।',
      en: 'A pronoun (सर्वनाम) is a word used in place of a noun to avoid repetition—for example: I, you, he, she, it, we, they.',
    },
    {
      test: /(विशेषण|visheshan|\badjective\b)/i,
      hi: 'जी, जो शब्द संज्ञा या सर्वनाम की विशेषता (गुण, दोष, संख्या या आकार) बताते हैं, उन्हें विशेषण कहते हैं। जैसे—अच्छा लड़का, लाल फूल, तीन किताबें।',
      en: 'An adjective (विशेषण) describes a noun or pronoun—for example: good boy, red flower, three books.',
    },
    {
      test: /(क्रिया|kriya|\bverb\b)/i,
      hi: 'जी, जिन शब्दों से किसी काम के करने या होने का पता चलता है, उन्हें क्रिया कहते हैं। जैसे—पढ़ना, लिखना, जाना, खाना, सोना।',
      en: 'A verb (क्रिया) shows an action or state of being—for example: read, write, go, eat, sleep.',
    },
    {
      test: /(^|\s)(काल|tense)(\s|$)/i,
      hi: 'जी, क्रिया के जिस रूप से काम के समय का बोध होता है, उसे काल कहते हैं। काल तीन प्रकार के होते हैं—वर्तमान काल (जो चल रहा है), भूतकाल (जो बीत गया) और भविष्यत् काल (जो आने वाला है)।',
      en: 'Tense (काल) tells the time of an action. There are three main tenses: Present, Past, and Future.',
    },
    // Class 6–12 Science Core Concepts
    {
      test: /(गुरुत्वाकर्षण|gravity|gravitation|gurutvakarshan)/i,
      hi: 'जी, ब्रह्मांड में हर दो वस्तुएँ एक-दूसरे को अपनी ओर आकर्षित करती हैं, इसी बल को गुरुत्वाकर्षण कहते हैं। इसी कारण पृथ्वी हर वस्तु को अपनी ओर खींचती है और ग्रह सूर्य के चारों ओर घूमते हैं। इसकी व्याख्या सर आइजैक न्यूटन ने की थी।',
      en: 'Gravitation is the universal force of attraction between any two masses. Earth’s gravity pulls objects toward its center.',
    },
    {
      test: /(ओम का नियम|ohm'?s?\s*law|om ka niyam)/i,
      hi: 'जी, ओम के नियम के अनुसार नियत तापमान पर किसी चालक में प्रवाहित विद्युत धारा उसके सिरों के विभवांतर के समानुपाती होती है। इसका सूत्र है—विभवांतर = धारा × प्रतिरोध।',
      en: 'Ohm’s Law states that at constant temperature, voltage across a conductor is directly proportional to current (V = I × R).',
    },
    {
      test: /(कोशिका|koshika|\bcell\b)/i,
      hi: 'जी, कोशिका सभी जीवधारियों की सबसे छोटी संरचनात्मक और क्रियात्मक इकाई है। इसकी खोज रॉबर्ट हुक ने वर्ष 1665 में की थी। सभी जीव या तो एककोशिकीय होते हैं या बहुकोशिकीय।',
      en: 'The cell is the basic structural and functional unit of all living organisms, discovered by Robert Hooke in 1665.',
    },
    {
      test: /(पाचन तंत्र|पाचन|digestion|digestive system|pachan)/i,
      hi: 'जी, पाचन तंत्र वह प्रक्रिया है जिससे हमारा शरीर खाए हुए भोजन को छोटे और घुलनशील तत्वों में तोड़ता है ताकि ऊर्जा मिल सके। पाचन मुँह से शुरू होकर आमाशय और छोटी आंत में पूरा होता है।',
      en: 'Digestion breaks down food into simpler nutrients so the body can absorb energy, starting in the mouth and completing mainly in the small intestine.',
    },
    {
      test: /(न्यूटन.*नियम|newton.*law|गति के नियम)/i,
      hi: 'जी, सर आइजैक न्यूटन ने गति के तीन नियम दिए: पहला (जड़त्व का नियम)—कोई वस्तु अपनी स्थिति तब तक नहीं बदलती जब तक बाहरी बल न लगे; दूसरा—बल, द्रव्यमान और त्वरण का गुणनफल होता है; तीसरा—हर क्रिया की बराबर और विपरीत प्रतिक्रिया होती है।',
      en: 'Newton’s three laws of motion cover inertia (1st), force equals mass times acceleration (2nd), and equal-opposite action and reaction (3rd).',
    },
    {
      test: /(जल चक्र|water cycle|jal chakra)/i,
      hi: 'जी, जल चक्र वह प्राकृतिक प्रक्रिया है जिसमें सूरज की गर्मी से पानी वाष्प बनकर ऊपर उठता है, ठंडा होकर बादल बनता है और फिर बारिश के रूप में वापस धरती पर आता है।',
      en: 'The water cycle is the continuous movement of water through evaporation, condensation, and precipitation.',
    },
    {
      test: /(अम्ल|क्षार|acid|base|\bph\b)/i,
      hi: 'जी, अम्ल स्वाद में खट्टे होते हैं और नीले लिटमस को लाल करते हैं (जैसे नींबू, सिरका)। क्षार स्वाद में कड़वे होते हैं और लाल लिटमस को नीला करते हैं (जैसे साबुन)।',
      en: 'Acids taste sour and turn blue litmus red (pH < 7), while bases taste bitter, feel soapy, and turn red litmus blue (pH > 7).',
    },
    // Civics & Commerce
    {
      test: /(लोकतंत्र|प्रजातंत्र|democracy|loktantra)/i,
      hi: 'जी, लोकतंत्र ऐसी शासन प्रणाली है जिसमें जनता अपने मतदान द्वारा अपने प्रतिनिधि चुनती है। इसे जनता का, जनता के लिए और जनता द्वारा शासन कहा जाता है। भारत दुनिया का सबसे बड़ा लोकतंत्र है।',
      en: 'Democracy is a system of government where citizens elect their representatives by voting. India is the world’s largest democracy.',
    },
    {
      test: /(जीएसटी|\bgst\b|वस्तु एवं सेवा कर)/i,
      hi: 'जी, वस्तु एवं सेवा कर (जीएसटी) एक एकीकृत अप्रत्यक्ष कर है जिसे भारत में 1 जुलाई 2017 से लागू किया गया। इसने कई अलग-अलग पुराने करों को एक व्यवस्था में जोड़ दिया।',
      en: 'GST (Goods and Services Tax) is a unified indirect tax implemented in India on 1 July 2017.',
    },
    {
      test: /(मौलिक अधिकार|fundamental right)/i,
      hi: 'जी, भारतीय संविधान में नागरिकों को 6 मौलिक अधिकार मिले हैं—समानता का अधिकार, स्वतंत्रता का अधिकार, शोषण के विरुद्ध अधिकार, धार्मिक स्वतंत्रता का अधिकार, संस्कृति एवं शिक्षा का अधिकार और संवैधानिक उपचारों का अधिकार।',
      en: 'The Indian Constitution guarantees 6 Fundamental Rights: Equality, Freedom, Against Exploitation, Freedom of Religion, Cultural & Educational Rights, and Constitutional Remedies.',
    },
    {
      test: /(बिहार बोर्ड|bseb|मैट्रिक परीक्षा|इंटर परीक्षा)/i,
      hi: 'जी, बिहार विद्यालय परीक्षा समिति पटना में स्थित है और यही राज्य में कक्षा 10 (मैट्रिक) और कक्षा 12 (इंटर) की बोर्ड परीक्षाएँ आयोजित करती है।',
      en: 'The Bihar School Examination Board (BSEB), headquartered in Patna, conducts Class 10 and Class 12 board exams in Bihar.',
    },
  ];

  for (const c of concepts) {
    if (c.test.test(rawQuery) || c.test.test(norm)) {
      return lang === 'en' ? c.en : c.hi;
    }
  }

  return null;
}


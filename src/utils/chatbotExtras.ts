import type { AssistantLang } from './assistantVoice';
import type { ChatbotSuggestedAction } from './chatbotKnowledgeBase';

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
  // 1. Rating, Reviews & Feedback
  if (
    /(rating|rate|star|stars|review|reviews|feedback|suggestion|suggestions|shkayat|shikayat|ray|raay|रेटिंग|रैटिंग|स्टार|रिव्यू|फीडबैक|सुझाव|राय|शिकायत|फीडबेक|रेट कैसे)/.test(
      norm,
    )
  ) {
    return {
      topicId: 'feature_rating_feedback',
      text:
        lang === 'en'
          ? 'You can rate Advice Coaching Classes from 1 to 5 stars and share suggestions inside the Contact page. Just enter your name, pick your stars, write an optional message or email, and submit. Admin reviews and approves top ratings to display publicly.'
          : pickVariant(norm, [
              'जी, आप संपर्क वाले पन्ने पर जाकर अपनी प्यारी रेटिंग और सुझाव आसानी से दे सकते हैं। वहाँ अपना नाम लिखिए, एक से पाँच सितारों में से अपनी पसंद चुनिए और चाहें तो अपना अनुभव या ईमेल भी लिखकर भेज दीजिए। बढ़िया रेटिंग को एडमिन सबके देखने के लिए प्रकाशित भी करते हैं।',
              'जी बिल्कुल! वेबसाइट को रेटिंग देने या सुझाव भेजने के लिए नीचे से संपर्क भाग खोल लीजिए। वहाँ नाम और सितारे चुनना ज़रूरी है, और साथ में अपना संदेश लिखकर तुरंत भेजा जा सकता है। आपकी राय हमारे लिए बहुत कीमती है।',
            ]),
      suggestedActions: [
        { label: lang === 'en' ? 'Open Contact & Rate' : 'संपर्क खोलकर रेटिंग दें', action: 'nav_contact' },
      ],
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

  if (/(version|app version|संस्करण|वर्ज़न|वर्जन)/.test(norm)) {
    return {
      topicId: 'feature_app_version',
      text:
        lang === 'en'
          ? 'You can check the current app version and latest release notes inside Settings under App Version & Notices.'
          : 'जी, ऐप का वर्तमान संस्करण और ताज़ा बदलावों की जानकारी आपको सेटिंग्स के अंदर ऐप संस्करण और सूचनाएँ भाग में मिल जाएगी।',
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
          : 'जी, कोचिंग और कक्षा की प्यारी तस्वीरें आपको मुख्य पन्ने पर और नोट्स के फोटो नोट्स भाग में दिख जाती हैं, जहाँ आप उन्हें बड़ा करके भी देख सकते हैं।',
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
          : 'जी, अपनी छात्र प्रोफाइल में आप अपना नाम, कक्षा 6 से 12 तक में से अपनी कक्षा और अपनी पसंद का चित्र या फोटो जोड़ सकते हैं। इससे मुख्य पन्ने पर आपका प्यारा व्यक्तिगत स्वागत दिखता है और सेटिंग्स से इसे कभी भी बदला जा सकता है।',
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
      'अच्छा जी, सुनिए एक प्यारा-सा चुटकुला! शिक्षक ने छात्र से पूछा—बताओ, सबसे पुरानी चीज़ क्या है? छात्र ने मुस्कुराकर कहा—जी, हमारी किताब, क्योंकि वह हर साल नई मिलती है पर ज्ञान सदियों पुराना होता है! मुस्कुराते रहिए।',
      'लीजिए एक हल्का-फुल्का चुटकुला—पिताजी बोले, बेटा परीक्षा कैसी रही? बेटा बोला, बहुत आसान थी, इसलिए बाकी बच्चों का भला सोचकर मैंने कुछ सवाल उनके लिए छोड़ दिए! हा हा, थोड़ा हँसना भी ज़रूरी है।',
    ]);
  }

  // Motivation / Shayari / हौसला
  if (/(motivation|motivate|shayari|suvichar|quote|himmat|hausla|inspire|मोटिवेशन|शायरी|सुविचार|हौसला|हिम्मत|प्रेरणा)/.test(norm)) {
    if (lang === 'en') {
      return 'Remember: small daily steps build great futures. Keep struggling with patience, and success will surely follow!';
    }
    return pickVariant(norm, [
      'लीजिए आपके लिए एक प्यारा सुविचार—कोशिश करने वालों की कभी हार नहीं होती। आज की थोड़ी-सी मेहनत ही कल आपकी सबसे बड़ी कामयाबी बनेगी। खुद पर भरोसा रखिए!',
      'जी, यह बात हमेशा याद रखिए—सफ़र कितना भी लंबा हो, शुरुआत हमेशा एक छोटे कदम से होती है। मन लगाकर आगे बढ़ते रहिए, मैं हमेशा आपके साथ हूँ।',
      'संघर्ष करो, सफलता प्राप्त करो—क्योंकि चमकते वही हैं जो मेहनत की आग में तपककर निखरते हैं। आप सचमुच बहुत कुछ बड़ा कर सकते हैं!',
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

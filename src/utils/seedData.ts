import type { AppSeoConfig, SiteData } from '../types/coaching.ts';

export interface AppUpdateEntry {
  updateNumber: number;
  version: string;
  date: string;
  titleHi: string;
  titleEn: string;
  changesHi: string[];
  changesEn: string[];
}

export const APP_UPDATE_HISTORY: AppUpdateEntry[] = [
  {
    updateNumber: 14,
    version: '2.8.0',
    date: '2026-12-21',
    titleHi: 'अपडेट #14 — साफ़ Advice Coaching Classes ब्रांड, तेज़ व बुलंद AI आवाज़, संपूर्ण Class 12 English Q&A और फोटो सवाल अपलोड',
    titleEn: 'Update #14 — Clean Advice Coaching Classes Branding, Louder Expressive Voice, Full Class 12 English Q&A & Photo Question Upload',
    changesHi: [
      'सर्च, मेटाडेटा और पूरी वेबसाइट में अब केवल "Advice Coaching Classes" नाम रखा गया है।',
      'AI की आवाज़ को और तेज़, बुलंद (Gain + Limiter के साथ स्पष्ट वॉल्यूम) और भावपूर्ण पॉज़ व ठहराव वाली female voice में उन्नत किया गया।',
      'Class 6 से 12 और विशेष रूप से Class 12 English (Rainbow Part II के सभी 11 Prose और 10 Poetry chapters) के मुख्य प्रश्न-उत्तर जोड़े गए।',
      'AI Assistant में मुफ़्त ऑफ़लाइन फोटो अपलोड (OCR) जोड़ा गया ताकि प्रश्न की फोटो से सीधे उत्तर पाया जा सके।',
    ],
    changesEn: [
      'Unified branding and Google SEO metadata exclusively under "Advice Coaching Classes".',
      'Upgraded AI female voice with louder volume boost, slightly faster natural pace, and expressive emotional pauses.',
      'Expanded Class 6–12 and complete Class 12 English (Rainbow Part II: 11 Prose & 10 Poetry) chapter Q&A bank.',
      'Added free offline photo question upload (OCR) inside the Personal AI Assistant.',
    ],
  },
  {
    updateNumber: 13,
    version: '2.7.0',
    date: '2026-12-21',
    titleHi: 'अपडेट #13 — साफ़ प्राकृतिक पुरुष आवाज़, गहरा वेब व विश्व ज्ञान और हर भाषा-शैली की समझ',
    titleEn: 'Update #13 — Natural Non-Robotic Male Voice, Deep Web & World Knowledge & Universal Query Comprehension',
    changesHi: [
      'एडमिन पैनल और AI ट्रेनिंग अनलॉक को ऐप/PWA में तेज़ और सिंगल-पासवर्ड आधारित बनाया गया (एक बार अनलॉक पर दोनों तुरंत खुलते हैं)।',
      'AI आवाज़ से रोबोटिक गूँज हटाकर बिल्कुल साफ़, प्राकृतिक इंसान जैसी पुरुष आवाज़ (Natural Studio Male DSP) तैयार की गई।',
      'वेब डेवलपमेंट (API, Frontend, Backend, SEO, Cookies, Hosting, Git), अंतरिक्ष, RBI/GST, पुरस्कार, नदियाँ व दैनिक विज्ञान का गहरा ज्ञान जोड़ा गया।',
      'हिंदी, अंग्रेज़ी, हिंग्लिश, शॉर्ट-हैंड और क्षेत्रीय बोलचाल के हर अंदाज़ को समझकर सही उत्तर देने और लाइव वेब खोज को तेज़ किया गया।',
    ],
    changesEn: [
      'Sped up Admin Panel & AI Training single-passcode unlock in installed PWA and shared tabs with instant error clearing.',
      'Rebuilt Studio Male DSP with monotone phase continuity and consonant guard for crisp, natural non-robotic male human speech.',
      'Expanded Web architecture (APIs, Frontend/Backend, SEO, Cookies, Hosting, Git), Space, Banking/GST, Awards, Rivers & Daily Science knowledge.',
      'Upgraded query normalization and live web knowledge lookup so questions in Hindi, English, Hinglish, shorthand, or regional phrasing work seamlessly.',
    ],
  },
  {
    updateNumber: 12,
    version: '2.6.0',
    date: '2026-12-21',
    titleHi: 'अपडेट #12 — एडमिन पासवर्ड सुरक्षा, मर्दाना AI आवाज़, विशाल ज्ञान व अपडेट ट्रैकर',
    titleEn: 'Update #12 — Admin Unlock Fix, Natural Adult Male AI Voice, Expanded Knowledge & Update Tracker',
    changesHi: [
      'एडमिन पैनल और AI ट्रेनिंग अनलॉक (मोबाइल व धीमे नेटवर्क पर भरोसेमंद सत्यापन) को पूरी तरह ठीक किया गया।',
      'AI की आवाज़ को अब स्वाभाविक व स्पष्ट वयस्क पुरुष (Adult Male) स्वर में बेहतर बनाया गया।',
      'इतिहास, भूगोल, विज्ञान (भौतिक/रसायन/जीव), संविधान, गणित सूत्र, कंप्यूटर और बिहार GK की विशाल ऑफ़लाइन जानकारी जोड़ी गई।',
      'ऐप व लाइव वेब पर सवाल समझने और सामान्य ज्ञान/ट्रेनिंग डेटा से सही उत्तर देने की क्षमता बढ़ाई गई।',
      'सेटिंग्स में स्पष्ट Update Number व प्रत्येक अपडेट के बदलावों की सूची (Update History) जोड़ी गई।',
    ],
    changesEn: [
      'Fixed Admin Panel & AI Training passcode unlock reliability across mobile PWA, slow networks, and hosted previews.',
      'Upgraded AI voice ranking and prosody to a clear, natural adult male tone without distortion.',
      'Added massive offline knowledge across History, Geography, Polity, Physics, Chemistry, Biology, Maths Formulas, Computer, and Bihar GK.',
      'Improved mobile question comprehension, synonym matching, and extended live knowledge lookup timeout.',
      'Added structured App Update Number & Changelog History viewer inside Settings.',
    ],
  },
  {
    updateNumber: 11,
    version: '2.5.0',
    date: '2026-12-19',
    titleHi: 'अपडेट #11 — Admin-Only ChatGPT स्टाइल AI ट्रेनिंग और Bulk Q=A सिस्टम',
    titleEn: 'Update #11 — Admin-Only ChatGPT-Style AI Training & Bulk Q=A System',
    changesHi: [
      'केवल Admin पासवर्ड से AI सिखाने और "question = answer" प्रारूप में हजारों प्रश्न-उत्तर एक साथ जोड़ने की सुविधा।',
      'TXT, JSON, JSONL, CSV, PDF व DOCX फ़ाइल अपलोड तथा तुरंत टेस्ट मोड जोड़ा गया।',
    ],
    changesEn: [
      'Restricted AI teaching strictly to Admin with ChatGPT-style bulk "question = answer" training.',
      'Added TXT, JSON, JSONL, CSV, PDF & DOCX bulk import and live test mode.',
    ],
  },
  {
    updateNumber: 10,
    version: '2.4.0',
    date: '2026-12-15',
    titleHi: 'अपडेट #10 — उच्च-प्रदर्शन नॉलेज इंडेक्स और ऑफ़लाइन सिंक सुधार',
    titleEn: 'Update #10 — High-Speed Knowledge Search Index & Offline Sync',
    changesHi: [
      'हजारों-लाखों डेटा के लिए BM25 + TF-IDF और Hinglish पर्यायवाची खोज इंजन जोड़ा गया।',
      'Self Notes ऑफ़लाइन सिंक और IndexedDB बैकअप को और मजबूत किया गया।',
    ],
    changesEn: [
      'Added BM25 + TF-IDF inverted index & Hinglish synonym retrieval for massive datasets.',
      'Hardened Self Notes offline queue sync and IndexedDB persistence.',
    ],
  },
  {
    updateNumber: 9,
    version: '2.1.0',
    date: '2026-12-10',
    titleHi: 'अपडेट #9 — छात्र लॉगिन, निजी कॉपी और उपस्थिति थीम सिस्टम',
    titleEn: 'Update #9 — Student Portal, Private Notes & Appearance Themes',
    changesHi: [
      'छात्र लॉगिन पोर्टल, मेरी कॉपी (OCR स्कैनर सहित), और नेवी ब्लू / डार्क / लाइट थीम जोड़ी गई।',
    ],
    changesEn: [
      'Launched Student Dashboard, Self Notes with OCR scanner, and Navy Blue / Dark / Light themes.',
    ],
  },
];

export const CURRENT_APP_UPDATE: AppUpdateEntry = APP_UPDATE_HISTORY[0];

export const DEFAULT_APP_SEO_CONFIG: AppSeoConfig = {
  seoTitle: 'Advice Coaching Classes — Surendra Sir | Ramauli, Darbhanga',
  metaDescription:
    'Advice Coaching Classes by Surendra Sir in Ramauli, Darbhanga, Bihar. Concept-driven coaching for Class 6 to Class 12, Class 12 English notes, video classes, and offline study PDFs.',
  keywords:
    'Advice Coaching Classes, Surendra Sir, Hariom Kumar, Hariom Kumar developer, Hariom Kumar 11th commerce 387 marks, Coaching in Ramauli Darbhanga, Surendra Sir coaching, Class 6 to 12 coaching Bihar, Class 12 English notes Bihar Board',
  canonicalUrl: 'https://advice-mission-point.vercel.app/',
  faviconUrl: '/favicon-512x512.png',
  ogTitle: 'Advice Coaching Classes — Surendra Sir | Ramauli, Darbhanga',
  ogDescription:
    'TO STRUGGLE, TAKE SUCCESS. Academic coaching for Class 6 to Class 12 by Surendra Sir in Ramauli, Darbhanga. Platform developed by Hariom Kumar (First Student, 11th Commerce BSEB, 387 Marks).',
  ogImageUrl: 'https://advice-mission-point.vercel.app/logo.png',
  robotsTxt: `User-agent: *\nAllow: /\n\nSitemap: https://advice-mission-point.vercel.app/sitemap.xml\n`,
  sitemapXml: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://advice-mission-point.vercel.app/</loc>\n    <lastmod>2026-12-21</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`,
  typingAssetsUrl: '',
  typingAssetsInstallUrl: '',
  appVersion: CURRENT_APP_UPDATE.version,
  appReleaseNotes: CURRENT_APP_UPDATE.changesEn.join(' '),
};

export const DEFAULT_SITE_DATA: SiteData = {
  coaching: {
    name: 'Advice Coaching Classes',
    tagline: 'TO STRUGGLE, TAKE SUCCESS.',
    welcomeHeadline: 'Advice Coaching Classes',
    welcomeSubtitle: '',
    aboutHeading: 'About Advice Coaching Classes',
    aboutDescription: '',
    classesRangeText: 'Class 6 to Class 12',
    features: [],
    address: 'Ramauli, Darbhanga',
    googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Ramauli+Darbhanga',
    phone: '',
    email: '',
    officeHours: '',
    heroMediaUrl: '',
    heroMediaType: 'image',
    heroCaptionTitle: '',
    heroCaptionText: '',
  },
  socialLinks: {
    whatsapp: '',
    instagram: '',
    facebook: '',
    youtube: '',
  },
  teacher: {
    name: 'Surendra Sir',
    roleTitle: 'Founder & Teacher',
    photoUrl: '',
    photoCaption: '',
    introduction: '',
    qualifications: 'M.A. (P.S.), ITI, CITS (Electrician)',
    experience: '8 years',
    skills: [],
    classesTaught: 'Class 6 to Class 12',
    subjectsTaught: [],
  },
  gallery: [],
  learningHub: [],
  dailyUpdates: [],
  enquiries: [],
  feedbacks: [],
  publicFeedbacks: [],
  appConfig: { ...DEFAULT_APP_SEO_CONFIG },
};

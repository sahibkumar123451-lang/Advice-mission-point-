import type { AssistantLang } from './assistantVoice';

interface WorldTopicEntry {
  id: string;
  /** Every group in conceptGroups must have >=1 matching pattern, OR any strongPhrases matches */
  strongPhrases?: RegExp[];
  conceptGroups?: RegExp[][];
  exclude?: RegExp;
  hi: string;
  en: string;
}

function roundClean(num: number): string {
  return Number.isInteger(num) ? String(num) : Number(num.toFixed(2)).toString();
}

/**
 * Offline practical life & study calculators:
 * - Exam Marks Percentage & Division ("500 me se 387 kitne percent", "387/500 percentage")
 * - Simple Interest ("10000 पर 5% से 2 साल का ब्याज")
 * - Unit Conversions (km↔m, kg↔g, L↔ml, °C↔°F, GB↔MB, hour↔min, feet↔cm)
 * - Age from Birth Year ("मेरा जन्म 2008 में हुआ मेरी उम्र कितनी है")
 */
export function matchPracticalCalculators(
  rawQuery: string,
  norm: string,
  lang: AssistantLang,
): string | null {
  const q = rawQuery.trim();

  // 1. Exam Marks Percentage & Division
  const outOfMatch = q.match(
    /(\d+(?:\.\d+)?)\s*(?:में\s*से|me\s*se|out\s+of)\s*(\d+(?:\.\d+)?)/i,
  );
  const slashMarksMatch = q.match(
    /(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)(?=.*(?:%|percent|pratishat|प्रतिशत|marks|number|अंक|नंबर|division|श्रेणी))/i,
  );

  if (
    (outOfMatch || slashMarksMatch) &&
    /(%|percent|pratishat|प्रतिशत|division|श्रेणी|अंक|नंबर|marks)/i.test(q)
  ) {
    let total = 0;
    let obtained = 0;
    if (outOfMatch) {
      total = Number(outOfMatch[1]);
      obtained = Number(outOfMatch[2]);
      // Handle reverse order like "387 out of 500"
      if (total < obtained && /out\s+of/i.test(q)) {
        [total, obtained] = [obtained, total];
      } else if (total < obtained && /(?:में\s*से|me\s*se)/i.test(q)) {
        // User wrote "387 me se 500" unusually, assume larger is total
        [total, obtained] = [obtained, total];
      }
    } else if (slashMarksMatch) {
      obtained = Number(slashMarksMatch[1]);
      total = Number(slashMarksMatch[2]);
    }

    if (total > 0 && obtained >= 0 && obtained <= total) {
      const pct = (obtained / total) * 100;
      const pctStr = roundClean(pct);
      const divHi =
        pct >= 60
          ? 'प्रथम श्रेणी'
          : pct >= 45
            ? 'द्वितीय श्रेणी'
            : pct >= 30
              ? 'तृतीय श्रेणी'
              : 'उत्तीर्ण होने से कम';
      const divEn =
        pct >= 60
          ? 'First Division'
          : pct >= 45
            ? 'Second Division'
            : pct >= 30
              ? 'Third Division'
              : 'Below passing threshold';

      return lang === 'en'
        ? `${obtained} out of ${total} equals ${pctStr}% (${divEn}).`
        : `${total} में से ${obtained} अंक का मतलब ${pctStr}% होता है। यह ${divHi} के अंतर्गत आता है।`;
    }
  }

  // 2. Simple Interest Calculator (साधारण ब्याज)
  if (/(ब्याज|byaj|interest)/i.test(q)) {
    const pMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:रुपये|रुपए|rupees?|rs\.?|पर|का|ka|of)?/i);
    const rMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:%|प्रतिशत|percent|pratishat)/i);
    const tMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:साल|वर्ष|years?|yrs?|saal|sal)/i);

    if (pMatch && rMatch && tMatch) {
      const p = Number(pMatch[1]);
      const r = Number(rMatch[1]);
      const t = Number(tMatch[1]);
      if (p > 0 && r > 0 && t > 0 && p !== r) {
        const si = (p * r * t) / 100;
        const totalAmt = p + si;
        return lang === 'en'
          ? `On a principal of ${roundClean(p)} at ${roundClean(r)}% annual rate for ${roundClean(t)} years, the simple interest is ${roundClean(si)} and total amount is ${roundClean(totalAmt)}.`
          : `${roundClean(p)} रुपये पर ${roundClean(r)}% वार्षिक दर से ${roundClean(t)} साल का साधारण ब्याज ${roundClean(si)} रुपये होगा, और कुल मिलाकर ${roundClean(totalAmt)} रुपये बनेंगे।`;
      }
    }
  }

  // 3. Practical Unit Conversions
  const unitRules: Array<{
    re: RegExp;
    convert: (val: number) => { result: number; fromLabelHi: string; toLabelHi: string; fromLabelEn: string; toLabelEn: string };
  }> = [
    {
      re: /(\d+(?:\.\d+)?)\s*(?:किमी|किलोमीटर|km|kilometer|kilometre).*(?:मीटर|meter|metre|\bm\b|kitne\s+meter)/i,
      convert: (v) => ({ result: v * 1000, fromLabelHi: 'किलोमीटर', toLabelHi: 'मीटर', fromLabelEn: 'km', toLabelEn: 'meters' }),
    },
    {
      re: /(\d+(?:\.\d+)?)\s*(?:मीटर|meter|metre)\s*(?:में|me|to|in)\s*(?:सेंटीमीटर|cm|centimeter)/i,
      convert: (v) => ({ result: v * 100, fromLabelHi: 'मीटर', toLabelHi: 'सेंटीमीटर', fromLabelEn: 'meters', toLabelEn: 'cm' }),
    },
    {
      re: /(\d+(?:\.\d+)?)\s*(?:किलो|किलोग्राम|kg|kilogram).*(?:ग्राम|gram|grams|\bg\b)/i,
      convert: (v) => ({ result: v * 1000, fromLabelHi: 'किलोग्राम', toLabelHi: 'ग्राम', fromLabelEn: 'kg', toLabelEn: 'grams' }),
    },
    {
      re: /(\d+(?:\.\d+)?)\s*(?:लीटर|liter|litre|\bl\b).*(?:मिलीलीटर|ml|milliliter)/i,
      convert: (v) => ({ result: v * 1000, fromLabelHi: 'लीटर', toLabelHi: 'मिलीलीटर', fromLabelEn: 'liters', toLabelEn: 'ml' }),
    },
    {
      re: /(\d+(?:\.\d+)?)\s*(?:जीबी|gb).*(?:एमबी|mb)/i,
      convert: (v) => ({ result: v * 1024, fromLabelHi: 'जीबी', toLabelHi: 'एमबी', fromLabelEn: 'GB', toLabelEn: 'MB' }),
    },
    {
      re: /(\d+(?:\.\d+)?)\s*(?:घंटा|घंटे|hours?|hrs?|ghante).*(?:मिनट|minutes?|mins?|minat)/i,
      convert: (v) => ({ result: v * 60, fromLabelHi: 'घंटे', toLabelHi: 'मिनट', fromLabelEn: 'hours', toLabelEn: 'minutes' }),
    },
    {
      re: /(-?\d+(?:\.\d+)?)\s*(?:°?\s*c|सेल्सियस|celsius).*(?:°?\s*f|फ़ारेनहाइट|फारेनहाइट|fahrenheit)/i,
      convert: (v) => ({ result: (v * 9) / 5 + 32, fromLabelHi: 'डिग्री सेल्सियस', toLabelHi: 'डिग्री फ़ारेनहाइट', fromLabelEn: '°C', toLabelEn: '°F' }),
    },
    {
      re: /(-?\d+(?:\.\d+)?)\s*(?:°?\s*f|फ़ारेनहाइट|फारेनहाइट|fahrenheit).*(?:°?\s*c|सेल्सियस|celsius)/i,
      convert: (v) => ({ result: ((v - 32) * 5) / 9, fromLabelHi: 'डिग्री फ़ारेनहाइट', toLabelHi: 'डिग्री सेल्सियस', fromLabelEn: '°F', toLabelEn: '°C' }),
    },
    {
      re: /(\d+(?:\.\d+)?)\s*(?:फीट|फुट|feet|foot|ft).*(?:इंच|inch|inches)/i,
      convert: (v) => ({ result: v * 12, fromLabelHi: 'फीट', toLabelHi: 'इंच', fromLabelEn: 'feet', toLabelEn: 'inches' }),
    },
  ];

  for (const rule of unitRules) {
    const m = q.match(rule.re);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val)) {
        const out = rule.convert(val);
        const resStr = roundClean(out.result);
        return lang === 'en'
          ? `${roundClean(val)} ${out.fromLabelEn} equals ${resStr} ${out.toLabelEn}.`
          : `${roundClean(val)} ${out.fromLabelHi} में ${resStr} ${out.toLabelHi} होते हैं।`;
      }
    }
  }

  // 4. Birth Year Age Calculator ("मेरा जन्म 2008 में हुआ मेरी उम्र कितनी है")
  if (/(जन्म|janm|born|birth\s*year)/i.test(norm) && /(उम्र|umar|umr|age|kitne\s*saal|कितने\s*साल)/i.test(norm)) {
    const yearMatch = q.match(/\b(19\d{2}|20[0-2]\d)\b/);
    if (yearMatch) {
      const birthYear = Number(yearMatch[1]);
      const currentYear = new Date().getFullYear();
      if (birthYear <= currentYear) {
        const age = currentYear - birthYear;
        return lang === 'en'
          ? `Someone born in ${birthYear} is about ${age} years old in ${currentYear} (depending on the exact birth month and day).`
          : `यदि जन्म वर्ष ${birthYear} है, तो ${currentYear} के अनुसार उम्र लगभग ${age} साल होगी (सही महीने और तारीख़ के अनुसार इसमें 1 साल का अंतर हो सकता है)।`;
      }
    }
  }

  return null;
}

const WORLD_AND_WEB_TOPICS: WorldTopicEntry[] = [
  // ================= WEB, INTERNET & TECHNOLOGY =================
  {
    id: 'web_internet',
    strongPhrases: [
      /(इंटरनेट\s*(?:क्या|कैसे)|internet\s*(?:kya|kaise|what|how)|what\s+is\s+the?\s*internet|नेट\s*कैसे\s*चलता)/i,
    ],
    conceptGroups: [[/(इंटरनेट|internet|\bnet\b)/i], [/(क्या|कैसे|मतलब|काम|चलता|what|how|work|mean|about|बताओ|समझाओ)/i]],
    hi: 'इंटरनेट दुनिया भर के करोड़ों कंप्यूटर, मोबाइल फ़ोन और सर्वर को आपस में जोड़ने वाला एक विशाल नेटवर्क है। जब आप कोई पन्ना या वीडियो खोलते हैं, तो आपका फ़ोन ऑप्टिकल फ़ाइबर केबल, टावर और सर्वर के ज़रिए पल भर में डेटा मँगवाकर स्क्रीन पर दिखा देता है।',
    en: 'The Internet is a global network connecting billions of computers, phones, and servers via fiber cables and wireless signals so data, websites, and messages travel worldwide in milliseconds.',
  },
  {
    id: 'web_website_vs_webapp',
    strongPhrases: [
      /(वेबसाइट\s*(?:क्या|कैसे|किसे)|website\s*(?:kya|kaise|what|how)|वेब\s*ऐप|web\s*app|\bpwa\b|प्रोग्रेसिव\s*वेब\s*ऐप|web\s*kya)/i,
    ],
    conceptGroups: [[/(वेबसाइट|website|web\s*page|webpage|वेब\s*पेज|वेब\s*ऐप|webapp)/i], [/(क्या|कैसे|किसे|मतलब|बनाते|बनती|काम|अंतर|what|how|work|make|create|about)/i]],
    exclude: /(रेटिंग|शेयर|लिंक कॉपी|बनाया|developer|हरिओम|hariom|coaching|एडवाइस|settings|सेटिंग्स)/i,
    hi: 'वेबसाइट इंटरनेट पर पन्नों का एक संग्रह होती है जिसे आप ब्राउज़र में किसी पते के ज़रिए खोलते हैं—जैसे जानकारी पढ़ना या वीडियो देखना। वेब ऐप वह आधुनिक वेबसाइट है जो ऐप की तरह काम करती है, जैसे आपका यही संस्थान ऐप जो बिना इंटरनेट के भी नोट्स सहेजकर रखता है और फ़ोन में इनस्टॉल भी हो सकता है।',
    en: 'A website is a collection of pages accessed in a browser, while a Web App (or PWA) behaves like a real app—supporting interactive tools, offline storage, and home-screen installation.',
  },
  {
    id: 'web_http_https',
    strongPhrases: [
      /(एचटीटीपी|http\b|https\b|ताला\s*क्यों|padlock|ssl|tls)/i,
    ],
    hi: 'एचटीटीपी वह नियम है जिससे आपका ब्राउज़र और वेबसाइट का सर्वर आपस में बातचीत करते हैं। एचटीटीपीएस में सुरक्षा का ताला लगा होता है—यानी आपके और वेबसाइट के बीच जाने वाला पासवर्ड या संदेश गोपनीय रूप से सुरक्षित रहता है, इसलिए हमेशा ताले वाले पते पर ही भरोसा करना चाहिए।',
    en: 'HTTP is the protocol browsers and servers use to exchange web pages. HTTPS adds encryption (shown by the padlock icon), keeping passwords, forms, and private data safe from eavesdropping.',
  },
  {
    id: 'web_url_domain_dns',
    strongPhrases: [
      /(यूआरएल|\burl\b|डोमेन|domain\s*name|\bdns\b|डॉट\s*कॉम|\.com\b|ip\s*address|आईपी\s*एड्रेस)/i,
    ],
    hi: 'हर वेबसाइट का इंटरनेट पर एक संख्या वाला पता होता है जिसे आईपी एड्रेस कहते हैं। क्योंकि संख्याएँ याद रखना कठिन है, इसलिए डोमेन नाम (जैसे नाम डॉट कॉम) इस्तेमाल होता है। डीएनएस इंटरनेट की फ़ोनबुक की तरह उस नाम को सही सर्वर के पते से जोड़ता है, और पूरे लिंक को यूआरएल कहते हैं।',
    en: 'A URL is a web page address, a domain name (like example.com) is its human-friendly name, an IP address is the server number behind it, and DNS acts like the Internet phonebook translating names into IP addresses.',
  },
  {
    id: 'web_browser_search_engine',
    strongPhrases: [
      /(ब्राउज़र|browser|क्रोम|chrome|सर्च\s*इंजन|search\s*engine|गूगल\s*कैसे\s*ढूँढता|google\s*kaise\s*kaam)/i,
    ],
    hi: 'ब्राउज़र वह माध्यम ऐप है जो वेबसाइट को आपकी स्क्रीन पर खोलकर दिखाता है (जैसे क्रोम या सफ़ारी)। सर्च इंजन (जैसे गूगल) इंटरनेट की एक बहुत बड़ी लाइब्रेरी की तरह है जो अरबों वेबसाइटों को सूची में रखता है और आपके पूछते ही सबसे उपयोगी जानकारी ऊपर दिखाता है।',
    en: 'A browser (like Chrome or Safari) is the app that displays websites, while a search engine (like Google) indexes billions of pages to quickly find the best results for what you search.',
  },
  {
    id: 'web_server_cloud_database',
    strongPhrases: [
      /(क्लाउड\s*स्टोरेज|cloud\s*computing|cloud\s*storage|सर्वर\s*(?:क्या|कैसे)|server\s*(?:kya|kaise|what)|डेटाबेस|database)/i,
    ],
    hi: 'सर्वर एक शक्तिशाली कंप्यूटर होता है जो चौबीसों घंटे चालू रहकर वेबसाइटों की फ़ाइलें सँभालता है। क्लाउड का मतलब है कि आपका डेटा आपके फ़ोन की बजाय इंटरनेट पर सुरक्षित बड़े डेटा केंद्रों में सहेजा रहता है, और डेटाबेस वह व्यवस्थित भंडार है जहाँ जानकारी क्रम से रखी जाती है ताकि खोजते ही तुरंत मिल जाए।',
    en: 'A server is an always-on computer that delivers websites and services. Cloud storage keeps data safely on remote data centers instead of just your phone, and a database organizes records so apps can search and update them instantly.',
  },
  {
    id: 'web_coding_html_css_js',
    strongPhrases: [
      /(कोडिंग|coding|प्रोग्रामिंग|programming|एचटीएमएल|html|सीएसएस|css|जावास्क्रिप्ट|javascript|पायथन|python|सॉफ़्टवेयर\s*कैसे|app\s*kaise\s*banta)/i,
    ],
    exclude: /(यह\s*ऐप|इस\s*वेबसाइट|हरिओम|hariom|developed)/i,
    hi: 'कोडिंग का अर्थ है कंप्यूटर या फ़ोन को स्पष्ट भाषा में निर्देश देना कि उसे क्या और कैसे करना है। वेबसाइट बनाने के तीन मुख्य आधार होते हैं—एचटीएमएल से ढाँचा बनता है, सीएसएस से रंग-रूप व सजावट होती है, और जावास्क्रिप्ट से बटन, गणना व समझदारी वाला काम चलता है। पायथन भी आज के समय की बहुत लोकप्रिय भाषा है।',
    en: 'Coding is writing clear instructions for computers. Websites rely on three core layers: HTML builds the structure, CSS adds colors and layout, and JavaScript brings buttons, logic, and interactivity to life.',
  },
  {
    id: 'web_ai_ml',
    strongPhrases: [
      /(आर्टिफ़िशियल\s*इंटेलिजेंस|आर्टिफिशियल\s*इंटेलिजेंस|artificial\s*intelligence|\bmachine\s*learning\b|मशीन\s*लर्निंग|\bai\b\s*(?:क्या|कैसे|kya|kaise|what))/i,
    ],
    hi: 'आर्टिफ़िशियल इंटेलिजेंस का मतलब है मशीन या सॉफ़्टवेयर को इस तरह तैयार करना कि वह भाषा, पैटर्न और नियमों को समझकर इंसानों की मदद कर सके। मशीन लर्निंग में कंप्यूटर पुराने उदाहरणों और डेटा से सीखकर सही अनुमान लगाना और बेहतर जवाब देना सीखता है।',
    en: 'Artificial Intelligence (AI) enables software to understand language, recognize patterns, and assist humans. Machine Learning lets systems improve from examples and data over time.',
  },
  {
    id: 'web_cyber_safety_otp',
    strongPhrases: [
      /(साइबर\s*सुरक्षा|साइबर\s*ठगी|ऑनलाइन\s*ठगी|cyber\s*safety|cyber\s*crime|cyber\s*fraud|फिशिंग|phishing|\botp\b.*(?:share|fraud|thagi|batana|bache|bachna|सेफ|बचें|सुरक्षा)|मजबूत\s*पासवर्ड|strong\s*password|फर्जी\s*लिंक|fake\s*link|हैक\s*से\s*कैसे)/i,
    ],
    conceptGroups: [
      [/(\botp\b|ओटीपी|online|ऑनलाइन|cyber|साइबर|phishing|लिंक|पासवर्ड|password)/i],
      [/(thagi|ठगी|fraud|dhokha|धोखा|scam|bache|bachna|बचें|बचाव|सुरक्षा|safety|safe|hack)/i],
    ],
    hi: 'डिजिटल दुनिया में सुरक्षित रहने के पाँच पक्के नियम याद रखें: कभी किसी को अपना ओटीपी, एटीएम पिन या पासवर्ड न बताएँ; अनजान लिंक या लॉटरी वाले संदेशों पर क्लिक न करें; बैंक या अधिकारी फ़ोन पर कभी पिन नहीं माँगते; हर खाते के लिए अलग व मजबूत पासवर्ड रखें; और ठगी होने पर तुरंत 1930 पर कॉल करें।',
    en: 'Key cyber-safety rules: never share your OTP, PIN, or password; avoid unknown links or lottery messages; banks never ask for PINs over the phone; use strong unique passwords; and report cyber fraud immediately by dialing 1930 in India.',
  },
  {
    id: 'web_wifi_4g_5g_ram_cpu',
    strongPhrases: [
      /(वाई-?फाई|wifi|wi-fi|4g|5g|फ़ोन\s*हैंग|phone\s*hang|मोबाइल\s*हैंग|\bram\b|\brom\b|\bcpu\b|प्रोसेसर|processor)/i,
    ],
    hi: 'फ़ोन या कंप्यूटर में सीपीयू दिमाग़ की तरह गणना करता है। रैम (तेज़ अस्थायी मेमोरी) वह जगह है जहाँ अभी चल रहे ऐप रखे जाते हैं—रैम कम पड़ने पर फ़ोन धीरे या हैंग होने लगता है। रोम स्थायी भंडार है जहाँ फ़ोटो व ऐप सहेजे रहते हैं। वहीं वाई-फ़ाई और फोर जी / फाइव जी बिना तार के रेडियो तरंगों से तेज़ इंटरनेट पहुँचाते हैं।',
    en: 'The CPU acts as the device brain, RAM is fast working memory for active apps (low RAM causes lag), and ROM/storage permanently holds files and apps. Wi-Fi, 4G, and 5G carry internet data wirelessly over radio waves.',
  },
  {
    id: 'web_qr_email',
    strongPhrases: [
      /(क्यूआर\s*कोड|qr\s*code|ईमेल\s*(?:क्या|कैसे)|email\s*(?:kya|kaise|what))/i,
    ],
    hi: 'क्यूआर कोड चौकोर खानों में छिपी हुई एक त्वरित जानकारी होती है जिसे मोबाइल कैमरे से स्कैन करते ही भुगतान पता या वेबसाइट लिंक तुरंत खुल जाता है। ईमेल इंटरनेट पर डिजिटल चिट्ठी की तरह है, जिससे आप कुछ ही सेकंड में दस्तावेज़, फ़ोटो और संदेश सुरक्षित भेज सकते हैं।',
    en: 'A QR code stores a link or payment ID in a scannable square pattern, while Email acts as fast digital mail for sending messages and documents over the internet.',
  },

  // ================= DUNIYA-DARI, MONEY, CITIZENSHIP & PRACTICAL LIFE =================
  {
    id: 'world_upi_bank_atm',
    strongPhrases: [
      /(यूपीआई|\bupi\b|एटीएम|\batm\b|बैंक\s*खाता|bank\s*account|पैसे\s*कैसे\s*भेजें|डिजिटल\s*पेमेंट|digital\s*payment)/i,
    ],
    hi: 'बैंक पैसे को सुरक्षित रखने, ब्याज कमाने और लेन-देन करने की सबसे भरोसेमंद संस्था है। यूपीआई से आप सीधे अपने बैंक खाते से किसी के नंबर या क्यूआर कोड पर तुरंत पैसे भेज सकते हैं—बस ध्यान रखें कि पैसे प्राप्त करने के लिए कभी यूपीआई पिन नहीं डालना पड़ता, पिन सिर्फ़ पैसे भेजते समय ही डाला जाता है।',
    en: 'Banks keep money safe and help it grow with interest. UPI lets you transfer money straight between bank accounts via mobile or QR code—remember, you only enter your UPI PIN to send money, never to receive it.',
  },
  {
    id: 'world_saving_budget_inflation',
    strongPhrases: [
      /(बचत\s*कैसे|पैसे\s*कैसे\s*बचा|बजट\s*(?:क्या|कैसे)|budget|saving\s*money|महंगाई|inflation|चक्रवृद्धि\s*ब्याज|compound\s*interest|निवेश|investment|पैसों\s*की\s*समझ)/i,
    ],
    hi: 'दुनियादारी का एक सुनहरा आर्थिक नियम है: कमाई में से पहले बचत अलग रखिए, फिर बचे हुए से खर्च कीजिए। ज़रूरत और शौक में फ़र्क़ समझना बहुत ज़रूरी है। समय के साथ चीज़ों के दाम बढ़ने को महंगाई कहते हैं, इसलिए केवल तिजोरी में रखने की बजाय बैंक या सुरक्षित बचत योजनाओं में पैसा लगाने से चक्रवृद्धि ब्याज के साथ मूल्य बढ़ता है।',
    en: 'A timeless money rule: save before you spend, and separate needs from wants. Because inflation gradually raises prices over time, keeping savings in interest-earning bank accounts or safe investments helps money grow rather than lose value.',
  },
  {
    id: 'world_important_documents',
    strongPhrases: [
      /(आधार\s*कार्ड|aadhaar|aadhar|पैन\s*कार्ड|pan\s*card|वोटर\s*आईडी|voter\s*id|पासपोर्ट|passport|वीज़ा|वीजा|\bvisa\b|राशन\s*कार्ड|महत्वपूर्ण\s*दस्तावेज़)/i,
    ],
    hi: 'भारत में दैनिक कामों के प्रमुख दस्तावेज़ों का काम साफ़ समझिए: आधार कार्ड मुख्य पहचान और पते का प्रमाण है; पैन कार्ड बैंक, आयकर और वित्तीय कामों के लिए ज़रूरी होता है; वोटर आईडी 18 वर्ष के बाद चुनाव में मतदान का अधिकार देती है; और पासपोर्ट विदेश जाने के लिए देश की पहचान है, जबकि वीज़ा दूसरे देश में प्रवेश की अनुमति देता है।',
    en: 'Key documents in India: Aadhaar proves identity and address, PAN is required for banking and tax, Voter ID enables voting at age 18+, a Passport identifies you internationally, and a Visa is the host country’s entry permission.',
  },
  {
    id: 'world_helpline_numbers',
    strongPhrases: [
      /(हेल्पलाइन|helpline|इमरजेंसी\s*नंबर|emergency\s*number|112\b|1098\b|1930\b|पुलिस\s*नंबर|एम्बुलेंस\s*नंबर)/i,
    ],
    hi: 'भारत के ज़रूरी आपातकालीन हेल्पलाइन नंबर हमेशा याद रखें: सभी आपात स्थितियों (पुलिस, आग, एम्बुलेंस) के लिए एक ही नंबर 112 है; एम्बुलेंस के लिए 108; महिला सहायता के लिए 1091 या 181; बच्चों की सुरक्षा के लिए 1098; और ऑनलाइन पैसों की ठगी होने पर तुरंत 1930 पर कॉल करें।',
    en: 'Keep India’s essential emergency numbers handy: 112 for unified emergency help (police/fire/ambulance), 108 for ambulance, 1098 for child helpline, 181/1091 for women’s helpline, and 1930 for cyber financial fraud.',
  },
  {
    id: 'world_traffic_safety',
    strongPhrases: [
      /(ट्रैफिक\s*नियम|traffic\s*rules?|सड़क\s*सुरक्षा|road\s*safety|ट्रैफिक\s*लाइट|लाल\s*बत्ती|हेलमेट)/i,
    ],
    hi: 'सड़क सुरक्षा अपने और दूसरों के जीवन की रक्षा करती है: ट्रैफिक लाइट में लाल का मतलब रुकना, पीली का मतलब तैयार होना या धीमे रुकना और हरी का मतलब सावधानी से आगे बढ़ना है। दोपहिया पर हमेशा आईएसआई हेलमेट पहनें, कार में सीट बेल्ट लगाएँ और गाड़ी चलाते समय मोबाइल का उपयोग बिल्कुल न करें।',
    en: 'Follow road safety for everyone’s life: Red light means stop, Yellow means caution/prepare to stop, Green means go when clear. Always wear a helmet on two-wheelers, fasten seat belts in cars, and never use phones while driving.',
  },
  {
    id: 'world_career_after_10_12',
    strongPhrases: [
      /(10th\s*(?:के\s*बाद|ke\s*baad|after)|12th\s*(?:के\s*बाद|ke\s*baad|after)|दसवीं\s*के\s*बाद|बारहवीं\s*के\s*बाद|कौन\s*सा\s*स्ट्रीम|stream\s*chune|career\s*guide|करियर\s*कैसे|आगे\s*क्या\s*पढ़ें)/i,
    ],
    hi: 'दसवीं के बाद विषय अपनी रुचि और क्षमता देखकर चुनना सबसे सही रहता है—दूसरों की देखादेखी नहीं। विज्ञान (गणित या जीवविज्ञान) से इंजीनियरिंग, चिकित्सा, और तकनीक के रास्ते खुलते हैं; कॉमर्स से लेखा, व्यापार, बैंकिंग और सीए जैसे क्षेत्र; और कला (आर्ट्स) से प्रशासनिक सेवा, शिक्षण, कानून व पत्रकारिता। कौशल आधारित पढ़ाई के लिए आईटीआई और पॉलिटेक्निक भी बेहतरीन विकल्प हैं।',
    en: 'Choose your stream after 10th or 12th based on your genuine interest and strengths: Science opens engineering, medicine, and tech; Commerce leads to finance, banking, business, and CA; Arts prepares you for civil services, law, and teaching; while ITI and Polytechnic build fast practical skills.',
  },
  {
    id: 'world_study_sleep_habits',
    strongPhrases: [
      /(परीक्षा\s*का\s*डर|exam\s*fear|tension\s*kaise|चिंता\s*कैसे|नींद\s*कितनी|mobile\s*ki\s*lat|मोबाइल\s*की\s*लत|समय\s*प्रबंधन|time\s*management|दिमाग\s*तेज़|याददाश्त)/i,
    ],
    hi: 'तेज़ दिमाग़ और तनाव-मुक्त जीवन के लिए तीन आदतें बहुत असरदार हैं: हर रात 7 से 8 घंटे की पूरी नींद लें, क्योंकि पढ़ी हुई बातें नींद में ही मस्तिष्क में पक्की होती हैं; सुबह उठकर आधे घंटे बिना मोबाइल के टहलें या ध्यान करें; और रोज़ छोटे-छोटे लक्ष्य बनाकर लिखकर याद करने का अभ्यास करें—इससे परीक्षा का डर अपने-आप खत्म हो जाता है।',
    en: 'For sharp memory and stress-free exams: sleep 7–8 hours every night because the brain consolidates learning during sleep, avoid screens first thing in the morning, and study in focused 40-minute blocks with short written self-tests.',
  },
  {
    id: 'world_fake_news_wisdom',
    strongPhrases: [
      /(फ़ेक\s*न्यूज़|फेक\s*न्यूज|fake\s*news|अफ़वाह|अफवाह|rumour|rumor|सोशल\s*मीडिया|social\s*media|सही\s*फ़ैसला|दुनियादारी|समझदार\s*कैसे)/i,
    ],
    hi: 'समझदार इंसान किसी भी वायरल खबर या अफ़वाह पर तुरंत विश्वास नहीं करता—वह पहले तीन बातें जाँचता है: यह जानकारी किस भरोसेमंद स्रोत से आई है, तारीख़ नई है या पुरानी, और क्या यह लोगों को भड़काने के लिए बनाई गई है। जीवन और समाज में शांत सोच, विनम्र व्यवहार, समय की कद्र और वादे पर खरा उतरना ही असली दुनियादारी है।',
    en: 'True practical wisdom is staying calm, keeping your word, respecting others, and verifying viral claims before sharing them—always check the official source, original date, and whether the message tries to provoke fear or greed.',
  },
  {
    id: 'world_court_parliament',
    strongPhrases: [
      /(संसद|parliament|लोकसभा|राज्यसभा|सुप्रीम\s*कोर्ट|supreme\s*court|सर्वोच्च\s*न्यायालय)/i,
    ],
    hi: 'भारत की संसद देश के लिए कानून बनाती है—इसमें राष्ट्रपति के साथ दो सदन होते हैं: लोकसभा (जनता द्वारा चुने गए प्रतिनिधि) और राज्यसभा। वहीं सर्वोच्च न्यायालय देश की सबसे बड़ी अदालत है जो संविधान की रक्षा करती है और नागरिकों के अधिकारों का अंतिम न्याय करती है।',
    en: 'India’s Parliament—comprising the President, Lok Sabha, and Rajya Sabha—makes national laws, while the Supreme Court is the highest judicial authority protecting the Constitution and citizens’ rights.',
  },

  // ================= WORLD, INDIA, BIHAR & SCIENCE WISDOM =================
  {
    id: 'gk_isro_chandrayaan',
    strongPhrases: [
      /(इसरो|\bisro\b|चंद्रयान|chandrayaan|आदित्य\s*एल|aditya\s*l1|अंतरिक्ष\s*एजेंसी)/i,
    ],
    hi: 'इसरो (भारतीय अंतरिक्ष अनुसंधान संगठन) भारत की राष्ट्रीय अंतरिक्ष संस्था है, जिसका मुख्यालय बेंगलुरु में है। भारत ने चंद्रयान-3 मिशन के ज़रिए चंद्रमा के दक्षिणी ध्रुव के पास सुरक्षित लैंडिंग कर पूरी दुनिया में इतिहास रचा, और आदित्य एल-1 मिशन से सूर्य का अध्ययन भी कर रहा है।',
    en: 'ISRO (Indian Space Research Organisation), headquartered in Bengaluru, made global history when Chandrayaan-3 became the first mission to land safely near the Moon’s south pole, alongside solar mission Aditya-L1.',
  },
  {
    id: 'gk_indian_scientists',
    strongPhrases: [
      /(आर्यभट्ट|aryabhata|सी\.?\s*वी\.?\s*रमन|c\.?\s*v\.?\s*raman|जगदीश\s*चंद्र\s*बोस|होमी\s*भाभा|शून्य\s*की\s*खोज|who\s*invented\s*zero)/i,
    ],
    hi: 'प्राचीन भारत के महान गणितज्ञ आर्यभट्ट ने शून्य के उपयोग और पृथ्वी के अपनी धुरी पर घूमने की महत्वपूर्ण समझ दी। आधुनिक भारत में डॉ. सी. वी. रमन ने प्रकाश के प्रकीर्णन पर रमन प्रभाव की खोज की, जिसके लिए उन्हें 1930 में भौतिकी का नोबेल पुरस्कार मिला।',
    en: 'Ancient Indian mathematician Aryabhata shaped astronomy and the place-value zero system, while Sir C. V. Raman discovered the Raman Effect in light scattering and won the 1930 Nobel Prize in Physics.',
  },
  {
    id: 'gk_bihar_rivers_places',
    strongPhrases: [
      /(बिहार\s*की\s*नदियां|बिहार\s*की\s*नदियाँ|बिहार\s*का\s*शोक|kosi\s*river|कोसी\s*नदी|बोधगया|नालंदा|rajgir|राजगीर|बिहार\s*के\s*प्रसिद्ध)/i,
    ],
    hi: 'बिहार नदियों और प्राचीन ज्ञान की भूमि है: यहाँ गंगा, कोसी, गंडक, बागमती, कमला और सोन प्रमुख नदियाँ बहती हैं (कोसी को बिहार का शोक भी कहा जाता है)। प्राचीन नालंदा विश्वविद्यालय और गौतम बुद्ध की ज्ञानभूमि बोधगया व राजगीर बिहार की विश्व-प्रसिद्ध धरोहर हैं।',
    en: 'Bihar is enriched by the Ganga, Kosi, Gandak, Bagmati, Kamla, and Son rivers, and holds world-famous heritage sites including ancient Nalanda University, Bodh Gaya, and Rajgir.',
  },
  {
    id: 'gk_seven_wonders',
    strongPhrases: [
      /(सात\s*अजूबे|7\s*wonders|ताजमहल|taj\s*mahal)/i,
    ],
    hi: 'आगरा में यमुना नदी के किनारे स्थित ताजमहल दुनिया के सात आधुनिक अजूबों में शामिल है। इसे मुग़ल सम्राट शाहजहाँ ने 17वीं शताब्दी में सफ़ेद संगमरमर से बनवाया था।',
    en: 'The Taj Mahal in Agra, built from white marble along the Yamuna River in the 17th century, is one of the New 7 Wonders of the World.',
  },
  {
    id: 'gk_vitamins_human_body',
    strongPhrases: [
      /(विटामिन|vitamin|रक्त\s*समूह|blood\s*group|मनुष्य\s*का\s*दिल|human\s*heart|मस्तिष्क|brain\s*(?:kya|kaise|what|work)|कोशिका\s*की\s*ऊर्जा|माइटोकॉन्ड्रिया|mitochondria)/i,
    ],
    hi: 'मानव शरीर में हर अंग और पोषक तत्व की खास भूमिका है: विटामिन ए आँखों के लिए, विटामिन बी ऊर्जा के लिए, विटामिन सी रोग-प्रतिरोधक क्षमता के लिए और सूरज की धूप से मिलने वाला विटामिन डी हड्डियों की मज़बूती के लिए ज़रूरी है। इंसान का हृदय एक मिनट में लगभग 72 बार धड़कता है और माइटोकॉन्ड्रिया को कोशिका का ऊर्जा घर कहा जाता है।',
    en: 'In the human body, Vitamin A supports vision, Vitamin C boosts immunity, and Vitamin D (aided by sunlight) strengthens bones. The heart beats about 72 times per minute, and mitochondria act as the powerhouse of the cell.',
  },
  {
    id: 'gk_electricity_climate',
    strongPhrases: [
      /(ग्लोबल\s*वार्मिंग|global\s*warming|जलवायु\s*परिवर्तन|climate\s*change|सौर\s*ऊर्जा|solar\s*energy|ग्लोबल|हरित\s*गृह|greenhouse|बिजली\s*कैसे|ac\s*aur\s*dc|ac\s*vs\s*dc|प्रत्यावर्ती\s*धारा)/i,
    ],
    hi: 'बिजली मुख्यतः दो रूपों में मिलती है—घरों की वायरिंग में प्रत्यावर्ती धारा (दोनों दिशाओं में बदलने वाली) और बैटरी व मोबाइल चार्जर में दिष्ट धारा (एक दिशा में बहने वाली)। वहीं कोयला-पेट्रोल के अधिक धुएँ से धरती का तापमान लगातार बढ़ रहा है जिसे ग्लोबल वार्मिंग कहते हैं—इसी से बचने के लिए सौर ऊर्जा और अधिक पेड़ लगाना आज सबसे ज़रूरी है।',
    en: 'Electricity comes in two forms: AC (Alternating Current) used in homes and DC (Direct Current) stored in batteries. Burning fossil fuels traps heat causing Global Warming, making solar energy and tree conservation vital.',
  },
  {
    id: 'gk_world_capitals_currencies',
    strongPhrases: [
      /(जापान\s*की\s*राजधानी|अमेरिका\s*की\s*राजधानी|नेपाल\s*की\s*राजधानी|चीन\s*की\s*राजधानी|इंग्लैंड\s*की\s*राजधानी|ब्रिटेन\s*की\s*राजधानी|बांग्लादेश\s*की\s*राजधानी|रूस\s*की\s*राजधानी|capital\s*of\s*(?:japan|usa|america|nepal|china|uk|russia|bangladesh|sri\s*lanka))/i,
    ],
    hi: 'प्रमुख देशों की राजधानियाँ व मुद्राएँ: अमेरिका (वाशिंगटन डी. सी., डॉलर), ब्रिटेन (लंदन, पाउंड), जापान (टोक्यो, येन), चीन (बीजिंग, युआन), रूस (मास्को, रूबल), नेपाल (काठमांडू, नेपाली रुपया) और बांग्लादेश (ढाका, टका)।',
    en: 'Major world capitals & currencies: USA (Washington, D.C. – Dollar), UK (London – Pound), Japan (Tokyo – Yen), China (Beijing – Yuan), Russia (Moscow – Ruble), Nepal (Kathmandu – Rupee), and Bangladesh (Dhaka – Taka).',
  },
  // ================= DEEP WEB DEVELOPMENT, APIs, SEO, CACHE & TECH =================
  {
    id: 'web_frontend_backend_api',
    strongPhrases: [
      /(फ़्रंटएंड|फ्रंटएंड|बैकएंड|frontend|backend|\bapi\b|\bjson\b|\brest\s*api|react|typescript|फुल\s*स्टैक|full\s*stack|वेब\s*डेवलपमेंट|web\s*development)/i,
    ],
    conceptGroups: [
      [/(\bapi\b|frontend|backend|react|json|वेब\s*डेवलप|web\s*dev)/i],
      [/(क्या|कैसे|मतलब|काम|अंतर|what|how|work|mean|explain|batao)/i],
    ],
    hi: 'वेबसाइट के दो हिस्से होते हैं: फ़्रंटएंड वह है जो आप स्क्रीन पर देखते और छूते हैं (जैसे बटन, डिज़ाइन, चैट — HTML, CSS, JavaScript या React से बनता है)। बैकएंड पर्दे के पीछे सर्वर पर चलता है जो पासवर्ड जाँचता है और डेटाबेस से जानकारी लाता है। दोनों के बीच बात कराने वाला पुल API कहलाता है, और डेटा अक्सर हल्के JSON प्रारूप में भेजा जाता है।',
    en: 'Web apps have two main parts: the Frontend is what you see and tap (built with HTML, CSS, JS/React), while the Backend runs on the server to verify logins and manage databases. An API acts as the messenger bridge between them, usually exchanging data in lightweight JSON format.',
  },
  {
    id: 'web_cookies_cache_seo_git',
    strongPhrases: [
      /(कुकीज़|कुकी|cookie|cookies|कैश\s*मेमोरी|browser\s*cache|\bcache\b|seo\b|एसईओ|साइटमैप|sitemap|github|गिटहब|\bgit\b|होस्टिंग|hosting|deployment)/i,
    ],
    hi: 'वेब की कुछ प्रमुख तकनीकें: कैश (Cache) बार-बार खुलने वाली फ़ाइलों को फ़ोन में रख लेता है ताकि वेबसाइट तुरंत खुले और डेटा बचे। कुकीज़ लॉगिन व भाषा जैसी पसंद याद रखती हैं। SEO (सर्च इंजन ऑप्टिमाइज़ेशन) और Sitemap गूगल को वेबसाइट सही ढंग से खोजने में मदद करते हैं। वहीं Git और GitHub कोड के बदलाव सहेजने और होस्टिंग वेबसाइट को 24 घंटे ऑनलाइन रखने का काम करते हैं।',
    en: 'Essential web concepts: Cache stores frequent files locally for instant loading; Cookies remember session/login preferences; SEO & Sitemaps help search engines index pages properly; Git/GitHub track code safely; and Web Hosting keeps websites live online 24/7.',
  },
  {
    id: 'web_2fa_privacy_vpn',
    strongPhrases: [
      /(2fa|two\s*factor|टू\s*फैक्टर|incognito|इन्कॉग्निटो|प्राइवेट\s*मोड|\bvpn\b|वीपीएन|डेटा\s*प्राइवेसी|data\s*privacy|वायरस|malware)/i,
    ],
    hi: 'ऑनलाइन सुरक्षा के लिए टू-फ़ैक्टर ऑथेंटिकेशन (2FA) बहुत ज़रूरी है—इसमें पासवर्ड के बाद भी एक ओटीपी या सुरक्षा कोड लगता है। इन्कॉग्निटो मोड आपके फ़ोन पर सर्च इतिहास सहेजने से रोकता है, लेकिन इंटरनेट प्रदाता से गतिविधि नहीं छिपाता। अनजान एपीके फ़ाइल या फर्जी लिंक कभी डाउनलोड न करें वरना फ़ोन में मालवेयर आ सकता है।',
    en: 'Two-Factor Authentication (2FA) protects accounts with a second verification step beyond your password. Incognito mode avoids saving local browser history on your device, and avoiding unknown APKs or suspicious links keeps your device free from malware.',
  },
  // ================= ALAG JANKARI: SPACE, WORLD ORGS, BANKING, EXAMS, WHY-HOW SCIENCE =================
  {
    id: 'world_space_blackhole_lightyear',
    strongPhrases: [
      /(ब्लैक\s*होल|black\s*hole|प्रकाश\s*वर्ष|light\s*year|गगनयान|gaganyaan|मंगलयान|mangalyaan|नासा|\bnasa\b|उपग्रह|satellite|आकाशगंगा|galaxy|मिल्की\s*वे)/i,
    ],
    hi: 'अंतरिक्ष विज्ञान रोचक तथ्यों से भरा है: प्रकाश एक साल में जितनी दूरी तय करता है उसे "प्रकाश वर्ष" (लगभग 9.46 ट्रिलियन किमी) कहते हैं। ब्लैक होल अंतरिक्ष का वह क्षेत्र है जहाँ गुरुत्वाकर्षण इतना प्रबल होता है कि प्रकाश भी बाहर नहीं निकल सकता। भारत का पहला सौर मिशन आदित्य-एल1, चंद्रयान-3 और मानव अंतरिक्ष मिशन गगनयान हैं। हमारी आकाशगंगा का नाम मंदाकिनी (Milky Way) है।',
    en: 'Space highlights: A Light Year (~9.46 trillion km) measures astronomical distance. A Black Hole has gravity so strong that even light cannot escape. India’s key space programs include Chandrayaan-3, Aditya-L1, Mangalyaan, and Gaganyaan, and our home galaxy is the Milky Way.',
  },
  {
    id: 'world_global_organizations',
    strongPhrases: [
      /(संयुक्त\s*राष्ट्र|united\s*nations|\bun\b|\bwho\b|विश्व\s*स्वास्थ्य|unesco|यूनिसेफ|unicef|\bg20\b|जी-?20|ब्रिक्स|brics|विश्व\s*बैंक|world\s*bank)/i,
    ],
    hi: 'प्रमुख अंतर्राष्ट्रीय संगठन: संयुक्त राष्ट्र (UN — स्थापना 24 अक्टूबर 1945, मुख्यालय न्यूयॉर्क) विश्व शांति के लिए कार्य करता है। WHO (विश्व स्वास्थ्य संगठन, जिनेवा) वैश्विक स्वास्थ्य सँभालता है। UNESCO (पेरिस) शिक्षा, विज्ञान और विश्व धरोहर का संरक्षण करता है। भारत G20 और BRICS दोनों प्रमुख वैश्विक समूहों का सक्रिय सदस्य है।',
    en: 'Key global organizations: The United Nations (founded 24 Oct 1945, HQ New York) promotes peace; WHO (Geneva) leads global health; UNESCO (Paris) protects education and heritage; and India plays a leading role in both G20 and BRICS.',
  },
  {
    id: 'world_banking_rbi_gst_sip',
    strongPhrases: [
      /(\brbi\b|रिज़र्व\s*बैंक|रिजर्व\s*बैंक|रेपो\s*रेट|repo\s*rate|\bgst\b|जीएसटी|\bgdp\b|जीडीपी|\bsip\b|म्यूचुअल\s*फंड|mutual\s*fund|\bemi\b|ईएमआई|चेक\s*बुक|नेफ्ट|neft|rtgs)/i,
    ],
    hi: 'बैंकिंग व अर्थव्यवस्था की सरल समझ: भारतीय रिज़र्व बैंक (RBI — भारत का केंद्रीय बैंक, मुंबई) नोट जारी करता है और रेपो रेट के ज़रिए ब्याज व महंगाई नियंत्रित करता है। GST (वस्तु एवं सेवा कर, लागू 1 जुलाई 2017) एकीकृत अप्रत्यक्ष कर है। देश में बने कुल वस्तुओं व सेवाओं का मूल्य GDP कहलाता है। नियमित छोटी बचत के लिए RD या अनुभवी सलाह के साथ SIP का उपयोग होता है।',
    en: 'Banking & Economy essentials: The Reserve Bank of India (RBI, Mumbai) is India’s central bank regulating currency and repo rates. GST (implemented 1 July 2017) unifies indirect taxes. GDP measures total national output of goods and services.',
  },
  {
    id: 'world_why_how_daily_science',
    strongPhrases: [
      /(आसमान\s*नीला|sky\s*blue|इंद्रधनुष|rainbow|बिजली\s*क्यों\s*चमकती|तारे\s*क्यों\s*टिमटिमाते|ग्रहण|eclipse|सूर्य\s*ग्रहण|चंद्र\s*ग्रहण|ऋतु\s*परिवर्तन|दिन\s*रात\s*क्यों|गुरुत्वाकर्षण|gravity)/i,
    ],
    hi: 'दैनिक विज्ञान के रोचक कारण: आकाश प्रकाश के प्रकीर्णन (Rayleigh Scattering — नीले रंग का अधिक बिखराव) के कारण नीला दिखता है। तारे वायुमंडलीय अपवर्तन से टिमटिमाते हैं। वर्षा के बाद सूर्य की किरणों के विक्षेपण से इंद्रधनुष बनता है। पृथ्वी के अपनी धुरी पर घूमने से दिन-रात और सूर्य के चारों ओर झुकी कक्षा में परिक्रमा से मौसम बदलते हैं। चंद्र ग्रहण में पृथ्वी, सूर्य व चंद्रमा के बीच आती है।',
    en: 'Everyday Science explained: The sky looks blue due to Rayleigh scattering of shorter blue light; stars twinkle from atmospheric refraction; rainbows form via light dispersion and refraction in raindrops; Earth’s rotation creates day & night while axial tilt during orbit creates seasons.',
  },
  {
    id: 'world_competitive_exams',
    strongPhrases: [
      /(\bupsc\b|\bbpsc\b|\bssc\b|\bneet\b|\bjee\b|\bnda\b|आईएएस|\bias\b|\bips\b|सरकारी\s*नौकरी|sarkari\s*naukri|बिहार\s*पुलिस|दरोगा|रेलवे\s*परीक्षा)/i,
    ],
    hi: 'प्रमुख प्रतियोगी परीक्षाएँ: कक्षा 12 विज्ञान के बाद इंजीनियरिंग के लिए JEE और चिकित्सा के लिए NEET होती है; सेना में अधिकारी बनने के लिए NDA परीक्षा है। स्नातक के बाद सिविल सेवा (IAS/IPS) के लिए UPSC, बिहार प्रशासनिक सेवा के लिए BPSC तथा केंद्रीय सेवाओं के लिए SSC CGL/CHSL आयोजित होती हैं। इन सबकी मज़बूत नींव कक्षा 6 से 12 की NCERT व बुनियादी समझ से ही बनती है!',
    en: 'Major Indian exams: After Class 12 Science, JEE opens engineering and NEET opens medical colleges, while NDA leads to Defence officer training. After graduation, UPSC (IAS/IPS), BPSC (Bihar Civil Services), and SSC recruit for civil & government services—and strong Class 6–12 basics build the foundation for all of them.',
  },
];

/**
 * Semantic concept & synonym matching across Web, Internet, Technology, Duniya-dari,
 * Financial/Cyber Literacy, and Expanded World Knowledge (100% pure-JS offline).
 */
export function matchWorldAndWebKnowledge(
  rawQuery: string,
  norm: string,
  lang: AssistantLang,
): string | null {
  const combined = `${rawQuery} ${norm}`;

  for (const topic of WORLD_AND_WEB_TOPICS) {
    if (topic.exclude && topic.exclude.test(combined)) {
      continue;
    }

    let matched = false;
    if (topic.strongPhrases) {
      for (const re of topic.strongPhrases) {
        if (re.test(combined)) {
          matched = true;
          break;
        }
      }
    }

    if (!matched && topic.conceptGroups && topic.conceptGroups.length > 0) {
      const allGroupsMatch = topic.conceptGroups.every((group) =>
        group.some((pattern) => pattern.test(combined)),
      );
      if (allGroupsMatch) {
        matched = true;
      }
    }

    if (matched) {
      return lang === 'en' ? topic.en : topic.hi;
    }
  }

  return null;
}

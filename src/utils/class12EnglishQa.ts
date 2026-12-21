import type { AssistantLang } from './assistantVoice';

export interface Class12QaEntry {
  id: string;
  chapterTitle: string;
  chapterNumber: number;
  kind: 'prose' | 'poetry';
  author: string;
  keywords: RegExp;
  qa: Array<{
    qMatch: RegExp;
    qHi: string;
    aHi: string;
    qEn: string;
    aEn: string;
  }>;
  overviewQaHi: string;
  overviewQaEn: string;
}

/**
 * Complete Bihar Board Class 12 English (Rainbow Part II) Question & Answer Bank:
 * Covers ALL 11 Prose Chapters + ALL 10 Poetry Chapters with key exam Q&A,
 * character sketches, themes, and objective facts, plus Class 6-11 Grammar Practice.
 */
const CLASS_12_CHAPTER_QA: Class12QaEntry[] = [
  // ==================== PROSE (11 CHAPTERS) ====================
  {
    id: 'qa_p1_indian_civ',
    chapterNumber: 1,
    kind: 'prose',
    chapterTitle: 'Indian Civilization and Culture',
    author: 'Mahatma Gandhi',
    keywords: /(indian\s+civilization|civilization\s+and\s+culture|prose\s*(?:ch(?:apter)?\s*)?1\b|bharatiya\s+sabhyata|भारतीय\s*सभ्यता)/i,
    qa: [
      {
        qMatch: /(mind.*restless|restless\s+bird|चंचल\s*पक्षी|मन)/i,
        qHi: 'गांधीजी ने मन को "restless bird" क्यों कहा है?',
        aHi: 'गांधीजी कहते हैं कि मन एक चंचल पक्षी (restless bird) है क्योंकि इसे जितना मिलता है, वह उतना ही और चाहता है, फिर भी कभी संतुष्ट नहीं होता। इसलिए सच्ची खुशी के लिए मन की इच्छाओं पर संयम रखना ज़रूरी है।',
        qEn: 'Why does Gandhi call the mind a "restless bird"?',
        aEn: 'Gandhi calls the mind a "restless bird" because the more it gets, the more it wants, and it still remains unsatisfied. Therefore, true happiness requires self-control and limiting our desires.',
      },
      {
        qMatch: /(true\s+civilization|definition|indian.*western|पश्चिमी|अंतर|compare)/i,
        qHi: 'भारतीय और पश्चिमी सभ्यता में क्या अंतर है?',
        aHi: 'भारतीय सभ्यता नैतिकता (morality), संयम, सादा जीवन और आत्म-संतोष पर आधारित है, जबकि पश्चिमी सभ्यता भौतिक सुखों, मशीनों और असीमित इच्छाओं को बढ़ावा देती है। गांधीजी के अनुसार सच्ची सभ्यता वही है जो इंसान को उसके कर्तव्य का मार्ग दिखाए।',
        qEn: 'What is the difference between Indian and Western civilization?',
        aEn: 'Indian civilization elevates morality, self-control, and simple living, whereas Western civilization prioritizes material comfort and endless desires. True civilization, Gandhi says, points out the path of duty.',
      },
      {
        qMatch: /(simple\s+living|high\s+thinking|glory|endure|बची\s*रही)/i,
        qHi: 'भारतीय सभ्यता की सबसे बड़ी महिमा (glory) क्या है?',
        aHi: 'रोम, यूनान और मिस्र की सभ्यताएँ समय के साथ समाप्त हो गईं, पर भारतीय सभ्यता आज भी अडिग (immovable) है क्योंकि इसने नैतिक मूल्यों और सादा जीवन-उच्च विचार को नहीं छोड़ा।',
        qEn: 'What is the glory of Indian civilization?',
        aEn: 'Unlike Rome, Greece, or Egypt, Indian civilization has remained steady and alive because it stayed loyal to moral values, self-discipline, and simple living.',
      },
      {
        qMatch: /(author|writer|born|autobiography|लेखक|जन्म|किताब|my\s+experiments)/i,
        qHi: 'इस पाठ के लेखक और उनकी आत्मकथा क्या है?',
        aHi: '"Indian Civilization and Culture" के लेखक **Mahatma Gandhi** (जन्म: 1869, निधन: 1948) हैं। उनकी प्रसिद्ध आत्मकथा का नाम **"My Experiments with Truth"** है।',
        qEn: 'Who is the author and what is his famous autobiography?',
        aEn: 'Mahatma Gandhi (1869–1948) wrote this essay. His famous autobiography is "My Experiments with Truth", and he wrote several articles in "Young India".',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 1: Indian Civilization and Culture — Mahatma Gandhi (Q&A)**\n1. **मन को restless bird क्यों कहा?** क्योंकि इसे जितना मिलता है, वह उतना ही और माँगता है और फिर भी असंतुष्ट रहता है।\n2. **भारतीय vs पश्चिमी सभ्यता:** भारतीय सभ्यता नैतिकता और संयम सिखाती है; पश्चिमी सभ्यता भौतिक सुखों को बढ़ावा देती है।\n3. **सच्ची सभ्यता क्या है?** जो मनुष्य को कर्तव्य (duty) और नैतिकता का मार्ग दिखाए।\n4. **Objective:** Gandhi का जन्म 1869, मृत्यु 1948; आत्मकथा: *My Experiments with Truth*; पत्रिका: *Young India*।',
    overviewQaEn:
      '📘 **Prose Ch 1: Indian Civilization and Culture — Mahatma Gandhi (Key Q&A)**\n1. **Why is the mind a restless bird?** Because the more it gets, the more it wants, yet remains unsatisfied.\n2. **Indian vs Western civilization:** Indian civilization elevates morality and self-control; Western focuses on material pursuits.\n3. **What is civilization?** That mode of conduct which points out to man the path of duty.\n4. **Key facts:** Born 1869, died 1948; autobiography: *My Experiments with Truth*; journal: *Young India*.',
  },
  {
    id: 'qa_p2_bharat_home',
    chapterNumber: 2,
    kind: 'prose',
    chapterTitle: 'Bharat Is My Home',
    author: 'Dr. Zakir Husain',
    keywords: /(bharat\s+is\s+my\s+home|zakir\s+husain|prose\s*(?:ch(?:apter)?\s*)?2\b|भारत\s*मेरा\s*घर|जाकिर\s*हुसैन)/i,
    qa: [
      {
        qMatch: /(education|prime\s+instrument|शिक्षा)/i,
        qHi: 'डॉ. ज़ाकिर हुसैन ने शिक्षा को क्या कहा है?',
        aHi: 'उन्होंने शिक्षा को राष्ट्रीय विकास का सबसे प्रमुख साधन (**prime instrument of national purpose**) कहा है, क्योंकि शिक्षा से ही नागरिक ईमानदार और योग्य बनते हैं।',
        qEn: 'What does Dr. Zakir Husain say about education?',
        aEn: 'He calls education the "prime instrument of national purpose" because the quality of a nation depends on the quality of its educated citizens.',
      },
      {
        qMatch: /(two\s+aspects|work|दो\s*पहलू|कार्य)/i,
        qHi: 'वे कार्य (work) के किन दो पहलुओं की बात करते हैं?',
        aHi: '1. **Work for oneself (व्यक्तिगत कार्य):** नैतिक व आत्मिक विकास के लिए ईमानदारी से काम करना।\n2. **Work for society (सामाजिक कार्य):** देश और समाज को बेहतर व समृद्ध बनाने के लिए काम करना।',
        qEn: 'What are the two aspects of work mentioned by Dr. Zakir Husain?',
        aEn: '1. Work for oneself (individual moral development).\n2. Work for society around us (contributing to national strength and harmony).',
      },
      {
        qMatch: /(oath|1967|president|radhakrishnan|शपथ|राष्ट्रपति)/i,
        qHi: 'यह भाषण कब और किस अवसर पर दिया गया?',
        aHi: 'यह भाषण Dr. Zakir Husain ने **1967** में भारत के **तीसरे राष्ट्रपति** के रूप में शपथ लेते समय दिया था। उन्होंने Dr. S. Radhakrishnan के प्रति विशेष आभार व्यक्त किया।',
        qEn: 'When was this speech delivered?',
        aEn: 'Dr. Zakir Husain delivered this speech in 1967 upon taking oath as the 3rd President of India, paying tribute to Dr. S. Radhakrishnan.',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 2: Bharat Is My Home — Dr. Zakir Husain (Q&A)**\n1. **यह कब का भाषण है?** 1967 में राष्ट्रपति पद की शपथ लेते समय का भाषण।\n2. **"The whole of Bharat is my home":** क्योंकि सभी भारतवासी उनके परिवार के समान हैं।\n3. **शिक्षा का महत्व:** शिक्षा राष्ट्रीय विकास का सबसे बड़ा साधन (prime instrument) है।\n4. **कार्य के 2 पहलू:** स्वयं के लिए कार्य (individual) और समाज के लिए कार्य (social)।\n5. **Objective:** पहले Bihar के राज्यपाल (Governor) भी रहे; जन्म 1897, मृत्यु 1969।',
    overviewQaEn:
      '📘 **Prose Ch 2: Bharat Is My Home — Dr. Zakir Husain (Key Q&A)**\n1. **Occasion:** 1967 Presidential oath speech (3rd President of India).\n2. **Family metaphor:** "The whole of Bharat is my home and its people are my family."\n3. **Role of education:** Prime instrument of national purpose.\n4. **Two aspects of work:** Work for oneself and work for society.\n5. **Objective:** Born 1897, died 1969; earlier served as Governor of Bihar.',
  },
  {
    id: 'qa_p3_pinch_snuff',
    chapterNumber: 3,
    kind: 'prose',
    chapterTitle: 'A Pinch of Snuff',
    author: 'Manohar Malgonkar',
    keywords: /(pinch\s+of\s+snuff|nanukaka|manohar\s+malgonkar|prose\s*(?:ch(?:apter)?\s*)?3\b|नानूकाका|पिंच\s*ऑफ\s*स्नफ)/i,
    qa: [
      {
        qMatch: /(character|sketch|who\s+was\s+nanukaka|नानूकाका\s*कौन|चरित्र)/i,
        qHi: 'Nanukaka कौन थे और उनका चरित्र कैसा था?',
        aHi: 'Nanukaka लेखक के मामा थे। वे अत्यंत चतुर, आत्मविश्वासी, वाक्पटु और हाज़िरजवाब व्यक्ति थे। वे बार-बार चुटकी भर नसवार (snuff) लेते थे और बड़ी से बड़ी समस्या को अपनी सूझबूझ से तुरंत हल कर लेते थे।',
        qEn: 'Who was Nanukaka and describe his character.',
        aEn: 'Nanukaka was the narrator’s maternal uncle. He was witty, clever, confident, resourceful, and fond of taking a pinch of snuff. He used smart strategy to meet important ministers quickly.',
      },
      {
        qMatch: /(sohanlal|ratiram|welfare\s+minister|मंत्री|कार|car)/i,
        qHi: 'Nanukaka ने Welfare Minister से कैसे मुलाकात की?',
        aHi: 'उन्होंने शानदार कार किराये पर ली, खुद को एक अमीर ज़मींदार के पुरोहित/ज्योतिषी के रूप में दिखाया और प्रभावशाली विज़िटर बुक में हस्ताक्षर किए। इससे प्रभावित होकर मंत्री खुद उनसे मिलने दौड़े चले आए।',
        qEn: 'How did Nanukaka manage to meet the Welfare Minister?',
        aEn: 'He hired a grand car, pretended to be the hereditary astrologer of a wealthy Maharaja, and signed the visitors’ book impressively—so the Welfare Minister eagerly came to see him.',
      },
      {
        qMatch: /(narrator|under[\s-]*secretary|लेखक\s*का\s*पद|kitten|बिल्ली)/i,
        qHi: 'लेखक (narrator) का पद क्या था और टोकरी में क्या था?',
        aHi: 'लेखक एक **Under-Secretary (on probation)** थे। Nanukaka की टोकरी में एक छोटा **बिल्ली का बच्चा (kitten)** था, जो यात्रा में म्याऊँ-म्याऊँ करता रहा।',
        qEn: 'What was the narrator’s job and what was inside the basket?',
        aEn: 'The narrator was an Under-Secretary on probation. Nanukaka carried a kitten inside his basket.',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 3: A Pinch of Snuff — Manohar Malgonkar (Q&A)**\n1. **Nanukaka कौन थे?** लेखक के चतुर और आत्मविश्वासी मामा (maternal uncle)।\n2. **क्यों आए थे दिल्ली?** एक मंत्री (Minister) से मिलने के लिए।\n3. **लेखक का पद:** Under-Secretary on probation।\n4. **टोकरी में क्या था?** एक बिल्ली का बच्चा (kitten)।\n5. **Character trait:** वे बड़ी चतुराई और "pinch of snuff" की शैली से प्रभावशाली लोगों से काम निकलवा लेते थे।',
    overviewQaEn:
      '📘 **Prose Ch 3: A Pinch of Snuff — Manohar Malgonkar (Key Q&A)**\n1. **Who is Nanukaka?** The narrator’s clever, witty maternal uncle.\n2. **Purpose of visit:** To meet a Minister in Delhi.\n3. **Narrator’s post:** Under-Secretary on probation.\n4. **Inside the basket:** A kitten.\n5. **Key theme:** Wit, confidence, and gentle satire on bureaucratic hierarchy.',
  },
  {
    id: 'qa_p4_i_have_dream',
    chapterNumber: 4,
    kind: 'prose',
    chapterTitle: 'I Have a Dream',
    author: 'Martin Luther King, Jr.',
    keywords: /(i\s+have\s+a\s+dream|martin\s+luther\s+king|prose\s*(?:ch(?:apter)?\s*)?4\b|मार्टिन\s*लूथर\s*किंग)/i,
    qa: [
      {
        qMatch: /(dream|what\s+is\s+the\s+dream|सपना\s*क्या)/i,
        qHi: 'Martin Luther King, Jr. का मुख्य सपना क्या था?',
        aHi: 'उनका सपना था कि एक दिन अमेरिका में सभी लोगों को बराबर अधिकार मिलें और उनके बच्चों को उनकी **त्वचा के रंग (skin colour)** से नहीं, बल्कि उनके **चरित्र (content of character)** से पहचाना जाए।',
        qEn: 'What was Martin Luther King, Jr.’s main dream?',
        aEn: 'He dreamed that his children would one day live in a nation where they are judged not by the color of their skin, but by the content of their character.',
      },
      {
        qMatch: /(1963|nobel|lincoln|date|कब|पुरस्कार)/i,
        qHi: 'यह भाषण कब दिया गया और उन्हें कौन-सा पुरस्कार मिला?',
        aHi: 'उन्होंने **28 अगस्त 1963** को Washington D.C. में Lincoln Memorial से यह ऐतिहासिक भाषण दिया। उन्हें **1964** में सबसे कम उम्र में **Nobel Peace Prize** मिला।',
        qEn: 'When was the speech delivered and which prize did he win?',
        aEn: 'He delivered it on 28 August 1963 at the Lincoln Memorial in Washington, D.C. In 1964, he won the Nobel Peace Prize.',
      },
      {
        qMatch: /(negro|check|bank\s+of\s+justice|अन्याय)/i,
        qHi: 'लेखक ने "bad check" की तुलना किससे की है?',
        aHi: 'वे कहते हैं कि अमेरिका ने अश्वेत (Negro) नागरिकों को आज़ादी और समानता का वादा किया था, पर वह वादा अभी तक पूरा नहीं हुआ—मानो न्याय के बैंक ने "insufficient funds" वाला चेक लौटा दिया हो।',
        qEn: 'What does King mean by the "bad check"?',
        aEn: 'He compares America’s unfulfilled promise of equality and freedom for African Americans to a promissory note returned marked "insufficient funds".',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 4: I Have a Dream — Martin Luther King, Jr. (Q&A)**\n1. **तारीख व स्थान:** 28 August 1963, Lincoln Memorial (Washington D.C.)।\n2. **मुख्य सपना:** रंगभेद समाप्त हो और इंसान की पहचान उसके चरित्र से हो।\n3. **रास्ता:** हिंसा नहीं, बल्कि शांतिपूर्ण और अहिंसक संघर्ष।\n4. **Objective:** Nobel Peace Prize (1964); गांधीजी के अहिंसा सिद्धांत से प्रभावित।',
    overviewQaEn:
      '📘 **Prose Ch 4: I Have a Dream — Martin Luther King, Jr. (Key Q&A)**\n1. **Date & venue:** 28 August 1963, Lincoln Memorial, Washington, D.C.\n2. **Core dream:** Equality and judgment by character, not skin color.\n3. **Method:** Peaceful, non-violent civil rights struggle.\n4. **Objective:** Won the Nobel Peace Prize in 1964; inspired by Mahatma Gandhi.',
  },
  {
    id: 'qa_p5_ideas_helped',
    chapterNumber: 5,
    kind: 'prose',
    chapterTitle: 'Ideas That Have Helped Mankind',
    author: 'Bertrand Russell',
    keywords: /(ideas\s+that\s+have\s+helped|bertrand\s+russell|prose\s*(?:ch(?:apter)?\s*)?5\b|बर्ट्रेंड\s*रसेल)/i,
    qa: [
      {
        qMatch: /(which\s+ideas|list|कौन\s*से\s*विचार|विचारों)/i,
        qHi: 'किन प्रमुख विचारों ने मनुष्य जाति की सबसे अधिक सहायता की?',
        aHi: 'दो प्रकार के विचारों ने मदद की:\n1. **ज्ञान व तकनीक:** भाषा, आग (fire), पशुपालन, खेती और लिखने की कला (writing)।\n2. **नैतिकता व राजनीति:** प्रेम, सहानुभूति, कानून और आपसी सहयोग।',
        qEn: 'Which main ideas helped mankind progress?',
        aEn: 'Two kinds of ideas helped mankind:\n1. Knowledge & technique: language, fire, taming animals, agriculture, and the art of writing.\n2. Moral & political ideas: cooperation, kindness, and wisdom.',
      },
      {
        qMatch: /(fire|agriculture|writing|आग|खेती|लिखन)/i,
        qHi: 'आग और लिखने की कला से क्या बदलाव आया?',
        aHi: 'आग से मनुष्य ने ठंड से सुरक्षा, भोजन पकाना और जंगली जानवरों से बचाव सीखा। लिखने की कला से ज्ञान पीढ़ी-दर-पीढ़ी सुरक्षित रहने लगा।',
        qEn: 'How did fire and writing help humanity?',
        aEn: 'Fire gave warmth, cooked food, and kept wild beasts away. Writing preserved knowledge across generations so civilization could grow steadily.',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 5: Ideas That Have Helped Mankind — Bertrand Russell (Q&A)**\n1. **दो प्रकार के विचार:** (a) ज्ञान/तकनीक (b) नैतिकता/राजनीति।\n2. **महत्वपूर्ण आविष्कार:** भाषा, आग का उपयोग, पशुपालन, खेती, लिखने की कला।\n3. **संदेश:** केवल ज्ञान काफी नहीं, विवेक (wisdom) और प्रेम भी ज़रूरी है।\n4. **Objective:** Bertrand Russell ब्रिटिश दार्शनिक/गणितज्ञ थे; उन्हें **1950** में **Nobel Prize in Literature** मिला।',
    overviewQaEn:
      '📘 **Prose Ch 5: Ideas That Have Helped Mankind — Bertrand Russell (Key Q&A)**\n1. **Two types of ideas:** Technical/knowledge ideas and moral/political ideas.\n2. **Key milestones:** Language, fire, agriculture, domestication of animals, and writing.\n3. **Message:** Knowledge without wisdom and sympathy can harm humanity.\n4. **Objective:** British philosopher; won the Nobel Prize in Literature in 1950.',
  },
  {
    id: 'qa_p6_the_artist',
    chapterNumber: 6,
    kind: 'prose',
    chapterTitle: 'The Artist',
    author: 'Shiga Naoya',
    keywords: /(the\s+artist|seibei|shiga\s+naoya|prose\s*(?:ch(?:apter)?\s*)?6\b|सिबेई|द\s*आर्टिस्ट)/i,
    qa: [
      {
        qMatch: /(who\s+was\s+seibei|hobby|gourds|सिबेई\s*कौन|लौकी|शौक)/i,
        qHi: 'Seibei कौन था और उसका शौक क्या था?',
        aHi: 'Seibei जापान का **12 वर्षीय** छात्र था, जिसे तरह-तरह की **लौकी (gourds)** इकट्ठा करने, उन्हें साफ़ करने और पॉलिश करने का गहरा शौक था।',
        qEn: 'Who was Seibei and what was his hobby?',
        aEn: 'Seibei was a 12-year-old Japanese schoolboy passionately interested in collecting, carving, and polishing gourds.',
      },
      {
        qMatch: /(teacher|father|punish|smash|तोड़|शिक्षक|पिता|600|10\s*sen)/i,
        qHi: 'शिक्षक ने Seibei की लौकी का क्या किया और वह कितने में बिकी?',
        aHi: 'जब Seibei क्लास में लौकी पॉलिश करते पकड़ा गया, तो गुस्से में शिक्षक ने उसे जब्त कर चपरासी (porter) को दे दिया। बाद में वही लौकी एक कला-संग्राहक (collector) ने अंततः **600 yen** में खरीदी (जबकि Seibei ने उसे सिर्फ **10 sen** में खरीदा था!)।',
        qEn: 'What happened to Seibei’s gourd?',
        aEn: 'His ethics teacher confiscated it and gave it to the porter. The porter sold it to a curio dealer for 50 yen, who eventually sold it to a wealthy collector for 600 yen (Seibei had bought it for just 10 sen!).',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 6: The Artist — Shiga Naoya (Q&A)**\n1. **Seibei कौन था?** 12 साल का जापानी लड़का जिसका शौक लौकी (gourds) तराशना था।\n2. **लौकी की कीमत:** Seibei ने 10 sen में खरीदी → dealer को 50 yen → collector ने **600 yen** में खरीदी।\n3. **संदेश:** माता-पिता और शिक्षकों को बच्चों की छिपी कला/प्रतिभा को दबाने के बजाय प्रोत्साहित करना चाहिए।',
    overviewQaEn:
      '📘 **Prose Ch 6: The Artist — Shiga Naoya (Key Q&A)**\n1. **Protagonist:** Seibei, a 12-year-old Japanese boy passionate about gourds.\n2. **Value irony:** Bought for 10 sen → porter sold for 50 yen → wealthy collector bought for 600 yen.\n3. **Theme:** Adults should recognize and nurture young talent rather than crush it.',
  },
  {
    id: 'qa_p7_child_is_born',
    chapterNumber: 7,
    kind: 'prose',
    chapterTitle: 'A Child Is Born',
    author: 'Germaine Greer',
    keywords: /(a\s+child\s+is\s+born|germaine\s+greer|prose\s*(?:ch(?:apter)?\s*)?7\b|जर्मेन\s*ग्रीयर)/i,
    qa: [
      {
        qMatch: /(traditional|western|bangladesh|india|पारंपरिक|पश्चिमी|बांग्लादेश)/i,
        qHi: 'पारंपरिक और पश्चिमी समाजों में बच्चे के जन्म में क्या अंतर है?',
        aHi: 'पारंपरिक समाजों (जैसे भारत और बांग्लादेश) में गर्भवती स्त्री को पूरे परिवार और समुदाय का प्यार, सहारा और उत्सव जैसा माहौल मिलता है; जबकि आधुनिक पश्चिमी समाजों में कई बार वह अकेली महसूस करती है और सारा ध्यान केवल डॉक्टर/अस्पताल पर होता है।',
        qEn: 'How does childbirth differ in traditional vs Western societies?',
        aEn: 'In traditional societies like India and Bangladesh, childbirth is a joyful family event where mothers receive strong emotional support. In modern Western societies, mothers often feel isolated in clinical settings.',
      },
      {
        qMatch: /(rupthoka|sylheti|mother|नामकरण|बच्चा)/i,
        qHi: 'Sylheti महिला और Rupthoka का क्या महत्व है?',
        aHi: 'लेखिका बताती हैं कि बांग्लादेश में बच्चे के जन्म पर औरतें **Rupthoka** (लोककथाएँ) सुनाती हैं और **7 दिनों** बाद नामकरण संस्कार का जश्न मनाया जाता है।',
        qEn: 'What is Rupthoka in the chapter?',
        aEn: 'Rupthoka refers to fairy tales narrated by older women to children in Bangladesh (Sylheti households).',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 7: A Child Is Born — Germaine Greer (Q&A)**\n1. **मुख्य तुलना:** पारंपरिक समाज (परिवार का सहारा व सामूहिक खुशी) बनाम पश्चिमी समाज (अकेलापन व केवल चिकित्सा प्रणाली)।\n2. **Objective:** लेखिका **Australian** नारीवादी (feminist) हैं; यह अध्याय उनकी पुस्तक *Sex and Destiny* से लिया गया है।\n3. **खास शब्द:** *Rupthoka* = बांग्लादेश में बच्चों को सुनाई जाने वाली लोककथाएँ।',
    overviewQaEn:
      '📘 **Prose Ch 7: A Child Is Born — Germaine Greer (Key Q&A)**\n1. **Main contrast:** Traditional family/community support vs isolated Western clinical childbirth.\n2. **Objective:** Germaine Greer is an Australian writer; excerpted from *Sex and Destiny*.\n3. **Key term:** *Rupthoka* = folk/fairy tales told in Bangladesh.',
  },
  {
    id: 'qa_p8_free_press',
    chapterNumber: 8,
    kind: 'prose',
    chapterTitle: 'How Free Is the Press',
    author: 'Dorothy L. Sayers',
    keywords: /(how\s+free\s+is\s+the\s+press|dorothy\s+l?\s*sayers|prose\s*(?:ch(?:apter)?\s*)?8\b|डोरोथी)/i,
    qa: [
      {
        qMatch: /(who\s+controls|factors|advertiser|proprietor|मालिक|विज्ञापन|नियंत्रण)/i,
        qHi: 'अखबार और प्रेस की आज़ादी किन दो मुख्य बातों से प्रभावित होती है?',
        aHi: '1. **Advertisers (विज्ञापनदाता):** अखबार विज्ञापन की आय पर निर्भर होते हैं, इसलिए विज्ञापन देने वालों के विरुद्ध नहीं लिखते।\n2. **Proprietor (मालिक):** अखबार के मालिक की अपनी नीति और निजी हित छपने वाली खबरों को नियंत्रित करते हैं।',
        qEn: 'Which two main factors restrict the freedom of the press?',
        aEn: '1. Advertisers (financial dependence on ad revenue).\n2. Proprietors (personal bias and political/business interests of wealthy owners).',
      },
      {
        qMatch: /(war|censorship|democracy|लोकतंत्र|युद्ध)/i,
        qHi: 'लोकतंत्र में प्रेस की आज़ादी क्यों ज़रूरी है?',
        aHi: 'स्वतंत्र प्रेस जनता को सही जानकारी देती है और सरकार को जवाबदेह बनाती है। केवल युद्ध (war) के समय राष्ट्रीय सुरक्षा हेतु सीमित नियंत्रण उचित माना जाता है।',
        qEn: 'Why is a free press essential in democracy?',
        aEn: 'A free press keeps citizens informed and holds governments accountable; censorship is typically justified only during wartime.',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 8: How Free Is the Press — Dorothy L. Sayers (Q&A)**\n1. **प्रेस पर दो बड़े नियंत्रण:** विज्ञापनदाताओं का पैसा (advertisers) और अखबार मालिक के निजी हित (proprietors)।\n2. **Editorial policy:** अक्सर मालिक की सोच से तय होती है।\n3. **निष्कर्ष:** पाठकों को हर खबर को आँख मूँदकर नहीं, बल्कि विवेक से परखना चाहिए।',
    overviewQaEn:
      '📘 **Prose Ch 8: How Free Is the Press — Dorothy L. Sayers (Key Q&A)**\n1. **Two chief curbs:** Revenue dependence on advertisers and the interests of newspaper proprietors.\n2. **Democracy note:** Without a free press, people cannot truly be free.\n3. **Takeaway:** Readers must read news critically instead of blindly trusting every headline.',
  },
  {
    id: 'qa_p9_the_earth',
    chapterNumber: 9,
    kind: 'prose',
    chapterTitle: 'The Earth',
    author: 'H. E. Bates',
    keywords: /(the\s+earth|benjy|h\.?\s*e\.?\s*bates|prose\s*(?:ch(?:apter)?\s*)?9\b|बेंजी|द\s*अर्थ)/i,
    qa: [
      {
        qMatch: /(who\s+was\s+benjy|doctor|hens|मुर्गी|सलाह|डॉक्टर)/i,
        qHi: 'डॉक्टर ने Benjy के माता-पिता को क्या सलाह दी थी?',
        aHi: 'डॉक्टर ने सलाह दी कि Benjy को खाली न बैठाया जाए बल्कि कुछ **मुर्गियाँ (hens)** दी जाएँ ताकि उसका मन लगे और वह ज़िम्मेदारी सीख सके।',
        qEn: 'What did the doctor advise Benjy’s parents?',
        aEn: 'The doctor advised them to give Benjy a few hens to keep him busy, active, and responsible.',
      },
      {
        qMatch: /(florence|wife|parents|throw\s+out|घर\s*से\s*निकाल|शादी|पत्नी)/i,
        qHi: 'कहानी के अंत में Benjy ने अपने माता-पिता के साथ क्या किया?',
        aHi: 'Benjy ने **Florence** नाम की लड़की से शादी की और धीरे-धीरे अपनी ही कमाई व घर पर अधिकार कर लिया। अंत में उसने अपने बूढ़े माता-पिता को ही घर से बाहर निकालकर शहर में छोड़ दिया।',
        qEn: 'What did Benjy do to his parents at the end of the story?',
        aEn: 'After marrying Florence and becoming wealthy from his poultry business, Benjy grew cold and selfish—buying his parents’ mortgaged land and finally driving them out of their own home.',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 9: The Earth — H. E. Bates (Q&A)**\n1. **मुख्य पात्र:** Johnson, उनकी पत्नी, बेटा **Benjy**, और Benjy की पत्नी **Florence**।\n2. **व्यवसाय:** डॉक्टर की सलाह पर Benjy ने मुर्गी पालन (poultry) शुरू किया और बहुत अमीर बना।\n3. **दुःखद अंत:** पैसे के लोभ में Benjy ने अपने बूढ़े माता-पिता को घर से निकाल दिया।\n4. **सीख:** माता-पिता पर भरोसा और उनके प्रति कृतज्ञता जीवन का सबसे बड़ा धर्म है।',
    overviewQaEn:
      '📘 **Prose Ch 9: The Earth — H. E. Bates (Key Q&A)**\n1. **Main characters:** Johnson, his wife, their son Benjy, and Benjy’s wife Florence.\n2. **Turning point:** Keeping hens made Benjy wealthy, yet also greedy and selfish.\n3. **Ending:** Benjy drives his own parents out of their home.\n4. **Moral:** Blind indulgence and ingratitude can destroy family bonds.',
  },
  {
    id: 'qa_p10_india_traveller',
    chapterNumber: 10,
    kind: 'prose',
    chapterTitle: "India Through a Traveller's Eyes",
    author: 'Pearl S. Buck',
    keywords: /(india\s+through\s+a\s+traveller|pearl\s+s\.?\s*buck|prose\s*(?:ch(?:apter)?\s*)?10\b|पर्ल\s*एस\s*बक)/i,
    qa: [
      {
        qMatch: /(admire|impressed|real\s+india|गाँव|प्रशंसा|आकर्षित)/i,
        qHi: 'Pearl S. Buck को भारत की कौन-सी बातें सबसे ज़्यादा पसंद आईं?',
        aHi: 'वे भारत के गाँवों की सादगी, लोगों की विनम्रता, आतिथ्य-सत्कार, पारिवारिक एकता और **युवा बुद्धिजीवियों (young intellectuals)** की आज़ादी की भावना से बेहद प्रभावित हुईं।',
        qEn: 'What impressed Pearl S. Buck most about India?',
        aEn: 'She was deeply moved by the warmth of Indian villagers, strong family ties, hospitality, spiritual values, and the passion of young intellectuals for freedom.',
      },
      {
        qMatch: /(poverty|british|garibi|गरीबी|अंग्रेज)/i,
        qHi: 'लेखिका ने भारत की गरीबी का मुख्य कारण किसे बताया?',
        aHi: 'उन्होंने बताया कि **British शासन** के शोषण के कारण ही भारत जैसे समृद्ध इतिहास वाले देश में गरीबी बढ़ी।',
        qEn: 'Whom did the author blame for India’s poverty?',
        aEn: 'She blamed centuries of British colonial rule and exploitation for India’s widespread poverty.',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 10: India Through a Traveller’s Eyes — Pearl S. Buck (Q&A)**\n1. **लेखिका की पहचान:** American लेखिका; **1938** में Nobel Prize in Literature मिला।\n2. **भारत का असली रूप:** गाँवों, किसानों और युवा बुद्धिजीवियों में बसता है।\n3. **गरीबी का कारण:** British शासन का शोषण।\n4. **खास बात:** उन्होंने *Come, My Beloved* पुस्तक में भारतीय पृष्ठभूमि को दर्शाया।',
    overviewQaEn:
      '📘 **Prose Ch 10: India Through a Traveller’s Eyes — Pearl S. Buck (Key Q&A)**\n1. **Author fact:** American writer; won the Nobel Prize in Literature in 1938.\n2. **Real India:** Found in its villages, hospitality, family values, and young intellectuals.\n3. **Cause of poverty:** British colonial exploitation.',
  },
  {
    id: 'qa_p11_marriage_proposal',
    chapterNumber: 11,
    kind: 'prose',
    chapterTitle: 'A Marriage Proposal',
    author: 'Anton Chekhov',
    keywords: /(marriage\s+proposal|anton\s+chekhov|lomov|natalia|chubukov|prose\s*(?:ch(?:apter)?\s*)?11\b|लोमोव|नतालिया|मैरिज\s*प्रपोजल)/i,
    qa: [
      {
        qMatch: /(oxen\s+meadows|quarrel|argue|fight|बहस|झगड़ा|जमीन)/i,
        qHi: 'Lomov और Natalia किन दो बातों पर झगड़ते हैं?',
        aHi: 'वे दो तुच्छ बातों पर बहस करने लगते हैं:\n1. **Oxen Meadows** की ज़मीन का मालिक कौन है?\n2. किसका शिकारी कुत्ता बेहतर है — Lomov का **Guess** या Natalia का **Squeezer**!',
        qEn: 'On which two petty topics do Lomov and Natalia argue?',
        aEn: '1. Who owns **Oxen Meadows**.\n2. Whose hunting dog is better — Lomov’s **Guess** or Natalia’s **Squeezer**.',
      },
      {
        qMatch: /(characters|age|how\s+old|उम्र|पात्र|कौन\s*हैं)/i,
        qHi: 'नाटक के मुख्य पात्र कौन हैं?',
        aHi: 'तीन मुख्य पात्र हैं:\n1. **Lomov:** 35 वर्ष का एक स्वस्थ लेकिन घबराने वाला ज़मींदार।\n2. **Natalia:** Chubukov की 25 वर्षीय बेटी।\n3. **Chubukov:** Natalia के पिता और पड़ोसी ज़मींदार।',
        qEn: 'Who are the main characters of the play?',
        aEn: '1. **Lomov** — a 35-year-old nervous landowner.\n2. **Natalia** — Chubukov’s 25-year-old daughter.\n3. **Chubukov** — Natalia’s father.',
      },
    ],
    overviewQaHi:
      '📘 **Prose Ch 11: A Marriage Proposal — Anton Chekhov (Q&A)**\n1. **विधा:** एक हास्य एकांकी नाटक (One-act comic play)।\n2. **मुख्य पात्र:** Lomov (35), Natalia (25), और पिता Chubukov।\n3. **दो झगड़े:** Oxen Meadows की ज़मीन और कुत्ते (**Guess** vs **Squeezer**)।\n4. **अंत:** बहस के बीच ही Chubukov दोनों का रिश्ता पक्का कर देते हैं।',
    overviewQaEn:
      '📘 **Prose Ch 11: A Marriage Proposal — Anton Chekhov (Key Q&A)**\n1. **Genre:** One-act comic play by Russian dramatist Anton Chekhov.\n2. **Characters:** Lomov (35), Natalia (25), Chubukov (father).\n3. **Two quarrels:** Oxen Meadows land and their dogs (Guess vs Squeezer).\n4. **Ending:** Chubukov quickly blesses their engagement despite their arguing.',
  },

  // ==================== POETRY (10 CHAPTERS) ====================
  {
    id: 'qa_po1_sweetest_love',
    chapterNumber: 1,
    kind: 'poetry',
    chapterTitle: 'Sweetest Love, I Do Not Goe',
    author: 'John Donne',
    keywords: /(sweetest\s+love|john\s+donne|poem\s*1\b|poetry\s*(?:ch(?:apter)?\s*)?1\b|स्वीटेस्ट\s*लव|जॉन\s*डन)/i,
    qa: [
      {
        qMatch: /(sun|compare|सूर्य|सूरज|तुलना)/i,
        qHi: 'कवि ने अपनी तुलना सूर्य (sun) से क्यों की है?',
        aHi: 'कवि कहते हैं कि जैसे सूर्य शाम को डूबने के बाद सुबह फिर लौट आता है, जबकि उसके पास न इच्छा है और न प्रेम — वैसे ही कवि के पास तो प्रेम और वापसी की पक्की वजह है, इसलिए वे सूर्य से भी तेज़ लौट आएँगे!',
        qEn: 'Why does the poet compare himself to the sun?',
        aEn: 'The sun sets and faithfully returns each morning even without desire or sense. The poet, driven by deep love for his wife, promises he will return even faster than the sun.',
      },
      {
        qMatch: /(why.*go|weary|ऊब|क्यों\s*जा)/i,
        qHi: 'कवि अपनी पत्नी को छोड़कर यात्रा पर क्यों जा रहे हैं?',
        aHi: 'वे उससे ऊबकर या किसी बेहतर प्रेम की तलाश में नहीं जा रहे, बल्कि इसलिए ताकि अस्थायी दूरी (separation) को हँसकर सहने का अभ्यास कर सकें, क्योंकि एक दिन मृत्यु तो दोनों को अलग करेगी ही।',
        qEn: 'Why is the poet leaving his beloved?',
        aEn: 'Not out of weariness or to find a fairer love, but simply to practice temporary separation before death inevitably separates them.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 1: Sweetest Love, I Do Not Goe — John Donne (Q&A)**\n1. **कवि का परिचय:** John Donne (1572–1631), **Metaphysical Poet**।\n2. **संदेश:** सच्चा प्रेम वियोग से कमजोर नहीं होता; जो एक-दूसरे के मन में बसते हैं वे कभी अलग नहीं होते।\n3. **सूर्य की तुलना:** कवि कहते हैं कि वे सूर्य से भी तेज़ लौटकर आएँगे।',
    overviewQaEn:
      '🎵 **Poetry Ch 1: Sweetest Love, I Do Not Goe — John Donne (Key Q&A)**\n1. **Poet:** John Donne (1572–1631), pioneer of Metaphysical poetry.\n2. **Promise:** He will return faster than the sun.\n3. **Message:** True lovers remain united in spirit despite physical distance.',
  },
  {
    id: 'qa_po2_song_myself',
    chapterNumber: 2,
    kind: 'poetry',
    chapterTitle: 'Song of Myself',
    author: 'Walt Whitman',
    keywords: /(song\s+of\s+myself|walt\s+whitman|poem\s*2\b|poetry\s*(?:ch(?:apter)?\s*)?2\b|वॉल्ट\s*व्हिटमैन)/i,
    qa: [
      {
        qMatch: /(atom|blood|37|समान|एकता)/i,
        qHi: 'कवि "Every atom belonging to me as good belongs to you" से क्या कहना चाहते हैं?',
        aHi: 'इसका अर्थ है कि सभी इंसान एक ही मिट्टी, हवा और जीवन-तत्वों (atoms) से बने हैं — इसलिए सब बराबर हैं और किसी में भेदभाव नहीं होना चाहिए।',
        qEn: 'What does "Every atom belonging to me as good belongs to you" mean?',
        aEn: 'It celebrates human equality and brotherhood: all people share the same blood, air, and atoms of life.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 2: Song of Myself — Walt Whitman (Q&A)**\n1. **कवि:** Walt Whitman ("People’s Poet" of America); प्रसिद्ध पुस्तक: *Leaves of Grass*।\n2. **उम्र का उल्लेख:** कवि स्वयं को **37 वर्ष** का और पूर्ण स्वस्थ बताते हैं।\n3. **मुख्य भाव:** सार्वभौमिक भाईचारा, समानता, प्रकृति-प्रेम और जीवन का उत्सव।',
    overviewQaEn:
      '🎵 **Poetry Ch 2: Song of Myself — Walt Whitman (Key Q&A)**\n1. **Poet:** Walt Whitman, the "People’s Poet" of America; collection: *Leaves of Grass*.\n2. **Age mentioned:** 37 years old and in perfect health.\n3. **Theme:** Universal brotherhood, equality, and joyful harmony with nature.',
  },
  {
    id: 'qa_po3_leaves_falling',
    chapterNumber: 3,
    kind: 'poetry',
    chapterTitle: 'Now the Leaves Are Falling Fast',
    author: 'W. H. Auden',
    keywords: /(leaves\s+are\s+falling\s+fast|w\.?\s*h\.?\s*auden|poem\s*3\b|poetry\s*(?:ch(?:apter)?\s*)?3\b|ऑडेन)/i,
    qa: [
      {
        qMatch: /(falling\s+leaves|prams|nightingale|पत्ते|अर्थ|मृत्यु)/i,
        qHi: '"Falling leaves" और "whispering neighbours" किसके प्रतीक हैं?',
        aHi: 'गिरते पत्ते (falling leaves) मनुष्य की बढ़ती उम्र और तेज़ी से आती मृत्यु के प्रतीक हैं, जबकि "whispering neighbours" जीवन के अंत या मृत्यु के दूतों को दर्शाते हैं।',
        qEn: 'What do the "falling leaves" and "whispering neighbours" symbolize?',
        aEn: 'Falling leaves symbolize human mortality and the rapid passage of life; "whispering neighbours" represent the messengers of death.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 3: Now the Leaves Are Falling Fast — W. H. Auden (Q&A)**\n1. **कवि:** W. H. Auden (Pulitzer Prize विजेता, *The Age of Anxiety*)।\n2. **प्रतीक:** गिरते पत्ते = मानव जीवन की क्षणभंगुरता; *Prams* = पीढ़ियों का निरंतर चलना।\n3. **आशा:** अंत में पहाड़ों की सफ़ेद झील और झरने शांति व आशा का संदेश देते हैं।',
    overviewQaEn:
      '🎵 **Poetry Ch 3: Now the Leaves Are Falling Fast — W. H. Auden (Key Q&A)**\n1. **Poet:** W. H. Auden (won Pulitzer Prize for *The Age of Anxiety*).\n2. **Symbolism:** Falling leaves = aging/mortality; prams rolling = continuity of life.\n3. **Ending:** Offers quiet hope and comfort amidst loneliness.',
  },
  {
    id: 'qa_po4_to_autumn',
    chapterNumber: 4,
    kind: 'poetry',
    chapterTitle: 'To Autumn',
    author: 'John Keats',
    keywords: /(to\s+autumn|ode\s+to\s+autumn|john\s+keats|poem\s*4\b|poetry\s*(?:ch(?:apter)?\s*)?4\b|टू\s*ऑटम|जॉन\s*कीट्स)/i,
    qa: [
      {
        qMatch: /(bosom[\s-]*friend|sun|fruit|मित्र|सूर्य|फल)/i,
        qHi: 'पतझड़ (Autumn) को सूर्य का "close bosom-friend" क्यों कहा गया है?',
        aHi: 'क्योंकि Autumn और सूर्य मिलकर फलों को पकाते हैं, अंगूर की बेलों में रस भरते हैं और पूरी धरती को भरपूर फसल से सजा देते हैं।',
        qEn: 'Why is Autumn called a "close bosom-friend" of the maturing sun?',
        aEn: 'Because Autumn and the sun collaborate like close friends to ripen fruits, fill vines with sweetness, and bring a rich harvest.',
      },
      {
        qMatch: /(music|spring|sound|संगीत|बसंत)/i,
        qHi: 'कवि ने पतझड़ के संगीत (music of autumn) में क्या शामिल किया है?',
        aHi: 'कीटों की गूँज, मेमनों की आवाज़, झींगुरों का गाना और शाम को चिड़ियों (red-breast, swallows) का मधुर गीत — हर मौसम का अपना अनोखा संगीत होता है।',
        qEn: 'What creates the music of autumn?',
        aEn: 'Bleating lambs, humming gnats, hedge-crickets, whistling red-breasts, and twittering swallows form autumn’s gentle evening symphony.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 4: To Autumn — John Keats (Q&A)**\n1. **कवि:** John Keats (Romantic Poet; जन्म 1795, निधन 1821 — मात्र 26 वर्ष)।\n2. **तीनों स्टैंज़ा:** Stanza 1 (फलों का पकना), Stanza 2 (Autumn का किसान रूप में मानवीकरण), Stanza 3 (पतझड़ का संगीत)।\n3. **संदेश:** जैसे वसंत की सुंदरता है, वैसे ही पतझड़ का भी अपना शांत सौंदर्य है।',
    overviewQaEn:
      '🎵 **Poetry Ch 4: To Autumn — John Keats (Key Q&A)**\n1. **Poet:** John Keats (1795–1821), celebrated Romantic poet.\n2. **3 Stanzas:** Ripeness & harvest → Personification of Autumn → Autumn’s gentle music.\n3. **Theme:** Every season holds its own beauty and music.',
  },
  {
    id: 'qa_po5_an_epitaph',
    chapterNumber: 5,
    kind: 'poetry',
    chapterTitle: 'An Epitaph',
    author: 'Walter de la Mare',
    keywords: /(an\s+epitaph|walter\s+de\s+la\s+mare|poem\s*5\b|poetry\s*(?:ch(?:apter)?\s*)?5\b|एन\s*एपिटाफ)/i,
    qa: [
      {
        qMatch: /(who\s+is\s+she|beautiful\s+lady|west\s+country|सुंदर\s*महिला|कब्र)/i,
        qHi: 'कविता में "most beautiful lady" कौन थी?',
        aHi: 'वह पश्चिमी देश (West Country) की एक अत्यंत सुंदर महिला थी, पर उसका मन चंचल था ("light of step and heart")। अब वह कब्र में सो रही है और कवि चिंतित हैं कि उनके जाने के बाद उसे कौन याद रखेगा।',
        qEn: 'Who is the "most beautiful lady" in An Epitaph?',
        aEn: 'She was a famously beautiful woman from the West Country, now lying in her grave. The poet warns that physical beauty passes away with time.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 5: An Epitaph — Walter de la Mare (Q&A)**\n1. **कवि:** Walter de la Mare ("Children’s Poet"; प्रसिद्ध कृतियाँ: *Songs for Children*, *Peacock Pie*)।\n2. **Epitaph का अर्थ:** कब्र पर खुदे हुए शब्द (समाधि-लेख)।\n3. **संदेश:** बाहरी सुंदरता अस्थायी है; समय के साथ वह मिट जाती है।',
    overviewQaEn:
      '🎵 **Poetry Ch 5: An Epitaph — Walter de la Mare (Key Q&A)**\n1. **Poet:** Walter de la Mare (famous for children’s poetry).\n2. **Meaning of "Epitaph":** An inscription written on a tombstone in memory of the dead.\n3. **Theme:** Physical beauty is fleeting; only love and memory endure.',
  },
  {
    id: 'qa_po6_the_soldier',
    chapterNumber: 6,
    kind: 'poetry',
    chapterTitle: 'The Soldier',
    author: 'Rupert Brooke',
    keywords: /(the\s+soldier|rupert\s+brooke|poem\s*6\b|poetry\s*(?:ch(?:apter)?\s*)?6\b|द\s*सोल्जर|रूपर्ट\s*ब्रुक)/i,
    qa: [
      {
        qMatch: /(sonnet|war|england|विदेश|इंग्लैंड|सॉनेट)/i,
        qHi: '"The Soldier" किस प्रकार की कविता है और सैनिक क्या कहता है?',
        aHi: 'यह एक **14 पंक्तियों का Sonnet** (War Poem) है। सैनिक कहता है कि यदि वह युद्ध में किसी विदेशी धरती पर भी शहीद हो जाए, तो वह ज़मीन का टुकड़ा हमेशा **इंग्लैंड** का कहलाएगा क्योंकि उसमें एक सच्चे इंग्लिश सैनिक की देह मिली होगी।',
        qEn: 'What kind of poem is "The Soldier" and what is its central promise?',
        aEn: 'It is a 14-line patriotic sonnet (war poem). The soldier believes that if he dies in a foreign land, that corner of earth will be "forever England".',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 6: The Soldier — Rupert Brooke (Q&A)**\n1. **कवि:** Rupert Brooke (जन्म 1887, निधन 1915; World War I के समय प्रसिद्ध)।\n2. **काव्य रूप:** **Sonnet** (14 lines: 8 lines Octave + 6 lines Sestet)।\n3. **मुख्य भाव:** गहरी देशभक्ति, मातृभूमि के प्रति आभार और शांति।',
    overviewQaEn:
      '🎵 **Poetry Ch 6: The Soldier — Rupert Brooke (Key Q&A)**\n1. **Poet:** Rupert Brooke (1887–1915), celebrated World War I poet.\n2. **Form:** A 14-line patriotic sonnet (8-line octave + 6-line sestet).\n3. **Theme:** Unconditional love and gratitude for one’s homeland.',
  },
  {
    id: 'qa_po7_macavity',
    chapterNumber: 7,
    kind: 'poetry',
    chapterTitle: 'Macavity: The Mystery Cat',
    author: 'T. S. Eliot',
    keywords: /(macavity|t\.?\s*s\.?\s*eliot|hidden\s+paw|poem\s*7\b|poetry\s*(?:ch(?:apter)?\s*)?7\b|मैकाविटी)/i,
    qa: [
      {
        qMatch: /(hidden\s+paw|napoleon|scotland\s+yard|अपराधी|गायब|क्यों)/i,
        qHi: 'Macavity को "The Hidden Paw" और "Napoleon of Crime" क्यों कहा जाता है?',
        aHi: 'क्योंकि वह हर कानून तोड़ता है, चोरी-शरारत करता है, पर कभी कोई सबूत नहीं छोड़ता और **Scotland Yard** की पुलिस पहुँचने से पहले ही रहस्यमयी तरीके से गायब हो जाता है।',
        qEn: 'Why is Macavity called the "Hidden Paw" and "Napoleon of Crime"?',
        aEn: 'Because he commits clever crimes, breaks every law, leaves zero proof behind, and vanishes before Scotland Yard can ever catch him.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 7: Macavity: The Mystery Cat — T. S. Eliot (Q&A)**\n1. **कवि:** T. S. Eliot (Nobel Prize 1948); पुस्तक: *Old Possum’s Book of Practical Cats*।\n2. **Macavity के नाम:** *Hidden Paw*, *Master Criminal*, *Napoleon of Crime*।\n3. **हुलिया:** लंबा, पतला, अंदर धँसी आँखें, गुंबद जैसा सिर और अदरक जैसी बिल्ली (ginger cat)।',
    overviewQaEn:
      '🎵 **Poetry Ch 7: Macavity: The Mystery Cat — T. S. Eliot (Key Q&A)**\n1. **Poet:** T. S. Eliot (Nobel Prize 1948); from *Old Possum’s Book of Practical Cats*.\n2. **Titles:** The Hidden Paw, Master Criminal, Napoleon of Crime.\n3. **Appearance:** Tall, thin ginger cat with sunken eyes and a domed head.',
  },
  {
    id: 'qa_po8_fire_hymn',
    chapterNumber: 8,
    kind: 'poetry',
    chapterTitle: 'Fire-Hymn',
    author: 'Keki N. Daruwalla',
    keywords: /(fire[\s-]*hymn|daruwalla|poem\s*8\b|poetry\s*(?:ch(?:apter)?\s*)?8\b|फायर\s*हिम्न|दारूवाला)/i,
    qa: [
      {
        qMatch: /(first[\s-]*born|forgive|sin|parsi|zoroastrian|बच्चा|क्षमा|पाप|पारसी)/i,
        qHi: 'कवि पवित्र अग्नि (Fire) से क्षमा क्यों माँगते हैं?',
        aHi: 'कवि पारसी (Zoroastrian) हैं जहाँ मृत शरीर को "Tower of Silence" में रखा जाता है, आग में नहीं जलाया जाता। पर मजबूरी में उन्हें अपने पहले बच्चे को आग के हवाले करना पड़ा था — इसी भूल के लिए वे अग्नि से क्षमा माँगते हैं।',
        qEn: 'Why does the poet ask forgiveness from the fire?',
        aEn: 'As a Zoroastrian (Parsi), the dead are placed in the Tower of Silence, not cremated. Forced by distance to consign his firstborn to the flames, the poet feels guilty and asks forgiveness from sacred fire.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 8: Fire-Hymn — Keki N. Daruwalla (Q&A)**\n1. **कवि:** Keki N. Daruwalla (Sahitya Akademi Award 1984; *Under Orion*, *Apparition in April*)।\n2. **धर्म:** पारसी (Zoroastrian), जो अग्नि को पवित्र मानते हैं।\n3. **खास स्थान:** *Burning Ghat* और *Tower of Silence*।\n4. **मुख्य भाव:** परंपरा, मजबूरी और अग्नि से क्षमा-प्रार्थना।',
    overviewQaEn:
      '🎵 **Poetry Ch 8: Fire-Hymn — Keki N. Daruwalla (Key Q&A)**\n1. **Poet:** Keki N. Daruwalla (Sahitya Akademi Award 1984).\n2. **Tradition:** Zoroastrian/Parsi reverence for sacred fire.\n3. **Key imagery:** Burning ghat, Tower of Silence, and seeking forgiveness for cremating his firstborn.',
  },
  {
    id: 'qa_po9_snake',
    chapterNumber: 9,
    kind: 'poetry',
    chapterTitle: 'Snake',
    author: 'D. H. Lawrence',
    keywords: /(\bsnake\b|d\.?\s*h\.?\s*lawrence|poem\s*9\b|poetry\s*(?:ch(?:apter)?\s*)?9\b|स्नेक\s*कविता|लॉरेंस)/i,
    qa: [
      {
        qMatch: /(log|regret|kill|water[\s-]*trough|लकड़ी|पछतावा|पानी|मार)/i,
        qHi: 'कवि ने साँप पर लकड़ी क्यों फेंकी और बाद में क्यों पछताए?',
        aHi: 'कवि को वह सुनहरा साँप शांत, निर्दोष और किसी राजा जैसा लगा, पर समाज की सिखाई शिक्षा के कारण ("golden snakes are venomous") वे डरकर उस पर लकड़ी फेंक देते हैं। बाद में वे अपनी इस कायरता पर गहरा पछतावा करते हैं।',
        qEn: 'Why did the poet throw a log at the snake and regret it?',
        aEn: 'Although he admired the golden snake as a noble guest, conditioned social voices urged him to kill it. After throwing a log in fear, he deeply regretted his petty act.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 9: Snake — D. H. Lawrence (Q&A)**\n1. **कवि:** D. H. Lawrence (जन्म 1885, निधन 1930)।\n2. **दृश्य:** **Sicily** की भयंकर गर्मी में एक सुनहरा साँप कवि के पानी के हौज़ पर आया।\n3. **प्रतीक:** कवि ने साँप की तुलना एक **"King in exile" (निर्वासित राजा)** से की।\n4. **सीख:** प्रकृति के जीवों से बिना कारण डरने के बजाय उनका सम्मान करना चाहिए।',
    overviewQaEn:
      '🎵 **Poetry Ch 9: Snake — D. H. Lawrence (Key Q&A)**\n1. **Poet:** D. H. Lawrence (1885–1930).\n2. **Setting:** A hot July day in Sicily; a golden snake visits the poet’s water-trough.\n3. **Simile:** Compared to a "king in exile".\n4. **Message:** Respect nature instead of acting out of taught prejudice.',
  },
  {
    id: 'qa_po10_grandmother_house',
    chapterNumber: 10,
    kind: 'poetry',
    chapterTitle: "My Grandmother's House",
    author: 'Kamala Das',
    keywords: /(grandmother'?s?\s+house|kamala\s+das|poem\s*10\b|poetry\s*(?:ch(?:apter)?\s*)?10\b|कमला\s*दास|दादी\s*का\s*घर)/i,
    qa: [
      {
        qMatch: /(miss|love|stranger|books|snakes|प्यार|अजनबी|किताब|साँप)/i,
        qHi: 'दादी की मृत्यु के बाद उस घर की स्थिति कैसी हो गई थी?',
        aHi: 'वह घर बिल्कुल सुनसान और खामोश हो गया था। किताबों के बीच साँप रेंगते थे और कवयित्री को ऐसा लगा जैसे उनका खून चाँद की तरह ठंडा पड़ गया हो। आज भी वे अजनबियों के दरवाज़े पर वैसा ही सच्चा प्यार खोजती हैं।',
        qEn: 'What happened to the grandmother’s house after her death?',
        aEn: 'The house withdrew into silence; snakes moved among books and Kamala Das felt her blood turn cold like the moon. She still longs to beg for that same selfless love even at strangers’ doors.',
      },
    ],
    overviewQaHi:
      '🎵 **Poetry Ch 10: My Grandmother’s House — Kamala Das (Q&A)**\n1. **कवयित्री:** Kamala Das (अंग्रेज़ी व मलयालम लेखिका; आत्मकथा: *My Story*; *Summer in Calcutta*)।\n2. **मुख्य भावना:** बचपन की यादें, दादी का निस्वार्थ प्रेम और उसके जाने का गहरा सूनापन।\n3. **खास बात:** यह एक आत्मकथात्मक (autobiographical) कविता है।',
    overviewQaEn:
      '🎵 **Poetry Ch 10: My Grandmother’s House — Kamala Das (Key Q&A)**\n1. **Poetess:** Kamala Das (wrote in English & Malayalam; *Summer in Calcutta*, *My Story*).\n2. **Nature:** Deeply autobiographical poem of love, childhood nostalgia, and loss.\n3. **Core contrast:** Warmth of grandmother’s love vs cold silence after her passing.',
  },
];

// Additional Class 6–12 Grammar Practice Sets (Verbs, Idioms, One-Word, Worked Examples)
const EXTRA_PRACTICE_BANKS: Array<{
  id: string;
  match: RegExp;
  hi: string;
  en: string;
}> = [
  {
    id: 'eng_verb_forms_v1v2v3',
    match: /(v1\s*v2\s*v3|verb\s+forms?|irregular\s+verbs?|तीन\s*रूप|वर्ब\s*फॉर्म)/i,
    hi: 'जी, Class 6–12 की परीक्षा में बार-बार पूछे जाने वाले महत्वपूर्ण Verb Forms (V1 – V2 – V3):\n• Go – Went – Gone (जाना)\n• Write – Wrote – Written (लिखना)\n• Read – Read – Read (पढ़ना)\n• Speak – Spoke – Spoken (बोलना)\n• Eat – Ate – Eaten (खाना)\n• Take – Took – Taken (लेना)\n• See – Saw – Seen (देखना)\n• Do – Did – Done (करना)\n• Break – Broke – Broken (तोड़ना)\n• Choose – Chose – Chosen (चुनना)\n• Fly – Flew – Flown (उड़ना)\n• Buy – Bought – Bought (खरीदना)\n• Bring – Brought – Brought (लाना)\n• Teach – Taught – Taught (पढ़ाना)',
    en: 'Important Verb Forms (V1 – V2 – V3) for Classes 6–12:\n• Go – Went – Gone\n• Write – Wrote – Written\n• Speak – Spoke – Spoken\n• Eat – Ate – Eaten\n• Take – Took – Taken\n• See – Saw – Seen\n• Do – Did – Done\n• Break – Broke – Broken\n• Choose – Chose – Chosen\n• Fly – Flew – Flown\n• Buy – Bought – Bought\n• Bring – Brought – Brought\n• Teach – Taught – Taught',
  },
  {
    id: 'eng_idioms_phrases',
    match: /(idioms?\s+and\s+phrases?|मुहावरे|idioms?\s+list|important\s+idioms?)/i,
    hi: 'जी, परीक्षा के लिए सबसे ज़रूरी **Idioms & Phrases**:\n• **Once in a blue moon** — कभी-कभार / बहुत कम\n• **Break the ice** — चुप्पी तोड़ना, बातचीत शुरू करना\n• **Piece of cake** — बहुत आसान काम\n• **Apple of one’s eye** — आँख का तारा (बहुत प्रिय)\n• **At the eleventh hour** — बिल्कुल आखिरी समय पर\n• **Cats and dogs** — मूसलाधार बारिश (raining cats and dogs)\n• **A bed of roses** — बहुत आरामदायक स्थिति\n• **Ups and downs** — उतार-चढ़ाव (सुख-दुःख)',
    en: 'Key **Idioms & Phrases** for exams:\n• **Once in a blue moon** — very rarely\n• **Break the ice** — start a conversation\n• **Piece of cake** — very easy task\n• **Apple of one’s eye** — deeply loved person\n• **At the eleventh hour** — at the very last moment\n• **Raining cats and dogs** — raining heavily\n• **A bed of roses** — an easy, comfortable life\n• **Ups and downs** — good and bad times',
  },
  {
    id: 'eng_one_word_sub',
    match: /(one[\s-]*word\s+substitution|अनेक\s*शब्दों\s*के\s*लिए\s*एक|one\s*word\s+list)/i,
    hi: 'जी, महत्वपूर्ण **One-Word Substitutions**:\n• One who loves one’s country — **Patriot** (देशभक्त)\n• One who cannot read or write — **Illiterate** (अनपढ़)\n• One who believes in God — **Theist** (आस्तिक)\n• One who does not believe in God — **Atheist** (नास्तिक)\n• A life story written by oneself — **Autobiography** (आत्मकथा)\n• A life story written by someone else — **Biography** (जीवनी)\n• A person who eats no meat — **Vegetarian** (शाकाहारी)\n• A disease that spreads widely — **Epidemic** (महामारी)',
    en: 'Essential **One-Word Substitutions**:\n• One who loves one’s country — **Patriot**\n• One who cannot read or write — **Illiterate**\n• One who believes in God — **Theist**\n• One who does not believe in God — **Atheist**\n• Life story written by oneself — **Autobiography**\n• Life story written by someone else — **Biography**\n• One who eats no meat — **Vegetarian**\n• Widely spreading disease — **Epidemic**',
  },
  {
    id: 'eng_voice_examples',
    match: /(voice\s+example|passive\s+example|voice\s+exercise|change\s+into\s+passive)/i,
    hi: 'जी, **Active → Passive Voice** के महत्वपूर्ण उदाहरण:\n1. She writes a letter. → **A letter is written by her.**\n2. Ram is playing cricket. → **Cricket is being played by Ram.**\n3. They have finished the work. → **The work has been finished by them.**\n4. He broke the chair. → **The chair was broken by him.**\n5. I will help you. → **You will be helped by me.**\n6. Open the door. → **Let the door be opened.**',
    en: 'Worked **Active → Passive Voice** examples:\n1. She writes a letter. → **A letter is written by her.**\n2. Ram is playing cricket. → **Cricket is being played by Ram.**\n3. They have finished the work. → **The work has been finished by them.**\n4. He broke the chair. → **The chair was broken by him.**\n5. I will help you. → **You will be helped by me.**\n6. Open the door. → **Let the door be opened.**',
  },
  {
    id: 'eng_narration_examples',
    match: /(narration\s+example|indirect\s+example|change\s+into\s+indirect|narration\s+exercise)/i,
    hi: 'जी, **Direct → Indirect Speech (Narration)** के महत्वपूर्ण उदाहरण:\n1. He said to me, "I am happy." → **He told me that he was happy.**\n2. She said, "I will go tomorrow." → **She said that she would go the next day.**\n3. Ram said to Sita, "Where are you going?" → **Ram asked Sita where she was going.**\n4. The teacher said, "The sun rises in the east." → **The teacher said that the sun rises in the east.** (सत्य होने पर tense नहीं बदलता!)\n5. He said to me, "Please help me." → **He requested me to help him.**',
    en: 'Worked **Direct → Indirect Speech** examples:\n1. He said to me, "I am happy." → **He told me that he was happy.**\n2. She said, "I will go tomorrow." → **She said that she would go the next day.**\n3. Ram said to Sita, "Where are you going?" → **Ram asked Sita where she was going.**\n4. The teacher said, "The sun rises in the east." → **The teacher said that the sun rises in the east.**\n5. He said to me, "Please help me." → **He requested me to help him.**',
  },
  {
    id: 'eng_class6_11_writing_formats',
    match: /(diary\s+entry|message\s+writing|report\s+writing|story\s+writing|dialogue\s+writing|डायरी\s*एंट्री|रिपोर्ट\s*राइटिंग|स्टोरी\s*राइटिंग)/i,
    hi: 'जी, Class 6–12 की मुख्य Writing Formats:\n• **Diary Entry:** ऊपर बाईं ओर Date, Day, Time → "Dear Diary," → मुख्य भावना/घटना (Past tense में) → अपना नाम।\n• **Message Writing:** बॉक्स में ऊपर **MESSAGE**, Date व Time, "Dear [Name]", छोटी साफ़ सूचना (50 शब्दों में), नीचे लिखने वाले का नाम।\n• **Notice Writing:** बॉक्स में ऊपर संस्था का नाम, **NOTICE**, Date, आकर्षक Heading, मुख्य बात (कब, कहाँ, क्या) और नीचे हस्ताक्षर/पद।\n• **Report Writing:** Title, By [Reporter], स्थान व तारीख, फिर Past tense में घटना का निष्पक्ष विवरण।',
    en: 'Quick Writing Formats for Classes 6–12:\n• **Diary Entry:** Date/Day/Time → "Dear Diary," → feelings & events (past tense) → your name.\n• **Message Writing:** Inside a box — MESSAGE, date/time, salutation, brief 50-word note, sender’s name.\n• **Notice Writing:** Inside a box — Institution name, NOTICE, date, heading, key event details (when/where/who), signature & designation.\n• **Report Writing:** Title, Byline, place/date, factual account in past tense.',
  },
];

/**
 * Matches specific Class 12 Rainbow Part II chapter Q&A (by chapter title, number, character,
 * or specific question keywords) as well as Class 6–12 extra practice banks.
 */
export function matchClass12AndEnglishQa(
  rawQuery: string,
  norm: string,
  lang: AssistantLang,
): { topicId: string; text: string } | null {
  const combined = `${rawQuery} ${norm}`;
  const asksQa =
    /(question|answer|q\s*&\s*a|qa|objective|mcq|important|why|who|what|when|how|describe|character|sketch|compare|difference|mean|symbol|moral|प्रश्न|उत्तर|महत्वपूर्ण|क्यों|कौन|क्या|कब|कैसे|अंतर|चरित्र)/i.test(
      combined,
    );

  // 1. Check specific practice banks first (verb forms, idioms, one-word, worked examples)
  for (const bank of EXTRA_PRACTICE_BANKS) {
    if (bank.match.test(combined)) {
      return {
        topicId: bank.id,
        text: lang === 'en' ? bank.en : bank.hi,
      };
    }
  }

  // 2. Match specific question inside any Class 12 chapter
  for (const ch of CLASS_12_CHAPTER_QA) {
    if (ch.keywords.test(combined)) {
      for (const item of ch.qa) {
        if (item.qMatch.test(combined)) {
          return {
            topicId: `${ch.id}_qa`,
            text:
              lang === 'en'
                ? `**${ch.chapterTitle} (${ch.author})**\nQ: ${item.qEn}\nA: ${item.aEn}`
                : `**${ch.chapterTitle} (${ch.author})**\nप्र.: ${item.qHi}\nउ.: ${item.aHi}`,
          };
        }
      }
      // If user explicitly asked for Q&A / chapter number / important questions, return full Q&A card!
      if (asksQa || /(?:prose|poetry|poem)\s*(?:ch(?:apter)?\s*)?\d+/i.test(combined)) {
        return {
          topicId: `${ch.id}_overview_qa`,
          text: lang === 'en' ? ch.overviewQaEn : ch.overviewQaHi,
        };
      }
    }
  }

  // 3. Direct character/unique question match even without naming the chapter title!
  const directTriggers: Array<{ chId: string; test: RegExp }> = [
    { chId: 'qa_p1_indian_civ', test: /(restless\s+bird|चंचल\s*पक्षी|my\s+experiments\s+with\s+truth)/i },
    { chId: 'qa_p3_pinch_snuff', test: /(sohanlal|ratiram|nanukaka)/i },
    { chId: 'qa_p6_the_artist', test: /(seibei|600\s*yen|10\s*sen)/i },
    { chId: 'qa_p7_child_is_born', test: /(rupthoka|sylheti)/i },
    { chId: 'qa_p9_the_earth', test: /(benjy|florence)/i },
    { chId: 'qa_p11_marriage_proposal', test: /(oxen\s+meadows|squeezer|lomov|natalia|chubukov)/i },
    { chId: 'qa_po7_macavity', test: /(hidden\s+paw|napoleon\s+of\s+crime|scotland\s+yard)/i },
    { chId: 'qa_po8_fire_hymn', test: /(tower\s+of\s+silence|burning\s+ghat)/i },
    { chId: 'qa_po9_snake', test: /(king\s+in\s+exile|water[\s-]*trough)/i },
  ];

  for (const trg of directTriggers) {
    if (trg.test.test(combined)) {
      const ch = CLASS_12_CHAPTER_QA.find((c) => c.id === trg.chId);
      if (ch) {
        for (const item of ch.qa) {
          if (item.qMatch.test(combined)) {
            return {
              topicId: `${ch.id}_qa`,
              text:
                lang === 'en'
                  ? `**${ch.chapterTitle} (${ch.author})**\nQ: ${item.qEn}\nA: ${item.aEn}`
                  : `**${ch.chapterTitle} (${ch.author})**\nप्र.: ${item.qHi}\nउ.: ${item.aHi}`,
            };
          }
        }
        return {
          topicId: `${ch.id}_overview_qa`,
          text: lang === 'en' ? ch.overviewQaEn : ch.overviewQaHi,
        };
      }
    }
  }

  return null;
}

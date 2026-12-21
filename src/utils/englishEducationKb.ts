import type { AssistantLang } from './assistantVoice';
import { matchClass12AndEnglishQa } from './class12EnglishQa';

export interface EnglishMatchResult {
  topicId: string;
  text: string;
}

let englishVariantCounter = 0;
function pickEnglishVariant(seed: string, variants: string[]): string {
  if (variants.length === 0) return '';
  if (variants.length === 1) return variants[0];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const idx = (hash + englishVariantCounter) % variants.length;
  englishVariantCounter = (englishVariantCounter + 1) % 97;
  return variants[idx];
}

interface ChapterEntry {
  id: string;
  kind: 'prose' | 'poetry';
  title: string;
  author: string;
  match: RegExp;
  hi: string;
  en: string;
}

const CLASS_12_CHAPTERS: ChapterEntry[] = [
  // Prose (Rainbow Part II — Bihar Board Class 12 English)
  {
    id: 'c12_indian_civilization',
    kind: 'prose',
    title: 'Indian Civilization and Culture',
    author: 'Mahatma Gandhi',
    match: /(indian\s+civilization|civilization\s+and\s+culture|bharatiya\s+sabhyata|भारतीय\s*सभ्यता|इंडियन\s*सिविलाइ[ज़ज]ेशन)/i,
    hi: 'जी, "Indian Civilization and Culture" Class 12 English (Prose) का पहला chapter है, जिसके लेखक Mahatma Gandhi जी हैं। इसमें गांधीजी ने भारतीय और पश्चिमी सभ्यता की तुलना की है। वे बताते हैं कि भारतीय सभ्यता नैतिकता, संतोष और सादा जीवन पर टिकी है, जबकि पश्चिमी सभ्यता भौतिक सुखों पर अधिक ध्यान देती है। परीक्षा में "True civilization" और "Mind is a restless bird" जैसे प्रश्न बहुत महत्वपूर्ण हैं।',
    en: '"Indian Civilization and Culture" is the first prose chapter of Class 12 English (Rainbow Part II), written by Mahatma Gandhi. It contrasts Indian civilization—rooted in morality, self-control, and simple living—with Western civilization, which emphasizes material comfort. Key exam points include Gandhi’s remark that "the mind is a restless bird" and why Indian civilization has endured.',
  },
  {
    id: 'c12_bharat_is_my_home',
    kind: 'prose',
    title: 'Bharat Is My Home',
    author: 'Dr. Zakir Husain',
    match: /(bharat\s+is\s+my\s+home|zakir\s+husain|भारत\s*मेरा\s*घर|भारत\s*इ[ज़ज]\s*माई\s*होम|जाकिर\s*हुसैन)/i,
    hi: 'जी, "Bharat Is My Home" Dr. Zakir Husain द्वारा दिया गया प्रसिद्ध भाषण है, जो उन्होंने 1967 में राष्ट्रपति पद की शपथ लेते समय दिया था। इसमें वे कहते हैं कि पूरा भारत उनका घर है और भारतवासी उनका परिवार। वे शिक्षा को देश के विकास का सबसे बड़ा साधन बताते हैं और हर नागरिक से ईमानदारी व दोहरे कार्य (स्वयं के विकास और समाज के विकास) का आग्रह करते हैं।',
    en: '"Bharat Is My Home" is an extract from Dr. Zakir Husain’s 1967 presidential oath speech. He declares all of India his home and its people his family, highlights education as the prime instrument of national progress, and speaks about two aspects of work: working for oneself and working for society.',
  },
  {
    id: 'c12_pinch_of_snuff',
    kind: 'prose',
    title: 'A Pinch of Snuff',
    author: 'Manohar Malgonkar',
    match: /(pinch\s+of\s+snuff|nanukaka|manohar\s+malgonkar|नानूकाका|पिंच\s*ऑफ\s*स्नफ|मनोहर\s*मालगोंकर)/i,
    hi: 'जी, "A Pinch of Snuff" Manohar Malgonkar की एक मज़ेदार कहानी है। इसके मुख्य पात्र Nanukaka (लेखक के मामा) हैं, जो बहुत चतुर और आत्मविश्वासी व्यक्ति हैं। वे कुछ ही दिनों में अपनी सूझबूझ से मंत्रियों से मिलने की राह निकाल लेते हैं और बार-बार चुटकी भर नसवार (snuff) लेते हैं। परीक्षा में Nanukaka का character sketch अक्सर पूछा जाता है।',
    en: '"A Pinch of Snuff" is a humorous short story by Manohar Malgonkar. Its central character is Nanukaka, the narrator’s clever maternal uncle, who effortlessly secures meetings with important ministers using wit, confidence, and a dramatic pinch of snuff. Nanukaka’s character sketch is a very common exam question.',
  },
  {
    id: 'c12_i_have_a_dream',
    kind: 'prose',
    title: 'I Have a Dream',
    author: 'Martin Luther King, Jr.',
    match: /(i\s+have\s+a\s+dream|martin\s+luther\s+king|आई\s*हैव\s*अ\s*ड्रीम|मार्टिन\s*लूथर\s*किंग)/i,
    hi: 'जी, "I Have a Dream" Martin Luther King, Jr. का ऐतिहासिक भाषण है, जो उन्होंने 28 अगस्त 1963 को Washington में दिया था। इसमें वे अमेरिका में अश्वेत नागरिकों के साथ हो रहे भेदभाव को खत्म करने और समानता व न्याय की मांग करते हैं। वे अहिंसा के रास्ते पर चलते हुए भाईचारे का सपना देखते हैं।',
    en: '"I Have a Dream" is the historic speech delivered by Martin Luther King, Jr. on 28 August 1963. He calls for an end to racial discrimination in America, urges peaceful struggle, and envisions a future where people are judged by their character rather than the color of their skin.',
  },
  {
    id: 'c12_ideas_helped_mankind',
    kind: 'prose',
    title: 'Ideas That Have Helped Mankind',
    author: 'Bertrand Russell',
    match: /(ideas\s+that\s+have\s+helped|bertrand\s+russell|मनुष्य\s*की\s*मदद|आइडिया[ज़ज]\s*दैट\s*हैव\s*हेल्पड|बर्ट्रेंड\s*रसेल)/i,
    hi: 'जी, "Ideas That Have Helped Mankind" Bertrand Russell का निबंध है। वे बताते हैं कि भाषा, आग का उपयोग, पशुपालन, खेती और लिखने की कला जैसे विचारों ने इंसान को पशुओं से आगे बढ़ाकर सभ्य बनाया। साथ ही वे सावधान करते हैं कि केवल ज्ञान ही काफी नहीं, बल्कि प्रेम और नैतिक समझ भी ज़रूरी है।',
    en: '"Ideas That Have Helped Mankind" is an essay by Bertrand Russell. He traces how key ideas—such as language, the use of fire, agriculture, and the invention of writing—helped humans progress from survival to civilization, while stressing the need for wisdom alongside knowledge.',
  },
  {
    id: 'c12_the_artist',
    kind: 'prose',
    title: 'The Artist',
    author: 'Shiga Naoya',
    match: /(the\s+artist|seibei|shiga\s+naoya|सिबेई|द\s*आर्टिस्ट|शिगा\s*नाओया)/i,
    hi: 'जी, "The Artist" जापानी लेखक Shiga Naoya की कहानी है। इसका मुख्य पात्र Seibei नाम का 12 साल का लड़का है, जिसे लौकी (gourds) इकट्ठा करने और तराशने का बहुत शौक है। लेकिन उसके पिता और शिक्षक उसकी कला को न समझकर उसके शौक को रोक देते हैं। यह कहानी बच्चों की प्रतिभा को समझने और प्रोत्साहित करने का संदेश देती है।',
    en: '"The Artist" is a touching story by Japanese writer Shiga Naoya about Seibei, a 12-year-old boy passionate about collecting and polishing gourds. Because the adults around him discourage his passion instead of nurturing it, the story highlights how society often overlooks young talent.',
  },
  {
    id: 'c12_a_child_is_born',
    kind: 'prose',
    title: 'A Child Is Born',
    author: 'Germaine Greer',
    match: /(a\s+child\s+is\s+born|germaine\s+greer|अ\s*चाइल्ड\s*इ[ज़ज]\s*बॉर्न|जर्मेन\s*ग्रीयर)/i,
    hi: 'जी, "A Child Is Born" Germaine Greer द्वारा लिखा गया अध्याय है। इसमें लेखिका बताती हैं कि भारत जैसे पारंपरिक समाजों में बच्चे का जन्म केवल एक माँ की नहीं बल्कि पूरे परिवार और समुदाय की खुशी होती है, जहाँ माँ को पूरा सहयोग और देखभाल मिलती है। इसके विपरीत आधुनिक पश्चिमी समाजों में माँ को कई बार अकेले संघर्ष करना पड़ता है।',
    en: '"A Child Is Born" by Germaine Greer compares childbirth customs in traditional societies (such as India and Bangladesh) with modern Western ones. In traditional families, childbirth is a community celebration where mothers receive strong emotional support, whereas Western systems can sometimes feel lonely and overly clinical.',
  },
  {
    id: 'c12_how_free_is_press',
    kind: 'prose',
    title: 'How Free Is the Press',
    author: 'Dorothy L. Sayers',
    match: /(how\s+free\s+is\s+the\s+press|dorothy\s+l?\s*sayers|हाउ\s*फ्री\s*इ[ज़ज]\s*द\s*प्रेस|डोरोथी)/i,
    hi: 'जी, "How Free Is the Press" Dorothy L. Sayers का विचारपूर्ण निबंध है। वे बताती हैं कि लोकतंत्र में आज़ाद प्रेस बहुत ज़रूरी है, लेकिन कई बार अखबार और मीडिया सरकारी नियंत्रण से भी ज़्यादा विज्ञापनों और मालिकों के आर्थिक स्वार्थ से प्रभावित हो जाते हैं। इसलिए पाठकों को समाचार को समझदारी से परखना चाहिए।',
    en: '"How Free Is the Press" is an essay by Dorothy L. Sayers examining press freedom in democratic countries. She points out that newspapers are often influenced not just by governments, but also by advertisers and the personal interests of wealthy owners.',
  },
  {
    id: 'c12_the_earth',
    kind: 'prose',
    title: 'The Earth',
    author: 'H. E. Bates',
    match: /(the\s+earth|benjy|h\.?\s*e\.?\s*bates|बेंजी|द\s*अर्थ)/i,
    hi: 'जी, "The Earth" H. E. Bates की एक भावुक कहानी है। इसके पात्र Johnson और उनका बेटा Benjy हैं। माता-पिता ने Benjy को मेहनत करने और मुर्गियाँ पालने के लिए प्रोत्साहित किया, पर बाद में Benjy पैसे के प्रति स्वार्थी हो गया और अंत में अपने माता-पिता को ही घर से बाहर निकाल दिया। यह कहानी माता-पिता के प्रति कृतज्ञता और ज़िम्मेदारी की सीख देती है।',
    en: '"The Earth" is a story by H. E. Bates about Johnson, his wife, and their son Benjy. Though initially simple-minded, Benjy becomes prosperous by keeping hens—but eventually turns selfish and drives his own aging parents out of the family home.',
  },
  {
    id: 'c12_india_traveller_eyes',
    kind: 'prose',
    title: "India Through a Traveller's Eyes",
    author: 'Pearl S. Buck',
    match: /(india\s+through\s+a\s+traveller|pearl\s+s\.?\s*buck|ट्रैवलर्स\s*आइ[ज़ज]|पर्ल\s*एस\s*बक)/i,
    hi: 'जी, "India Through a Traveller’s Eyes" Pearl S. Buck का यात्रा-आधारित लेख है। लेखिका भारत के लोगों की विनम्रता, आतिथ्य, परिवार के प्रति प्रेम और स्वतंत्रता आंदोलन की भावना की बहुत प्रशंसा करती हैं। वे मानती हैं कि भारत की असली पहचान उसके गाँवों, संस्कृति और बुद्धिजीवी वर्ग में बसती है।',
    en: '"India Through a Traveller’s Eyes" is written by Pearl S. Buck. She shares her deep admiration for India’s villages, hospitality, family values, and spiritual strength, noting how British rule caused widespread poverty despite India’s rich heritage.',
  },
  {
    id: 'c12_marriage_proposal',
    kind: 'prose',
    title: 'A Marriage Proposal',
    author: 'Anton Chekhov',
    match: /(marriage\s+proposal|anton\s+chekhov|lomov|natalia|chubukov|लोमोव|नतालिया|मैरिज\s*प्रपोजल|एंटन\s*चेखव)/i,
    hi: 'जी, "A Marriage Proposal" Anton Chekhov का एक हास्य नाटक (one-act play) है। इसमें तीन मुख्य पात्र हैं—Lomov, Chubukov और उनकी बेटी Natalia। Lomov शादी का प्रस्ताव लेकर आते हैं, पर Oxen Meadows की ज़मीन और कुत्तों (Guess और Squeezer) पर मज़ेदार बहस होने लगती है। अंत में Chubukov दोनों का रिश्ता पक्का कर देते हैं।',
    en: '"A Marriage Proposal" is a one-act comic play by Anton Chekhov featuring Lomov, Chubukov, and Chubukov’s daughter Natalia. Lomov arrives to propose marriage, yet they repeatedly get sidetracked by silly arguments over Oxen Meadows and their hunting dogs, Guess and Squeezer.',
  },

  // Poetry (Rainbow Part II — Bihar Board Class 12 English)
  {
    id: 'c12_sweetest_love',
    kind: 'poetry',
    title: 'Sweetest Love I Do Not Goe',
    author: 'John Donne',
    match: /(sweetest\s+love|john\s+donne|स्वीटेस्ट\s*लव|जॉन\s*डन)/i,
    hi: 'जी, "Sweetest Love I Do Not Goe" कविता John Donne द्वारा लिखी गई है। इसमें कवि अपनी पत्नी से कहते हैं कि वे उनसे ऊबकर नहीं जा रहे, बल्कि यात्रा इसलिए कर रहे हैं ताकि वे अस्थायी वियोग को सहने का अभ्यास कर सकें। वे अपनी तुलना सूर्य से करते हैं—जैसे सूरज शाम को ढलकर सुबह और तेज़ लौटता है, वैसे ही कवि भी जल्दी वापस लौट आएँगे।',
    en: '"Sweetest Love I Do Not Goe" is a metaphysical love poem by John Donne. He consoles his wife before a journey, reassuring her that he leaves neither out of weariness nor in search of a better love, and promises to return even faster than the rising sun.',
  },
  {
    id: 'c12_song_of_myself',
    kind: 'poetry',
    title: 'Song of Myself',
    author: 'Walt Whitman',
    match: /(song\s+of\s+myself|walt\s+whitman|सॉन्ग\s*ऑफ\s*माईसेल्फ|वॉल्ट\s*व्हिटमैन)/i,
    hi: 'जी, "Song of Myself" Walt Whitman की प्रसिद्ध कविता है। कवि कहते हैं कि वे खुद का गुणगान करते हैं और हर इंसान में समान आत्मा और एक जैसी जीवन-शक्ति मौजूद है। वे प्रकृति से प्रेम करते हैं, जाति-धर्म से ऊपर उठकर सबकी एकता पर विश्वास करते हैं और जीवन को आज़ादी व खुशी से जीने की प्रेरणा देते हैं।',
    en: '"Song of Myself" is written by Walt Whitman. The poet celebrates individuality, universal brotherhood, and harmony with nature, emphasizing that every human shares the same breath of life and atoms.',
  },
  {
    id: 'c12_leaves_falling_fast',
    kind: 'poetry',
    title: 'Now the Leaves Are Falling Fast',
    author: 'W. H. Auden',
    match: /(leaves\s+are\s+falling\s+fast|w\.?\s*h\.?\s*auden|नाउ\s*द\s*लीव्स|ऑडेन)/i,
    hi: 'जी, "Now the Leaves Are Falling Fast" W. H. Auden की कविता है। गिरते हुए पत्ते इस सच्चाई को दर्शाते हैं कि इंसान की ज़िंदगी भी समय के साथ तेज़ी से आगे बढ़ती है और अंत में मृत्यु निश्चित है। कवि बताते हैं कि दुनिया में बहुत-सी अधूरी इच्छाएँ और अकेलापन है, पर फिर भी प्रकृति हमें शांति और आशा की राह दिखाती है।',
    en: '"Now the Leaves Are Falling Fast" by W. H. Auden uses falling leaves as a symbol of human mortality and the swift passage of life. Even amidst human frustration and loneliness, the poem closes with a quiet image of comfort and hope.',
  },
  {
    id: 'c12_to_autumn',
    kind: 'poetry',
    title: 'To Autumn',
    author: 'John Keats',
    match: /(to\s+autumn|ode\s+to\s+autumn|john\s+keats|टू\s*ऑटम|जॉन\s*कीट्स)/i,
    hi: 'जी, "To Autumn" John Keats की बहुत सुंदर कविता है। इसमें कवि ने पतझड़ के मौसम (Autumn) को एक जीवंत और भरपूर समय के रूप में दिखाया है—फल पक जाते हैं, अनाज कटता है, मधुमक्खियों के लिए फूल खिलते हैं और शाम को पक्षियों का मधुर संगीत गूँजता है। हर मौसम की अपनी खास खूबसूरती होती है।',
    en: '"To Autumn" is a famous ode by John Keats celebrating the richness, ripening fruits, harvest, and gentle music of the autumn season. It reminds readers that autumn has its own timeless beauty equal to spring.',
  },
  {
    id: 'c12_an_epitaph',
    kind: 'poetry',
    title: 'An Epitaph',
    author: 'Walter de la Mare',
    match: /(an\s+epitaph|walter\s+de\s+la\s+mare|एन\s*एपिटाफ|वॉल्टर\s*डे\s*ला\s*मेयर)/i,
    hi: 'जी, "An Epitaph" Walter de la Mare की छोटी पर गहरी कविता है। कवि पश्चिमी देश की एक अत्यंत सुंदर महिला की कब्र के पास खड़े होकर सोचते हैं कि वह अपनी सुंदरता के लिए सबकी पसंदीदा थी, पर समय के साथ बाहरी सुंदरता मिट जाती है और कवि चिंता करते हैं कि उनके जाने के बाद उसे कौन याद रखेगा।',
    en: '"An Epitaph" by Walter de la Mare reflects on a beautiful woman resting in her grave. The poet mourns that physical beauty is fleeting and wonders who will remember her once he too is gone.',
  },
  {
    id: 'c12_the_soldier',
    kind: 'poetry',
    title: 'The Soldier',
    author: 'Rupert Brooke',
    match: /(the\s+soldier|rupert\s+brooke|द\s*सोल्जर|रूपर्ट\s*ब्रुक)/i,
    hi: 'जी, "The Soldier" Rupert Brooke की देशभक्ति से भरी sonnet कविता है। एक सैनिक कहता है कि यदि युद्ध में वह विदेश में भी शहीद हो जाए, तो वह ज़मीन का टुकड़ा हमेशा के लिए इंग्लैंड का कहलाएगा। वह अपने देश की धरती, हवा, फूलों और मित्रों के प्रति गहरा आभार जताता है।',
    en: '"The Soldier" is a patriotic war sonnet by Rupert Brooke. The speaker feels that if he dies fighting abroad, that small piece of foreign earth will remain forever England, expressing deep gratitude for his homeland’s love and beauty.',
  },
  {
    id: 'c12_macavity',
    kind: 'poetry',
    title: 'Macavity: The Mystery Cat',
    author: 'T. S. Eliot',
    match: /(macavity|t\.?\s*s\.?\s*eliot|मैकाविटी|टी\s*एस\s*इलियट)/i,
    hi: 'जी, "Macavity: The Mystery Cat" T. S. Eliot की रोचक और हल्की-फुल्की कविता है। Macavity एक बहुत चालाक रहस्यमयी बिल्ली है जिसे "The Hidden Paw" भी कहा जाता है। वह हर शरारत और अपराध करके पुलिस (Scotland Yard) से पहले ही गायब हो जाती है और कभी पकड़ी नहीं जाती।',
    en: '"Macavity: The Mystery Cat" is a playful poem by T. S. Eliot about Macavity—called the "Hidden Paw"—a master criminal cat who breaks every rule and always vanishes before Scotland Yard can catch him.',
  },
  {
    id: 'c12_fire_hymn',
    kind: 'poetry',
    title: 'Fire-Hymn',
    author: 'Keki N. Daruwalla',
    match: /(fire[\s-]*hymn|daruwalla|फायर\s*हिम्न|दारूवाला)/i,
    hi: 'जी, "Fire-Hymn" Keki N. Daruwalla की कविता है। कवि पारसी (Zoroastrian) परंपरा से हैं जहाँ अग्नि को पवित्र माना जाता है। एक बार वे श्मशान घाट के पास से गुज़रते हुए देखते हैं कि आग कुछ शरीर के हिस्सों को अधजला छोड़ देती है। बाद में वे अपने पहले बच्चे को पारसी परंपरा के बजाय आग के हवाले करने की विवशता याद करते हैं और पवित्र अग्नि से क्षमा माँगते हैं।',
    en: '"Fire-Hymn" by Keki N. Daruwalla reflects on a burning ghat where the poet sees fire leave parts half-burnt. As a Zoroastrian who reveres fire as sacred, he recalls being forced to consign his firstborn to the flames and seeks forgiveness from the fire for the sin of forgetting its sanctity.',
  },
  {
    id: 'c12_snake',
    kind: 'poetry',
    title: 'Snake',
    author: 'D. H. Lawrence',
    match: /(\bsnake\b|d\.?\s*h\.?\s*lawrence|स्नेक\s*कविता|स्नेक\s*पोएम|लॉरेंस)/i,
    hi: 'जी, "Snake" D. H. Lawrence की बहुत प्रसिद्ध कविता है। गर्मी के दिन एक सुनहरा साँप कवि के पानी के हौज़ (water-trough) पर पानी पीने आता है। कवि को वह साँप किसी राजा की तरह शांत और सुंदर लगता है, पर समाज की सिखाई हुई धारणाओं से प्रभावित होकर वे उस पर एक लकड़ी फेंक देते हैं। बाद में उन्हें अपनी इस हरकत पर गहरा पछतावा होता है।',
    en: '"Snake" by D. H. Lawrence describes a hot Sicilian afternoon when a golden snake comes to drink at the poet’s water-trough. Though amazed by the creature’s quiet dignity, the poet follows conventional fear and throws a log at it—only to feel deep regret afterward.',
  },
  {
    id: 'c12_grandmother_house',
    kind: 'poetry',
    title: "My Grandmother's House",
    author: 'Kamala Das',
    match: /(grandmother'?s?\s+house|kamala\s+das|ग्रैंडमदर्स\s*हाउस|कमला\s*दास|दादी\s*का\s*घर)/i,
    hi: 'जी, "My Grandmother’s House" Kamala Das की एक बेहद भावुक आत्मकथात्मक कविता है। कवयित्री उस पुराने घर को याद करती हैं जहाँ उनकी दादी के साथ उन्हें अपार प्रेम और सुरक्षा मिलती थी। दादी के जाने के बाद वह घर सुनसान और खामोश हो गया है, और कवयित्री आज भी वैसे ही सच्चे प्यार को तरसती हैं।',
    en: '"My Grandmother’s House" is an autobiographical poem by Kamala Das. She lovingly recalls her childhood home filled with warmth and affection from her grandmother, contrasting it with the silence left behind after her grandmother’s death.',
  },
];

interface GrammarRule {
  id: string;
  match: RegExp;
  hi: string;
  en: string;
}

const GRAMMAR_RULES: GrammarRule[] = [
  // Specific tenses BEFORE generic "tense"
  {
    id: 'eng_present_tense',
    match: /(present\s+(?:tense|indefinite|simple|continuous|perfect)|वर्तमान\s*काल|प्रेजेंट\s*टेंस)/i,
    hi: 'जी, Present Tense (वर्तमान काल) के चार भाग होते हैं:\n1. Simple Present (Indefinite): Subject + V1/V5 + Object. जैसे—He reads a book. (वह किताब पढ़ता है।)\n2. Present Continuous: Subject + is/am/are + V-ing + Object. जैसे—She is writing. (वह लिख रही है।)\n3. Present Perfect: Subject + has/have + V3 + Object. जैसे—I have finished my work. (मैंने अपना काम पूरा कर लिया है।)\n4. Present Perfect Continuous: Subject + has/have been + V-ing + since/for + time. जैसे—They have been studying since morning.',
    en: 'Present Tense has 4 forms:\n1. Simple Present: S + V1/V5 + O (He reads a book.)\n2. Present Continuous: S + is/am/are + V-ing + O (She is writing.)\n3. Present Perfect: S + has/have + V3 + O (I have finished my work.)\n4. Present Perfect Continuous: S + has/have been + V-ing + since/for + time (They have been studying since morning.)',
  },
  {
    id: 'eng_past_tense',
    match: /(past\s+(?:tense|indefinite|simple|continuous|perfect)|भूतकाल|पास्ट\s*टेंस)/i,
    hi: 'जी, Past Tense (भूतकाल) के चार भाग होते हैं:\n1. Simple Past: Subject + V2 + Object. जैसे—He went to school. (वह स्कूल गया।)\n2. Past Continuous: Subject + was/were + V-ing + Object. जैसे—We were playing. (हम खेल रहे थे।)\n3. Past Perfect: Subject + had + V3 + Object. जैसे—The train had left before I arrived.\n4. Past Perfect Continuous: Subject + had been + V-ing + since/for + time. जैसे—He had been waiting for two hours.',
    en: 'Past Tense has 4 forms:\n1. Simple Past: S + V2 + O (He went to school.)\n2. Past Continuous: S + was/were + V-ing + O (We were playing.)\n3. Past Perfect: S + had + V3 + O (The train had left before I arrived.)\n4. Past Perfect Continuous: S + had been + V-ing + since/for + time (He had been waiting for two hours.)',
  },
  {
    id: 'eng_future_tense',
    match: /(future\s+(?:tense|indefinite|simple|continuous|perfect)|भविष्य\s*काल|फ्यूचर\s*टेंस)/i,
    hi: 'जी, Future Tense (भविष्य काल) के चार भाग होते हैं:\n1. Simple Future: Subject + will/shall + V1 + Object. जैसे—I will help you. (मैं आपकी मदद करूँगा।)\n2. Future Continuous: Subject + will/shall be + V-ing + Object. जैसे—She will be reading.\n3. Future Perfect: Subject + will/shall have + V3 + Object. जैसे—We will have completed the chapter.\n4. Future Perfect Continuous: Subject + will/shall have been + V-ing + for/from + time.',
    en: 'Future Tense has 4 forms:\n1. Simple Future: S + will/shall + V1 + O (I will help you.)\n2. Future Continuous: S + will/shall be + V-ing + O (She will be reading.)\n3. Future Perfect: S + will/shall have + V3 + O (We will have completed the chapter.)\n4. Future Perfect Continuous: S + will/shall have been + V-ing + for/from + time.',
  },
  {
    id: 'eng_tense_overview',
    match: /(^|\s)(tense|tenses|टेंस|काल)(\s|$)/i,
    hi: 'जी, English Grammar में Tense का अर्थ क्रिया का समय होता है। मुख्य रूप से 3 Tense होते हैं—Present (वर्तमान), Past (भूत) और Future (भविष्य)। हर Tense के 4 भाग होते हैं: Indefinite (Simple), Continuous, Perfect और Perfect Continuous — यानी कुल 12 Tense। जैसे: I read (Simple Present), I am reading (Continuous), I have read (Perfect)। आप चाहें तो किसी एक Tense के नियम और उदाहरण पूछ सकते हैं!',
    en: 'In English Grammar, Tense shows the time of an action. There are 3 main tenses—Present, Past, and Future—each with 4 sub-types: Indefinite (Simple), Continuous, Perfect, and Perfect Continuous (12 in total). Ask about any specific tense for formulas and examples!',
  },
  {
    id: 'eng_voice',
    match: /(\bactive\b|\bpassive\b|\bvoice\b|वॉइस|वाच्य|एक्टिव|पैसिव)/i,
    hi: 'जी, English में Voice दो प्रकार के होते हैं—Active Voice (जिसमें कर्ता काम करता है) और Passive Voice (जिसमें कर्म मुख्य होता है)।\nमुख्य नियम:\n• Object को Subject बनाइए।\n• उपयुक्त Helping Verb + Verb की तीसरी form (V3) लगाइए।\n• "by" लगाकर पुराने Subject का Object रूप लिखिए (I→me, He→him, She→her, We→us, They→them)।\nउदाहरण:\nActive: Ram writes a letter.\nPassive: A letter is written by Ram.\nActive: She broke the glass.\nPassive: The glass was broken by her.',
    en: 'There are two voices in English: Active Voice (the subject performs the action) and Passive Voice (the focus shifts to the object).\nBasic steps:\n• Move the object to the subject position.\n• Use the matching "be" verb + Past Participle (V3).\n• Add "by" + object form of the original subject (I→me, He→him, She→her, We→us, They→them).\nExample: "Ram writes a letter." → "A letter is written by Ram."',
  },
  {
    id: 'eng_narration',
    match: /(narration|direct\s+and\s+indirect|direct\s+speech|indirect\s+speech|reported\s+speech|नरेशन|डायरेक्ट\s*स्पीच|इनडायरेक्ट\s*स्पीच)/i,
    hi: 'जी, Narration का अर्थ है किसी की कही हुई बात को दोहराना—Direct Speech (सीधे वही शब्द, quotes में) और Indirect Speech (अपने शब्दों में)।\nमुख्य नियम:\n• Assertive वाक्य में "said to" → "told", तथा inverted commas हटाकर "that" लगाइए।\n• Reporting verb Past में हो तो tense पीछे जाता है: is/am/are→was/were, V1→V2, will→would, can→could।\n• Pronoun नियम SON याद रखें: 1st person (Subject के अनुसार), 2nd person (Object के अनुसार), 3rd person (No change)।\n• समय वाले शब्द: today→that day, tomorrow→the next day, yesterday→the previous day।\nउदाहरण: He said to me, "I am busy." → He told me that he was busy.',
    en: 'Narration converts Direct Speech (exact quoted words) into Indirect Speech (reported words).\nKey rules:\n• For statements, change "said to" → "told" and add "that".\n• If the reporting verb is in past tense, shift the inner tense back (is/am/are→was/were, V1→V2, will→would, can→could).\n• Follow the SON rule for pronouns: 1st→Subject, 2nd→Object, 3rd→No change.\n• Time words shift (today→that day, tomorrow→the next day).\nExample: He said to me, "I am busy." → He told me that he was busy.',
  },
  {
    id: 'eng_articles',
    match: /(\barticle\b|\barticles\b|\ba\s+an\s+the\b|आर्टिकल|आर्टिकल्स)/i,
    hi: 'जी, English में A, An और The तीन Articles होते हैं:\n• A: व्यंजन ध्वनि (consonant sound) वाले एकवचन शब्दों से पहले — जैसे a boy, a university (यहाँ ध्वनि "य" है!)।\n• An: स्वर ध्वनि (vowel sound — a, e, i, o, u की आवाज़) से पहले — जैसे an apple, an honest man (यहाँ "h" silent है!), an M.A.।\n• The: किसी विशेष, पहले से ज्ञात या अद्वितीय वस्तु के लिए — जैसे the sun, the Ganga, the Gita, the best student।\nध्यान रहे: Article चुनते समय अक्षर नहीं, बल्कि **ध्वनि (sound)** देखी जाती है।',
    en: 'English has three articles: A, An, and The.\n• "A" goes before singular countable nouns starting with a consonant sound (a boy, a university).\n• "An" goes before vowel sounds (an apple, an honest man, an M.A.).\n• "The" is used for specific, previously mentioned, or unique things (the sun, the Ganga, the best student).\nTip: Always listen to the opening sound, not just the first letter!',
  },
  {
    id: 'eng_prepositions',
    match: /(preposition|prepositions|प्रीपोजिशन|प्रीपोजीशन|प्रिपोजिशन)/i,
    hi: 'जी, Preposition (संबंधबोधक) वे शब्द हैं जो Noun/Pronoun का वाक्य के दूसरे शब्दों से समय, स्थान या दिशा का संबंध बताते हैं।\nमहत्वपूर्ण उदाहरण:\n• In: महीने, साल, बड़े शहर या अंदर के लिए (in 2026, in Patna, in the room)।\n• On: दिन, तारीख या सतह पर होने के लिए (on Monday, on the table)।\n• At: निश्चित समय या छोटे स्थान के लिए (at 7 AM, at the gate)।\n• Since / For: निश्चित समय के लिए since (since morning, since 2020) और अवधि के लिए for (for two hours)।\n• Between / Among: दो के बीच between, दो से अधिक के बीच among।',
    en: 'A preposition shows the relationship of time, place, or direction.\nCommon uses:\n• "In": months, years, cities, enclosed spaces (in Patna, in 2026).\n• "On": days, dates, surfaces (on Monday, on the table).\n• "At": exact times, specific points (at 7 AM, at the gate).\n• "Since" vs "For": starting point (since morning) vs duration (for two hours).\n• "Between" (two) vs "Among" (more than two).',
  },
  {
    id: 'eng_modals',
    match: /(modal|modals|can could|may might|should must|मॉडल|मॉडल्स)/i,
    hi: 'जी, Modals वे सहायक क्रियाएँ (helping verbs) हैं जो क्षमता, अनुमति, सलाह या ज़िम्मेदारी बताती हैं। इनके बाद हमेशा Verb की पहली form (V1) आती है:\n• Can / Could: क्षमता (I can swim.) / विनम्र अनुरोध या भूतकाल की क्षमता (Could you help me?)।\n• May / Might: अनुमति या संभावना (May I come in? / It may rain.)।\n• Should / Must / Ought to: सलाह (You should study.), कड़ा कर्तव्य (You must wear a helmet.), नैतिक कर्तव्य (We ought to respect elders.)।',
    en: 'Modal verbs express ability, permission, advice, or necessity, and are always followed by the base verb (V1):\n• Can / Could: ability or polite request (I can swim. / Could you help me?)\n• May / Might: permission or possibility (May I come in?)\n• Should / Must / Ought to: advice, strong duty, and moral duty.',
  },
  {
    id: 'eng_sva',
    match: /(subject[\s-]*verb\s+agreement|\bsyntax\b|सब्जेक्ट\s*वर्ब|सिंटैक्स)/i,
    hi: 'जी, Subject-Verb Agreement (Syntax) का सीधा नियम है: Singular Subject के साथ Singular Verb और Plural Subject के साथ Plural Verb!\nप्रमुख नियम:\n• He/She/It/Ram + is/was/has/goes (Singular)\n• They/We/You/Boys + are/were/have/go (Plural)\n• Each, Every, Everyone, Nobody के साथ हमेशा Singular Verb लगती है (Each student is present.)।\n• "Bread and butter" या "Slow and steady" जैसी एक-इकाई जोड़ियों के साथ Singular Verb लगती है।',
    en: 'Subject-Verb Agreement means a singular subject takes a singular verb, and a plural subject takes a plural verb.\nKey rules:\n• He/She/It takes is/was/has/V5 (She goes.).\n• We/They/You take are/were/have/V1 (They go.).\n• Indefinite words like each, every, everyone, and nobody take singular verbs.',
  },
  {
    id: 'eng_degree',
    match: /(degree\s+of\s+comparison|positive\s+degree|comparative\s+degree|superlative\s+degree|डिग्री\s*ऑफ\s*कम्पैरिजन)/i,
    hi: 'जी, Adjective और Adverb की तुलना तीन Degrees में होती है:\n1. Positive Degree: सामान्य गुण (tall, good, beautiful)।\n2. Comparative Degree: दो की तुलना, बाद में "than" (taller than, better than, more beautiful than)।\n3. Superlative Degree: सबसे बेहतर, पहले "the" (the tallest, the best, the most beautiful)।',
    en: 'Degrees of Comparison show three levels of quality:\n1. Positive (tall, good, beautiful)\n2. Comparative — compares two using "than" (taller than, better than, more beautiful than)\n3. Superlative — highlights the top one using "the" (the tallest, the best, the most beautiful).',
  },
  {
    id: 'eng_question_tag',
    match: /(question\s+tag|question\s+tags|क्वेश्चन\s*टैग)/i,
    hi: 'जी, Question Tag वाक्य के अंत में लगाया गया छोटा सवाल है जो बात की पुष्टि करता है:\n• Positive वाक्य → Negative tag (You are a student, aren’t you?)\n• Negative वाक्य → Positive tag (He doesn’t play, does he?)\n• हमेशा Helping Verb + Pronoun का प्रयोग करें (I am → aren’t I?)।',
    en: 'A Question Tag is a short question added at the end to confirm a statement:\n• Positive sentence → Negative tag (You are a student, aren’t you?)\n• Negative sentence → Positive tag (He does not play, does he?)\n• Note: For "I am", the tag is "aren’t I?".',
  },
  {
    id: 'eng_clauses_conditionals',
    match: /(\bclause\b|\bclauses\b|conditional|if\s+clause|क्लॉज|कंडीशनल)/i,
    hi: 'जी, Clause शब्दों का वह समूह है जिसमें अपना Subject और Verb होता है—Independent Clause (पूरा अर्थ देता है) और Dependent Clause (दूसरे वाक्य पर निर्भर करता है)।\nConditional (If) के मुख्य नियम:\n• Type 1 (संभव): If + Simple Present, will + V1 (If you work hard, you will succeed.)\n• Type 2 (काल्पनिक): If + Simple Past, would + V1 (If I were a bird, I would fly.)',
    en: 'A clause contains a subject and a verb (Independent or Dependent). Common conditionals:\n• Type 1 (real possibility): If + Simple Present, will + V1 (If you work hard, you will succeed.)\n• Type 2 (imaginary): If + Simple Past, would + V1 (If I were a bird, I would fly.)',
  },
  {
    id: 'eng_punctuation',
    match: /(punctuation|full\s+stop|comma|apostrophe|क्वेश्चन\s*मार्क|पंक्चुएशन|विराम\s*चिह्न)/i,
    hi: 'जी, Punctuation लेखन को साफ़ और पढ़ने योग्य बनाता है:\n• Full stop (.): साधारण वाक्य के अंत में।\n• Comma (,): छोटा ठहराव या सूची अलग करने के लिए।\n• Question mark (?): सवाल के अंत में।\n• Exclamation mark (!): खुशी, आश्चर्य या दुःख में।\n• Apostrophe (’): स्वामित्व या संक्षिप्त रूप के लिए (Ravi’s book, don’t)।',
    en: 'Punctuation keeps writing clear: Full stop (.) ends a statement, Comma (,) marks a short pause or separates items, Question mark (?) ends a question, Exclamation mark (!) shows strong emotion, and Apostrophe (’) shows possession or contraction (Ravi’s book, don’t).',
  },
  {
    id: 'eng_gerund_infinitive',
    match: /(gerund|infinitive|participle|जिरंड|इंफिनिटिव|पार्टिसिपल)/i,
    hi: 'जी, तीनों Non-finite Verbs हैं:\n• Infinitive (to + V1): काम का उद्देश्य दिखाता है (I want to learn English.)।\n• Gerund (V-ing as Noun): Noun का काम करता है (Reading is a good habit.)।\n• Participle (V-ing / V3 as Adjective): विशेषता बताता है (A smiling child / a broken chair)।',
    en: 'Non-finite verbs take three main forms:\n• Infinitive (to + V1): shows intent (I want to learn English.)\n• Gerund (V-ing acting as a noun): (Reading is a good habit.)\n• Participle (V-ing / V3 acting as an adjective): (a smiling child, a broken chair).',
  },
  {
    id: 'eng_parts_of_speech',
    match: /(parts?\s+of\s+speech|पार्ट्स\s*ऑफ\s*स्पीच)/i,
    hi: 'जी, English Grammar में Parts of Speech के 8 प्रकार होते हैं:\n1. Noun (संज्ञा — नाम): Ram, book\n2. Pronoun (सर्वनाम): he, she, they\n3. Verb (क्रिया — काम): go, read\n4. Adjective (विशेषण): good, tall\n5. Adverb (क्रिया-विशेषण): quickly, very\n6. Preposition (संबंधबोधक): in, on, at\n7. Conjunction (समुच्चयबोधक): and, but, because\n8. Interjection (विस्मयादिबोधक): Oh!, Hurrah!\nकिसी भी एक भाग को उदाहरण सहित समझना हो तो पूछ लीजिए!',
    en: 'There are 8 Parts of Speech in English: Noun, Pronoun, Verb, Adjective, Adverb, Preposition, Conjunction, and Interjection. Ask about any single one for clear examples and Hindi meanings!',
  },
  {
    id: 'eng_noun',
    match: /(\bnoun\b|\bnouns\b|संज्ञा)/i,
    hi: 'जी, किसी व्यक्ति, स्थान, वस्तु, प्राणी या भाव के नाम को Noun (संज्ञा) कहते हैं — जैसे Ram, Darbhanga, book, honesty।\nइसके 5 मुख्य प्रकार हैं: Proper Noun (विशेष नाम), Common Noun (जातिवाचक), Collective Noun (समूह — team, class), Material Noun (पदार्थ — gold, water) और Abstract Noun (भाव — honesty, kindness)।',
    en: 'A Noun names a person, place, thing, animal, or idea (Ram, Darbhanga, book, honesty). The 5 main types are Proper, Common, Collective, Material, and Abstract nouns.',
  },
  {
    id: 'eng_pronoun',
    match: /(\bpronoun\b|\bpronouns\b|सर्वनाम)/i,
    hi: 'जी, Noun के स्थान पर प्रयोग होने वाले शब्द Pronoun (सर्वनाम) कहलाते हैं, ताकि एक ही नाम बार-बार न दोहराना पड़े — जैसे I, we, you, he, she, it, they, who, this, that।\nउदाहरण: "Mohan is a student. He studies daily." (यहाँ "He" Pronoun है।)',
    en: 'A Pronoun replaces a noun to avoid repetition—such as I, we, you, he, she, it, they, who, this, and that. Example: "Mohan is a student. He studies daily."',
  },
  {
    id: 'eng_adjective',
    match: /(\badjective\b|\badjectives\b|विशेषण)/i,
    hi: 'जी, जो शब्द Noun या Pronoun की विशेषता (गुण, संख्या, रंग या आकार) बताए, उसे Adjective (विशेषण) कहते हैं — जैसे a clever boy, red flower, three books, honest man।',
    en: 'An Adjective describes a noun or pronoun by telling its quality, color, size, or number—for example: a clever boy, red flower, three books.',
  },
  {
    id: 'eng_adverb',
    match: /(\badverb\b|\badverbs\b|क्रिया\s*विशेषण)/i,
    hi: 'जी, जो शब्द किसी Verb, Adjective या दूसरे Adverb की विशेषता बताए (कैसे, कब, कहाँ, कितना), उसे Adverb (क्रिया-विशेषण) कहते हैं — जैसे He runs fast. / She speaks politely. / Very good।',
    en: 'An Adverb modifies a verb, an adjective, or another adverb—telling how, when, where, or how much (e.g., runs fast, speaks politely, very good).',
  },
  {
    id: 'eng_verb',
    match: /(\bverb\b|\bverbs\b|क्रिया)/i,
    hi: 'जी, जिस शब्द से किसी काम के करने या होने का पता चले, उसे Verb (क्रिया) कहते हैं — जैसे read, write, play, is, am, are।\nअभ्यास के लिए हर रोज़ 5 क्रियाओं के V1, V2, V3 रूप याद कीजिए (जैसे go–went–gone, write–wrote–written, speak–spoke–spoken)।',
    en: 'A Verb expresses an action or a state of being (read, write, play, is, am, are). Memorizing V1–V2–V3 forms (like go–went–gone, write–wrote–written) makes Tenses and Voice very easy!',
  },
  {
    id: 'eng_conjunction',
    match: /(\bconjunction\b|\bconjunctions\b|समुच्चयबोधक)/i,
    hi: 'जी, Conjunction वे शब्द हैं जो दो शब्दों या वाक्यों को जोड़ते हैं — जैसे and (और), but (लेकिन), or (या), because (क्योंकि), although (यद्यपि), so (इसलिए)। उदाहरण: He is poor but honest.',
    en: 'A Conjunction joins words or clauses—such as and, but, or, because, although, and so. Example: "He is poor but honest."',
  },
  {
    id: 'eng_interjection',
    match: /(\binterjection\b|विस्मयादिबोधक)/i,
    hi: 'जी, जो शब्द अचानक उठी खुशी, दुःख, आश्चर्य या उत्साह की भावना व्यक्त करें, वे Interjection कहलाते हैं — जैसे Hurrah! (वाह!), Alas! (हाय!), Oh! (अरे!), Bravo! (शाबाश!)।',
    en: 'An Interjection expresses sudden emotion—such as Hurrah!, Alas!, Oh!, and Bravo!—usually followed by an exclamation mark.',
  },
  {
    id: 'eng_vocabulary',
    match: /(vocabulary|vocab|synonym|synonyms|antonym|antonyms|idiom|idioms|one\s*word|spelling|वोकैबुलरी|पर्यायवाची|विलोम|मुहावरे|शब्द\s*भंडार|मीनिंग)/i,
    hi: 'जी, Vocabulary मजबूत करने के लिए रोज़ 5 नए शब्द उनके Synonym (समानार्थी), Antonym (विलोम) और एक छोटे वाक्य के साथ लिखिए।\nउदाहरण:\n• Brave (बहादुर) — Synonym: Courageous | Antonym: Coward\n• Honest (ईमानदार) — Synonym: Sincere | Antonym: Dishonest\n• Idiom: "Once in a blue moon" = बहुत कम / कभी-कभार।\nकिसी खास शब्द का अर्थ, Synonym या Antonym पूछना हो तो सीधे लिख दीजिए!',
    en: 'To build vocabulary quickly, learn 5 words daily with a synonym, an antonym, and one short sentence.\nExamples:\n• Brave — Synonym: Courageous | Antonym: Coward\n• Honest — Synonym: Sincere | Antonym: Dishonest\n• Idiom: "Once in a blue moon" = very rarely.\nAsk me any specific word meaning, synonym, or antonym anytime!',
  },
  {
    id: 'eng_writing_letter_application',
    match: /(application|leave\s+application|formal\s+letter|informal\s+letter|letter\s+writing|एप्लिकेशन|आवेदन|पत्र\s*लेखन|लेटर)/i,
    hi: 'जी, English में Application लिखने का आसान और सही format:\n1. To,\n   The Principal,\n   [School/College Name]\n2. Subject: Application for [2 days’ leave / TC / etc.]\n3. Respected Sir/Madam,\n4. Body (छोटे व साफ़ वाक्यों में कारण और तारीख)\n5. Thanking you,\n6. Yours obediently, [Name, Class, Roll No, Date]\nInformal Letter (मित्र/पिता को) में ऊपर पता व तारीख, "Dear [Name]", फिर अपने हालचाल व मुख्य बात लिखकर "Yours affectionately / lovingly" से समाप्त करें।',
    en: 'Standard English Application format:\n1. To, The Principal, [School/College Name]\n2. Subject: [Short clear purpose]\n3. Respected Sir/Madam,\n4. Short body with reason and dates\n5. Thanking you,\n6. Yours obediently, [Name, Class, Roll No, Date]\nFor informal letters (to friends/parents), start with address/date and "Dear [Name]", and close with "Yours affectionately/lovingly".',
  },
  {
    id: 'eng_writing_essay_precis',
    match: /(essay|paragraph|precis|unseen\s+passage|notice\s+writing|summary\s+kaise|निबंध|पैसेज|समरी|नोटिस\s*राइटिंग)/i,
    hi: 'जी, Board परीक्षा में अच्छे अंक लाने के लिए Writing Skills की आसान टिप्स:\n• Essay / Paragraph: 3 भाग रखें—Introduction (परिचय), Body (मुख्य बिंदु/लाभ-हानि), Conclusion (निष्कर्ष)। छोटे और सही वाक्य लिखिए।\n• Summary (कविता या गद्य): कवि/लेखक का नाम पहले वाक्य में लिखें, फिर 3–4 मुख्य विचार और अंत में संदेश (लगभग 100–120 शब्द)।\n• Precis: मूल passage का लगभग एक-तिहाई (1/3) हिस्सा अपने सरल शब्दों में लिखें और एक सटीक Title दें।\n• Unseen Passage: पहले सवाल पढ़ें, फिर passage पढ़कर जवाब सीधे व सरल भाषा में लिखें।',
    en: 'Simple tips for high marks in English writing:\n• Essay/Paragraph: Use Introduction, Body, and Conclusion with short, accurate sentences.\n• Summary: Mention the author/poet in the first line, highlight 3–4 core ideas, and end with the message (around 100–120 words).\n• Precis: Condense to about 1/3rd length in your own words with a clear title.\n• Unseen Passage: Read the questions first, then scan the passage for exact answers.',
  },
  {
    id: 'eng_translation_guide',
    match: /(translation|translate|english\s+me\s+kaise\s+kahe|translat|अनुवाद|ट्रांसलेशन|इंग्लिश\s*में\s*कैसे\s*कहें|अंग्रेजी\s*में\s*क्या\s*कहेंगे)/i,
    hi: 'जी, Hindi से English Translation का आसान सूत्र है: **Subject + Helping Verb + Main Verb + Object**!\nकुछ उपयोगी उदाहरण:\n• मैं रोज़ पढ़ता हूँ। → I study every day.\n• वह कल दरभंगा जाएगा। → He will go to Darbhanga tomorrow.\n• हमें अपने बड़ों का सम्मान करना चाहिए। → We should respect our elders.\n• सूर्य पूर्व में उगता है। → The sun rises in the east.\n• क्या आप मेरी मदद कर सकते हैं? → Can you help me?\nअगर किसी खास हिंदी वाक्य का अनुवाद चाहिए, तो उसे लिखकर पूछिए—मैं तुरंत सरल अंग्रेज़ी बता दूँगी।',
    en: 'A simple rule for Hindi-to-English translation is: Subject + Helping Verb + Main Verb + Object.\nExamples:\n• मैं रोज़ पढ़ता हूँ। → I study every day.\n• वह कल जाएगा। → He will go tomorrow.\n• सूर्य पूर्व में उगता है। → The sun rises in the east.\nShare any short sentence you want translated and I will help right away!',
  },
  {
    id: 'eng_sentence_types',
    match: /(types?\s+of\s+sentences?|assertive|imperative|exclamatory|interrogative|वाक्य\s*के\s*प्रकार)/i,
    hi: 'जी, अर्थ के आधार पर English में वाक्य 4 मुख्य प्रकार के होते हैं:\n1. Assertive (साधारण कथन): She reads a book.\n2. Interrogative (प्रश्नवाचक): Where do you live?\n3. Imperative (आदेश/अनुरोध/सलाह): Please sit down. / Open the door.\n4. Exclamatory (विस्मयादिबोधक): What a beautiful flower!',
    en: 'By meaning, English has 4 main sentence types:\n1. Assertive (statements): She reads a book.\n2. Interrogative (questions): Where do you live?\n3. Imperative (commands/requests): Please sit down.\n4. Exclamatory (strong emotion): What a beautiful flower!',
  },
];

// Built-in quick bilingual dictionary for common student translations & word meanings
const QUICK_TRANSLATIONS: Array<{ match: RegExp; hi: string; en: string }> = [
  { match: /(मैं स्कूल जाता हूँ|मैं स्कूल जाता हूं|main school jata hu)/i, hi: 'जी, इसका सही अनुवाद होगा: "I go to school." (Simple Present Tense)', en: '"I go to school." (Simple Present Tense)' },
  { match: /(वह किताब पढ़ रहा है|vah kitab padh raha hai|wo kitab padh raha hai)/i, hi: 'जी, इसका अनुवाद होगा: "He is reading a book." (Present Continuous Tense)', en: '"He is reading a book." (Present Continuous Tense)' },
  { match: /(सूर्य पूर्व में उगता है|surya purva me ugta hai|suraj purab me ugta hai)/i, hi: 'जी, इसका अनुवाद होगा: "The sun rises in the east." (सार्वभौमिक सत्य हमेशा Simple Present में होता है।)', en: '"The sun rises in the east." (Universal truths always use Simple Present.)' },
  { match: /(ईमानदारी सबसे अच्छी नीति है|imandari sabse acchi niti hai)/i, hi: 'जी, इसका सही अनुवाद है: "Honesty is the best policy."', en: '"Honesty is the best policy."' },
  { match: /(मैं तुमसे सहमत हूँ|main aapse sahmat hu)/i, hi: 'जी, इसका अनुवाद है: "I agree with you."', en: '"I agree with you."' },
  { match: /(बारिश हो रही है|barish ho rahi hai)/i, hi: 'जी, इसका सही अनुवाद है: "It is raining."', en: '"It is raining."' },
  { match: /(क्या तुमने खाना खाया|kya tumne khana khaya)/i, hi: 'जी, इसका अनुवाद होगा: "Have you eaten food?" या "Did you have your meal?"', en: '"Have you eaten food?" or "Did you have your meal?"' },
  { match: /(मेरा नाम|mera naam)/i, hi: 'जी, इसे English में कहते हैं: "My name is [Your Name]."', en: 'In English, say: "My name is [Your Name]."' },
  { match: /(honest.*meaning|honest.*arth|ऑनेस्ट का अर्थ)/i, hi: 'जी, "Honest" का हिंदी अर्थ होता है **ईमानदार**। Synonym: Sincere, Truthful | Antonym: Dishonest (बेईमान)।', en: '"Honest" means truthful and sincere (ईमानदार). Synonym: Sincere | Antonym: Dishonest.' },
  { match: /(brave.*meaning|brave.*arth|ब्रेव का अर्थ)/i, hi: 'जी, "Brave" का अर्थ है **बहादुर / साहसी**। Synonym: Courageous | Antonym: Coward (कायर)।', en: '"Brave" means courageous (बहादुर). Synonym: Courageous | Antonym: Coward.' },
  { match: /(knowledge.*meaning|knowledge.*arth|नॉलेज का अर्थ)/i, hi: 'जी, "Knowledge" का अर्थ है **ज्ञान / जानकारी**। जैसे—Knowledge is power (ज्ञान ही शक्ति है)।', en: '"Knowledge" means information, understanding, and awareness (ज्ञान).' },
  { match: /(struggle.*meaning|struggle.*arth|स्ट्रगल का अर्थ)/i, hi: 'जी, "Struggle" का अर्थ है **संघर्ष करना / कठोर प्रयास करना**। हमारे कोचिंग का ध्येय भी है—"To Struggle, Take Success."', en: '"Struggle" means to make strong efforts against difficulty (संघर्ष करना).' },
];

export function matchEnglishEducationQuery(
  rawQuery: string,
  norm: string,
  lang: AssistantLang,
): EnglishMatchResult | null {
  const combined = `${rawQuery} ${norm}`;

  // 1. Complete Class 12 Prose & Poetry syllabus overview
  if (
    /(class\s*12|12th|बारहवीं|कक्षा\s*12).*(chapter|chapters|prose|poetry|poem|poems|syllabus|list|अध्याय|कविता|चैप्टर|सिलेबस|सूची)/i.test(
      combined,
    ) ||
    /(rainbow\s+part\s*(?:2|ii)|bihar\s+board\s+12th\s+english)/i.test(combined)
  ) {
    if (lang === 'en') {
      return {
        topicId: 'c12_syllabus_list',
        text: 'Class 12 English (Rainbow Part II) chapters:\n\nProse (11): Indian Civilization and Culture (Mahatma Gandhi), Bharat Is My Home (Dr. Zakir Husain), A Pinch of Snuff (Manohar Malgonkar), I Have a Dream (Martin Luther King, Jr.), Ideas That Have Helped Mankind (Bertrand Russell), The Artist (Shiga Naoya), A Child Is Born (Germaine Greer), How Free Is the Press (Dorothy L. Sayers), The Earth (H. E. Bates), India Through a Traveller’s Eyes (Pearl S. Buck), A Marriage Proposal (Anton Chekhov).\n\nPoetry (10): Sweetest Love I Do Not Goe (John Donne), Song of Myself (Walt Whitman), Now the Leaves Are Falling Fast (W. H. Auden), To Autumn (John Keats), An Epitaph (Walter de la Mare), The Soldier (Rupert Brooke), Macavity: The Mystery Cat (T. S. Eliot), Fire-Hymn (Keki N. Daruwalla), Snake (D. H. Lawrence), My Grandmother’s House (Kamala Das).\n\nAsk about any chapter or poem by name for a clear summary and key points!',
      };
    }
    return {
      topicId: 'c12_syllabus_list',
      text: 'जी, Class 12 English (Rainbow Part II) के मुख्य Chapters इस प्रकार हैं:\n\nProse (गद्य — 11):\n1. Indian Civilization and Culture — Mahatma Gandhi\n2. Bharat Is My Home — Dr. Zakir Husain\n3. A Pinch of Snuff — Manohar Malgonkar\n4. I Have a Dream — Martin Luther King, Jr.\n5. Ideas That Have Helped Mankind — Bertrand Russell\n6. The Artist — Shiga Naoya\n7. A Child Is Born — Germaine Greer\n8. How Free Is the Press — Dorothy L. Sayers\n9. The Earth — H. E. Bates\n10. India Through a Traveller’s Eyes — Pearl S. Buck\n11. A Marriage Proposal — Anton Chekhov\n\nPoetry (पद्य — 10):\n1. Sweetest Love I Do Not Goe — John Donne\n2. Song of Myself — Walt Whitman\n3. Now the Leaves Are Falling Fast — W. H. Auden\n4. To Autumn — John Keats\n5. An Epitaph — Walter de la Mare\n6. The Soldier — Rupert Brooke\n7. Macavity: The Mystery Cat — T. S. Eliot\n8. Fire-Hymn — Keki N. Daruwalla\n9. Snake — D. H. Lawrence\n10. My Grandmother’s House — Kamala Das\n\nआप किसी भी chapter या poem का नाम लिखकर उसका सारांश और महत्वपूर्ण बिंदु पूछ सकते हैं!',
    };
  }

  // 1.5 Specific Class 12 chapter Q&A (subjective, objective, character sketches) & Class 6–12 practice banks
  const qaHit = matchClass12AndEnglishQa(rawQuery, norm, lang);
  if (qaHit) {
    return qaHit;
  }

  // 2. Specific Class 12 chapter / poem lookup
  for (const ch of CLASS_12_CHAPTERS) {
    if (ch.match.test(combined)) {
      return {
        topicId: ch.id,
        text: lang === 'en' ? ch.en : ch.hi,
      };
    }
  }

  // 3. Common quick translations & vocabulary lookups
  for (const entry of QUICK_TRANSLATIONS) {
    if (entry.match.test(combined)) {
      return {
        topicId: 'eng_quick_translation',
        text: lang === 'en' ? entry.en : entry.hi,
      };
    }
  }

  // 4. Grammar, Writing Skills & Translation Guides
  for (const rule of GRAMMAR_RULES) {
    if (rule.match.test(combined)) {
      return {
        topicId: rule.id,
        text: lang === 'en' ? rule.en : rule.hi,
      };
    }
  }

  // 5. General English Grammar / Learning overview for Classes 6–12
  if (
    /(english\s+grammar|grammar\s+sikhe|grammar\s+topics?|class\s*(?:6|7|8|9|10|11)\s+english|इंग्लिश\s*ग्रामर|अंग्रेज़ी\s*व्याकरण|अंग्रेजी\s*व्याकरण|व्याकरण\s*सिखा|english\s+padh|english\s+seekh)/i.test(
      combined,
    )
  ) {
    return {
      topicId: 'eng_overview_6_12',
      text:
        lang === 'en'
          ? pickEnglishVariant(norm, [
              'I can help you learn English for Classes 6 to 12! Ask me about Tenses, Voice (Active/Passive), Narration, Articles, Prepositions, Parts of Speech, Modals, Subject-Verb Agreement, Degrees, Writing (Letter/Application/Essay/Summary), Translation, Vocabulary, or any Class 12 Prose/Poetry chapter.',
              'Happy to help with your English studies! You can ask grammar rules with examples (Tenses, Voice, Narration, Articles, Prepositions), translation tips, or summaries of any Class 12 English chapter.',
            ])
          : pickEnglishVariant(norm, [
              'जी बिल्कुल! मैं Class 6 से 12 तक English की पढ़ाई में आपकी मदद कर सकती हूँ। आप मुझसे Tenses, Active/Passive Voice, Narration, Articles, Prepositions, Parts of Speech, Modals, Vocabulary, Hindi–English Translation, Application/Letter/Essay, या Class 12 English के सभी Prose और Poetry chapters पूछ सकते हैं। बताइए, आज कौन-सा topic समझना है?',
              'अरे वाह, English सीखना बहुत आसान है! शुरुआत में आप Tenses, Parts of Speech या Articles पूछ सकते हैं, और अगर Class 12 में हैं तो किसी भी Chapter या Poem का नाम लिख दीजिए—मैं सरल शब्दों में पूरा सारांश और नियम समझा दूँगी।',
            ]),
    };
  }

  return null;
}

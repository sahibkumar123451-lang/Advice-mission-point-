import type { AssistantLang } from './assistantVoice';

interface StateCapitalEntry {
  keys: RegExp;
  nameHi: string;
  nameEn: string;
  capitalHi: string;
  capitalEn: string;
  noteHi?: string;
  noteEn?: string;
}

const entityRx = (alternates: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${alternates})(?![\\p{L}\\p{M}\\p{N}])`, 'iu');

const INDIAN_STATES_AND_UTS: StateCapitalEntry[] = [
  { keys: entityRx('bihar|बिहार'), nameHi: 'बिहार', nameEn: 'Bihar', capitalHi: 'पटना', capitalEn: 'Patna', noteHi: 'बिहार में कुल 38 जिले और 9 प्रमंडल हैं।', noteEn: 'Bihar has 38 districts and 9 divisions.' },
  { keys: entityRx('uttar\\s*pradesh|up|उत्तर\\s*प्रदेश|यूपी'), nameHi: 'उत्तर प्रदेश', nameEn: 'Uttar Pradesh', capitalHi: 'लखनऊ', capitalEn: 'Lucknow', noteHi: 'यह भारत का सबसे अधिक जनसंख्या वाला राज्य है (75 जिले)।', noteEn: 'It is India’s most populous state with 75 districts.' },
  { keys: entityRx('jharkhand|झारखंड|झारखण्ड'), nameHi: 'झारखंड', nameEn: 'Jharkhand', capitalHi: 'राँची', capitalEn: 'Ranchi' },
  { keys: entityRx('west\\s*bengal|bengal|पश्चिम\\s*बंगाल|बंगाल'), nameHi: 'पश्चिम बंगाल', nameEn: 'West Bengal', capitalHi: 'कोलकाता', capitalEn: 'Kolkata' },
  { keys: entityRx('maharashtra|महाराष्ट्र'), nameHi: 'महाराष्ट्र', nameEn: 'Maharashtra', capitalHi: 'मुंबई', capitalEn: 'Mumbai' },
  { keys: entityRx('rajasthan|राजस्थान'), nameHi: 'राजस्थान', nameEn: 'Rajasthan', capitalHi: 'जयपुर', capitalEn: 'Jaipur', noteHi: 'क्षेत्रफल के हिसाब से यह भारत का सबसे बड़ा राज्य है।', noteEn: 'It is India’s largest state by area.' },
  { keys: entityRx('madhya\\s*pradesh|mp|मध्य\\s*प्रदेश|एमपी'), nameHi: 'मध्य प्रदेश', nameEn: 'Madhya Pradesh', capitalHi: 'भोपाल', capitalEn: 'Bhopal' },
  { keys: entityRx('gujarat|गुजरात'), nameHi: 'गुजरात', nameEn: 'Gujarat', capitalHi: 'गांधीनगर', capitalEn: 'Gandhinagar' },
  { keys: entityRx('punjab|पंजाब'), nameHi: 'पंजाब', nameEn: 'Punjab', capitalHi: 'चंडीगढ़', capitalEn: 'Chandigarh' },
  { keys: entityRx('haryana|हरियाणा'), nameHi: 'हरियाणा', nameEn: 'Haryana', capitalHi: 'चंडीगढ़', capitalEn: 'Chandigarh' },
  { keys: entityRx('tamil\\s*nadu|तमिलनाडु'), nameHi: 'तमिलनाडु', nameEn: 'Tamil Nadu', capitalHi: 'चेन्नई', capitalEn: 'Chennai' },
  { keys: entityRx('karnataka|कर्नाटक'), nameHi: 'कर्नाटक', nameEn: 'Karnataka', capitalHi: 'बेंगलुरु', capitalEn: 'Bengaluru' },
  { keys: entityRx('kerala|केरल'), nameHi: 'केरल', nameEn: 'Kerala', capitalHi: 'तिरुवनंतपुरम', capitalEn: 'Thiruvananthapuram' },
  { keys: entityRx('andhra\\s*pradesh|आंध्र\\s*प्रदेश'), nameHi: 'आंध्र प्रदेश', nameEn: 'Andhra Pradesh', capitalHi: 'अमरावती', capitalEn: 'Amaravati' },
  { keys: entityRx('telangana|तेलंगाना'), nameHi: 'तेलंगाना', nameEn: 'Telangana', capitalHi: 'हैदराबाद', capitalEn: 'Hyderabad' },
  { keys: entityRx('odisha|orissa|ओडिशा|उड़ीसा'), nameHi: 'ओडिशा', nameEn: 'Odisha', capitalHi: 'भुवनेश्वर', capitalEn: 'Bhubaneswar' },
  { keys: entityRx('assam|असम'), nameHi: 'असम', nameEn: 'Assam', capitalHi: 'दिसपुर', capitalEn: 'Dispur' },
  { keys: entityRx('chhattisgarh|छत्तीसगढ़|छत्तीसगढ़'), nameHi: 'छत्तीसगढ़', nameEn: 'Chhattisgarh', capitalHi: 'रायपुर', capitalEn: 'Raipur' },
  { keys: entityRx('uttarakhand|उत्तराखंड|उत्तराखण्ड'), nameHi: 'उत्तराखंड', nameEn: 'Uttarakhand', capitalHi: 'देहरादून', capitalEn: 'Dehradun' },
  { keys: entityRx('himachal\\s*pradesh|हिमाचल\\s*प्रदेश'), nameHi: 'हिमाचल प्रदेश', nameEn: 'Himachal Pradesh', capitalHi: 'शिमला', capitalEn: 'Shimla' },
  { keys: entityRx('goa|गोवा'), nameHi: 'गोवा', nameEn: 'Goa', capitalHi: 'पणजी', capitalEn: 'Panaji', noteHi: 'क्षेत्रफल में यह भारत का सबसे छोटा राज्य है।', noteEn: 'It is India’s smallest state by area.' },
  { keys: entityRx('sikkim|सिक्किम'), nameHi: 'सिक्किम', nameEn: 'Sikkim', capitalHi: 'गंगटोक', capitalEn: 'Gangtok' },
  { keys: entityRx('arunachal\\s*pradesh|अरुणाचल\\s*प्रदेश'), nameHi: 'अरुणाचल प्रदेश', nameEn: 'Arunachal Pradesh', capitalHi: 'ईटानगर', capitalEn: 'Itanagar' },
  { keys: entityRx('manipur|मणिपुर'), nameHi: 'मणिपुर', nameEn: 'Manipur', capitalHi: 'इम्फाल', capitalEn: 'Imphal' },
  { keys: entityRx('meghalaya|मेघालय'), nameHi: 'मेघालय', nameEn: 'Meghalaya', capitalHi: 'शिलॉन्ग', capitalEn: 'Shillong' },
  { keys: entityRx('mizoram|मिज़ोरम|मिजोरम'), nameHi: 'मिज़ोरम', nameEn: 'Mizoram', capitalHi: 'आइजोल', capitalEn: 'Aizawl' },
  { keys: entityRx('nagaland|नागालैंड'), nameHi: 'नागालैंड', nameEn: 'Nagaland', capitalHi: 'कोहिमा', capitalEn: 'Kohima' },
  { keys: entityRx('tripura|त्रिपुरा'), nameHi: 'त्रिपुरा', nameEn: 'Tripura', capitalHi: 'अगरतला', capitalEn: 'Agartala' },
  { keys: entityRx('jammu\\s*(?:and|&)?\\s*kashmir|जम्मू\\s*(?:और|एवं)?\\s*कश्मीर'), nameHi: 'जम्मू और कश्मीर (केंद्र शासित प्रदेश)', nameEn: 'Jammu & Kashmir (UT)', capitalHi: 'श्रीनगर (ग्रीष्मकालीन) व जम्मू (शीतकालीन)', capitalEn: 'Srinagar (Summer) & Jammu (Winter)' },
  { keys: entityRx('ladakh|लद्दाख'), nameHi: 'लद्दाख (केंद्र शासित प्रदेश)', nameEn: 'Ladakh (UT)', capitalHi: 'लेह', capitalEn: 'Leh' },
  { keys: entityRx('delhi|दिल्ली'), nameHi: 'राष्ट्रीय राजधानी क्षेत्र दिल्ली', nameEn: 'NCT of Delhi', capitalHi: 'नई दिल्ली', capitalEn: 'New Delhi' },
  { keys: entityRx('puducherry|pondicherry|पुडुचेरी|पांडिचेरी'), nameHi: 'पुडुचेरी', nameEn: 'Puducherry', capitalHi: 'पुडुचेरी', capitalEn: 'Puducherry' },
  { keys: entityRx('andaman|nicobar|अंडमान|निकोबार'), nameHi: 'अंडमान और निकोबार द्वीप समूह', nameEn: 'Andaman & Nicobar Islands', capitalHi: 'श्री विजय पुरम (पोर्ट ब्लेयर)', capitalEn: 'Sri Vijaya Puram (Port Blair)' },
  { keys: entityRx('lakshadweep|लक्षद्वीप'), nameHi: 'लक्षद्वीप', nameEn: 'Lakshadweep', capitalHi: 'कवरत्ती', capitalEn: 'Kavaratti' },
  { keys: entityRx('dadra|nagar\\s*haveli|daman|diu|दादरा|दमन'), nameHi: 'दादरा और नगर हवेली तथा दमन और दीव', nameEn: 'Dadra & Nagar Haveli and Daman & Diu', capitalHi: 'दमन', capitalEn: 'Daman' },
];

interface CountryEntry {
  keys: RegExp;
  nameHi: string;
  nameEn: string;
  capitalHi: string;
  capitalEn: string;
  currencyHi: string;
  currencyEn: string;
}

const WORLD_COUNTRIES: CountryEntry[] = [
  { keys: entityRx('usa|america|united\\s*states|अमेरिका|संयुक्त\\s*राज्य'), nameHi: 'अमेरिका (USA)', nameEn: 'United States (USA)', capitalHi: 'वॉशिंगटन डी.सी.', capitalEn: 'Washington, D.C.', currencyHi: 'अमेरिकी डॉलर ($)', currencyEn: 'US Dollar ($)' },
  { keys: entityRx('uk|britain|england|united\\s*kingdom|ब्रिटेन|इंग्लैंड'), nameHi: 'यूनाइटेड किंगडम (ब्रिटेन)', nameEn: 'United Kingdom', capitalHi: 'लंदन', capitalEn: 'London', currencyHi: 'पाउंड स्टर्लिंग (£)', currencyEn: 'Pound Sterling (£)' },
  { keys: entityRx('japan|जापान'), nameHi: 'जापान', nameEn: 'Japan', capitalHi: 'टोक्यो', capitalEn: 'Tokyo', currencyHi: 'येन (¥)', currencyEn: 'Japanese Yen (¥)' },
  { keys: entityRx('china|चीन'), nameHi: 'चीन', nameEn: 'China', capitalHi: 'बीजिंग', capitalEn: 'Beijing', currencyHi: 'युआन / रेनमिनबी', currencyEn: 'Yuan / Renminbi' },
  { keys: entityRx('russia|रूस'), nameHi: 'रूस', nameEn: 'Russia', capitalHi: 'मॉस्को', capitalEn: 'Moscow', currencyHi: 'रूबल', currencyEn: 'Russian Ruble' },
  { keys: entityRx('france|फ्रांस'), nameHi: 'फ्रांस', nameEn: 'France', capitalHi: 'पेरिस', capitalEn: 'Paris', currencyHi: 'यूरो (€)', currencyEn: 'Euro (€)' },
  { keys: entityRx('germany|जर्मनी'), nameHi: 'जर्मनी', nameEn: 'Germany', capitalHi: 'बर्लिन', capitalEn: 'Berlin', currencyHi: 'यूरो (€)', currencyEn: 'Euro (€)' },
  { keys: entityRx('italy|इटली'), nameHi: 'इटली', nameEn: 'Italy', capitalHi: 'रोम', capitalEn: 'Rome', currencyHi: 'यूरो (€)', currencyEn: 'Euro (€)' },
  { keys: entityRx('nepal|नेपाल'), nameHi: 'नेपाल', nameEn: 'Nepal', capitalHi: 'काठमांडू', capitalEn: 'Kathmandu', currencyHi: 'नेपाली रुपया', currencyEn: 'Nepalese Rupee' },
  { keys: entityRx('bangladesh|बांग्लादेश'), nameHi: 'बांग्लादेश', nameEn: 'Bangladesh', capitalHi: 'ढाका', capitalEn: 'Dhaka', currencyHi: 'टका', currencyEn: 'Bangladeshi Taka' },
  { keys: entityRx('sri\\s*lanka|श्रीलंका|श्री\\s*लंका'), nameHi: 'श्रीलंका', nameEn: 'Sri Lanka', capitalHi: 'श्री जयवर्धनेपुरा कोट्टे (और कोलंबो)', capitalEn: 'Sri Jayawardenepura Kotte (and Colombo)', currencyHi: 'श्रीलंकाई रुपया', currencyEn: 'Sri Lankan Rupee' },
  { keys: entityRx('pakistan|पाकिस्तान'), nameHi: 'पाकिस्तान', nameEn: 'Pakistan', capitalHi: 'इस्लामाबाद', capitalEn: 'Islamabad', currencyHi: 'पाकिस्तानी रुपया', currencyEn: 'Pakistani Rupee' },
  { keys: entityRx('bhutan|भूटान'), nameHi: 'भूटान', nameEn: 'Bhutan', capitalHi: 'थिम्फू', capitalEn: 'Thimphu', currencyHi: 'न्गुल्ट्रम (Ngultrum)', currencyEn: 'Bhutanese Ngultrum' },
  { keys: entityRx('afghanistan|अफगानिस्तान'), nameHi: 'अफगानिस्तान', nameEn: 'Afghanistan', capitalHi: 'काबुल', capitalEn: 'Kabul', currencyHi: 'अफगानी', currencyEn: 'Afghan Afghani' },
  { keys: entityRx('australia|ऑस्ट्रेलिया'), nameHi: 'ऑस्ट्रेलिया', nameEn: 'Australia', capitalHi: 'कैनबरा', capitalEn: 'Canberra', currencyHi: 'ऑस्ट्रेलियाई डॉलर', currencyEn: 'Australian Dollar' },
  { keys: entityRx('canada|कनाडा'), nameHi: 'कनाडा', nameEn: 'Canada', capitalHi: 'ओटावा', capitalEn: 'Ottawa', currencyHi: 'कनाडाई डॉलर', currencyEn: 'Canadian Dollar' },
  { keys: entityRx('brazil|ब्राज़ील|ब्राजील'), nameHi: 'ब्राज़ील', nameEn: 'Brazil', capitalHi: 'ब्रासीलिया', capitalEn: 'Brasilia', currencyHi: 'रियल (Real)', currencyEn: 'Brazilian Real' },
  { keys: entityRx('uae|dubai|संयुक्त\\s*अरब\\s*अमीरात|दुबई'), nameHi: 'संयुक्त अरब अमीरात (UAE)', nameEn: 'United Arab Emirates (UAE)', capitalHi: 'अबू धाबी', capitalEn: 'Abu Dhabi', currencyHi: 'दिरहम (AED)', currencyEn: 'UAE Dirham (AED)' },
  { keys: entityRx('saudi\\s*arabia|सऊदी\\s*अरब'), nameHi: 'सऊदी अरब', nameEn: 'Saudi Arabia', capitalHi: 'रियाद', capitalEn: 'Riyadh', currencyHi: 'सऊदी रियाल', currencyEn: 'Saudi Riyal' },
  { keys: entityRx('south\\s*korea|दक्षिण\\s*कोरिया'), nameHi: 'दक्षिण कोरिया', nameEn: 'South Korea', capitalHi: 'सियोल', capitalEn: 'Seoul', currencyHi: 'वॉन (Won)', currencyEn: 'South Korean Won' },
  { keys: entityRx('singapore|सिंगापुर'), nameHi: 'सिंगापुर', nameEn: 'Singapore', capitalHi: 'सिंगापुर', capitalEn: 'Singapore', currencyHi: 'सिंगापुर डॉलर', currencyEn: 'Singapore Dollar' },
  { keys: entityRx('thailand|थाईलैंड'), nameHi: 'थाईलैंड', nameEn: 'Thailand', capitalHi: 'बैंकॉक', capitalEn: 'Bangkok', currencyHi: 'बहत (Baht)', currencyEn: 'Thai Baht' },
  { keys: entityRx('egypt|मिस्र'), nameHi: 'मिस्र (Egypt)', nameEn: 'Egypt', capitalHi: 'काहिरा (Cairo)', capitalEn: 'Cairo', currencyHi: 'मिस्र पाउंड', currencyEn: 'Egyptian Pound' },
  { keys: entityRx('south\\s*africa|दक्षिण\\s*अफ्रीका'), nameHi: 'दक्षिण अफ्रीका', nameEn: 'South Africa', capitalHi: 'प्रिटोरिया, केप टाउन और ब्लोमफोंटेन', capitalEn: 'Pretoria, Cape Town & Bloemfontein', currencyHi: 'रैंड (Rand)', currencyEn: 'South African Rand' },
  { keys: entityRx('switzerland|स्विट्जरलैंड'), nameHi: 'स्विट्जरलैंड', nameEn: 'Switzerland', capitalHi: 'बर्न', capitalEn: 'Bern', currencyHi: 'स्विस फ्रैंक', currencyEn: 'Swiss Franc' },
  { keys: entityRx('spain|स्पेन'), nameHi: 'स्पेन', nameEn: 'Spain', capitalHi: 'मैड्रिड', capitalEn: 'Madrid', currencyHi: 'यूरो (€)', currencyEn: 'Euro (€)' },
  { keys: entityRx('indonesia|इंडोनेशिया'), nameHi: 'इंडोनेशिया', nameEn: 'Indonesia', capitalHi: 'जकार्ता', capitalEn: 'Jakarta', currencyHi: 'इंडोनेशियाई रुपिया', currencyEn: 'Indonesian Rupiah' },
  { keys: entityRx('malaysia|मलेशिया'), nameHi: 'मलेशिया', nameEn: 'Malaysia', capitalHi: 'कुआलालंपुर', capitalEn: 'Kuala Lumpur', currencyHi: 'रिंग्गित', currencyEn: 'Malaysian Ringgit' },
  { keys: entityRx('turkey|तुर्की|तुर्किए'), nameHi: 'तुर्किए', nameEn: 'Turkey', capitalHi: 'अंकारा', capitalEn: 'Ankara', currencyHi: 'तुर्की लीरा', currencyEn: 'Turkish Lira' },
  { keys: entityRx('iran|ईरान'), nameHi: 'ईरान', nameEn: 'Iran', capitalHi: 'तेहरान', capitalEn: 'Tehran', currencyHi: 'ईरानी रियाल', currencyEn: 'Iranian Rial' },
  { keys: entityRx('israel|इज़राइल|इजरायल'), nameHi: 'इज़राइल', nameEn: 'Israel', capitalHi: 'यरूशलेम', capitalEn: 'Jerusalem', currencyHi: 'न्यू शेकेल', currencyEn: 'Israeli New Shekel' },
];

interface EncyclopediaFact {
  pattern: RegExp;
  hi: string;
  en: string;
}

const ENCYCLOPEDIA_FACTS: EncyclopediaFact[] = [
  // Bihar & Darbhanga Heritage
  {
    pattern: /(बिहार.{0,20}(?:कितने\s+जिले|जिला|प्रमंडल)|bihar.{0,20}(?:district|division))/i,
    hi: '🇮🇳 बिहार में कुल 38 जिले और 9 प्रमंडल (Divisions) हैं। क्षेत्रफल में पश्चिम चंपारण सबसे बड़ा और शिवहर सबसे छोटा जिला है, जबकि जनसंख्या में पटना सबसे बड़ा जिला है।',
    en: '🇮🇳 Bihar has 38 districts divided into 9 divisions. West Champaran is the largest district by area, Sheohar is the smallest, and Patna is the most populous.',
  },
  {
    pattern: /(?:दरभंगा|darbhanga).{0,25}(?:प्रसिद्ध|मशहूर|खास|विशेष|क्या\s+है|famous|heritage|special|मंदिर|किला|मखाना)/i,
    hi: '✨ दरभंगा (मिथिलांचल का हृदय) अपनी समृद्ध संस्कृति, दरभंगा राज, श्यामा माई मंदिर, ललित नारायण मिथिला विश्वविद्यालय, कामेश्वर सिंह संस्कृत विश्वविद्यालय, मिथिला पेंटिंग और मखाना (GI Tag) के लिए प्रसिद्ध है।',
    en: '✨ Darbhanga (the cultural heart of Mithila) is famous for Darbhanga Raj, Shyama Mai Temple, LNMU, Kameshwar Singh Sanskrit University, Mithila painting, and GI-tagged Makhana.',
  },
  // India General Facts
  {
    pattern: /(?:भारत|india).{0,20}(?:कितने\s+राज्य|कितने\s+केंद्र\s*शासित|states\s+and\s+uts|how\s+many\s+states)/i,
    hi: '🇮🇳 वर्तमान में भारत में कुल 28 राज्य और 8 केंद्र शासित प्रदेश (Union Territories) हैं।',
    en: '🇮🇳 India currently has 28 States and 8 Union Territories.',
  },
  {
    pattern: /(?:भारत\s+का\s+संविधान|संविधान\s+कब\s+लागू|constitution\s+of\s+india|dr\.?\s*ambedkar|अंबेडकर|भीमराव)/i,
    hi: '⚖️ भारतीय संविधान के जनक डॉ. भीमराव अंबेडकर हैं। संविधान को 26 नवंबर 1949 को अपनाया गया और 26 जनवरी 1950 को लागू किया गया। मूल अधिकारों (Fundamental Rights) की संख्या 6 है।',
    en: '⚖️ Dr. B.R. Ambedkar is the Father of the Indian Constitution. It was adopted on 26 November 1949 and came into force on 26 January 1950. It guarantees 6 Fundamental Rights.',
  },
  {
    pattern: /(?:मौलिक\s+अधिकार|fundamental\s+rights)/i,
    hi: '⚖️ भारतीय संविधान में 6 मौलिक अधिकार हैं: 1) समता का अधिकार, 2) स्वतंत्रता का अधिकार, 3) शोषण के विरुद्ध अधिकार, 4) धार्मिक स्वतंत्रता का अधिकार, 5) संस्कृति व शिक्षा का अधिकार, 6) संवैधानिक उपचारों का अधिकार (अनुच्छेद 12–35)।',
    en: '⚖️ India has 6 Fundamental Rights (Articles 12–35): Equality, Freedom, Against Exploitation, Freedom of Religion, Cultural & Educational Rights, and Constitutional Remedies.',
  },
  {
    pattern: /(?:1857|मंगल\s*पांडे|mangal\s*pandey|आज़ादी|independence\s*day|असहयोग|दांडी\s*मार्च|quit\s*india)/i,
    hi: '🇮🇳 भारत के स्वतंत्रता संग्राम के प्रमुख मील के पत्थर: 1857 की क्रांति (मंगल पांडे, रानी लक्ष्मीबाई), 1920 असहयोग आंदोलन, 1930 दांडी यात्रा (महात्मा गांधी), 1942 भारत छोड़ो आंदोलन और 15 अगस्त 1947 को आज़ादी।',
    en: '🇮🇳 Key milestones of India’s freedom struggle include the 1857 Revolt (Mangal Pandey, Rani Lakshmibai), Non-Cooperation (1920), Dandi March (1930), Quit India Movement (1942), and Independence on 15 August 1947.',
  },
  // Chemistry Formulas & pH
  {
    pattern: /(?:पानी\s+का\s+(?:सूत्र|फार्मूला)|जल\s+का\s+सूत्र|formula\s+of\s+water|h2o)/i,
    hi: '💧 शुद्ध पानी (जल) का रासायनिक सूत्र H₂O है और इसका pH मान 7 (उदासीन) होता है।',
    en: '💧 The chemical formula of water is H₂O, and pure water has a neutral pH of 7.',
  },
  {
    pattern: /(?:नमक\s+का\s+(?:सूत्र|फार्मूला)|साधारण\s+नमक|formula\s+of\s+salt|nacl)/i,
    hi: '🧪 साधारण नमक (सोडियम क्लोराइड) का रासायनिक सूत्र NaCl है।',
    en: '🧪 Common salt (Sodium Chloride) has the chemical formula NaCl.',
  },
  {
    pattern: /(?:सल्फ्यूरिक\s+अम्ल|तेजाब|sulfuric\s+acid|h2so4|किंग\s+ऑफ\s+केमिकल्स)/i,
    hi: '🧪 सल्फ्यूरिक अम्ल (Sulfuric Acid) का रासायनिक सूत्र H₂SO₄ है। इसे रसायनों का राजा भी कहा जाता है।',
    en: '🧪 Sulfuric Acid has the chemical formula H₂SO₄ and is often called the King of Chemicals.',
  },
  {
    pattern: /(?:बेकिंग\s+सोडा|खाने\s+का\s+सोडा|baking\s+soda|धोवन\s+सोडा|washing\s+soda|nahco3)/i,
    hi: '🧪 बेकिंग सोडा (खाने का सोडा) का सूत्र NaHCO₃ है और धोवन सोडा (Washing Soda) का सूत्र Na₂CO₃·10H₂O है।',
    en: '🧪 Baking soda is NaHCO₃ (Sodium Bicarbonate) and Washing soda is Na₂CO₃·10H₂O (Sodium Carbonate).',
  },
  {
    pattern: /(?:ग्लूकोज|glucose|मीथेन|methane|ओजोन|ozone|ph\s+मान|ph\s+value|रक्त\s+का\s+ph)/i,
    hi: '🧪 प्रमुख रासायनिक तथ्य: ग्लूकोज = C₆H₁₂O₆, कार्बन डाइऑक्साइड = CO₂, मीथेन = CH₄, ओज़ोन = O₃, अमोनिया = NH₃। मानव रक्त का pH 7.4 (हल्का क्षारीय) होता है।',
    en: '🧪 Key formulas & pH: Glucose = C₆H₁₂O₆, CO₂, Methane = CH₄, Ozone = O₃, Ammonia = NH₃. Human blood pH is 7.4 (slightly alkaline).',
  },
  // Physics SI Units & Laws
  {
    pattern: /(?:si\s*मात्रक|si\s*unit|बल\s+का\s+मात्रक|शक्ति\s+का\s+मात्रक|ऊर्जा\s+का\s+मात्रक|प्रतिरोध\s+का\s+मात्रक|न्यूटन|वाट|जूल)/i,
    hi: '🔬 प्रमुख SI मात्रक: बल = न्यूटन (N), कार्य/ऊर्जा = जूल (J), शक्ति = वाट (W), विद्युत धारा = एम्पियर (A), विभवांतर = वोल्ट (V), प्रतिरोध = ओम (Ω), दाब = पास्कल (Pa), आवृत्ति = हर्ट्ज़ (Hz)।',
    en: '🔬 Key SI Units: Force = Newton (N), Work/Energy = Joule (J), Power = Watt (W), Current = Ampere (A), Voltage = Volt (V), Resistance = Ohm (Ω), Pressure = Pascal (Pa), Frequency = Hertz (Hz).',
  },
  // Human Body & Biology
  {
    pattern: /(?:मानव\s+शरीर|मनुष्य.{0,15}हड्डि|कितनी\s+हड्डी|human\s+body|bones\s+in|सबसे\s+बड़ी\s+हड्डी|सबसे\s+छोटी\s+हड्डी|सबसे\s+बड़ी\s+ग्रंथि|रक्त\s+समूह|blood\s+group)/i,
    hi: '🧬 मानव शरीर के तथ्य: वयस्क शरीर में 206 हड्डियाँ होती हैं। सबसे बड़ी हड्डी फीमर (जाँघ) और सबसे छोटी स्टेपीज (कान) है। हृदय 4 कक्षों का होता है (~72 बार/मिनट)। सबसे बड़ी ग्रंथि यकृत (Liver) है। Blood Group O− सर्वदाता और AB+ सर्वग्राही होता है।',
    en: '🧬 Human Body Facts: An adult has 206 bones. Femur (thigh) is the longest bone and Stapes (ear) is the smallest. The heart has 4 chambers (~72 bpm). Liver is the largest gland. O− is universal donor and AB+ is universal recipient.',
  },
  {
    pattern: /(?:विटामिन|vitamin|रतौंधी|बेरीबेरी|स्कर्वी|रिकेट्स)/i,
    hi: '🥗 विटामिन और कमी से रोग: विटामिन A (रतौंधी), विटामिन B₁ (बेरी-बेरी), विटामिन C (स्कर्वी), विटामिन D (रिकेट्स/सूखा रोग), विटामिन K (रक्त का थक्का न जमना)।',
    en: '🥗 Vitamins & Deficiency Diseases: Vitamin A (Night blindness), B₁ (Beriberi), C (Scurvy), D (Rickets), and K (Delayed blood clotting).',
  },
  // Inventors & Scientists
  {
    pattern: /(?:खोज\s+किसने|आविष्कार\s+किसने|who\s+invented|who\s+discovered|बल्ब\s+का|टेलीफोन\s+का|कंप्यूटर\s+का\s+जनक|सी\.?\s*वी\.?\s*रमन|ए\.?\s*पी\.?\s*जे)/i,
    hi: '💡 प्रमुख वैज्ञानिक व खोजें: बल्ब — थॉमस एडिसन, टेलीफोन — ग्राहम बेल, कंप्यूटर के जनक — चार्ल्स बैबेज, गुरुत्वाकर्षण — न्यूटन, सापेक्षता — आइंस्टीन, पेनिसिलिन — अलेक्जेंडर फ्लेमिंग, रमन प्रभाव — डॉ. सी.वी. रमन, भारत के मिसाइल मैन — डॉ. ए.पी.जे. अब्दुल कलाम।',
    en: '💡 Famous Inventors & Scientists: Light Bulb — Thomas Edison, Telephone — Alexander Graham Bell, Father of Computer — Charles Babbage, Gravity — Isaac Newton, Relativity — Einstein, Penicillin — Fleming, Raman Effect — C.V. Raman, Missile Man of India — Dr. A.P.J. Abdul Kalam.',
  },
  // Tech Full Forms
  {
    pattern: /(?:full\s*form|फुल\s*फॉर्म|cpu|ram|rom|html|http|url|ups|upi|gps|sim|wifi|wi-fi|otp|atm|gst)\s*(?:क्या|का\s+मतलब|stands\s+for|mean|full\s*form|फुल\s*फॉर्म)?/i,
    hi: '💻 प्रमुख तकनीकी Full Forms: CPU = Central Processing Unit, RAM = Random Access Memory, ROM = Read Only Memory, HTML = HyperText Markup Language, HTTP = HyperText Transfer Protocol, URL = Uniform Resource Locator, UPI = Unified Payments Interface, OTP = One-Time Password, GPS = Global Positioning System, PDF = Portable Document Format.',
    en: '💻 Common Tech Full Forms: CPU = Central Processing Unit, RAM = Random Access Memory, ROM = Read Only Memory, HTML = HyperText Markup Language, HTTP = HyperText Transfer Protocol, URL = Uniform Resource Locator, UPI = Unified Payments Interface, OTP = One-Time Password, GPS = Global Positioning System, PDF = Portable Document Format.',
  },
  // Important Days & Sports
  {
    pattern: /(?:शिक्षक\s+दिवस|teacher'?s\s+day|बाल\s+दिवस|children'?s\s+day|योग\s+दिवस|yoga\s+day|पर्यावरण\s+दिवस|environment\s+day|बिहार\s+दिवस|bihar\s+diwas)/i,
    hi: '📅 प्रमुख दिवस: 26 जनवरी (गणतंत्र दिवस), 22 मार्च (बिहार दिवस व जल दिवस), 5 जून (विश्व पर्यावरण दिवस), 21 जून (अंतर्राष्ट्रीय योग दिवस), 15 अगस्त (स्वतंत्रता दिवस), 5 सितंबर (शिक्षक दिवस), 2 अक्टूबर (गांधी जयंती), 14 नवंबर (बाल दिवस)।',
    en: '📅 Key National & World Days: Jan 26 (Republic Day), Mar 22 (Bihar Diwas & Water Day), Jun 5 (World Environment Day), Jun 21 (Yoga Day), Aug 15 (Independence Day), Sep 5 (Teachers’ Day), Oct 2 (Gandhi Jayanti), Nov 14 (Children’s Day).',
  },
  {
    pattern: /(?:क्रिकेट.{0,15}खिलाड़ी|cricket.{0,15}players|शतरंज.{0,15}खाने|chess.{0,15}squares|मेजर\s+ध्यानचंद|bharat\s+ratna|भारत\s+रत्न)/i,
    hi: '🏆 खेल व सम्मान: क्रिकेट, हॉकी और फुटबॉल में प्रति टीम 11 खिलाड़ी होते हैं। शतरंज (Chess) की बिसात में 64 खाने होते हैं। मेजर ध्यानचंद को "हॉकी का जादूगर" कहा जाता है (29 अगस्त राष्ट्रीय खेल दिवस)। भारत का सर्वोच्च नागरिक सम्मान "भारत रत्न" है।',
    en: '🏆 Sports & Awards: Cricket, Hockey & Football each have 11 players per team. A chessboard has 64 squares. Major Dhyan Chand is known as the Wizard of Hockey (Aug 29: National Sports Day). Bharat Ratna is India’s highest civilian award.',
  },
];

/**
 * Pure-JS comprehensive offline encyclopedia for Indian States/UTs, World Capitals/Currencies,
 * Bihar & Darbhanga GK, Science formulas/SI units/Human body, History/Polity, Tech & Sports.
 */
export function matchEncyclopediaKnowledge(
  rawQuery: string,
  norm: string,
  lang: AssistantLang,
): string | null {
  const combined = `${rawQuery} ${norm}`;

  // Avoid catching coaching-specific queries
  if (/(advice|एडवाइस|coaching|कोचिंग|surendra|सुरेंद्र|hariom|हरिओम|ramauli|रामौली|fees|फीस|admission|एडमिशन)/i.test(combined)) {
    return null;
  }

  // 1. Curated encyclopedic patterns
  for (const fact of ENCYCLOPEDIA_FACTS) {
    if (fact.pattern.test(combined)) {
      return lang === 'en' ? fact.en : fact.hi;
    }
  }

  // 2. Indian States & UTs Capitals
  const asksCapitalOrState =
    /(?:capital|राजधानी|rajdhani|rajdani|state|राज्य|मुख्यमंत्री|जिला|district|के\s+बारे\s+में|about|kahan|कहाँ)/i.test(
      combined,
    );
  if (asksCapitalOrState) {
    for (const st of INDIAN_STATES_AND_UTS) {
      if (st.keys.test(combined)) {
        const extra = lang === 'en' ? (st.noteEn ? ` ${st.noteEn}` : '') : (st.noteHi ? ` ${st.noteHi}` : '');
        return lang === 'en'
          ? `🇮🇳 The capital of ${st.nameEn} is ${st.capitalEn}.${extra}`
          : `🇮🇳 ${st.nameHi} की राजधानी ${st.capitalHi} है।${extra}`;
      }
    }
  }

  // 3. World Countries Capitals & Currencies
  const asksCountryInfo =
    /(?:capital|राजधानी|rajdhani|rajdani|currency|मुद्रा|पैसा|देश|country|about|के\s+बारे\s+में)/i.test(
      combined,
    );
  if (asksCountryInfo) {
    for (const c of WORLD_COUNTRIES) {
      if (c.keys.test(combined)) {
        return lang === 'en'
          ? `🌍 The capital of ${c.nameEn} is ${c.capitalEn}, and its currency is ${c.currencyEn}.`
          : `🌍 ${c.nameHi} की राजधानी ${c.capitalHi} है और यहाँ की मुद्रा ${c.currencyHi} है।`;
      }
    }
  }

  return null;
}

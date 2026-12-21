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
  // ==================== EXPANDED HISTORY (इतिहास) ====================
  {
    pattern: /(?:सिंधु\s*घाटी|हड़प्पा|मोहनजोदड़ो|indus\s*valley|harappa|mohenjo)/i,
    hi: '🏺 सिंधु घाटी सभ्यता (हड़प्पा सभ्यता, लगभग 2500–1750 ई.पू.) भारत की सबसे प्राचीन शहरी सभ्यता थी। हड़प्पा की खोज 1921 में दयाराम साहनी और मोहनजोदड़ो की खोज 1922 में राखालदास बनर्जी ने की। लोथल प्रमुख बंदरगाह था और कालीबंगा से जूते हुए खेत के प्रमाण मिले।',
    en: '🏺 The Indus Valley (Harappan) Civilization (~2500–1750 BCE) was South Asia’s earliest urban civilization—Harappa was excavated by Daya Ram Sahni (1921) and Mohenjo-daro by R. D. Banerji (1922), famous for planned drainage and the Great Bath.',
  },
  {
    pattern: /(?:बौद्ध\s*धर्म|गौतम\s*बुद्ध|buddhism|gautam\s*buddha|महावीर|जैन\s*धर्म|jainism)/i,
    hi: '☸️ बौद्ध धर्म के संस्थापक गौतम बुद्ध (जन्म: लुम्बिनी 563 ई.पू., ज्ञान प्राप्ति: बोधगया, प्रथम उपदेश: सारनाथ, महापरिनिर्वाण: कुशीनगर) थे। जैन धर्म के 24वें एवं अंतिम तीर्थंकर भगवान महावीर (जन्म: कुंडग्राम, वैशाली, बिहार) थे।',
    en: '☸️ Buddhism was founded by Gautama Buddha (born Lumbini, attained enlightenment at Bodh Gaya, first sermon at Sarnath). Lord Mahavira (born near Vaishali, Bihar) was the 24th Tirthankara of Jainism.',
  },
  {
    pattern: /(?:मौर्य\s*वंश|चंद्रगुप्त\s*मौर्य|चाणक्य|कौटिल्य|अर्थशास्त्र|सम्राट\s*अशोक|maurya|ashoka|chanakya|गुप्त\s*वंश|स्वर्ण\s*युग)/i,
    hi: '🏛️ मौर्य साम्राज्य की स्थापना चंद्रगुप्त मौर्य ने चाणक्य (कौटिल्य) की सहायता से की, जिनकी प्रसिद्ध पुस्तक "अर्थशास्त्र" है। सम्राट अशोक ने 261 ई.पू. में कलिंग युद्ध के बाद अहिंसा व धम्म अपनाया (सत्यार्थ प्रतीक अशोक स्तंभ सारनाथ से लिया गया)। वहीं गुप्त काल को भारतीय इतिहास का "स्वर्ण युग" कहा जाता है।',
    en: '🏛️ Chandragupta Maurya founded the Mauryan Empire with Chanakya (author of Arthashastra). Emperor Ashoka embraced peace after the Kalinga War (261 BCE); India’s National Emblem comes from his Sarnath Lion Capital. The Gupta era is called India’s Golden Age.',
  },
  {
    pattern: /(?:पानीपत|panipat|मुगल|बाबर|अकबर|बक्सर\s*का\s*युद्ध|प्लासी\s*का\s*युद्ध|battle\s*of\s*plassey|battle\s*of\s*buxar)/i,
    hi: '⚔️ प्रमुख ऐतिहासिक युद्ध: पानीपत का प्रथम युद्ध (1526, बाबर ने इब्राहिम लोदी को हराकर मुगल वंश की नींव रखी), द्वितीय युद्ध (1556, अकबर), तृतीय युद्ध (1761)। भारत में अंग्रेजी सत्ता की शुरुआत प्लासी के युद्ध (1757) और बक्सर के युद्ध (1764) से हुई।',
    en: '⚔️ Landmark Indian battles: First Battle of Panipat (1526, Babur founded the Mughal Empire), Second (1556, Akbar), Third (1761). British dominance began after the Battle of Plassey (1757) and Battle of Buxar (1764).',
  },
  {
    pattern: /(?:चंपारण\s*सत्याग्रह|champaran|जलियांवाला\s*बाग|jallianwala|भगत\s*सिंह|सुभाष\s*चंद्र\s*बोस|जय\s*हिंद|करो\s*या\s*मरो|लौह\s*पुरुष|सरदार\s*पटेल)/i,
    hi: '🇮🇳 स्वतंत्रता आंदोलन के अमर नायक व घटनाएँ: 1917 का चंपारण सत्याग्रह (बिहार में गांधीजी का पहला सत्याग्रह), 13 अप्रैल 1919 को जलियांवाला बाग हत्याकांड, भगत सिंह का नारा "इंकलाब जिंदाबाद", सुभाष चंद्र बोस के नारे "जय हिंद" व "दिल्ली चलो", गांधीजी का "करो या मरो" (1942), और भारत के लौह पुरुष सरदार वल्लभभाई पटेल।',
    en: '🇮🇳 Freedom movement highlights: 1917 Champaran Satyagraha (Gandhiji’s first satyagraha, in Bihar), Jallianwala Bagh (13 Apr 1919), Bhagat Singh (“Inquilab Zindabad”), Subhas Chandra Bose (“Jai Hind”), Quit India (“Do or Die”, 1942), and Sardar Patel (Iron Man of India).',
  },
  // ==================== EXPANDED BIHAR & INDIA GK ====================
  {
    pattern: /(?:बिहार\s*के\s*प्रथम|बिहार\s*का\s*राजकीय|बिहार\s*की\s*सीमा|वीर\s*कुंवर\s*सिंह|जयप्रकाश\s*नारायण|कर्पूरी\s*ठाकुर|विद्यापति|मखाना|लिट्टी\s*चोखा|छठ)/i,
    hi: '🏞️ बिहार विशेष GK: बिहार की स्थापना 22 मार्च 1912 को हुई। राजकीय भाषा हिंदी (दूसरी उर्दू), राजकीय पशु बैल, पक्षी गौरैया, वृक्ष पीपल और पुष्प गेंदा है। बिहार के प्रथम मुख्यमंत्री श्रीकृष्ण सिंह थे। 1857 के महानायक बाबू वीर कुंवर सिंह, लोकनायक जयप्रकाश नारायण, जननायक कर्पूरी ठाकुर और महाकवि विद्यापति बिहार व मिथिला के गौरव हैं। प्रमुख पर्व छठ महापर्व है।',
    en: '🏞️ Bihar GK: Formed on 22 March 1912; State tree: Peepal, bird: House Sparrow, flower: Marigold, animal: Ox. First CM was Dr. Sri Krishna Sinha. Icons include Veer Kunwar Singh (1857), Jayaprakash Narayan, Karpoori Thakur, and Mithila poet Vidyapati.',
  },
  {
    pattern: /(?:सौर\s*मंडल|सौरमंडल|solar\s*system|सबसे\s*छोटा\s*ग्रह|सबसे\s*चमकीला\s*ग्रह|भोर\s*का\s*तारा|पृथ्वी\s*की\s*बहन|शनि\s*ग्रह|सूर्य\s*से\s*दूरी|8\s*ग्रह)/i,
    hi: '🪐 सौरमंडल (8 ग्रह सूर्य से दूरी के क्रम में): बुध, शुक्र, पृथ्वी, मंगल, बृहस्पति, शनि, अरुण, वरुण। बुध सबसे छोटा व सूर्य के सबसे निकट ग्रह है; शुक्र सबसे गर्म व चमकीला ग्रह है ("भोर/साँझ का तारा" व "पृथ्वी की बहन"); पृथ्वी नीला ग्रह है; मंगल लाल ग्रह है; बृहस्पति सबसे बड़ा ग्रह है और शनि के चारों ओर सुंदर वलय (Rings) हैं।',
    en: '🪐 Solar System (8 planets from the Sun): Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune. Mercury is smallest/closest; Venus is hottest/brightest (“Morning Star”); Earth is the Blue Planet; Mars is the Red Planet; Jupiter is largest; Saturn has prominent rings.',
  },
  {
    pattern: /(?:पृथ्वी\s*की\s*परतें|वायुमंडल\s*की\s*परतें|atmosphere\s*layers|क्षोभमंडल|समतापमंडल|ओजोन\s*परत|ग्रीनहाउस|भूकंप|रिक्टर\s*स्केल)/i,
    hi: '🌍 पृथ्वी और वायुमंडल: पृथ्वी की तीन परतें हैं—भूपर्पटी (Crust), मेंटल (Mantle) और क्रोड (Core)। वायुमंडल में 78% नाइट्रोजन, 21% ऑक्सीजन और 0.03% CO₂ है। क्षोभमंडल में मौसम व वर्षा होती है, समतापमंडल में ओजोन परत (O₃) पराबैंगनी किरणों से बचाती है। भूकंप की तीव्रता रिक्टर स्केल (सिस्मोग्राफ) से नापी जाती है।',
    en: '🌍 Earth & Atmosphere: Earth has three layers (Crust, Mantle, Core). Air is ~78% Nitrogen, 21% Oxygen, 0.03% CO₂. Weather occurs in the Troposphere, while the Stratosphere holds the protective Ozone layer. Earthquakes are measured on a Seismograph / Richter scale.',
  },
  {
    pattern: /(?:कर्क\s*रेखा|tropic\s*of\s*cancer|भारत\s*की\s*सबसे\s*लंबी|भारत\s*की\s*सबसे\s*बड़ी\s*झील|चिल्का|वूलर|हीराकुंड|भाखड़ा\s*नांगल|सुंदरबन|काजीरंगा)/i,
    hi: '🗺️ भारत का भूगोल: कर्क रेखा भारत के 8 राज्यों (गुजरात, राजस्थान, म.प्र., छत्तीसगढ़, झारखंड, प. बंगाल, त्रिपुरा, मिजोरम) से गुजरती है। सबसे ऊँची चोटी कंचनजंगा, सबसे बड़ा डेल्टा सुंदरबन, सबसे बड़ी खारे पानी की झील चिल्का (ओडिशा), मीठे पानी की झील वूलर (जम्मू-कश्मीर), एक सींग वाला गैंडा काजीरंगा (असम) और वाल्मीकि टाइगर रिजर्व बिहार (पश्चिम चंपारण) में है।',
    en: '🗺️ Indian Geography: The Tropic of Cancer passes through 8 Indian states. Highlights: Sundarbans (largest delta), Chilika (largest brackish lagoon), Wular (largest freshwater lake), Kaziranga (one-horned rhino), and Valmiki Tiger Reserve in Bihar.',
  },
  // ==================== EXPANDED POLITY & CONSTITUTION ====================
  {
    pattern: /(?:मौलिक\s*कर्तव्य|fundamental\s*duties|अनुच्छेद\s*370|अनुच्छेद\s*21|शिक्षा\s*का\s*अधिकार|पंचायती\s*राज|panchayati\s*raj|मतदान\s*की\s*आयु|voting\s*age|राष्ट्रपति.*आयु|प्रधानमंत्री.*आयु)/i,
    hi: '⚖️ भारतीय राजव्यवस्था: मूल संविधान में 395 अनुच्छेद व 8 अनुसूचियाँ थीं (अब 12 अनुसूचियाँ हैं)। भारत में 11 मौलिक कर्तव्य (भाग 4क, अनुच्छेद 51क) हैं। मतदान की न्यूनतम आयु 18 वर्ष, लोकसभा/विधानसभा सदस्य के लिए 25 वर्ष, राज्यसभा के लिए 30 वर्ष और राष्ट्रपति/राज्यपाल के लिए 35 वर्ष है। त्रिस्तरीय पंचायती राज (73वाँ संशोधन) की शुरुआत राजस्थान (नागौर, 1959) से हुई।',
    en: '⚖️ Indian Polity: Voting age is 18; minimum age is 25 for Lok Sabha/MLA, 30 for Rajya Sabha, and 35 for President/Governor. There are 11 Fundamental Duties (Art 51A) and 12 Schedules. Panchayati Raj was institutionalized via the 73rd Amendment.',
  },
  // ==================== EXPANDED PHYSICS, CHEMISTRY & BIOLOGY ====================
  {
    pattern: /(?:प्रकाश\s*का\s*वेग|speed\s*of\s*light|ध्वनि\s*की\s*चाल|speed\s*of\s*sound|अवतल\s*दर्पण|उत्तल\s*दर्पण|concave|convex|लेंस\s*की\s*क्षमता|डायोप्टर|diopter|आर्किमिडीज|विद्युत\s*बल्ब|फ्यूज)/i,
    hi: '🔦 भौतिक विज्ञान तथ्य: निर्वात में प्रकाश की चाल 3 × 10⁸ मीटर/सेकंड होती है। वायु में ध्वनि की चाल ~332 मीटर/सेकंड है (ध्वनि निर्वात में नहीं चल सकती)। अवतल दर्पण गाड़ियों की हेडलाइट/दांतों के डॉक्टर उपयोग करते हैं, जबकि उत्तल दर्पण वाहनों के साइड मिरर में प्रयोग होता है। लेंस की क्षमता का मात्रक डायोप्टर (D) है, और बल्ब का फिलामेंट टंगस्टन का बना होता है।',
    en: '🔦 Physics Essentials: Speed of light in vacuum is 3×10⁸ m/s; sound in air is ~332 m/s (cannot travel in vacuum). Concave mirrors serve headlights/dentists; convex mirrors serve vehicle rear-view mirrors. Lens power unit is Dioptre (D), and bulb filaments use Tungsten.',
  },
  {
    pattern: /(?:प्रोटॉन|न्यूट्रॉन|इलेक्ट्रॉन|proton|neutron|electron|परमाणु\s*संख्या|पारा|mercury|सोडियम|ब्रोमीन|हीरा|ग्रेफाइट|प्लास्टर\s*ऑफ\s*पेरिस|विरंजक\s*चूर्ण|bleaching\s*powder|अमलगम|पीतल|कांसा)/i,
    hi: '⚛️ रसायन विज्ञान विशेष: इलेक्ट्रॉन की खोज जे.जे. थॉमसन, प्रोटॉन की रदरफोर्ड/गोल्डस्टीन और न्यूट्रॉन की चैडविक ने की। पारा (Hg) एकमात्र द्रव धातु है और ब्रोमीन (Br) द्रव अधातु है। हीरा व ग्रेफाइट कार्बन के अपरूप हैं (हीरा सबसे कठोर प्राकृतिक पदार्थ है)। पीतल = तांबा + जस्ता; कांसा = तांबा + टिन। प्लास्टर ऑफ पेरिस का सूत्र CaSO₄·½H₂O और विरंजक चूर्ण का CaOCl₂ है।',
    en: '⚛️ Chemistry Essentials: Electron (J.J. Thomson), Proton (Goldstein/Rutherford), Neutron (Chadwick). Mercury is the only liquid metal; Bromine is a liquid non-metal. Diamond & Graphite are Carbon allotropes. Brass = Cu+Zn, Bronze = Cu+Sn, Plaster of Paris = CaSO₄·½H₂O.',
  },
  {
    pattern: /(?:रक्तचाप|ब्लड\s*प्रेशर|blood\s*pressure|इंसुलिन|insulin|मधुमेह|diabetes|मलेरिया|malaria|डेंगू|dengue|हीमोग्लोबिन|hemoglobin|राइबोसोम|लाइसोसोम|dna|rna)/i,
    hi: '🩺 जीव विज्ञान व स्वास्थ्य: सामान्य रक्तचाप (BP) 120/80 mmHg होता है। रक्त का लाल रंग हीमोग्लोबिन (लोहा) के कारण होता है। इंसुलिन की कमी से मधुमेह (Diabetes) होता है। मादा एनोफिलीज मच्छर से मलेरिया और एडीज मच्छर से डेंगू फैलता है। राइबोसोम को "प्रोटीन की फैक्ट्री", लाइसोसोम को "आत्महत्या की थैली" और DNA की खोज वाटसन व क्रिक के मॉडल से प्रसिद्ध हुई।',
    en: '🩺 Biology & Health: Normal human BP is 120/80 mmHg. Hemoglobin (iron) gives blood its red color. Insulin deficiency causes diabetes. Female Anopheles spreads malaria; Aedes spreads dengue. Ribosomes synthesize proteins; Mitochondria generate ATP energy.',
  },
  // ==================== MATHS FORMULAS & GEOMETRY ====================
  {
    pattern: /(?:आयत\s*का\s*क्षेत्रफल|वर्ग\s*का\s*क्षेत्रफल|वृत्त\s*का\s*क्षेत्रफल|वृत्त\s*की\s*परिधि|त्रिभुज\s*का\s*क्षेत्रफल|बेलन\s*का\s*आयतन|शंकु\s*का\s*आयतन|गोले\s*का\s*आयतन|पाइथागोरस|pythagoras|त्रिकोणमिति|trigonometry|बीजगणित|algebraic\s*formula|\(a\s*\+\s*b\))/i,
    hi: '📐 प्रमुख गणितीय सूत्र:\n• आयत: क्षेत्रफल = ल. × चौ., परिमाप = 2(ल. + चौ.)\n• वर्ग: क्षेत्रफल = भुजा², परिमाप = 4 × भुजा\n• वृत्त: क्षेत्रफल = πr², परिधि = 2πr\n• त्रिभुज: क्षेत्रफल = ½ × आधार × ऊँचाई; पाइथागोरस: कर्ण² = लंब² + आधार²\n• बेलन का आयतन = πr²h, शंकु = ⅓πr²h, गोला = ⁴⁄₃πr³\n• (a+b)² = a² + 2ab + b², a² − b² = (a+b)(a−b)',
    en: '📐 Essential Maths Formulas:\n• Rectangle: Area = l×w, Perimeter = 2(l+w)\n• Square: Area = s², Perimeter = 4s\n• Circle: Area = πr², Circumference = 2πr\n• Triangle: Area = ½×b×h; Pythagoras: h² = p² + b²\n• Volume: Cylinder = πr²h, Cone = ⅓πr²h, Sphere = ⁴⁄₃πr³\n• (a+b)² = a² + 2ab + b², a² − b² = (a+b)(a−b)',
  },
  // ==================== HINDI & ENGLISH GRAMMAR BASICS ====================
  {
    pattern: /(?:समास|samas|संधि|sandhi|अलंकार|alankar|कारक|karak|पर्यायवाची|विलोम\s*शब्द|मुहावरे|parts\s*of\s*speech|active\s*voice|passive\s*voice)/i,
    hi: '📚 हिंदी व अंग्रेज़ी व्याकरण:\n• संधि के 3 भेद: स्वर, व्यंजन और विसर्ग संधि।\n• समास के 6 भेद: अव्ययीभाव, तत्पुरुष, कर्मधारय, द्विगु, द्वंद्व और बहुव्रीहि।\n• कारक के 8 भेद (कर्ता ने, कर्म को, करण से...)।\n• English Grammar के 8 Parts of Speech: Noun, Pronoun, Verb, Adjective, Adverb, Preposition, Conjunction, Interjection.',
    en: '📚 Grammar Essentials:\n• 8 English Parts of Speech: Noun, Pronoun, Verb, Adjective, Adverb, Preposition, Conjunction, Interjection.\n• 3 Tenses (Present, Past, Future × 4 = 12 forms).\n• Hindi Samas (6 types) & Sandhi (Swar, Vyanjan, Visarga).',
  },
  // ==================== COMPUTER SHORTCUTS & BASICS ====================
  {
    pattern: /(?:शॉर्टकट\s*की|shortcut\s*key|ctrl\+c|ctrl\+v|ctrl\+z|ctrl\+s|इंटरनेट\s*का\s*जनक|www\s*की\s*खोज|tim\s*berners|ऑपरेटिंग\s*सिस्टम|operating\s*system)/i,
    hi: '⌨️ कंप्यूटर व शॉर्टकट की:\n• Ctrl+C = Copy, Ctrl+X = Cut, Ctrl+V = Paste, Ctrl+Z = Undo, Ctrl+S = Save, Ctrl+A = Select All, Ctrl+P = Print\n• WWW (World Wide Web) के आविष्कारक टिम बर्नर्स-ली हैं।\n• ऑपरेटिंग सिस्टम (जैसे Windows, Android, Linux) हार्डवेयर और यूज़र के बीच सेतु का काम करता है।',
    en: '⌨️ Computer Basics & Shortcuts:\n• Ctrl+C (Copy), Ctrl+X (Cut), Ctrl+V (Paste), Ctrl+Z (Undo), Ctrl+S (Save), Ctrl+A (Select All), Ctrl+P (Print).\n• Tim Berners-Lee invented the World Wide Web (WWW). Operating Systems (Android, Windows, Linux) manage hardware and apps.',
  },
  // ==================== BOOKS, AWARDS, REVOLUTIONS & SUPERLATIVES ====================
  {
    pattern: /(?:पुस्तक|किताब|लेखक|lekhak|author|writer|kisne\s+likh|गोदान|godan|गबन|gaban|गीतांजलि|gitanjali|कामायनी|kamayani|पंचतंत्र|panchatantra|विंग्स\s*ऑफ\s*फायर|wings\s*of\s*fire|डिस्कवरी\s*ऑफ\s*इंडिया|discovery\s*of\s*india|प्रेमचंद|premchand|ramayana|mahabharata)/i,
    hi: '📖 प्रसिद्ध पुस्तकें व लेखक: गोदान व गबन (मुंशी प्रेमचंद), गीतांजलि (रबीन्द्रनाथ टैगोर — 1913 नोबेल), कामायनी (जयशंकर प्रसाद), डिस्कवरी ऑफ इंडिया (जवाहरलाल नेहरू), विंग्स ऑफ फायर (डॉ. ए.पी.जे. अब्दुल कलाम), पंचतंत्र (विष्णु शर्मा), रामायण (महर्षि वाल्मीकि), रामचरितमानस (गोस्वामी तुलसीदास) और महाभारत (महर्षि वेदव्यास)।',
    en: '📖 Famous Books & Authors: Godan/Gaban (Munshi Premchand), Gitanjali (Rabindranath Tagore), Kamayani (Jaishankar Prasad), Discovery of India (Jawaharlal Nehru), Wings of Fire (Dr. A.P.J. Abdul Kalam), Panchatantra (Vishnu Sharma), Ramayana (Valmiki), and Mahabharata (Ved Vyasa).',
  },
  {
    pattern: /(?:हरित\s*क्रांति|harit\s*kranti|श्वेत\s*क्रांति|shwet\s*kranti|नीली\s*क्रांति|neeli\s*kranti|पीली\s*क्रांति|दुग्ध\s*क्रांति|green\s*revolution|white\s*revolution|वर्गीज\s*कुरियन|kurien|स्वामीनाथन|swaminathan)/i,
    hi: '🌾 प्रमुख कृषि व उत्पादन क्रांतियाँ: हरित क्रांति (खाद्यान्न/गेहूँ-धान — भारत में जनक एम.एस. स्वामीनाथन), श्वेत क्रांति / ऑपरेशन फ्लड (दुग्ध उत्पादन — वर्गीज कुरियन), नीली क्रांति (मत्स्य पालन), पीली क्रांति (तिलहन), सुनहरी क्रांति (फल/बागवानी) और रजत क्रांति (अंडा उत्पादन)।',
    en: '🌾 Major Indian Revolutions: Green Revolution (Food grains — M.S. Swaminathan), White Revolution / Operation Flood (Milk — Verghese Kurien), Blue (Fisheries), Yellow (Oilseeds), Golden (Horticulture), and Silver (Eggs).',
  },
  {
    pattern: /(?:सबसे\s*बड़ा\s*महासागर|sabse\s*bada\s*mahasagar|largest\s*ocean|सबसे\s*ऊँचा\s*पर्वत|माउंट\s*एवरेस्ट|mount\s*everest|सबसे\s*लंबी\s*नदी|longest\s*river|नील\s*नदी|nile\s*river|अमेज़न|amazon\s*river|सहारा|sahara\s*desert|थार\s*मरुस्थल|सबसे\s*बड़ा\s*महाद्वीप|महाद्वीप\s*कितने|महासागर\s*कितने|how\s*many\s*oceans)/i,
    hi: '🌏 विश्व भूगोल प्रमुख तथ्य: पृथ्वी पर 7 महाद्वीप (एशिया सबसे बड़ा, ऑस्ट्रेलिया सबसे छोटा) और 5 महासागर (प्रशांत महासागर सबसे बड़ा व गहरा) हैं। विश्व की सबसे ऊँची चोटी माउंट एवरेस्ट (8,848.86 मी.), सबसे लंबी नदी नील (अफ्रीका), चौड़ी नदी अमेज़न और विश्व का सबसे बड़ा मरुस्थल सहारा है (भारत में थार मरुस्थल)।',
    en: '🌏 World Geography Highlights: Earth has 7 continents (Asia largest, Australia smallest) and 5 oceans (Pacific Ocean is largest & deepest). Highest peak: Mount Everest (8,848.86 m); Longest river: Nile; Largest desert: Sahara (India’s largest: Thar).',
  },
  {
    pattern: /(?:नोबेल\s*पुरस्कार|nobel\s*prize|nobel\s*puraskar|अमर्त्य\s*सेन|amartya\s*sen|मदर\s*टेरेसा|mother\s*teresa|कैलाश\s*सत्यार्थी|kailash\s*satyarthi|दादासाहेब\s*फाल्के|dadasaheb\s*phalke|परमवीर\s*चक्र|param\s*vir\s*chakra)/i,
    hi: '🏅 प्रमुख राष्ट्रीय व अंतर्राष्ट्रीय सम्मान: नोबेल पुरस्कार पाने वाले प्रमुख भारतीय/भारतीय मूल के व्यक्तित्व—रबीन्द्रनाथ टैगोर (1913 साहित्य), सी.वी. रमन (1930 भौतिकी), हरगोबिंद खुराना (1968 चिकित्सा), मदर टेरेसा (1979 शांति), अमर्त्य सेन (1998 अर्थशास्त्र), कैलाश सत्यार्थी (2014 शांति)। भारत में वीरता का सर्वोच्च सम्मान परमवीर चक्र और सिनेमा का सर्वोच्च सम्मान दादासाहेब फाल्के पुरस्कार है।',
    en: '🏅 Prestigious Awards: Indian Nobel laureates include Rabindranath Tagore (1913), C.V. Raman (1930), Hargobind Khorana (1968), Mother Teresa (1979), Amartya Sen (1998), and Kailash Satyarthi (2014). Param Vir Chakra is India’s highest gallantry award, and Dadasaheb Phalke honors lifetime cinema achievement.',
  },
  {
    pattern: /(?:प्रमुख\s*नदियाँ|भारत\s*की\s*प्रमुख\s*नदियाँ|indian\s*rivers|nadiyan|दक्षिण\s*गंगा|गोदावरी|godavari|नर्मदा|narmada|गंगा\s*की\s*लंबाई|ganga\s*river|गंगोत्री|gangotri|भाखड़ा|bhakra|टिहरी\s*बांध|tehri\s*dam|सरदार\s*सरोवर|hirakud|हीराकुंड)/i,
    hi: '🌊 भारत की प्रमुख नदियाँ व बांध: गंगा (लंबाई ~2,525 किमी, उद्गम गंगोत्री), ब्रह्मपुत्र, सिंधु, यमुना, नर्मदा (पश्चिम दिशा में बहती है), गोदावरी (दक्षिण भारत की सबसे लंबी नदी — वृद्ध गंगा), कृष्णा व कावेरी। प्रमुख बांध: टिहरी (उत्तराखंड — भारत का सबसे ऊँचा बांध), हीराकुंड (महानदी, ओडिशा — सबसे लंबा), भाखड़ा नांगल (सतलुज) और सरदार सरोवर (नर्मदा)।',
    en: '🌊 Major Indian Rivers & Dams: Ganga (~2,525 km from Gangotri), Yamuna, Brahmaputra, Narmada (west-flowing), Godavari (longest peninsular river). Key dams: Tehri (tallest in India), Hirakud (longest, Odisha), Bhakra Nangal (Sutlej), Sardar Sarovar (Narmada).',
  },
];

/**
 * Pure-JS comprehensive offline encyclopedia for Indian States/UTs, World Capitals/Currencies,
 * Bihar & Darbhanga GK, Science formulas/SI units/Human body, History/Polity, Tech, Books & Geography.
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

  // 2. Indian States & UTs Capitals (works across Hindi, English, Hinglish, short or "about" phrasing)
  const asksCapitalOrState =
    /(?:capital|राजधानी|rajdhani|rajdani|state|राज्य|मुख्यमंत्री|जिला|district|के\s+बारे\s+में|about|batao|बताओ|kya\s+hai|क्या\s+है|kaha|कहाँ)/i.test(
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

  // 3. World Countries Capitals & Currencies (works across languages and short phrasing)
  const asksCountryInfo =
    /(?:capital|राजधानी|rajdhani|rajdani|currency|मुद्रा|पैसा|देश|country|about|के\s+बारे\s+में|batao|बताओ|kya\s+hai|क्या\s+है|info)/i.test(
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

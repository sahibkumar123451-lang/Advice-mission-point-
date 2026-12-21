import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cosineSimilarity, processAssistantQuery, stripRoboticPrefix } from './aiAssistantSemantic';
import {
  detectLanguageRequest,
  isOutOfDomainQuery,
  matchGeneralKnowledge,
  matchGreetingOrConversation,
  normalizeQueryText,
} from './chatbotKnowledgeBase';
import { formatOfficeHoursHi } from './chatbotExtras';
import {
  buildLearnedFactRecord,
  buildQaLearnedFactRecord,
  isTeachableFactStatement,
  matchLearnedFact,
  parseBulkTrainingLines,
  parseSaveCommand,
} from './assistantMemory';
import {
  buildKnowledgeItem,
  chunkKnowledgeText,
  collapseExtraLetters,
  deduplicateKnowledgeItems,
  exportKnowledgeAsCsv,
  exportKnowledgeAsJson,
  parseCsvDataset,
  parseJsonDataset,
  parseJsonlDataset,
  searchAiKnowledgeBase,
} from './aiKnowledgeStore';
import { createEmptySession, deriveSessionTitle } from './assistantSessions';
import {
  getHumanProsody,
  prepareTextForSpeech,
  rankVoicesForLang,
  splitTextIntoSpeechChunks,
  timeCompressForMalePitch,
} from './assistantVoice';
import { DEFAULT_SITE_DATA } from './seedData';

describe('Advice Coaching Classes Warm Pure-Hindi Assistant', () => {
  it('computes cosine similarity accurately', () => {
    assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
    assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
    assert.equal(Math.round(cosineSimilarity([1, 2, 3], [2, 4, 6]) * 100) / 100, 1);
  });

  it('always replies in warm pure Hindi by default even when user asks in English', async () => {
    const englishQuestions = [
      'Who is Surendra Sir?',
      'Which classes are taught here?',
      'Where is Advice Coaching Classes located?',
      'Who developed this website?',
      'How do I open PDF notes?',
    ];

    for (const q of englishQuestions) {
      const res = await processAssistantQuery(q, { siteData: DEFAULT_SITE_DATA });
      assert.equal(res.responseLanguage, 'hi', `Expected Hindi default for "${q}"`);
      assert.ok(/[\u0900-\u097F]/.test(res.text), `Expected Devanagari Hindi text for "${q}", got: ${res.text}`);
      assert.ok(!/[A-Za-z]{2,}/.test(res.text), `Expected pure Hindi without English words for "${q}", got: ${res.text}`);
    }
  });

  it('switches to English ONLY when explicitly requested and persists in context', async () => {
    const cmd = detectLanguageRequest('Reply in English');
    assert.equal(cmd.requested, 'en');
    assert.equal(cmd.isCommandOnly, true);

    const switchRes = await processAssistantQuery('Reply in English');
    assert.equal(switchRes.responseLanguage, 'en');
    assert.equal(switchRes.kind, 'language_switch');

    // Follow-up in context remains English
    const nextRes = await processAssistantQuery('सुरेंद्र सर कौन हैं?', {
      siteData: DEFAULT_SITE_DATA,
      context: { responseLanguage: 'en' },
    });
    assert.equal(nextRes.responseLanguage, 'en');
    assert.ok(nextRes.text.includes('Surendra Sir'));
    assert.ok(!/सुरेंद्र/.test(nextRes.text));

    // Inline switch + question
    const inline = await processAssistantQuery('Where is coaching located? Reply in English', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(inline.responseLanguage, 'en');
    assert.ok(inline.text.includes('Ramauli, Darbhanga'));

    // Switch back to Hindi
    const backHi = await processAssistantQuery('हिंदी में बताओ', {
      context: { responseLanguage: 'en' },
    });
    assert.equal(backHi.responseLanguage, 'hi');
    assert.ok(/[\u0900-\u097F]/.test(backHi.text));
  });

  it('handles unsupported language requests politely', async () => {
    const res = await processAssistantQuery('Reply in French');
    assert.equal(res.kind, 'language_switch');
    assert.equal(res.responseLanguage, 'hi');
    assert.ok(res.text.includes('हिंदी'));
  });

  it('gives warm, loving everyday conversation replies and never guesses Good Night by clock time', async () => {
    const hello = matchGreetingOrConversation('Hello', 'hi');
    assert.ok(hello && /नमस्ते जी|प्रणाम जी/.test(hello));

    const hi = matchGreetingOrConversation('Hi', 'hi');
    assert.ok(hi && /नमस्ते जी|जी कहिए/.test(hi));

    const gm = matchGreetingOrConversation('Good Morning', 'hi');
    assert.ok(gm && gm.includes('सुप्रभात जी'));

    const how = matchGreetingOrConversation('How are you?', 'hi');
    assert.ok(how && how.includes('बिल्कुल ठीक'));

    const dayRes = await processAssistantQuery('आज का दिन कैसा गया?');
    assert.equal(dayRes.kind, 'chitchat');
    assert.ok(dayRes.text.includes('अच्छा जा रहा है'));

    const foodRes = await processAssistantQuery('खाना खाए?');
    assert.equal(foodRes.kind, 'chitchat');
    assert.ok(foodRes.text.includes('डिजिटल सहायक'));

    const makerRes = await processAssistantQuery('तुम्हें किसने बनाया?');
    assert.equal(makerRes.kind, 'chitchat');
    assert.ok(makerRes.text.includes('हरिओम कुमार'));

    const hiRes = await processAssistantQuery('Hello');
    assert.equal(hiRes.kind, 'chitchat');
    assert.equal(hiRes.followUp, undefined);
    assert.equal(hiRes.suggestedActions.length, 0);
    assert.ok(!hiRes.text.includes('शुभ रात्रि') && !hiRes.text.includes('Good Night'));
  });

  it('answers general knowledge and basic math offline in warm pure Hindi', async () => {
    assert.equal(isOutOfDomainQuery('भारत का प्रधानमंत्री कौन है?'), false);
    assert.equal(isOutOfDomainQuery('Who is the Prime Minister of India?'), false);

    const pm = await processAssistantQuery('भारत का प्रधानमंत्री कौन है?');
    assert.ok(pm.text.includes('नरेन्द्र मोदी'));
    assert.equal(pm.responseLanguage, 'hi');

    const biharCap = matchGeneralKnowledge('बिहार की राजधानी क्या है?', 'hi');
    assert.ok(biharCap && biharCap.includes('पटना'));

    const pct = await processAssistantQuery('500 का 20%');
    assert.ok(pct.text.includes('100'));

    const sum = await processAssistantQuery('25 + 17');
    assert.ok(sum.text.includes('42'));
  });

  it('restricts advice.ai.save teaching strictly to Admin and recalls cross-script answers', async () => {
    // Parse exact & voice-typed variants
    assert.equal(parseSaveCommand('advice.ai.save').isSaveCommand, true);
    assert.equal(parseSaveCommand('advice.ay dot sev').isSaveCommand, true);
    assert.equal(parseSaveCommand('advice ai save').isSaveCommand, true);
    assert.equal(parseSaveCommand('इसे सेव करो').isSaveCommand, true);

    const inlineCmd = parseSaveCommand('सुरेंद्र सर का घर रामौली में है advice.ai.save');
    assert.equal(inlineCmd.isSaveCommand, true);
    assert.equal(inlineCmd.inlineFact, 'सुरेंद्र सर का घर रामौली में है');

    // Non-admin user MUST NOT be able to teach or persist facts
    const nonAdminInline = await processAssistantQuery(
      'सुरेंद्र सर का घर रामौली में है advice.ai.save',
      { siteData: DEFAULT_SITE_DATA, isAdmin: false },
    );
    assert.equal(nonAdminInline.factToPersist, undefined);
    assert.ok(nonAdminInline.text.includes('Admin'));

    // Step 1: Admin shares a fact -> assistant invites saving with advice.ai.save
    const taught = await processAssistantQuery('सुरेंद्र सर के पापा का नाम श्री रामजी है', {
      siteData: DEFAULT_SITE_DATA,
      isAdmin: true,
    });
    assert.equal(taught.pendingFactToSave, 'सुरेंद्र सर के पापा का नाम श्री रामजी है');
    assert.ok(taught.text.includes('advice.ai.save'));

    // Step 2: Admin confirms with advice.ai.save -> assistant persists record
    const saved = await processAssistantQuery('advice.ai.save', {
      siteData: DEFAULT_SITE_DATA,
      isAdmin: true,
      context: {
        responseLanguage: 'hi',
        pendingFactToSave: taught.pendingFactToSave,
      },
    });
    assert.ok(saved.factToPersist);
    assert.equal(saved.factToPersist?.factText, 'सुरेंद्र सर के पापा का नाम श्री रामजी है');

    // Step 3: Another user asks in Hinglish using synonym "pita"
    const stored = buildLearnedFactRecord(saved.factToPersist!.factText);
    assert.ok(matchLearnedFact('Surendra Sir ke pita ka naam kya hai?', [stored]));

    const recalled = await processAssistantQuery('Surendra Sir ke pita ka naam kya hai?', {
      siteData: DEFAULT_SITE_DATA,
      isAdmin: false,
      context: {
        responseLanguage: 'hi',
        learnedFacts: [stored],
      },
    });
    assert.ok(recalled.text.includes('रामजी'));
  });

  it('answers verified coaching facts warmly without inventing fees, timings, or facilities', async () => {
    const teacher = await processAssistantQuery('सुरेंद्र सर की योग्यता और अनुभव क्या है?', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(teacher.topicId, 'teacher_surendra_sir');
    assert.ok(teacher.text.includes('एम ए'));
    assert.ok(teacher.text.includes('8'));

    const classes = await processAssistantQuery('Advice Coaching Classes में कौन-कौन सी कक्षाएँ पढ़ाई जाती हैं?', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(classes.topicId, 'classes_and_curriculum');
    assert.ok(classes.text.includes('6 से 12'));
    assert.ok(classes.followUp && classes.followUp.question.length > 0);
    assert.equal(classes.followUp?.question, 'क्या आप यहाँ पढ़ाए जाने वाले विषयों के बारे में भी जानना चाहते हैं?');

    // Affirmative reply resolves single follow-up via context!
    const followAnswer = await processAssistantQuery('हाँ', {
      siteData: DEFAULT_SITE_DATA,
      context: {
        responseLanguage: 'hi',
        lastTopicId: classes.topicId,
        lastFollowUpTopicId: classes.followUp?.topicId,
        lastFollowUpQuestion: classes.followUp?.question,
      },
    });
    assert.ok(followAnswer.text.includes('अंग्रेज़ी'));

    // Fees must NOT fabricate amounts or timings
    const fees = await processAssistantQuery('10th ki fees aur batch timing kya hai?', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(fees.topicId, 'fees_and_admission');
    assert.ok(fees.text.includes('दर्ज नहीं है'));

    // Unsupported facility gently invites checking with Surendra Sir without student teaching prompt
    const pool = await processAssistantQuery('क्या कोचिंग में हॉस्टल या बस सेवा है?', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(pool.kind, 'unknown');
    assert.ok(pool.text.includes('सुरेंद्र सर'));
  });

  it('answers developer Hariom Kumar details accurately and handles follow-up context', async () => {
    const dev = await processAssistantQuery('हरिओम कुमार कौन है?', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(dev.topicId, 'developer_hariom_kumar');
    assert.ok(dev.text.includes('सबसे पहले छात्र'));
    assert.ok(dev.text.includes('387'));
    assert.ok(dev.text.includes('2028'));

    const rel = await processAssistantQuery('सुरेंद्र सर का कौन है?', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(rel.topicId, 'developer_hariom_kumar');
    assert.ok(rel.text.includes('हरिओम कुमार'));

    const ctxFollow = await processAssistantQuery('कितने नंबर आए थे?', {
      siteData: DEFAULT_SITE_DATA,
      context: { responseLanguage: 'hi', lastTopicId: 'developer_hariom_kumar' },
    });
    assert.equal(ctxFollow.topicId, 'developer_hariom_kumar');
    assert.ok(ctxFollow.text.includes('387'));
  });

  it('matches Ramauli spelling variations properly and prints Ramauli cleanly', async () => {
    const res = await processAssistantQuery('coaching ramoli me kaha hai', {
      siteData: DEFAULT_SITE_DATA,
      context: { responseLanguage: 'en' },
    });
    assert.equal(res.topicId, 'contact_and_location');
    assert.ok(res.text.includes('Ramauli'));
    assert.ok(!/ramoli|ramouli/i.test(res.text));
  });

  it('prepares clean Hindi speech output for acronyms, ordinals, and advice.ai.save', () => {
    const spoken = prepareTextForSpeech(
      '**सुरेंद्र सर** की योग्यता M.A., ITI, CITS है। कक्षा 11th Commerce में BSEB और PDF/OCR उपलब्ध हैं। advice.ai.save लिखें।',
      'hi',
    );
    assert.ok(!spoken.includes('**'));
    assert.ok(spoken.includes('एम ए'));
    assert.ok(spoken.includes('आई टी आई'));
    assert.ok(spoken.includes('ग्यारहवीं'));
    assert.ok(spoken.includes('पी डी एफ'));
    assert.ok(spoken.includes('ओ सी आर'));
    assert.ok(spoken.includes('एडवाइस ए आई सेव'));
  });

  it('splits long Hindi text into sentence chunks and prefers local voices offline', () => {
    const longHindi =
      'नमस्ते! एडवाइस कोचिंग क्लासेस रामौली, दरभंगा में स्थित है। यहाँ कक्षा 6 से 12 तक की पढ़ाई होती है। सुरेंद्र सर इस कोचिंग के संचालक हैं और उनकी योग्यता एम ए, आई टी आई, सी आई टी एस है। नोट्स भाग में आप पी डी एफ और फोटो नोट्स देख सकते हैं।';
    const chunks = splitTextIntoSpeechChunks(longHindi, 120);
    assert.ok(chunks.length >= 2);
    assert.ok(chunks.every((c) => c.length <= 120));

    const fakeVoices = [
      { name: 'Google हिन्दी', lang: 'hi-IN', localService: false },
      { name: 'Local Hindi', lang: 'hi-IN', localService: true },
      { name: 'English US', lang: 'en-US', localService: true },
    ] as unknown as SpeechSynthesisVoice[];

    const onlineRanked = rankVoicesForLang(fakeVoices, 'hi', false);
    assert.equal(onlineRanked[0]?.name, 'Google हिन्दी');

    const offlineRanked = rankVoicesForLang(fakeVoices, 'hi', true);
    assert.equal(offlineRanked[0]?.name, 'Local Hindi');
  });

  it('parses bulk admin training lines and matches typo-tolerant Q&A pairs', () => {
    const bulk = parseBulkTrainingLines(
      'कोचिंग कब खुलती है = सुबह 6 बजे से शाम 6 बजे तक\nरविवार को साप्ताहिक टेस्ट होता है',
    );
    assert.equal(bulk.length, 2);
    assert.equal(bulk[0].questionHint, 'कोचिंग कब खुलती है');
    assert.equal(bulk[0].factText, 'सुबह 6 बजे से शाम 6 बजे तक');

    const qa = buildQaLearnedFactRecord('कोचिंग की फीस कितनी है?', 'कक्षा अनुसार अलग-अलग है।');
    const hit1 = matchLearnedFact('coaching ki timng kya hai', bulk);
    assert.ok(hit1 && hit1.factText.includes('6 बजे'));

    const hit2 = matchLearnedFact('coaching ki fess kitni hai', [qa]);
    assert.ok(hit2 && hit2.factText.includes('कक्षा अनुसार'));
  });

  it('understands every website feature, formats office hours in pure Hindi, and answers expanded GK/math/chat', async () => {
    const rating = await processAssistantQuery('वेबसाइट पर रेटिंग और सुझाव कैसे दें?');
    assert.equal(rating.topicId, 'feature_rating_feedback');
    assert.ok(rating.text.includes('संपर्क') && rating.suggestedActions.some((a) => a.action === 'nav_contact'));

    const settings = await processAssistantQuery('सेटिंग्स में क्या-क्या सुविधाएँ हैं?');
    assert.equal(settings.topicId, 'feature_settings_overview');
    assert.ok(settings.text.includes('रंग') && settings.text.includes('ऑफ़लाइन'));

    const notif = await processAssistantQuery('notification kaise chalu kare');
    assert.equal(notif.topicId, 'feature_settings_notifications');

    const backup = await processAssistantQuery('अपनी कॉपी का बैकअप कैसे लें?');
    assert.equal(backup.topicId, 'feature_self_notes_tools');

    const share = await processAssistantQuery('वेबसाइट दोस्तों को शेयर कैसे करें?');
    assert.equal(share.topicId, 'feature_settings_share');

    const updates = await processAssistantQuery('ताज़ा सूचना और अपडेट कहाँ दिखते हैं?');
    assert.equal(updates.topicId, 'feature_daily_updates');

    const hrsHi = formatOfficeHoursHi('Mon–Sat: 5:30 AM – 9:00 PM');
    assert.ok(hrsHi.includes('सोमवार') && hrsHi.includes('शनिवार') && hrsHi.includes('सुबह 5:30') && hrsHi.includes('रात 9:00'));

    const districts = await processAssistantQuery('बिहार में कितने जिले हैं?');
    assert.ok(districts.text.includes('38'));

    const table = await processAssistantQuery('7 का पहाड़ा');
    assert.ok(table.text.includes('7, 14, 21') && table.text.includes('70'));

    const sq = await processAssistantQuery('12 का वर्ग');
    assert.ok(sq.text.includes('144'));

    const sqrt = await processAssistantQuery('64 का वर्गमूल');
    assert.ok(sqrt.text.includes('8'));

    const joke = await processAssistantQuery('चुटकुला सुनाओ');
    assert.equal(joke.kind, 'chitchat');

    const motive = await processAssistantQuery('मोटिवेशन बताओ');
    assert.equal(motive.kind, 'chitchat');
  });

  it('uses respectful natural Hindi without cheesy love/sweetness phrasing', async () => {
    const prompts = [
      'Tumhara naam kya hai',
      'Hello',
      'तुम्हें किसने बनाया?',
      'Reply in Hindi',
      'Reply in French',
      'fees kitni hai',
      'रेटिंग कैसे दें?',
      'चुटकुला सुनाओ',
      'मोटिवेशन बताओ',
      'सुरेंद्र सर के पापा का नाम श्री रामजी है',
    ];
    for (const q of prompts) {
      const res = await processAssistantQuery(q, { siteData: DEFAULT_SITE_DATA });
      assert.ok(
        !/प्यार|प्यारा|प्यारी|प्यारे|मीठी|दिल खुश/.test(res.text),
        `Found cheesy phrasing in reply for "${q}": ${res.text}`,
      );
    }

    const saved = await processAssistantQuery('advice.ai.save', {
      isAdmin: true,
      context: { responseLanguage: 'hi', pendingFactToSave: 'रविवार को टेस्ट सुबह 7 बजे है' },
    });
    assert.ok(!/प्यार|प्यारा|प्यारी|प्यारे|मीठी|दिल खुश/.test(saved.text));
  });

  it('solves offline reasoning, comparisons, averages, prime checks, grammar, and core school concepts', async () => {
    const even = await processAssistantQuery('24 सम है या विषम');
    assert.ok(even.text.includes('सम संख्या'));

    const odd = await processAssistantQuery('17 सम है या विषम');
    assert.ok(odd.text.includes('विषम संख्या'));

    const cmp = await processAssistantQuery('25 और 40 में कौन बड़ा है');
    assert.ok(cmp.text.includes('40') && cmp.text.includes('15'));

    const avg = await processAssistantQuery('10, 20, 30 का औसत');
    assert.ok(avg.text.includes('20'));

    const prime = await processAssistantQuery('17 अभाज्य है या भाज्य');
    assert.ok(prime.text.includes('अभाज्य संख्या'));

    const noun = await processAssistantQuery('संज्ञा की परिभाषा बताओ');
    assert.ok(noun.text.includes('संज्ञा') && noun.text.includes('पाँच भेद'));

    const gravity = await processAssistantQuery('गुरुत्वाकर्षण क्या होता है');
    assert.ok(gravity.text.includes('न्यूटन') && gravity.text.includes('आकर्षित'));

    const gst = await processAssistantQuery('GST क्या है');
    assert.ok(gst.text.includes('2017'));

    // Study lookup phrases must NOT be falsely treated as taught facts
    assert.equal(isTeachableFactStatement('न्यूटन के नियम समझाओ'), false);
    assert.equal(isTeachableFactStatement('ओम का नियम क्या होता है'), false);
    assert.equal(isTeachableFactStatement('सुरेंद्र सर के पापा का नाम श्री रामजी है'), true);
  });

  it('normalizes extra letters, Hinglish typos, and strips repetitive robotic Hindi prefixes', async () => {
    assert.equal(collapseExtraLetters('hellloooo'), 'helloo');
    assert.equal(collapseExtraLetters('feeeessss'), 'feess');
    assert.equal(normalizeQueryText('surrendra sir ki feeeessss timmming'), 'surendra sir ki fees timing');

    assert.equal(
      stripRoboticPrefix('जी, इसका जवाब यह होगा: भारत की राजधानी नई दिल्ली है।', 'hi'),
      'भारत की राजधानी नई दिल्ली है।',
    );
    assert.equal(stripRoboticPrefix('जी, आज सोमवार है।', 'hi'), 'आज सोमवार है।');
    assert.equal(stripRoboticPrefix('जी बिल्कुल! मैं मदद करूँगा।', 'hi'), 'मैं मदद करूँगा।');
    assert.equal(stripRoboticPrefix('Sure, I can help.', 'en'), 'Sure, I can help.');

    const pm = await processAssistantQuery('भारत का प्रधानमंत्री कौन है?');
    assert.ok(!/^जी,/.test(pm.text), `Unexpected robotic opening: ${pm.text}`);
    assert.ok(!/^जी,\s*इसका जवाब/.test(pm.text), `Unexpected robotic opening: ${pm.text}`);
  });

  it('searches, deduplicates, parses, chunks, and exports permanent AI Knowledge Base records', async () => {
    const items = [
      buildKnowledgeItem({
        questionText: 'कक्षा 10 की बोर्ड परीक्षा की तैयारी कैसे शुरू करें?',
        answerText: 'रोज़ाना एनसीईआरटी के अध्याय पढ़ें और पिछले पाँच वर्षों के प्रश्न हल करें।',
        category: 'Exams & Results',
        keywordsText: 'class 10 board exam taiyari',
      }),
      buildKnowledgeItem({
        questionText: 'क्या रविवार को टेस्ट होता है?',
        answerText: 'हाँ, हर रविवार सुबह 7 बजे साप्ताहिक टेस्ट आयोजित किया जाता है।',
        category: 'Fees & Batch',
        keywordsText: 'sunday test weekly ravivar',
      }),
    ];

    const hitTypo = searchAiKnowledgeBase('ravivaaar ko tessst hota hai kya', items);
    assert.ok(hitTypo && hitTypo.item.answerText.includes('सुबह 7 बजे'));

    const resFromKb = await processAssistantQuery('Sunday weekly test kab hota hai?', {
      siteData: DEFAULT_SITE_DATA,
      knowledgeBase: items,
    });
    assert.equal(resFromKb.kind, 'learned_memory');
    assert.ok(resFromKb.matchedSource?.includes('Training DB'));
    assert.ok(resFromKb.text.includes('सुबह 7 बजे'));

    // Deduplication removes exact normalized duplicates
    const dup = buildKnowledgeItem({
      questionText: 'क्या रविवार को टेस्ट होता है',
      answerText: 'हाँ, हर रविवार सुबह 7 बजे साप्ताहिक टेस्ट आयोजित किया जाता है।',
      category: 'Fees & Batch',
    });
    const deduped = deduplicateKnowledgeItems([dup, ...items], items);
    assert.equal(deduped.unique.length, 0);
    assert.equal(deduped.duplicates, 3);

    // JSON / JSONL / CSV parsers
    const jsonRows = parseJsonDataset(
      JSON.stringify([{ question: 'प्रयोगशाला कहाँ है?', answer: 'दूसरी मंज़िल पर है।', category: 'Coaching' }]),
    );
    assert.equal(jsonRows.length, 1);
    assert.ok(jsonRows[0].answerText.includes('दूसरी मंज़िल'));

    const jsonlRows = parseJsonlDataset(
      '{"q":"Q1","a":"Answer one"}\nnot-json\n{"prompt":"Q2","completion":"Answer two"}',
    );
    assert.equal(jsonlRows.length, 2);

    const csvRows = parseCsvDataset(
      'question,answer,category,keywords\n"Fee, batch?","Depends on class, please contact.","Fees & Batch","fee,batch"',
    );
    assert.equal(csvRows.length, 1);
    assert.equal(csvRows[0].questionText, 'Fee, batch?');
    assert.equal(csvRows[0].answerText, 'Depends on class, please contact.');

    // Long text chunking & export
    const longDoc = `${'यह एक लंबा अध्याय है। '.repeat(40)}\n\n${'दूसरा भाग यहाँ से शुरू होता है। '.repeat(40)}`;
    const chunks = chunkKnowledgeText(longDoc, 'science_notes.pdf', 'Document', 'pdf', 500);
    assert.ok(chunks.length >= 2);
    assert.ok(chunks.every((c) => c.answerText.length <= 500));

    const exportedJson = exportKnowledgeAsJson(items);
    assert.equal(parseJsonDataset(exportedJson).length, 2);
    const exportedCsv = exportKnowledgeAsCsv(items);
    assert.equal(parseCsvDataset(exportedCsv).length, 2);
  });

  it('keeps chat session contexts strictly isolated per conversation', () => {
    const s1 = createEmptySession('hi');
    const s2 = createEmptySession('en');
    assert.notEqual(s1.id, s2.id);

    s1.context.lastTopicId = 'teacher_surendra_sir';
    s1.context.pendingFactToSave = 'रविवार को टेस्ट है';

    assert.equal(s2.context.lastTopicId, undefined);
    assert.equal(s2.context.pendingFactToSave, undefined);
    assert.equal(deriveSessionTitle([], 'hi'), 'नई बातचीत');
    assert.equal(
      deriveSessionTitle(
        [{ id: 'u1', role: 'user', text: 'सुरेंद्र सर के बारे में बताइए', lang: 'hi', createdAt: new Date().toISOString() }],
        'hi',
      ),
      'सुरेंद्र सर के बारे में बताइए',
    );
  });

  it('answers Web, Internet, Cyber Safety, and Duniya-dari practical world questions intelligently', async () => {
    const internet = await processAssistantQuery('इंटरनेट कैसे काम करता है?');
    assert.ok(internet.text.includes('नेटवर्क') && internet.text.includes('डेटा'));

    const httpsQ = await processAssistantQuery('website par HTTPS aur tala kyu hota hai');
    assert.ok(httpsQ.text.includes('ताला') && httpsQ.text.includes('सुरक्षित'));

    const cyber = await processAssistantQuery('OTP online thagi se kaise bache');
    assert.ok(cyber.text.includes('1930') && cyber.text.includes('ओटीपी'));

    const upi = await processAssistantQuery('UPI se paise kaise bheje aur kya dhyan rakhe');
    assert.ok(upi.text.includes('यूपीआई') && upi.text.includes('पिन'));

    const docs = await processAssistantQuery('Aadhaar PAN aur Passport me kya antar hai');
    assert.ok(docs.text.includes('आधार कार्ड') && docs.text.includes('पैन कार्ड'));

    const career = await processAssistantQuery('10th ke baad kya kare kaun sa stream chune', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.ok(career.text.includes('कॉमर्स') && career.text.includes('आईटीआई'));

    const isro = await processAssistantQuery('ISRO और चंद्रयान 3 के बारे में बताइए');
    assert.ok(isro.text.includes('चंद्रयान-3') && isro.text.includes('बेंगलुरु'));
  });

  it('solves practical daily-life calculators (marks percentage, simple interest, units, age)', async () => {
    const marks = await processAssistantQuery('500 me se 387 kitne percent hue');
    assert.ok(marks.text.includes('77.4%') && marks.text.includes('प्रथम श्रेणी'));

    const interest = await processAssistantQuery('10000 पर 5% से 2 साल का ब्याज कितना होगा');
    assert.ok(interest.text.includes('1000') && interest.text.includes('11000'));

    const units = await processAssistantQuery('5 km me kitne meter hote hai');
    assert.ok(units.text.includes('5000'));

    const age = await processAssistantQuery('मेरा जन्म 2008 में हुआ मेरी उम्र कितनी है');
    const expectedAge = String(new Date().getFullYear() - 2008);
    assert.ok(age.text.includes(expectedAge));
  });

  it('allows natural Admin teaching commands, resolves follow-up pronouns, and answers other users in rephrased words', async () => {
    const directTeach = await processAssistantQuery(
      'अगर कोई पूछे रविवार को क्या होगा तो बताना सुबह 7 बजे साप्ताहिक टेस्ट होगा',
      { isAdmin: true },
    );
    assert.equal(directTeach.kind, 'save_confirmed');
    assert.ok(directTeach.factToPersist);
    assert.equal(directTeach.factToPersist?.questionHint, 'रविवार को क्या होगा');

    // Second user asks differently using Hinglish/rephrased phrasing
    const otherUserAsk = await processAssistantQuery('is Sunday ko kya hone wala hai?', {
      context: {
        responseLanguage: 'hi',
        learnedFacts: [directTeach.factToPersist!],
      },
    });
    assert.equal(otherUserAsk.kind, 'learned_memory');
    assert.ok(otherUserAsk.text.includes('सुबह 7 बजे साप्ताहिक टेस्ट होगा'));

    // Also test direct "याद रखो कि ..." Admin teaching phrasing + cross-user match
    const rememberCmd = await processAssistantQuery(
      'याद रखो कि कोचिंग की लाइब्रेरी दोपहर 2 बजे खुलती है',
      { isAdmin: true },
    );
    assert.equal(rememberCmd.kind, 'save_confirmed');
    assert.ok(rememberCmd.factToPersist);

    const askedByStudent = await processAssistantQuery('library kab open hoti hai?', {
      context: {
        responseLanguage: 'hi',
        learnedFacts: [rememberCmd.factToPersist!],
      },
    });
    assert.equal(askedByStudent.kind, 'learned_memory');
    assert.ok(askedByStudent.text.includes('दोपहर 2 बजे'));

    // Pronoun follow-up uses conversation context
    const kbItems = [
      buildKnowledgeItem({
        questionText: 'विज्ञान प्रयोगशाला की समय-सारणी क्या है?',
        answerText: 'विज्ञान प्रयोगशाला प्रतिदिन सुबह 8 बजे से दोपहर 1 बजे तक खुली रहती है।',
        category: 'Coaching',
      }),
    ];
    const followUp = await processAssistantQuery('उसका समय क्या है?', {
      knowledgeBase: kbItems,
      context: {
        responseLanguage: 'hi',
        recentTurns: [{ role: 'user', text: 'विज्ञान प्रयोगशाला के बारे में बताइए' }],
      },
    });
    assert.equal(followUp.kind, 'learned_memory');
    assert.ok(followUp.text.includes('सुबह 8 बजे से दोपहर 1 बजे तक'));
  });

  it('prepares natural Hindi speech for Web/Tech terms and avoids robotic eSpeak voices when natural voices exist', () => {
    const spoken = prepareTextForSpeech('HTTPS, UPI, OTP, QR, ISRO और Wi-Fi से 75% काम आसान है।', 'hi');
    assert.ok(spoken.includes('एच टी टी पी एस'));
    assert.ok(spoken.includes('यू पी आई'));
    assert.ok(spoken.includes('ओ टी पी'));
    assert.ok(spoken.includes('क्यू आर'));
    assert.ok(spoken.includes('इसरो'));
    assert.ok(spoken.includes('वाई फाई'));
    assert.ok(spoken.includes('75 प्रतिशत'));

    const voicesWithRobotic = [
      { name: 'eSpeak Hindi', lang: 'hi-IN', localService: true },
      { name: 'Microsoft Swara Online (Natural)', lang: 'hi-IN', localService: false },
    ] as unknown as SpeechSynthesisVoice[];
    const ranked = rankVoicesForLang(voicesWithRobotic, 'hi', false);
    assert.equal(ranked[0]?.name, 'Microsoft Swara Online (Natural)');
  });

  it('prefers natural male Indian voices and tunes adult male prosody pitch cleanly', () => {
    const hiVoices = [
      { name: 'eSpeak Hindi', lang: 'hi-IN', localService: true },
      { name: 'Microsoft Swara Online (Natural)', lang: 'hi-IN', localService: false },
      { name: 'Microsoft Madhur Online (Natural)', lang: 'hi-IN', localService: false },
    ] as unknown as SpeechSynthesisVoice[];
    const rankedHi = rankVoicesForLang(hiVoices, 'hi', false);
    assert.equal(rankedHi[0]?.name, 'Microsoft Madhur Online (Natural)');

    const enVoices = [
      { name: 'Microsoft Neerja Online (Natural)', lang: 'en-IN', localService: false },
      { name: 'Microsoft Prabhat Online (Natural)', lang: 'en-IN', localService: false },
    ] as unknown as SpeechSynthesisVoice[];
    const rankedEn = rankVoicesForLang(enVoices, 'en', false);
    assert.equal(rankedEn[0]?.name, 'Microsoft Prabhat Online (Natural)');

    const androidHiVoices = [
      { name: 'Google हिन्दी', lang: 'hi-IN', localService: true },
      { name: 'hi-in-x-hia-local', lang: 'hi-IN', localService: true },
      { name: 'hi-in-x-hid-local', lang: 'hi-IN', localService: true },
    ] as unknown as SpeechSynthesisVoice[];
    const rankedAndroidHi = rankVoicesForLang(androidHiVoices, 'hi', false);
    assert.equal(rankedAndroidHi[0]?.name, 'hi-in-x-hid-local');

    const prosodyMale = getHumanProsody('नमस्ते, मैं आपकी मदद के लिए हूँ।', 0, 'hi', rankedHi[0]);
    const prosodyFemaleFallback = getHumanProsody('नमस्ते, मैं आपकी मदद के लिए हूँ।', 0, 'hi', hiVoices[1]);
    assert.ok(prosodyMale.pitch <= 0.98 && prosodyMale.pitch >= 0.91, `Male pitch: ${prosodyMale.pitch}`);
    assert.ok(prosodyFemaleFallback.pitch <= 0.80 && prosodyFemaleFallback.pitch >= 0.73, `Fallback pitch: ${prosodyFemaleFallback.pitch}`);

    // Verify monotone transient-guarded WSOLA time-compression used by Natural Studio Male DSP at 0.795 / 1.06 (0.75) ratio
    const sampleRate = 24000;
    const toneLen = 4800; // 200ms
    const sine = new Float32Array(toneLen);
    for (let i = 0; i < toneLen; i += 1) {
      sine[i] = 0.6 * Math.sin((2 * Math.PI * 190 * i) / sampleRate);
    }
    const compressed = timeCompressForMalePitch(sine, sampleRate, 0.795 / 1.06);
    assert.ok(compressed.length > 3450 && compressed.length < 3750, `WSOLA length: ${compressed.length}`);
    let maxAmp = 0;
    let energy = 0;
    for (let i = 0; i < compressed.length; i += 1) {
      assert.ok(Number.isFinite(compressed[i]), 'WSOLA sample must be finite');
      const a = Math.abs(compressed[i]);
      if (a > maxAmp) maxAmp = a;
      energy += compressed[i] * compressed[i];
    }
    assert.ok(maxAmp > 0.3 && maxAmp <= 0.99, `WSOLA peak amplitude: ${maxAmp}`);
    assert.ok(energy > 50, `WSOLA retained signal energy: ${energy}`);
  });

  it('synthesizes shorthand trained Q=A pairs cleanly without echoing raw questions and handles broad GK & student isolation', async () => {
    const kb = parseDirectBulkTextCompat();
    const resColourHi = await processAssistantQuery('What is your favourite colour?', {
      knowledgeBase: kb,
      siteData: DEFAULT_SITE_DATA,
    });
    assert.ok(resColourHi.text.includes('मेरा पसंदीदा रंग लाल है'), `Got: ${resColourHi.text}`);
    assert.ok(!resColourHi.text.includes('What is your favrate'), `Echoed raw question: ${resColourHi.text}`);

    const resFlowerHi = await processAssistantQuery('aapka favrate flower kya hai?', {
      knowledgeBase: kb,
      siteData: DEFAULT_SITE_DATA,
    });
    assert.ok(resFlowerHi.text.includes('मेरा पसंदीदा फूल गुलाब है'), `Got: ${resFlowerHi.text}`);

    const resColourEn = await processAssistantQuery('What is your favourite colour? Reply in English', {
      knowledgeBase: kb,
      siteData: DEFAULT_SITE_DATA,
    });
    assert.ok(resColourEn.text.includes('My favourite colour is red'), `Got: ${resColourEn.text}`);

    // Broad offline encyclopedia coverage
    const gujarat = await processAssistantQuery('गुजरात की राजधानी क्या है?');
    assert.ok(gujarat.text.includes('गांधीनगर'));

    const japan = await processAssistantQuery('जापान की राजधानी और मुद्रा क्या है?');
    assert.ok(japan.text.includes('टोक्यो') && japan.text.includes('येन'));

    const water = await processAssistantQuery('पानी का सूत्र क्या होता है?');
    assert.ok(/एच टू ओ|H₂O|H2O/i.test(water.text), `Got: ${water.text}`);

    const bakingSoda = await processAssistantQuery('बेकिंग सोडा का सूत्र क्या है?');
    assert.ok(bakingSoda.text.includes('NaHCO₃'), `Got: ${bakingSoda.text}`);

    const solar = await processAssistantQuery('सौर मंडल का सबसे बड़ा ग्रह कौन सा है?');
    assert.ok(solar.text.includes('बृहस्पति') || /jupiter/i.test(solar.text), `Got: ${solar.text}`);

    // Normal heart rate must NOT collide with website feedback rating intent
    const heartRate = await processAssistantQuery('What is the normal human heart rate?');
    assert.ok(!heartRate.text.includes('5-star'), `Collided with rating: ${heartRate.text}`);
    assert.ok(/72|बीट|beat/i.test(heartRate.text), `Got: ${heartRate.text}`);

    // Update tracker & version query
    const updateQuery = await processAssistantQuery('यह कौन सा अपडेट है और क्या नया अपडेट हुआ है?');
    assert.ok(updateQuery.text.includes('13') && updateQuery.text.includes('2.7.0'), `Got: ${updateQuery.text}`);

    // Random unrelated gibberish must NOT falsely trigger coaching answers
    const randomUnrelated = await processAssistantQuery('क्वांटम थ्रस्टर हाइपरड्राइव कैलिब्रेशन कोड एक्सवाईजेड');
    assert.equal(randomUnrelated.kind, 'unknown');
    assert.ok(randomUnrelated.text.includes('Advice Coaching Classes'));

    // Non-admin user MUST NOT be able to teach or save new facts
    const studentSave = await processAssistantQuery(
      'अगर कोई पूछे खेल दिवस कब है तो बताना 29 अगस्त',
      { isAdmin: false },
    );
    assert.equal(studentSave.factToPersist, undefined);
    assert.equal(studentSave.pendingFactToSave, undefined);
    assert.ok(studentSave.text.includes('Admin'));

    const adminSave = await processAssistantQuery(
      'अगर कोई पूछे खेल दिवस कब है तो बताना 29 अगस्त',
      { isAdmin: true },
    );
    assert.equal(adminSave.kind, 'save_confirmed');
    assert.ok(adminSave.factToPersist);
    assert.ok(adminSave.text.includes('स्थायी रूप से सेव'));
  });

  it('understands deep Web/world knowledge and universal SMS, Hinglish, and regional phrasings seamlessly', async () => {
    const apiRes = await processAssistantQuery('frontend backend api kya hai');
    assert.ok(/एपीआई|API|फ़्रंटएंड|फ्रंटएंड|बैकएंड/.test(apiRes.text), `Got: ${apiRes.text}`);

    const seoRes = await processAssistantQuery('cookies cache seo kya hota hai');
    assert.ok(/कुकीज़|कैश|एसईओ|SEO/.test(seoRes.text), `Got: ${seoRes.text}`);

    const spaceRes = await processAssistantQuery('black hole aur light year kya hota hai');
    assert.ok(/ब्लैक होल|प्रकाश वर्ष/.test(spaceRes.text), `Got: ${spaceRes.text}`);

    const rbiRes = await processAssistantQuery('rbi aur gst kya hai');
    assert.ok(/रिज़र्व बैंक|जीएसटी|RBI|GST/.test(rbiRes.text), `Got: ${rbiRes.text}`);

    // Universal shorthand, Hinglish & regional phrasings
    const smsApi = await processAssistantQuery('wht is api mtlb btao');
    assert.ok(/एपीआई|API|फ़्रंटएंड|फ्रंटएंड/.test(smsApi.text), `Got: ${smsApi.text}`);

    const bhojInternet = await processAssistantQuery('internet ka hot ba');
    assert.ok(bhojInternet.text.includes('नेटवर्क') || bhojInternet.text.includes('इंटरनेट'), `Got: ${bhojInternet.text}`);

    const smsPm = await processAssistantQuery('pradhanmantri kn h');
    assert.ok(smsPm.text.includes('नरेन्द्र मोदी'), `Got: ${smsPm.text}`);

    const smsFees = await processAssistantQuery('fees ktna lagta hai', { siteData: DEFAULT_SITE_DATA });
    assert.equal(smsFees.topicId, 'fees_and_admission');

    const bookRes = await processAssistantQuery('godan lekhak kaun hain');
    assert.ok(bookRes.text.includes('प्रेमचंद'), `Got: ${bookRes.text}`);

    const japanShort = await processAssistantQuery('japan info');
    assert.ok(japanShort.text.includes('टोक्यो'), `Got: ${japanShort.text}`);
  });
});

function parseDirectBulkTextCompat() {
  return [
    buildKnowledgeItem({
      questionText: 'What is your favrate colour',
      answerText: 'red',
      category: 'Custom',
    }),
    buildKnowledgeItem({
      questionText: 'What is your favrate flower',
      answerText: 'rose',
      category: 'Custom',
    }),
  ];
}


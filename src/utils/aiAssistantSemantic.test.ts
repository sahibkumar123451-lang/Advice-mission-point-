import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { processAssistantQuery } from './aiAssistantSemantic';
import { detectLanguageRequest } from './chatbotKnowledgeBase';
import {
  createEmptySession,
  deriveSessionTitle,
  endActiveAssistantSession,
  loadActiveSessionId,
  saveActiveSessionId,
  saveChatSessions,
  startFreshAssistantSession,
} from './assistantSessions';
import {
  getHumanProsody,
  getNaturalPauseMs,
  prepareTextForSpeech,
  rankVoicesForLang,
  selectBestVoice,
  splitTextIntoSpeechChunks,
} from './assistantVoice';
import { DEFAULT_SITE_DATA } from './seedData';

function createMemoryLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
  };
}

describe('Advice Coaching Classes Personal AI Assistant (Website + Class 6-12 English)', () => {
  it('guides students through real Coaching & Website features step-by-step', async () => {
    const teacher = await processAssistantQuery('सुरेंद्र सर कौन हैं?', { siteData: DEFAULT_SITE_DATA });
    assert.equal(teacher.topicId, 'teacher_surendra_sir');
    assert.ok(teacher.text.includes('सुरेंद्र'));

    const dev = await processAssistantQuery('हरिओम कुमार कौन है?', { siteData: DEFAULT_SITE_DATA });
    assert.equal(dev.topicId, 'developer_hariom_kumar');
    assert.ok(dev.text.includes('हरिओम कुमार'));

    const address = await processAssistantQuery('coaching ramoli me kaha hai', {
      siteData: DEFAULT_SITE_DATA,
      context: { responseLanguage: 'en' },
    });
    assert.equal(address.topicId, 'contact_and_location');
    assert.ok(address.text.includes('Ramauli'));

    const fees = await processAssistantQuery('10th ki fees aur batch timing kya hai?', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(fees.topicId, 'fees_and_admission');
    assert.ok(fees.text.includes('दर्ज नहीं') || fees.text.includes('सुरेंद्र सर'));

    const rating = await processAssistantQuery('वेबसाइट पर रेटिंग और सुझाव कैसे दें?');
    assert.equal(rating.topicId, 'feature_rating_feedback');
    assert.ok(rating.suggestedActions.some((a) => a.action === 'nav_contact'));

    const settings = await processAssistantQuery('सेटिंग्स में क्या-क्या सुविधाएँ हैं?');
    assert.equal(settings.topicId, 'feature_settings_overview');

    const selfNotes = await processAssistantQuery('Self Notes kaise banaye aur PDF export kaise kare?');
    assert.ok(
      selfNotes.topicId === 'notes_and_pdf_resources' ||
        selfNotes.topicId?.startsWith('feature_self_notes'),
      `Unexpected selfNotes topicId: ${selfNotes.topicId}`,
    );
    assert.ok(selfNotes.text.includes('Self Notes') || selfNotes.text.includes('My Notes'));

    const ocr = await processAssistantQuery('photo se text OCR kaise nikale?');
    assert.ok(ocr.topicId?.includes('ocr') || ocr.text.includes('OCR'));

    const pwa = await processAssistantQuery('app mobile me install kaise kare?');
    assert.ok(pwa.topicId?.includes('install') || pwa.text.includes('Install'));

    const updates = await processAssistantQuery('ताज़ा अपडेट कहाँ दिखते हैं?');
    assert.equal(updates.topicId, 'feature_daily_updates');

    const adminHelp = await processAssistantQuery('admin panel kaise khole');
    assert.ok(adminHelp.topicId?.includes('admin') || adminHelp.text.includes('Admin'));
  });

  it('answers Class 6-12 English Grammar, Writing, Translation, and Vocabulary accurately', async () => {
    const tenses = await processAssistantQuery('Tense kya hota hai aur kitne prakar ke hote hain?');
    assert.equal(tenses.kind, 'english_edu');
    assert.ok(/Present|Past|Future/i.test(tenses.text));

    const present = await processAssistantQuery('Present Tense samjhao');
    assert.equal(present.kind, 'english_edu');
    assert.ok(/Indefinite|Continuous|Perfect/i.test(present.text));

    const voice = await processAssistantQuery('Active and Passive Voice rules samjhao');
    assert.equal(voice.kind, 'english_edu');
    assert.ok(/Passive|object|V3/i.test(voice.text));

    const narration = await processAssistantQuery('Direct Indirect Narration rules kya hain?');
    assert.equal(narration.kind, 'english_edu');
    assert.ok(/Indirect|Reporting|said/i.test(narration.text));

    const articles = await processAssistantQuery('a an the articles ka use kaise kare');
    assert.equal(articles.kind, 'english_edu');
    assert.ok(/vowel|consonant|specific/i.test(articles.text));

    const prepositions = await processAssistantQuery('Preposition in on at ka use samjhao');
    assert.equal(prepositions.kind, 'english_edu');
    assert.ok(/\bin\b|\bon\b|\bat\b/i.test(prepositions.text));

    const modals = await processAssistantQuery('can could should modal verbs samjhao');
    assert.equal(modals.kind, 'english_edu');

    const sva = await processAssistantQuery('Subject Verb Agreement rules batao');
    assert.equal(sva.kind, 'english_edu');

    const noun = await processAssistantQuery('Noun ki paribhasha aur types batao');
    assert.equal(noun.kind, 'english_edu');
    assert.ok(/Noun|संज्ञा/i.test(noun.text));

    const appWrite = await processAssistantQuery('leave application kaise likhe English me');
    assert.equal(appWrite.kind, 'english_edu');
    assert.ok(/Principal|Subject|leave/i.test(appWrite.text));

    const essay = await processAssistantQuery('English essay writing format kaise likhe');
    assert.equal(essay.kind, 'english_edu');

    const vocab = await processAssistantQuery('english synonyms antonyms vocabulary');
    assert.equal(vocab.kind, 'english_edu');
  });

  it('distinguishes English translation questions from language-switch commands', async () => {
    const trCmd = detectLanguageRequest('मैं स्कूल जाता हूँ english me kaise kahe');
    assert.equal(trCmd.isCommandOnly, false);

    const trRes = await processAssistantQuery('मैं स्कूल जाता हूँ english me kaise kahe');
    assert.equal(trRes.kind, 'english_edu');

    const switchCmd = detectLanguageRequest('Reply in English');
    assert.equal(switchCmd.requested, 'en');
    assert.equal(switchCmd.isCommandOnly, true);

    const switchRes = await processAssistantQuery('Reply in English');
    assert.equal(switchRes.kind, 'language_switch');
    assert.equal(switchRes.responseLanguage, 'en');

    const backHi = await processAssistantQuery('हिंदी में बताओ', {
      context: { responseLanguage: 'en' },
    });
    assert.equal(backHi.kind, 'language_switch');
    assert.equal(backHi.responseLanguage, 'hi');

    const unsupported = await processAssistantQuery('Reply in French');
    assert.equal(unsupported.kind, 'language_switch');
    assert.equal(unsupported.responseLanguage, 'hi');
  });

  it('covers Class 12 English Rainbow Part II Prose & Poetry chapters accurately', async () => {
    const proseList = await processAssistantQuery('Class 12 English Prose chapters list batao');
    assert.equal(proseList.kind, 'english_edu');
    assert.ok(proseList.text.includes('Indian Civilization and Culture'));

    const poetryList = await processAssistantQuery('Class 12 English Poetry poems list batao');
    assert.equal(poetryList.kind, 'english_edu');
    assert.ok(poetryList.text.includes('Sweetest Love'));

    const ch1 = await processAssistantQuery('Indian Civilization and Culture summary aur author kaun hain?');
    assert.equal(ch1.kind, 'english_edu');
    assert.ok(/Gandhi|गांधी/i.test(ch1.text));

    const bharat = await processAssistantQuery('Bharat Is My Home ke author kaun hain?');
    assert.equal(bharat.kind, 'english_edu');
    assert.ok(/Zakir|ज़ाकिर|जाकिर/i.test(bharat.text));

    const snuff = await processAssistantQuery('A Pinch of Snuff summary');
    assert.equal(snuff.kind, 'english_edu');
    assert.ok(/Malgonkar|मालगोंकर/i.test(snuff.text));

    const soldier = await processAssistantQuery('The Soldier poem summary');
    assert.equal(soldier.kind, 'english_edu');
    assert.ok(/Rupert Brooke|ब्रुक/i.test(soldier.text));

    const snake = await processAssistantQuery('Snake poem by D H Lawrence summary');
    assert.equal(snake.kind, 'english_edu');
    assert.ok(/Lawrence|लॉरेंस/i.test(snake.text));

    const grandmother = await processAssistantQuery("My Grandmother's House poem author");
    assert.equal(grandmother.kind, 'english_edu');
    assert.ok(/Kamala Das|कमला दास/i.test(grandmother.text));
  });

  it('responds politely and honestly to unknown, out-of-scope, or unsupported facility questions without guessing', async () => {
    const pm = await processAssistantQuery('भारत का प्रधानमंत्री कौन है?');
    assert.equal(pm.kind, 'out_of_domain');
    assert.ok(!pm.text.includes('नरेन्द्र मोदी'), 'Must not answer out-of-scope GK');
    assert.ok(pm.text.includes('Advice Coaching Classes'));

    const cooking = await processAssistantQuery('पनीर बटर मसाला बनाने की रेसिपी बताओ');
    assert.equal(cooking.kind, 'out_of_domain');
    assert.ok(cooking.text.includes('Advice Coaching Classes'));

    const cricket = await processAssistantQuery('IPL me kal kaun jeeta?');
    assert.equal(cricket.kind, 'out_of_domain');

    const hostel = await processAssistantQuery('क्या कोचिंग में हॉस्टल या बस सेवा है?');
    assert.equal(hostel.kind, 'out_of_domain');
    assert.ok(hostel.text.includes('सुरेंद्र सर'));

    const enOut = await processAssistantQuery('Who won the FIFA World Cup 2022?', {
      context: { responseLanguage: 'en' },
    });
    assert.equal(enOut.kind, 'out_of_domain');
    assert.ok(enOut.text.includes('Advice Coaching Classes'));
  });

  it('handles respectful greetings and clean follow-up turns naturally', async () => {
    const hello = await processAssistantQuery('Hello');
    assert.equal(hello.kind, 'chitchat');
    assert.ok(/नमस्ते|प्रणाम|जी/.test(hello.text));

    const classes = await processAssistantQuery('कौन-कौन सी कक्षाएँ पढ़ाई जाती हैं?', {
      siteData: DEFAULT_SITE_DATA,
    });
    assert.equal(classes.topicId, 'classes_and_curriculum');
    assert.ok(classes.text.includes('6 से 12'));

    // Also verify female Hindi tone on out-of-scope response (no male self-references)
    const scopeCheck = await processAssistantQuery('आज का मौसम कैसा रहेगा?');
    assert.equal(scopeCheck.kind, 'out_of_domain');
    assert.ok(!/करूँगा|सकता हूँ|बना हूँ|चाहता/.test(scopeCheck.text), `Unexpected male verb in: ${scopeCheck.text}`);
  });

  it('strongly prefers sweet, lively, slightly faster female voices with crisp natural pauses', () => {
    const hiVoices = [
      { name: 'eSpeak Hindi', lang: 'hi-IN', localService: true },
      { name: 'Microsoft Madhur Online (Natural)', lang: 'hi-IN', localService: false },
      { name: 'Microsoft Swara Online (Natural)', lang: 'hi-IN', localService: false },
    ] as unknown as SpeechSynthesisVoice[];
    assert.equal(selectBestVoice(hiVoices, 'hi')?.name, 'Microsoft Swara Online (Natural)');

    const enVoices = [
      { name: 'Microsoft Prabhat Online (Natural)', lang: 'en-IN', localService: false },
      { name: 'Microsoft Neerja Online (Natural)', lang: 'en-IN', localService: false },
    ] as unknown as SpeechSynthesisVoice[];
    assert.equal(selectBestVoice(enVoices, 'en')?.name, 'Microsoft Neerja Online (Natural)');

    const offlineVoices = [
      { name: 'Google हिन्दी', lang: 'hi-IN', localService: false },
      { name: 'Local Hindi', lang: 'hi-IN', localService: true },
    ] as unknown as SpeechSynthesisVoice[];
    assert.equal(rankVoicesForLang(offlineVoices, 'hi', true)[0]?.name, 'Local Hindi');

    const neutralHi = getHumanProsody('नमस्ते, मैं आपकी मदद के लिए हूँ।', 0, 'hi', hiVoices[2]);
    const questionHi = getHumanProsody('क्या आप इसे फिर से समझना चाहेंगे?', 1, 'hi', hiVoices[2]);
    const exclaimHi = getHumanProsody('वाह, बहुत बढ़िया!', 0, 'hi', hiVoices[2]);
    const neutralEn = getHumanProsody('Here is the grammar rule for tenses.', 0, 'en', enVoices[1]);

    assert.ok(neutralHi.rate >= 1.05, `Expected lively faster Hindi rate, got ${neutralHi.rate}`);
    assert.ok(neutralEn.rate >= 1.06, `Expected lively faster English rate, got ${neutralEn.rate}`);
    assert.ok(questionHi.pitch > neutralHi.pitch, 'Question intonation should rise naturally');
    assert.ok(exclaimHi.rate > questionHi.rate, 'Exclamation should sound livelier');

    assert.equal(getNaturalPauseMs('सोचिए…'), 320);
    assert.equal(getNaturalPauseMs('क्या आप तैयार हैं?'), 260);
    assert.equal(getNaturalPauseMs('ठीक है।'), 210);
    assert.equal(getNaturalPauseMs('अरे हाँ,'), 125);

    const spoken = prepareTextForSpeech('**सुरेंद्र सर** PDF और OCR नोट्स दिखाते हैं।', 'hi');
    assert.ok(!spoken.includes('**'));
    assert.ok(spoken.includes('पी डी एफ') && spoken.includes('ओ सी आर'));
    assert.ok(splitTextIntoSpeechChunks('यह एक वाक्य है। यह दूसरा वाक्य है।', 20).length >= 2);
  });

  it('understands direct website navigation commands without auto-navigating on how-to questions', async () => {
    const notesNav = await processAssistantQuery('Notes khol do');
    assert.equal(notesNav.autoNavigateAction, 'nav_notes');

    const selfNotesNav = await processAssistantQuery('Self Notes pe le jao');
    assert.equal(selfNotesNav.autoNavigateAction, 'nav_self_notes');

    const settingsNav = await processAssistantQuery('Settings open');
    assert.equal(settingsNav.autoNavigateAction, 'nav_settings');

    const homeNav = await processAssistantQuery('Home le chalo');
    assert.equal(homeNav.autoNavigateAction, 'nav_home');

    const contactNav = await processAssistantQuery('Contact kholo');
    assert.equal(contactNav.autoNavigateAction, 'nav_contact');

    const aboutNav = await processAssistantQuery('About kholo');
    assert.equal(aboutNav.autoNavigateAction, 'nav_about');

    const profileNav = await processAssistantQuery('Profile kholo');
    assert.equal(profileNav.autoNavigateAction, 'open_profile');

    const howTo = await processAssistantQuery('Notes kaise khole?');
    assert.equal(howTo.autoNavigateAction, undefined);
  });

  it('answers Class 12 Rainbow Part II detailed Q&A and Class 6-12 practice sets accurately', async () => {
    const prose1 = await processAssistantQuery('Class 12 English Prose Ch 1 Q&A batao');
    assert.equal(prose1.kind, 'english_edu');
    assert.ok(/Gandhi|गांधी|civilization/i.test(prose1.text));

    const restless = await processAssistantQuery('What does restless bird mean in Indian Civilization and Culture?');
    assert.equal(restless.kind, 'english_edu');

    const nanukaka = await processAssistantQuery('Nanukaka character sketch A Pinch of Snuff');
    assert.equal(nanukaka.kind, 'english_edu');
    assert.ok(/Nanukaka|नानूकाका/i.test(nanukaka.text));

    const seibei = await processAssistantQuery('Seibei gourd 600 yen The Artist');
    assert.equal(seibei.kind, 'english_edu');

    const benjy = await processAssistantQuery('Benjy The Earth question answer');
    assert.equal(benjy.kind, 'english_edu');

    const oxen = await processAssistantQuery('Oxen Meadows A Marriage Proposal');
    assert.equal(oxen.kind, 'english_edu');

    const macavity = await processAssistantQuery('Macavity Hidden Paw poem question answer');
    assert.equal(macavity.kind, 'english_edu');

    const tower = await processAssistantQuery('Tower of Silence Fire Hymn');
    assert.equal(tower.kind, 'english_edu');

    const kingExile = await processAssistantQuery('king in exile Snake poem');
    assert.equal(kingExile.kind, 'english_edu');

    const verbs = await processAssistantQuery('V1 V2 V3 verb forms list');
    assert.equal(verbs.kind, 'english_edu');

    const idioms = await processAssistantQuery('idioms and phrases with meaning');
    assert.equal(idioms.kind, 'english_edu');

    const oneWord = await processAssistantQuery('one word substitution examples');
    assert.equal(oneWord.kind, 'english_edu');

    const voiceEx = await processAssistantQuery('Active to Passive voice examples');
    assert.equal(voiceEx.kind, 'english_edu');

    const narrEx = await processAssistantQuery('Direct to Indirect narration examples');
    assert.equal(narrEx.kind, 'english_edu');

    const diary = await processAssistantQuery('diary entry format kaise likhe');
    assert.equal(diary.kind, 'english_edu');
  });

  it('never mentions the old brand name in coaching identity replies', async () => {
    const idHi = await processAssistantQuery('Advice Coaching Classes kya hai?');
    assert.ok(idHi.text.includes('Advice Coaching Classes'));
    assert.ok(!/mission\s*point/i.test(idHi.text));
  });

  it('guarantees fresh empty isolated sessions on reopen while preserving old chats in History', () => {
    const prevWin = (globalThis as Record<string, unknown>).window;
    const prevLs = (globalThis as Record<string, unknown>).localStorage;
    const mem = createMemoryLocalStorage();
    (globalThis as Record<string, unknown>).window = {};
    (globalThis as Record<string, unknown>).localStorage = mem;

    try {
      const oldSession = createEmptySession('hi');
      oldSession.messages = [
        {
          id: 'u1',
          role: 'user',
          text: 'सुरेंद्र सर के बारे में बताइए',
          lang: 'hi',
          createdAt: new Date().toISOString(),
        },
      ];
      oldSession.title = deriveSessionTitle(oldSession.messages, 'hi');
      oldSession.context.lastTopicId = 'teacher_surendra_sir';

      saveChatSessions([oldSession]);
      saveActiveSessionId(oldSession.id);
      assert.equal(loadActiveSessionId(), oldSession.id);

      // Reopening assistant MUST start a brand-new empty session and keep old chats only in History
      const reopened = startFreshAssistantSession('hi');
      assert.equal(loadActiveSessionId(), null);
      assert.notEqual(reopened.activeSession.id, oldSession.id);
      assert.equal(reopened.activeSession.messages.length, 0);
      assert.equal(reopened.activeSession.context.lastTopicId, undefined);
      assert.equal(reopened.sessions.length, 1);
      assert.equal(reopened.sessions[0].id, oldSession.id);
      assert.equal(reopened.sessions[0].title, 'सुरेंद्र सर के बारे में बताइए');

      // Closing clears active session marker cleanly
      saveActiveSessionId(reopened.activeSession.id);
      endActiveAssistantSession();
      assert.equal(loadActiveSessionId(), null);
    } finally {
      if (prevWin === undefined) delete (globalThis as Record<string, unknown>).window;
      else (globalThis as Record<string, unknown>).window = prevWin;
      if (prevLs === undefined) delete (globalThis as Record<string, unknown>).localStorage;
      else (globalThis as Record<string, unknown>).localStorage = prevLs;
    }
  });
});

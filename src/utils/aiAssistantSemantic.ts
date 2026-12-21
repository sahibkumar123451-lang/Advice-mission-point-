import type { SiteData } from '../types/coaching';
import type { AssistantLang } from './assistantVoice';
import { matchEnglishEducationQuery } from './englishEducationKb';
import {
  CLARIFICATION_RESPONSE_EN,
  CLARIFICATION_RESPONSE_HI,
  KNOWLEDGE_BASE_ITEMS,
  detectLanguageRequest,
  getPoliteScopeReply,
  hasUnsupportedFacilityQuery,
  isAffirmativeFollowUp,
  matchDirectNavigationIntent,
  matchGreetingOrConversation,
  matchWebsiteFeature,
  normalizeQueryText,
  searchKnowledgeBaseFast,
  stripLanguageDirective,
  type AssistantContext,
  type KnowledgeItem,
  type ProcessedQueryResult,
} from './chatbotKnowledgeBase';

export interface ProcessQueryOptions {
  siteData?: SiteData;
  context?: AssistantContext;
  preferredLanguage?: AssistantLang;
}

function buildResultFromItem(
  item: KnowledgeItem,
  lang: AssistantLang,
  queryNorm: string,
  kind: 'exact_kb' | 'semantic_kb',
  siteData?: SiteData,
): ProcessedQueryResult {
  const built = item.buildAnswer(lang, queryNorm, siteData);
  return {
    text: built.text,
    responseLanguage: lang,
    topicId: item.id,
    kind,
    suggestedActions: built.suggestedActions || [],
    followUp: built.followUp,
  };
}

/**
 * Focused, zero-API, 100% offline-ready Personal AI Assistant Engine for Advice Coaching Classes.
 * Strictly handles ONLY:
 *   1. Coaching Website & App Assistant (all real features, step-by-step help, troubleshooting)
 *   2. Class 6–12 English Education Assistant (Grammar, Translation, Vocabulary, Writing, Class 12 Prose & Poetry)
 * Everything unknown or outside these two areas receives a warm, polite, honest scope reply.
 */
export async function processAssistantQuery(
  rawQuery: string,
  options: ProcessQueryOptions = {},
): Promise<ProcessedQueryResult> {
  const trimmed = rawQuery.trim();
  const baseLang: AssistantLang =
    options.context?.responseLanguage || options.preferredLanguage || 'hi';

  if (!trimmed) {
    return {
      text: baseLang === 'en' ? CLARIFICATION_RESPONSE_EN : CLARIFICATION_RESPONSE_HI,
      responseLanguage: baseLang,
      kind: 'clarification',
      suggestedActions: [],
    };
  }

  // 1. Explicit language switch requests (Hindi / English)
  const langCmd = detectLanguageRequest(trimmed);
  if (langCmd.requested === 'other') {
    return {
      text:
        baseLang === 'en'
          ? 'Right now I reply in Hindi and English. Please ask in Hindi or English!'
          : 'जी, अभी मैं हिंदी और English में ही जवाब दे सकती हूँ। कृपया अपना सवाल हिंदी या English में पूछ लीजिए।',
      responseLanguage: baseLang,
      kind: 'language_switch',
      suggestedActions: [],
    };
  }

  const activeLang: AssistantLang = langCmd.requested || baseLang;

  if (langCmd.requested && langCmd.isCommandOnly) {
    return {
      text:
        activeLang === 'en'
          ? 'Sure! I will reply in English from now on. How can I help you with our website or English?'
          : 'जी बिल्कुल! अब से मैं आपसे सहज और साफ़ हिंदी में बात करूँगी। बताइए, क्या मदद करूँ?',
      responseLanguage: activeLang,
      kind: 'language_switch',
      suggestedActions: [],
    };
  }

  const effectiveQuery = langCmd.requested ? stripLanguageDirective(trimmed) || trimmed : trimmed;
  const queryNorm = normalizeQueryText(effectiveQuery);

  // 2. Affirmative reply to an optional follow-up suggestion inside the current session
  if (options.context?.lastFollowUpTopicId && isAffirmativeFollowUp(effectiveQuery)) {
    const followItem = KNOWLEDGE_BASE_ITEMS.find(
      (i) => i.id === options.context?.lastFollowUpTopicId,
    );
    if (followItem) {
      const syntheticNorm = options.context.lastFollowUpQuestion
        ? normalizeQueryText(options.context.lastFollowUpQuestion)
        : queryNorm;
      return buildResultFromItem(followItem, activeLang, syntheticNorm, 'exact_kb', options.siteData);
    }
  }

  // 3. Warm, respectful greetings & identity
  const greetingReply = matchGreetingOrConversation(effectiveQuery, activeLang);
  if (greetingReply) {
    return {
      text: greetingReply,
      responseLanguage: activeLang,
      kind: 'chitchat',
      suggestedActions: [],
    };
  }

  // 4. Honest refusal for unsupported facilities (never claim features that do not exist)
  if (hasUnsupportedFacilityQuery(queryNorm)) {
    return {
      text:
        activeLang === 'en'
          ? 'That facility is not listed or available on our Advice Coaching Classes website right now. For accurate details, please contact Surendra Sir directly.'
          : 'जी सर, यह सुविधा अभी हमारी Advice Coaching Classes की वेबसाइट या उपलब्ध जानकारी में दर्ज नहीं है। पक्की जानकारी के लिए कृपया सीधे सुरेंद्र सर से संपर्क करें, मैं गलत दावा नहीं करना चाहती।',
      responseLanguage: activeLang,
      kind: 'out_of_domain',
      suggestedActions: [{ label: activeLang === 'en' ? 'Open Contact' : 'संपर्क खोलें', action: 'nav_contact' }],
    };
  }

  // 4.5 Direct smart navigation command ("Notes khol do", "Self Notes pe le jao", "Settings open")
  const navIntent = matchDirectNavigationIntent(effectiveQuery, queryNorm, activeLang);
  if (navIntent) {
    return {
      text: navIntent.text,
      responseLanguage: activeLang,
      topicId: navIntent.topicId,
      kind: 'exact_kb',
      suggestedActions: navIntent.suggestedActions,
      autoNavigateAction:
        navIntent.autoNavigateAction === 'open_maps' ? undefined : navIntent.autoNavigateAction,
    };
  }

  // 5. Coaching Website & App Feature step-by-step assistant
  const featureHit = matchWebsiteFeature(queryNorm, activeLang);
  if (featureHit) {
    return {
      text: featureHit.text,
      responseLanguage: activeLang,
      topicId: featureHit.topicId,
      kind: 'exact_kb',
      suggestedActions: featureHit.suggestedActions,
      followUp: featureHit.followUp,
    };
  }

  // 6. Class 6–12 English Education Assistant (Grammar, Translation, Vocabulary, Writing & Class 12 chapters)
  const englishHit = matchEnglishEducationQuery(effectiveQuery, queryNorm, activeLang);
  if (englishHit) {
    return {
      text: englishHit.text,
      responseLanguage: activeLang,
      topicId: englishHit.topicId,
      kind: 'english_edu',
      suggestedActions: [],
    };
  }

  // 7. Coaching core knowledge base (Surendra Sir, Hariom Kumar, Address, Fees honesty, Notes, OCR, Motto)
  const fastResult = searchKnowledgeBaseFast(effectiveQuery, {
    ...options.context,
    responseLanguage: activeLang,
  });

  if (fastResult.item && fastResult.score >= 16) {
    return buildResultFromItem(fastResult.item, activeLang, queryNorm, 'exact_kb', options.siteData);
  }

  if (fastResult.item && fastResult.score >= 11) {
    const semSummaryNorm = normalizeQueryText(
      `${fastResult.item.titleEn} ${fastResult.item.titleHi} ${fastResult.item.semanticSummary}`,
    );
    const queryTokens = queryNorm.split(/\s+/).filter((t) => t.length >= 3);
    const overlapCount = queryTokens.filter((t) => semSummaryNorm.includes(t)).length;
    if (overlapCount >= 2) {
      return buildResultFromItem(fastResult.item, activeLang, queryNorm, 'semantic_kb', options.siteData);
    }
  }

  // 8. Short ambiguous input -> gentle clarification
  if (queryNorm.split(/\s+/).length <= 1 && queryNorm.length <= 3) {
    return {
      text: activeLang === 'en' ? CLARIFICATION_RESPONSE_EN : CLARIFICATION_RESPONSE_HI,
      responseLanguage: activeLang,
      kind: 'clarification',
      suggestedActions: [],
    };
  }

  // 9. Polite, honest unknown / out-of-scope response (never guesses or fabricates)
  return {
    text: getPoliteScopeReply(queryNorm, activeLang),
    responseLanguage: activeLang,
    kind: 'out_of_domain',
    suggestedActions: [],
  };
}

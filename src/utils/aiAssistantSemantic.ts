import type { SiteData } from '../types/coaching';
import type { AssistantLang } from './assistantVoice';
import {
  buildLearnedFactRecord,
  isTeachableFactStatement,
  matchLearnedFact,
  parseSaveCommand,
} from './assistantMemory';
import { matchWebsiteFeature } from './chatbotExtras';
import {
  CLARIFICATION_RESPONSE_EN,
  CLARIFICATION_RESPONSE_HI,
  KNOWLEDGE_BASE_ITEMS,
  UNKNOWN_QUERY_RESPONSE_EN,
  UNKNOWN_QUERY_RESPONSE_HI,
  detectLanguageRequest,
  isAffirmativeFollowUp,
  matchBasicMath,
  matchGeneralKnowledge,
  matchGreetingOrConversation,
  normalizeQueryText,
  searchKnowledgeBaseFast,
  stripLanguageDirective,
  type AssistantContext,
  type KnowledgeItem,
  type ProcessedQueryResult,
} from './chatbotKnowledgeBase';

export type ModelLoadStatus = 'idle' | 'loading' | 'ready' | 'error' | 'offline';

let extractorInstance: ((input: string, opts: { pooling: 'mean'; normalize: true }) => Promise<{ data: Float32Array }>) | null = null;
let modelLoadingPromise: Promise<boolean> | null = null;
let itemEmbeddingsCache: Map<string, number[]> = new Map();
let modelStatus: ModelLoadStatus = 'idle';

export function getSemanticModelStatus(): ModelLoadStatus {
  return modelStatus;
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function loadSemanticModel(): Promise<boolean> {
  if (extractorInstance) return true;
  if (modelLoadingPromise) return modelLoadingPromise;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    modelStatus = 'offline';
    return false;
  }

  modelStatus = 'loading';
  modelLoadingPromise = (async () => {
    try {
      const { pipeline, env } = await import('@xenova/transformers');
      env.allowLocalModels = false;
      env.useBrowserCache = true;

      const extractor = (await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        quantized: true,
      })) as unknown as (
        input: string,
        opts: { pooling: 'mean'; normalize: true },
      ) => Promise<{ data: Float32Array }>;

      const embeddings = new Map<string, number[]>();
      for (const item of KNOWLEDGE_BASE_ITEMS) {
        const text = `${item.titleEn} ${item.keywords.slice(0, 10).join(' ')} ${item.semanticSummary}`;
        const out = await extractor(text, { pooling: 'mean', normalize: true });
        embeddings.set(item.id, Array.from(out.data));
      }
      extractorInstance = extractor;
      itemEmbeddingsCache = embeddings;
      modelStatus = 'ready';
      return true;
    } catch {
      modelStatus = 'error';
      return false;
    } finally {
      modelLoadingPromise = null;
    }
  })();

  return modelLoadingPromise;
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

export interface ProcessQueryOptions {
  siteData?: SiteData;
  context?: AssistantContext;
  preferredLanguage?: AssistantLang;
  enableSemanticModel?: boolean;
}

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

  // 1. Check `advice.ai.save` command (supports saving previous taught message OR inline fact!)
  const saveCmd = parseSaveCommand(trimmed);
  if (saveCmd.isSaveCommand) {
    const candidateFact =
      saveCmd.inlineFact.length >= 6
        ? saveCmd.inlineFact
        : options.context?.pendingFactToSave?.trim() ||
          [...(options.context?.recentTurns || [])]
            .reverse()
            .find((t) => t.role === 'user' && isTeachableFactStatement(t.text))?.text ||
          '';

    if (!candidateFact || candidateFact.length < 4) {
      return {
        text:
          baseLang === 'en'
            ? 'Please tell me the information first, and then write advice.ai.save so I can remember it for everyone.'
            : 'जी, पहले मुझे वह जानकारी बता दीजिए जिसे आप याद करवाना चाहते हैं, फिर लिख दीजिए: advice.ai.save — मैं उसे तुरंत अपने मन में सेव कर लूँगा।',
        responseLanguage: baseLang,
        kind: 'save_prompt',
        suggestedActions: [],
      };
    }

    const record = buildLearnedFactRecord(candidateFact);
    return {
      text:
        baseLang === 'en'
          ? `Got it! I have saved this warmly in my memory: "${record.factText}". Whenever anyone asks about it, I will share this answer.`
          : `जी बिल्कुल! मैंने यह बात बड़े प्यार से याद कर ली है: "${record.factText}"। अब आगे से कोई भी यह पूछेगा तो मैं यही जानकारी बता दूँगा।`,
      responseLanguage: baseLang,
      kind: 'save_confirmed',
      suggestedActions: [],
      factToPersist: record,
      pendingFactToSave: undefined,
    };
  }

  // 2. Detect explicit response language switch request (default is ALWAYS warm pure Hindi!)
  const langCmd = detectLanguageRequest(trimmed);
  if (langCmd.requested === 'other') {
    return {
      text:
        baseLang === 'en'
          ? 'Right now I speak warmly in Hindi (default) and English. Please ask in Hindi or say "Reply in English".'
          : 'जी, अभी मैं मीठी हिंदी (मुख्य भाषा) और अंग्रेज़ी में ही जवाब दे सकता हूँ। कृपया अपना सवाल हिंदी में पूछिए।',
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
          ? 'Sure! I will reply kindly in English from now on. How can I help you?'
          : 'जी बिल्कुल! अब से मैं आपसे पूरी तरह प्यार भरी हिंदी में बात करूँगा। बताइए, क्या मदद करूँ?',
      responseLanguage: activeLang,
      kind: 'language_switch',
      suggestedActions: [],
    };
  }

  const effectiveQuery = langCmd.requested ? stripLanguageDirective(trimmed) || trimmed : trimmed;
  const queryNorm = normalizeQueryText(effectiveQuery);

  // 3. Affirmative reply to previous single optional follow-up suggestion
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

  // 4. Warm natural greetings & everyday conversation
  const greetingReply = matchGreetingOrConversation(effectiveQuery, activeLang);
  if (greetingReply) {
    return {
      text: greetingReply,
      responseLanguage: activeLang,
      kind: 'chitchat',
      suggestedActions: [],
    };
  }

  // 5. Recall user-taught learned facts FIRST (cross-user shared memory via advice.ai.save!)
  if (options.context?.learnedFacts && options.context.learnedFacts.length > 0 && !isTeachableFactStatement(effectiveQuery)) {
    const matchedFact = matchLearnedFact(effectiveQuery, options.context.learnedFacts);
    if (matchedFact) {
      return {
        text:
          activeLang === 'en'
            ? `From what I have learned: ${matchedFact.factText}`
            : `जी, मुझे जो जानकारी सिखाई गई है, उसके अनुसार— ${matchedFact.factText}`,
        responseLanguage: activeLang,
        kind: 'learned_memory',
        suggestedActions: [],
      };
    }
  }

  // 6. Basic offline arithmetic (e.g., "12 + 8", "500 का 20%")
  const mathReply = matchBasicMath(effectiveQuery, activeLang);
  if (mathReply) {
    return {
      text: mathReply,
      responseLanguage: activeLang,
      kind: 'general_knowledge',
      suggestedActions: [],
    };
  }

  // 7. Curated offline General Knowledge (PM, President, CM, capitals, symbols, date, time, solar system, etc.)
  const gkReply = matchGeneralKnowledge(effectiveQuery, activeLang);
  if (gkReply) {
    return {
      text: gkReply,
      responseLanguage: activeLang,
      kind: 'general_knowledge',
      suggestedActions: [],
    };
  }

  // 8. Check if user is sharing a NEW teachable fact (e.g., "सुरेंद्र सर के पापा का नाम ... है")
  //    Wait: don't intercept coaching questions or normal greetings—only genuine declarative statements!
  if (isTeachableFactStatement(effectiveQuery)) {
    // Check if it closely contradicts/duplicates nothing crucial; offer kindly to save via advice.ai.save
    return {
      text:
        activeLang === 'en'
          ? `Thank you for sharing that! If you would like me to remember this for everyone, simply write advice.ai.save in your next message.`
          : `जी, बहुत अच्छी जानकारी साझा की आपने! अगर आप चाहते हैं कि मैं यह बात हमेशा के लिए याद रखूँ ताकि आगे कोई भी पूछे तो बता सकूँ, तो बस अगले संदेश में लिख दीजिए: advice.ai.save`,
      responseLanguage: activeLang,
      kind: 'save_prompt',
      suggestedActions: [],
      pendingFactToSave: effectiveQuery,
    };
  }

  // 8b. Deep understanding of EVERY website feature (Rating, Settings, Notifications, Camera, Offline Storage, Share, Typing Assets, Updates, Profile, Self Notes Backup, Videos, About cards, Assistant guide)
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

  // 9. Fast hybrid keyword + fuzzy + context coaching knowledge base search
  const fastResult = searchKnowledgeBaseFast(effectiveQuery, {
    ...options.context,
    responseLanguage: activeLang,
  });

  if (fastResult.item && fastResult.score >= 12) {
    return buildResultFromItem(fastResult.item, activeLang, queryNorm, 'exact_kb', options.siteData);
  }

  // 10. Optional lazy-loaded semantic model (when online & cached)
  if (extractorInstance && itemEmbeddingsCache.size > 0) {
    try {
      const output = await extractorInstance(effectiveQuery, { pooling: 'mean', normalize: true });
      const queryVec = Array.from(output.data);
      let bestSim = -1;
      let bestItem: KnowledgeItem | null = null;
      for (const item of KNOWLEDGE_BASE_ITEMS) {
        const itemVec = itemEmbeddingsCache.get(item.id);
        if (!itemVec) continue;
        const sim = cosineSimilarity(queryVec, itemVec);
        if (sim > bestSim) {
          bestSim = sim;
          bestItem = item;
        }
      }
      if (bestItem && bestSim >= 0.45) {
        return buildResultFromItem(bestItem, activeLang, queryNorm, 'semantic_kb', options.siteData);
      }
    } catch {
      // Fall back cleanly
    }
  } else if (options.enableSemanticModel && modelStatus === 'idle' && !fastResult.item) {
    void loadSemanticModel();
  }

  if (fastResult.item && fastResult.score >= 4) {
    return buildResultFromItem(fastResult.item, activeLang, queryNorm, 'exact_kb', options.siteData);
  }

  // 11. Short ambiguous input -> warm polite clarification
  if (queryNorm.split(/\s+/).length <= 1 && queryNorm.length <= 3) {
    return {
      text: activeLang === 'en' ? CLARIFICATION_RESPONSE_EN : CLARIFICATION_RESPONSE_HI,
      responseLanguage: activeLang,
      kind: 'clarification',
      suggestedActions: [],
    };
  }

  // 12. Honest, gentle, humble unknown reply — invite teaching via advice.ai.save
  return {
    text: activeLang === 'en' ? UNKNOWN_QUERY_RESPONSE_EN : UNKNOWN_QUERY_RESPONSE_HI,
    responseLanguage: activeLang,
    kind: 'unknown',
    suggestedActions: [{ label: activeLang === 'en' ? 'Open Contact' : 'संपर्क खोलें', action: 'nav_contact' }],
  };
}

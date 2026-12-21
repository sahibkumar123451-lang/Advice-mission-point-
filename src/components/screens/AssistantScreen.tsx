import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  MoreVertical,
  Phone,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  SquarePen,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { AppScreen } from '../layout/AppShell';
import {
  isSpeechSupported,
  primeSpeechEngine,
  speakAssistantText,
  stopAssistantSpeech,
  type AssistantLang,
  type SpeakErrorCode,
} from '../../utils/assistantVoice';
import {
  abortSpeechInput,
  isSpeechInputSupported,
  startSpeechInput,
  stopSpeechInput,
  type MicErrorCode,
} from '../../utils/assistantSpeechInput';
import { processAssistantQuery } from '../../utils/aiAssistantSemantic';
import {
  addLocalLearnedFact,
  loadLocalLearnedFacts,
  mergeLearnedFacts,
  removeLocalLearnedFact,
  saveLocalLearnedFacts,
  type LearnedFact,
} from '../../utils/assistantMemory';
import {
  loadAiKnowledgeBaseFromCloud,
  loadAssistantLearnedFactsFromCloud,
  queryAiKnowledgeCloudByTokens,
  saveAiKnowledgeItemToCloud,
  submitAiLearningCandidateToCloud,
} from '../../utils/firebaseClient';
import {
  buildKnowledgeItem,
  buildKnowledgeSearchIndex,
  computeLatestKnowledgeTimestamp,
  loadAiKnowledgeLastSyncIso,
  loadCachedAiKnowledge,
  mergeKnowledgeLists,
  saveAiKnowledgeLastSyncIso,
  saveCachedAiKnowledgeBulk,
  type CloudAiKnowledgeItem,
} from '../../utils/aiKnowledgeStore';
import {
  buildSafeLearningCandidate,
  loadAiLearningConsent,
  saveAiLearningConsent,
  upsertLocalLearningQueueItem,
} from '../../utils/aiLearningQueue';
import {
  appendUniqueMessage,
  createClientMessageId,
  isLikelyNetworkError,
  markUserMessageFailed,
  normalizeSubmitText,
  shouldBlockDuplicateSubmit,
  upsertReplyForUserMessage,
  type DuplicateSubmitGuardState,
} from '../../utils/chatSendGuard';
import {
  createEmptySession,
  deleteSessionFromList,
  deriveSessionTitle,
  loadActiveSessionId,
  loadChatSessions,
  saveActiveSessionId,
  upsertSessionInList,
  type AssistantChatSession,
} from '../../utils/assistantSessions';
import { AiTrainingModePanel } from '../assistant/AiTrainingModePanel';
import { logoutAdminBackendSession } from '../../utils/adminSessionClient';
import type {
  AssistantContext,
  ChatbotActionType,
  ChatbotSuggestedAction,
} from '../../utils/chatbotKnowledgeBase';

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  lang: AssistantLang;
  createdAt: string;
  topicId?: string;
  replyToId?: string;
  status?: 'sent' | 'failed';
  suggestedActions?: ChatbotSuggestedAction[];
  followUp?: { question: string; topicId: string };
}

interface AssistantScreenProps {
  siteData: SiteData;
  onNavigate: (screen: AppScreen) => void;
  onBack: () => void;
  onOpenProfileModal?: () => void;
  isAdminUnlocked?: boolean;
  adminProofHash?: string | null;
  onAdminSessionChange?: (unlocked: boolean, proofHash?: string | null) => void;
}

const LANG_STORAGE_KEY = 'acc_assistant_lang_v2';
const AUTOSPEAK_STORAGE_KEY = 'acc_assistant_autospeak_v1';

const WELCOME_SUGGESTIONS: Array<{ label: string; query: string }> = [
  { label: 'आज का दिन कैसा गया?', query: 'आज का दिन कैसा गया?' },
  { label: 'भारत का प्रधानमंत्री कौन है?', query: 'भारत का प्रधानमंत्री कौन है?' },
  { label: 'सुरेंद्र सर के बारे में बताइए', query: 'सुरेंद्र सर कौन हैं?' },
  { label: 'तुम्हें किसने बनाया है?', query: 'तुम्हें किसने बनाया है?' },
];

const MENU_TOPICS: Array<{
  title: string;
  questions: Array<{ label: string; query: string }>;
}> = [
  {
    title: 'कोचिंग और शिक्षक',
    questions: [
      { label: 'एडवाइस कोचिंग क्लासेस का परिचय', query: 'एडवाइस कोचिंग क्लासेस के बारे में बताइए' },
      { label: 'सुरेंद्र सर की योग्यता और अनुभव', query: 'सुरेंद्र सर की योग्यता और अनुभव क्या है?' },
      { label: 'पता और संपर्क जानकारी', query: 'कोचिंग का पता और संपर्क क्या है?' },
      { label: 'फीस और बैच का समय', query: 'फीस और बैच का समय क्या है?' },
      { label: 'संस्थान का ध्येय वाक्य', query: 'कोचिंग का ध्येय वाक्य क्या है?' },
    ],
  },
  {
    title: 'पढ़ाई और सामान्य ज्ञान',
    questions: [
      { label: 'कक्षा 6 से 12 और विषय', query: 'यहाँ कौन-सी कक्षाएँ और विषय पढ़ाए जाते हैं?' },
      { label: 'नोट्स और पीडीएफ कैसे देखें', query: 'नोट्स और पीडीएफ कहाँ मिलेंगे?' },
      { label: 'मन लगाकर पढ़ाई कैसे करें?', query: 'मन लगाकर पढ़ाई कैसे करें?' },
      { label: 'भारत का प्रधानमंत्री कौन है?', query: 'भारत का प्रधानमंत्री कौन है?' },
    ],
  },
  {
    title: 'वेबसाइट और निर्माता',
    questions: [
      { label: 'डेवलपर हरिओम कुमार', query: 'हरिओम कुमार कौन है?' },
      { label: 'हरिओम कुमार की पढ़ाई', query: 'हरिओम कुमार क्या पढ़ाई कर रहा है?' },
      { label: 'ऐप कैसे इनस्टॉल करें', query: 'यह ऐप मोबाइल में कैसे इनस्टॉल करें?' },
      { label: 'रेटिंग और सुझाव कैसे दें', query: 'रेटिंग और फीडबैक कैसे दें?' },
      { label: 'सेटिंग्स में क्या-क्या सुविधाएँ हैं', query: 'सेटिंग्स में क्या-क्या सुविधाएँ हैं?' },
      { label: 'रंग और प्रोफाइल कैसे बदलें', query: 'थीम और प्रोफाइल कैसे बदलें?' },
    ],
  },
];

function loadSavedResponseLang(): AssistantLang {
  if (typeof window === 'undefined') return 'hi';
  try {
    return localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'hi';
  } catch {
    return 'hi';
  }
}

function loadSavedAutoSpeak(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(AUTOSPEAK_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function getInitialSessionState(): {
  sessions: AssistantChatSession[];
  activeSession: AssistantChatSession;
} {
  const savedSessions = loadChatSessions();
  const savedActiveId = loadActiveSessionId();
  const matched = savedActiveId ? savedSessions.find((s) => s.id === savedActiveId) : undefined;
  const fallbackLang = loadSavedResponseLang();
  const activeSession = matched
    ? {
        ...matched,
        context: matched.context
          ? { ...matched.context, responseLanguage: matched.responseLang || fallbackLang }
          : { responseLanguage: matched.responseLang || fallbackLang },
      }
    : createEmptySession(fallbackLang);
  return { sessions: savedSessions, activeSession };
}

function formatSessionDate(iso: string, lang: AssistantLang): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString(lang === 'en' ? 'en-IN' : 'hi-IN', {
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export function AssistantScreen({
  siteData,
  onNavigate,
  onBack,
  onOpenProfileModal,
  isAdminUnlocked = false,
  adminProofHash = null,
  onAdminSessionChange,
}: AssistantScreenProps) {
  const initialRef = useRef<{
    sessions: AssistantChatSession[];
    activeSession: AssistantChatSession;
  } | null>(null);
  if (!initialRef.current) {
    initialRef.current = getInitialSessionState();
  }

  const [sessions, setSessions] = useState<AssistantChatSession[]>(
    () => initialRef.current!.sessions,
  );
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => initialRef.current!.activeSession.id,
  );
  const [messages, setMessages] = useState<AssistantMessage[]>(
    () => initialRef.current!.activeSession.messages,
  );
  const [responseLang, setResponseLang] = useState<AssistantLang>(
    () => initialRef.current!.activeSession.responseLang || loadSavedResponseLang(),
  );
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => loadSavedAutoSpeak());
  const [learningConsent, setLearningConsent] = useState<boolean>(() => loadAiLearningConsent());
  const [inputQuery, setInputQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [trainingModeOpen, setTrainingModeOpen] = useState(false);
  // Always starts null when opening "AI Training & Settings" so fresh backend password check is enforced
  const [trainingPanelProofHash, setTrainingPanelProofHash] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [learnedFacts, setLearnedFacts] = useState<LearnedFact[]>(() => loadLocalLearnedFacts());
  const [knowledgeBase, setKnowledgeBase] = useState<CloudAiKnowledgeItem[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const micBaseTextRef = useRef<string>('');
  const isSendingRef = useRef<boolean>(false);
  const lastSubmitGuardRef = useRef<DuplicateSubmitGuardState | null>(null);
  const inFlightRetryIdsRef = useRef<Set<string>>(new Set());
  const activeSessionIdRef = useRef<string>(initialRef.current!.activeSession.id);
  const contextRef = useRef<AssistantContext>({
    ...(initialRef.current!.activeSession.context || {}),
    responseLanguage: initialRef.current!.activeSession.responseLang || loadSavedResponseLang(),
  });
  const activeSessionCreatedAtRef = useRef<string>(
    initialRef.current!.activeSession.createdAt,
  );

  // Keep activeSessionIdRef synced to prevent race conditions during async replies
  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  const prevAdminUnlockedRef = useRef<boolean>(isAdminUnlocked);

  // Lock training panel only when an active parent admin session explicitly signs out
  useEffect(() => {
    if (prevAdminUnlockedRef.current && !isAdminUnlocked && !adminProofHash) {
      setTrainingPanelProofHash(null);
      setTrainingModeOpen(false);
    }
    prevAdminUnlockedRef.current = isAdminUnlocked;
  }, [adminProofHash, isAdminUnlocked]);

  const effectiveAdminProofHash = trainingPanelProofHash || adminProofHash || null;

  const showNotice = useCallback((text: string, durationMs = 4500) => {
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setVoiceNotice(text);
    if (text) {
      noticeTimerRef.current = window.setTimeout(() => {
        setVoiceNotice('');
        noticeTimerRef.current = null;
      }, durationMs);
    }
  }, []);

  // Load permanent AI Knowledge Base (IndexedDB instant cache + incremental delta Firestore sync)
  // and gently refresh on window focus (throttled to >= 45s) so newly taught answers sync across phones
  useEffect(() => {
    let active = true;
    let lastDeltaSyncAt = 0;

    const syncKnowledgeAndMemory = async (isInitial = false) => {
      const now = Date.now();
      if (!isInitial && now - lastDeltaSyncAt < 45000) return;
      lastDeltaSyncAt = now;

      const cached = await loadCachedAiKnowledge();
      if (isInitial && active && cached.length > 0) {
        buildKnowledgeSearchIndex(cached);
        setKnowledgeBase(cached);
      }

      const lastSyncIso = cached.length > 0 ? loadAiKnowledgeLastSyncIso() : undefined;
      const cloud = await loadAiKnowledgeBaseFromCloud(15000, lastSyncIso);
      if (active && cloud.length > 0) {
        const merged = mergeKnowledgeLists(cloud, cached);
        buildKnowledgeSearchIndex(merged);
        setKnowledgeBase(merged);
        void saveCachedAiKnowledgeBulk(cloud);
        const latest = computeLatestKnowledgeTimestamp(merged);
        if (latest) saveAiKnowledgeLastSyncIso(latest);
      }

      const cloudFacts = await loadAssistantLearnedFactsFromCloud();
      if (active && cloudFacts.length > 0) {
        setLearnedFacts((prev) => {
          const merged = mergeLearnedFacts(prev, cloudFacts);
          saveLocalLearnedFacts(merged);
          return merged;
        });
      }
    };

    void syncKnowledgeAndMemory(true);
    const handleFocus = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      void syncKnowledgeAndMemory(false);
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Close Three-Dot dropdown on outside click
  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [moreMenuOpen]);

  // Keep context ref & language preference synchronized
  useEffect(() => {
    contextRef.current.responseLanguage = responseLang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, responseLang);
    } catch {
      // ignore storage errors
    }
  }, [responseLang]);

  // Persist active session id and upsert non-empty active session with isolated context
  useEffect(() => {
    saveActiveSessionId(activeSessionId);
    if (messages.length === 0) return;
    const updatedSession: AssistantChatSession = {
      id: activeSessionId,
      title: deriveSessionTitle(messages, responseLang),
      createdAt: activeSessionCreatedAtRef.current,
      updatedAt: messages[messages.length - 1]?.createdAt || new Date().toISOString(),
      responseLang,
      messages,
      context: {
        responseLanguage: responseLang,
        lastTopicId: contextRef.current.lastTopicId,
        lastFollowUpTopicId: contextRef.current.lastFollowUpTopicId,
        lastFollowUpQuestion: contextRef.current.lastFollowUpQuestion,
        pendingFactToSave: contextRef.current.pendingFactToSave,
      },
    };
    setSessions((prev) => upsertSessionInList(prev, updatedSession));
  }, [activeSessionId, messages, responseLang]);

  // Smooth auto-scroll on new messages or typing state
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isGenerating]);

  // Preload browser speech voices & stop TTS/Mic cleanly on unmount
  useEffect(() => {
    primeSpeechEngine();
    return () => {
      stopAssistantSpeech();
      stopSpeechInput();
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(AUTOSPEAK_STORAGE_KEY, autoSpeak ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [autoSpeak]);

  const showVoiceErrorNotice = useCallback(
    (code: SpeakErrorCode, lang: AssistantLang) => {
      if (code === 'unsupported') {
        showNotice(
          lang === 'en'
            ? 'Voice playback is not supported in this browser.'
            : 'इस ब्राउज़र में बोलकर सुनाने की सुविधा उपलब्ध नहीं है।',
        );
      } else if (code === 'no-voice') {
        showNotice(
          lang === 'en'
            ? 'No matching voice is installed on this device.'
            : 'इस फ़ोन/ब्राउज़र में हिंदी आवाज़ उपलब्ध नहीं है।',
        );
      } else if (code === 'blocked') {
        showNotice(
          lang === 'en'
            ? 'Tap "Listen" to hear this answer.'
            : 'आवाज़ सुनने के लिए उत्तर के नीचे "सुनें" बटन दबाएँ।',
        );
      } else {
        showNotice(
          lang === 'en'
            ? 'Voice could not play on this device right now.'
            : 'अभी इस फ़ोन में आवाज़ नहीं चल सकी, कृपया "सुनें" दबाकर प्रयास करें।',
        );
      }
    },
    [showNotice],
  );

  const showMicErrorNotice = useCallback(
    (code: MicErrorCode, lang: AssistantLang) => {
      if (code === 'unsupported') {
        showNotice(
          lang === 'en'
            ? 'Voice typing is not supported on this browser.'
            : 'इस ब्राउज़र में माइक से बोलकर लिखने की सुविधा उपलब्ध नहीं है।',
        );
      } else if (code === 'permission-denied') {
        showNotice(
          lang === 'en'
            ? 'Microphone permission denied. Please allow mic access in browser settings.'
            : 'माइक्रोफ़ोन की अनुमति बंद है। कृपया ब्राउज़र सेटिंग्स में माइक चालू करें।',
        );
      } else if (code === 'no-speech') {
        showNotice(
          lang === 'en'
            ? 'No voice detected. Please tap the mic and speak clearly.'
            : 'कोई आवाज़ सुनाई नहीं दी। माइक दबाकर थोड़ा स्पष्ट बोलें।',
        );
      } else if (code === 'network') {
        showNotice(
          lang === 'en'
            ? 'Network error during voice input. Please check your connection.'
            : 'नेटवर्क की दिक्कत से आवाज़ लिख नहीं पाई। कृपया इंटरनेट जाँचें।',
        );
      } else {
        showNotice(
          lang === 'en'
            ? 'Could not capture voice right now. Please try typing.'
            : 'अभी माइक काम नहीं कर सका। कृपया दोबारा प्रयास करें या लिखकर पूछें।',
        );
      }
    },
    [showNotice],
  );

  const handleStopMic = useCallback(() => {
    stopSpeechInput();
    setIsListening(false);
  }, []);

  const handleToggleLearningConsent = useCallback(() => {
    setLearningConsent((prev) => {
      const next = !prev;
      saveAiLearningConsent(next);
      return next;
    });
  }, []);

  const handleMicToggle = useCallback(() => {
    if (isListening) {
      handleStopMic();
      return;
    }

    if (!isSpeechInputSupported()) {
      showMicErrorNotice('unsupported', responseLang);
      return;
    }

    // Stop any assistant playback first so microphone doesn't record speaker output
    stopAssistantSpeech();
    setSpeakingId(null);
    showNotice('');

    micBaseTextRef.current = inputQuery.trim();
    const started = startSpeechInput(responseLang, {
      onStart: () => {
        setIsListening(true);
      },
      onTranscript: (transcript) => {
        const base = micBaseTextRef.current;
        const merged = base ? `${base} ${transcript}` : transcript;
        setInputQuery(merged);
      },
      onEnd: () => {
        setIsListening(false);
        textareaRef.current?.focus();
      },
      onError: (code) => {
        setIsListening(false);
        showMicErrorNotice(code, responseLang);
      },
    });

    if (!started) {
      setIsListening(false);
    }
  }, [handleStopMic, inputQuery, isListening, responseLang, showMicErrorNotice, showNotice]);

  const startSpeakingMessage = useCallback(
    (msg: Pick<AssistantMessage, 'id' | 'text' | 'lang'>) => {
      showNotice('');
      setSpeakingId(msg.id);
      const started = speakAssistantText(msg.text, msg.lang, {
        onStart: () => setSpeakingId(msg.id),
        onEnd: () => setSpeakingId((cur) => (cur === msg.id ? null : cur)),
        onError: (code) => {
          setSpeakingId((cur) => (cur === msg.id ? null : cur));
          showVoiceErrorNotice(code, msg.lang);
        },
      });
      if (!started) {
        setSpeakingId((cur) => (cur === msg.id ? null : cur));
      }
    },
    [showNotice, showVoiceErrorNotice],
  );

  // Auto-resize textarea cleanly
  const adjustTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 124)}px`;
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [inputQuery, adjustTextareaHeight]);

  const handleActionClick = useCallback(
    (actionType: ChatbotActionType) => {
      stopAssistantSpeech();
      handleStopMic();
      setSpeakingId(null);
      switch (actionType) {
        case 'nav_home':
          onNavigate('home');
          break;
        case 'nav_notes':
          onNavigate('notes');
          break;
        case 'nav_about':
          onNavigate('about');
          break;
        case 'nav_contact':
          onNavigate('contact');
          break;
        case 'nav_settings':
          onNavigate('settings');
          break;
        case 'nav_self_notes':
          onNavigate('self-notes');
          break;
        case 'open_profile':
          onOpenProfileModal?.();
          break;
        case 'call_teacher': {
          const phone = siteData.coaching.phone?.trim() || '';
          if (phone) {
            window.location.href = `tel:${phone}`;
          } else {
            onNavigate('contact');
          }
          break;
        }
        case 'whatsapp_teacher': {
          const wa = siteData.socialLinks.whatsapp || siteData.coaching.phone || '';
          if (wa) {
            const digits = wa.replace(/[^0-9]/g, '');
            const finalNum =
              digits.startsWith('91') && digits.length > 10 ? digits : `91${digits.slice(-10)}`;
            window.open(
              `https://wa.me/${finalNum}?text=${encodeURIComponent('नमस्ते सुरेंद्र सर, मुझे Advice Coaching Classes के बारे में जानकारी चाहिए।')}`,
              '_blank',
              'noopener,noreferrer',
            );
          } else {
            onNavigate('contact');
          }
          break;
        }
        case 'open_maps': {
          const mapUrl =
            siteData.coaching.googleMapsUrl ||
            'https://www.google.com/maps/search/?api=1&query=Ramauli+Darbhanga';
          window.open(mapUrl, '_blank', 'noopener,noreferrer');
          break;
        }
        default:
          break;
      }
    },
    [handleStopMic, onNavigate, onOpenProfileModal, siteData],
  );

  const clearComposerImmediately = useCallback(() => {
    setInputQuery('');
    micBaseTextRef.current = '';
    if (textareaRef.current) {
      textareaRef.current.value = '';
      textareaRef.current.style.height = 'auto';
    }
  }, []);

  const persistConfirmedTeachingAcrossUsers = useCallback(
    (
      queryText: string,
      fact: NonNullable<Awaited<ReturnType<typeof processAssistantQuery>>['factToPersist']>,
    ) => {
      // 1. Always store locally on this device immediately
      const updatedFacts = addLocalLearnedFact(fact);
      setLearnedFacts(updatedFacts);

      // 2. If Admin is unlocked, ALSO publish straight to shared Cloud Knowledge Base so every user gets it instantly
      if (effectiveAdminProofHash) {
        const cloudItem = buildKnowledgeItem({
          questionText: fact.questionHint || queryText,
          answerText: fact.factText,
          category: 'Trained Memory',
          keywordsText: fact.keywordsText,
          sourceName: 'Chat Teaching',
          contentType: 'qa',
        });
        setKnowledgeBase((prev) => {
          const merged = mergeKnowledgeLists([cloudItem], prev);
          buildKnowledgeSearchIndex(merged);
          return merged;
        });
        void saveCachedAiKnowledgeBulk([cloudItem]);
        void saveAiKnowledgeItemToCloud(cloudItem, effectiveAdminProofHash, true);
        return;
      }

      // 3. For students/visitors who explicitly invoked save/remember, submit sanitized anonymized candidate for everyone
      const sanitized = buildSafeLearningCandidate({
        questionText: fact.questionHint || queryText,
        answerText: fact.factText,
        learningType: 'general_fact',
        consentGranted: true,
      });
      if (sanitized.accepted) {
        const { isNew, entry } = upsertLocalLearningQueueItem(sanitized.item);
        if (isNew) {
          void submitAiLearningCandidateToCloud(entry);
        }
      }
    },
    [effectiveAdminProofHash],
  );

  const queueLearningCandidateSafely = useCallback(
    (
      queryText: string,
      result: Awaited<ReturnType<typeof processAssistantQuery>>,
    ) => {
      if (result.factToPersist) {
        persistConfirmedTeachingAcrossUsers(queryText, result.factToPersist);
        return;
      }

      if (!learningConsent) return;

      if (result.kind === 'unknown') {
        const sanitized = buildSafeLearningCandidate({
          questionText: queryText,
          answerText: '',
          learningType: 'unanswered_question',
          consentGranted: true,
        });
        if (sanitized.accepted) {
          const { isNew, entry } = upsertLocalLearningQueueItem(sanitized.item);
          if (isNew) {
            void submitAiLearningCandidateToCloud(entry);
          }
        }
        return;
      }

      if (result.kind !== 'save_confirmed' && queryText.length >= 10) {
        const sanitized = buildSafeLearningCandidate({
          questionText: queryText,
          answerText: '',
          learningType: 'language_pattern',
          consentGranted: true,
        });
        if (sanitized.accepted) {
          const { isNew, entry } = upsertLocalLearningQueueItem(sanitized.item);
          if (isNew) {
            void submitAiLearningCandidateToCloud(entry);
          }
        }
      }
    },
    [learningConsent, persistConfirmedTeachingAcrossUsers],
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const query = rawText.trim();
      const nowMs = Date.now();
      if (!query || isSendingRef.current || isGenerating) return;
      if (shouldBlockDuplicateSubmit(lastSubmitGuardRef.current, query, nowMs)) {
        clearComposerImmediately();
        return;
      }

      // Synchronous lock BEFORE any React state updates or async calls
      isSendingRef.current = true;
      lastSubmitGuardRef.current = { textNorm: normalizeSubmitText(query), atMs: nowMs };

      // Abort SpeechRecognition immediately so late onresult callbacks NEVER refill the input box
      abortSpeechInput();
      setIsListening(false);

      // Unlock speech engine right inside the user gesture (click / Enter)
      primeSpeechEngine();
      stopAssistantSpeech();
      setSpeakingId(null);
      showNotice('');
      setMenuOpen(false);
      setMoreMenuOpen(false);

      // Clear BOTH React state AND DOM textarea value synchronously
      clearComposerImmediately();

      const userMsgId = createClientMessageId('u');
      const userMessage: AssistantMessage = {
        id: userMsgId,
        role: 'user',
        text: query,
        lang: responseLang,
        status: 'sent',
        createdAt: new Date().toISOString(),
      };

      const targetSessionId = activeSessionIdRef.current;
      const isolatedRecentTurns = messages
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => appendUniqueMessage(prev, userMessage));
      setIsGenerating(true);

      try {
        const result = await processAssistantQuery(query, {
          siteData,
          knowledgeBase,
          cloudTokenSearchFn: queryAiKnowledgeCloudByTokens,
          isAdmin: Boolean(effectiveAdminProofHash),
          context: {
            ...contextRef.current,
            responseLanguage: responseLang,
            learnedFacts,
            recentTurns: isolatedRecentTurns,
          },
          enableSemanticModel: false,
        });

        // Ignore response if user switched chats while generating
        if (targetSessionId !== activeSessionIdRef.current) {
          return;
        }

        if (result.responseLanguage !== responseLang) {
          setResponseLang(result.responseLanguage);
        }

        // Persist taught fact locally + share across users (live Cloud KB if Admin, sanitized queue otherwise)
        queueLearningCandidateSafely(query, result);

        contextRef.current = {
          responseLanguage: result.responseLanguage,
          lastTopicId: result.topicId || contextRef.current.lastTopicId,
          lastFollowUpTopicId: result.followUp?.topicId,
          lastFollowUpQuestion: result.followUp?.question,
          pendingFactToSave:
            result.kind === 'save_confirmed'
              ? undefined
              : result.pendingFactToSave ?? contextRef.current.pendingFactToSave,
        };

        const assistantMessage: AssistantMessage = {
          id: createClientMessageId('a'),
          role: 'assistant',
          replyToId: userMsgId,
          text: result.text,
          lang: result.responseLanguage,
          createdAt: new Date().toISOString(),
          topicId: result.topicId,
          suggestedActions: result.suggestedActions,
          followUp: result.followUp,
        };

        // 1. Show text response first immediately (idempotent upsert tied to userMsgId)
        setMessages((prev) => upsertReplyForUserMessage(prev, userMsgId, assistantMessage));

        // 2. Automatically speak the answer aloud right after text appears (user can stop anytime)
        if (autoSpeak && isSpeechSupported()) {
          startSpeakingMessage(assistantMessage);
        }
      } catch (err) {
        if (targetSessionId !== activeSessionIdRef.current) return;
        const networkErr = isLikelyNetworkError(err);
        const fallbackText =
          responseLang === 'en'
            ? networkErr
              ? 'Network issue while sending. Tap Retry on your message to try again.'
              : 'Sorry, I could not process that right now. Tap Retry to try again.'
            : networkErr
              ? 'इंटरनेट की समस्या के कारण उत्तर नहीं आ सका। कृपया अपने संदेश के नीचे "फिर से प्रयास करें" दबाएँ।'
              : 'माफ़ कीजिए, अभी उत्तर तैयार नहीं हो सका। कृपया "फिर से प्रयास करें" दबाएँ।';
        const errMsg: AssistantMessage = {
          id: createClientMessageId('a'),
          role: 'assistant',
          replyToId: userMsgId,
          text: fallbackText,
          lang: responseLang,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) =>
          markUserMessageFailed(upsertReplyForUserMessage(prev, userMsgId, errMsg), userMsgId),
        );
      } finally {
        isSendingRef.current = false;
        setIsGenerating(false);
        window.setTimeout(() => {
          textareaRef.current?.focus();
        }, 60);
      }
    },
    [
      autoSpeak,
      clearComposerImmediately,
      effectiveAdminProofHash,
      isGenerating,
      knowledgeBase,
      learnedFacts,
      messages,
      queueLearningCandidateSafely,
      responseLang,
      showNotice,
      siteData,
      startSpeakingMessage,
    ],
  );

  // Idempotent Retry handler: retries without duplicating the user bubble or refilling input box
  const handleRetryMessage = useCallback(
    async (userMsg: AssistantMessage) => {
      if (isSendingRef.current || inFlightRetryIdsRef.current.has(userMsg.id)) return;
      inFlightRetryIdsRef.current.add(userMsg.id);
      isSendingRef.current = true;
      setIsGenerating(true);
      showNotice('');

      const targetSessionId = activeSessionIdRef.current;
      try {
        const result = await processAssistantQuery(userMsg.text, {
          siteData,
          knowledgeBase,
          cloudTokenSearchFn: queryAiKnowledgeCloudByTokens,
          isAdmin: Boolean(effectiveAdminProofHash),
          context: {
            ...contextRef.current,
            responseLanguage: userMsg.lang || responseLang,
            learnedFacts,
          },
          enableSemanticModel: false,
        });
        if (targetSessionId !== activeSessionIdRef.current) return;

        queueLearningCandidateSafely(userMsg.text, result);

        const assistantMessage: AssistantMessage = {
          id: createClientMessageId('a'),
          role: 'assistant',
          replyToId: userMsg.id,
          text: result.text,
          lang: result.responseLanguage,
          createdAt: new Date().toISOString(),
          topicId: result.topicId,
          suggestedActions: result.suggestedActions,
          followUp: result.followUp,
        };
        setMessages((prev) => upsertReplyForUserMessage(prev, userMsg.id, assistantMessage));
        if (autoSpeak && isSpeechSupported()) {
          startSpeakingMessage(assistantMessage);
        }
      } catch {
        if (targetSessionId !== activeSessionIdRef.current) return;
        setMessages((prev) => markUserMessageFailed(prev, userMsg.id));
        showNotice(
          responseLang === 'en'
            ? 'Still unable to reach the assistant. Please check your connection and try again.'
            : 'अभी भी जवाब नहीं मिल सका। कृपया इंटरनेट जाँचकर दोबारा प्रयास करें।',
        );
      } finally {
        inFlightRetryIdsRef.current.delete(userMsg.id);
        isSendingRef.current = false;
        setIsGenerating(false);
      }
    },
    [
      autoSpeak,
      effectiveAdminProofHash,
      knowledgeBase,
      learnedFacts,
      queueLearningCandidateSafely,
      responseLang,
      showNotice,
      siteData,
      startSpeakingMessage,
    ],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape' && isListening) {
      e.preventDefault();
      handleStopMic();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage(inputQuery);
    }
  };

  const handleSpeakToggle = useCallback(
    (msg: AssistantMessage) => {
      if (speakingId === msg.id) {
        stopAssistantSpeech();
        setSpeakingId(null);
        return;
      }
      handleStopMic();
      // Call synchronously inside click handler to keep mobile user gesture active
      primeSpeechEngine();
      startSpeakingMessage(msg);
    },
    [handleStopMic, speakingId, startSpeakingMessage],
  );

  const handleCopy = useCallback((id: string, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    });
  }, []);

  // Save current non-empty chat to history and start a completely fresh isolated chat session
  const handleNewChat = useCallback(() => {
    stopAssistantSpeech();
    handleStopMic();
    setSpeakingId(null);
    showNotice('');

    if (messages.length > 0) {
      const snapshot: AssistantChatSession = {
        id: activeSessionId,
        title: deriveSessionTitle(messages, responseLang),
        createdAt: activeSessionCreatedAtRef.current,
        updatedAt: messages[messages.length - 1]?.createdAt || new Date().toISOString(),
        responseLang,
        messages,
        context: {
          responseLanguage: responseLang,
          lastTopicId: contextRef.current.lastTopicId,
          lastFollowUpTopicId: contextRef.current.lastFollowUpTopicId,
          lastFollowUpQuestion: contextRef.current.lastFollowUpQuestion,
          pendingFactToSave: contextRef.current.pendingFactToSave,
        },
      };
      setSessions((prev) => upsertSessionInList(prev, snapshot));
    }

    const fresh = createEmptySession(responseLang);
    activeSessionCreatedAtRef.current = fresh.createdAt;
    contextRef.current = { responseLanguage: responseLang };
    setActiveSessionId(fresh.id);
    saveActiveSessionId(fresh.id);
    setMessages([]);
    setInputQuery('');
    micBaseTextRef.current = '';
    setMenuOpen(false);
    setMoreMenuOpen(false);
  }, [activeSessionId, handleStopMic, messages, responseLang, showNotice]);

  // Reopen an old saved chat session with its own isolated context
  const handleOpenSession = useCallback(
    (session: AssistantChatSession) => {
      stopAssistantSpeech();
      handleStopMic();
      setSpeakingId(null);
      showNotice('');

      const nextLang: AssistantLang = session.responseLang === 'en' ? 'en' : 'hi';
      activeSessionCreatedAtRef.current = session.createdAt;
      contextRef.current = {
        ...(session.context || {}),
        responseLanguage: nextLang,
      };
      setActiveSessionId(session.id);
      saveActiveSessionId(session.id);
      setResponseLang(nextLang);
      setMessages(session.messages);
      setInputQuery('');
      micBaseTextRef.current = '';
      setMenuOpen(false);
    },
    [handleStopMic, showNotice],
  );

  const handleDeleteSession = useCallback(
    (sessionId: string) => {
      setSessions((prev) => deleteSessionFromList(prev, sessionId));
      if (sessionId === activeSessionId) {
        const fresh = createEmptySession(responseLang);
        activeSessionCreatedAtRef.current = fresh.createdAt;
        contextRef.current = { responseLanguage: responseLang };
        setActiveSessionId(fresh.id);
        saveActiveSessionId(fresh.id);
        setMessages([]);
        setInputQuery('');
      }
    },
    [activeSessionId, responseLang],
  );

  const handleLanguageSwitch = useCallback((nextLang: AssistantLang) => {
    setResponseLang(nextLang);
    contextRef.current.responseLanguage = nextLang;
  }, []);

  const handleOpenTrainingMode = useCallback(() => {
    stopAssistantSpeech();
    abortSpeechInput();
    setIsListening(false);
    setSpeakingId(null);
    setMenuOpen(false);
    setMoreMenuOpen(false);
    setSettingsModalOpen(false);
    setTrainingModeOpen(true);
  }, []);

  const handleAdminAuthenticated = useCallback(
    (proofHash: string) => {
      setTrainingPanelProofHash(proofHash);
      onAdminSessionChange?.(true, proofHash);
    },
    [onAdminSessionChange],
  );

  const latestAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;
  const speechReady = isSpeechSupported();
  const micReady = isSpeechInputSupported();
  const isHindi = responseLang !== 'en';

  if (trainingModeOpen) {
    return (
      <AiTrainingModePanel
        isHindi={isHindi}
        siteData={siteData}
        adminProofHash={effectiveAdminProofHash}
        knowledgeBase={knowledgeBase}
        learnedFacts={learnedFacts}
        onKnowledgeChange={setKnowledgeBase}
        onAdminAuthenticated={handleAdminAuthenticated}
        onLockTrainingMode={() => {
          setTrainingPanelProofHash(null);
          onAdminSessionChange?.(false, null);
          void logoutAdminBackendSession();
          setTrainingModeOpen(false);
        }}
        onExit={() => setTrainingModeOpen(false)}
      />
    );
  }

  return (
    <div
      onPointerDown={() => primeSpeechEngine()}
      className="min-h-dvh h-dvh flex flex-col bg-[var(--acc-bg)] text-[var(--acc-text)] selection:bg-[#38BDF8]/25 overflow-hidden"
    >
      {/* Minimal Top Bar */}
      <header className="shrink-0 h-14 px-3 sm:px-5 border-b border-[var(--acc-border)] bg-[var(--acc-bg)]/95 backdrop-blur-md flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopAssistantSpeech();
              handleStopMic();
              onBack();
            }}
            aria-label={isHindi ? 'वापस जाएं' : 'Go back'}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={isHindi ? 'मेनू और चैट इतिहास खोलें' : 'Open menu and chat history'}
            title={isHindi ? 'मेनू और इतिहास' : 'Menu & History'}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 pl-1 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500/25 via-indigo-500/25 to-purple-500/25 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-sky-300" aria-hidden="true" />
            </span>
            <span className="font-display text-sm sm:text-base font-semibold tracking-tight text-[var(--acc-text)] truncate">
              Advice Assistant
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {speechReady && (
            <button
              type="button"
              onClick={() => {
                if (autoSpeak) {
                  stopAssistantSpeech();
                  setSpeakingId(null);
                }
                setAutoSpeak((prev) => !prev);
              }}
              aria-pressed={autoSpeak}
              aria-label={autoSpeak ? 'ऑटो बोलना बंद करें' : 'ऑटो बोलना चालू करें'}
              title={
                autoSpeak
                  ? isHindi
                    ? 'आवाज़ चालू (बंद करने के लिए टैप करें)'
                    : 'Auto-speak on'
                  : isHindi
                    ? 'आवाज़ बंद (चालू करने के लिए टैप करें)'
                    : 'Auto-speak off'
              }
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                autoSpeak
                  ? 'text-sky-300 bg-sky-500/15 hover:bg-sky-500/25'
                  : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70'
              }`}
            >
              {autoSpeak ? (
                <Volume2 className="w-[18px] h-[18px]" />
              ) : (
                <VolumeX className="w-[18px] h-[18px]" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleNewChat}
            aria-label={isHindi ? 'नई बातचीत' : 'New chat'}
            title={isHindi ? 'नई बातचीत' : 'New chat'}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer shrink-0"
          >
            <SquarePen className="w-[18px] h-[18px]" />
          </button>

          {/* Three-Dot Menu -> Settings -> AI Training Mode */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={moreMenuOpen}
              aria-label={isHindi ? 'अधिक विकल्प' : 'More options'}
              title={isHindi ? 'अधिक विकल्प' : 'More options'}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer shrink-0"
            >
              <MoreVertical className="w-[18px] h-[18px]" />
            </button>

            {moreMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-48 rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-2xl p-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setSettingsModalOpen(true);
                  }}
                  className="w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-sm text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/80 transition-colors cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-sky-300" />
                  <span>{isHindi ? 'सेटिंग्स' : 'Settings'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Compact Settings Dialog (includes protected AI Training Mode) */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSettingsModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isHindi ? 'सहायक सेटिंग्स' : 'Assistant Settings'}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 h-14 border-b border-[var(--acc-border)]">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-sky-300" />
                <h2 className="font-display text-sm font-semibold text-[var(--acc-text)]">
                  {isHindi ? 'सेटिंग्स' : 'Settings'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                aria-label={isHindi ? 'बंद करें' : 'Close'}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:bg-[var(--acc-secondary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Language Switch */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--acc-muted)]">
                  {isHindi ? 'उत्तर की भाषा' : 'Response Language'}
                </p>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)]">
                  <button
                    type="button"
                    onClick={() => handleLanguageSwitch('hi')}
                    className={`h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      responseLang === 'hi'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                        : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                    }`}
                  >
                    हिंदी
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageSwitch('en')}
                    className={`h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      responseLang === 'en'
                        ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                        : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              {/* Auto-Speak Toggle */}
              {speechReady && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] px-3.5 py-3">
                  <div>
                    <p className="text-xs font-medium text-[var(--acc-text)]">
                      {isHindi ? 'उत्तर अपने आप बोलें' : 'Auto-speak replies'}
                    </p>
                    <p className="text-[11px] text-[var(--acc-muted)]">
                      {isHindi
                        ? 'जवाब दिखते ही आवाज़ में सुनाया जाएगा'
                        : 'Read answers aloud automatically'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (autoSpeak) {
                        stopAssistantSpeech();
                        setSpeakingId(null);
                      }
                      setAutoSpeak((prev) => !prev);
                    }}
                    aria-pressed={autoSpeak}
                    className={`px-3 h-8 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                      autoSpeak
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'bg-[var(--acc-secondary)] text-[var(--acc-muted)] border border-[var(--acc-border)]'
                    }`}
                  >
                    {autoSpeak ? (isHindi ? 'चालू' : 'On') : isHindi ? 'बंद' : 'Off'}
                  </button>
                </div>
              )}

              {/* Opt-in Automatic AI Learning Consent Toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] px-3.5 py-3">
                <div>
                  <p className="text-xs font-medium text-[var(--acc-text)]">
                    {isHindi ? 'AI सुधार में योगदान (वैकल्पिक)' : 'Help improve AI (Opt-in)'}
                  </p>
                  <p className="text-[11px] text-[var(--acc-muted)] leading-snug">
                    {isHindi
                      ? 'निजी जानकारी हटाकर केवल सामान्य सवाल एडमिन समीक्षा हेतु भेजे जाते हैं।'
                      : 'Shares only anonymized general patterns for Admin review—never private info.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleLearningConsent}
                  aria-pressed={learningConsent}
                  className={`px-3 h-8 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                    learningConsent
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-[var(--acc-secondary)] text-[var(--acc-muted)] border border-[var(--acc-border)]'
                  }`}
                >
                  {learningConsent ? (isHindi ? 'चालू' : 'On') : isHindi ? 'बंद' : 'Off'}
                </button>
              </div>

              {/* Password-Protected Train AI Model Entry */}
              <div className="pt-2 border-t border-[var(--acc-border)]">
                <button
                  type="button"
                  onClick={handleOpenTrainingMode}
                  className="w-full rounded-xl border border-indigo-400/35 bg-indigo-500/12 hover:bg-indigo-500/20 px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-sky-300 shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[var(--acc-text)]">
                      Train AI Model
                    </p>
                    <p className="text-[11px] text-[var(--acc-muted)] truncate">
                      {isHindi
                        ? 'पासवर्ड से खोलें और बड़ा डेटा सिखाएँ'
                        : 'Unlock with password to train & test AI'}
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-out Compact 3-Line Menu Drawer with Chat History */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex"
          onClick={() => setMenuOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Advice Assistant Menu"
            onClick={(e) => e.stopPropagation()}
            className="w-[84vw] max-w-xs h-full bg-[var(--acc-card)] border-r border-[var(--acc-border)] flex flex-col justify-between shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 h-14 border-b border-[var(--acc-border)] shrink-0">
              <span className="font-display text-sm font-semibold text-[var(--acc-text)]">
                {isHindi ? 'चैट और विषय' : 'Chats & Topics'}
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label={isHindi ? 'मेनू बंद करें' : 'Close menu'}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:bg-[var(--acc-secondary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {/* New Chat Button inside Drawer */}
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full h-10 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <SquarePen className="w-3.5 h-3.5" />
                <span>{isHindi ? 'नई बातचीत शुरू करें' : 'New Chat'}</span>
              </button>

              {/* Chat History (Isolated Sessions) */}
              {sessions.length > 0 && (
                <div className="space-y-1.5">
                  <p className="px-2 text-[11px] font-medium text-[var(--acc-muted)] uppercase tracking-wider">
                    {isHindi ? `चैट इतिहास (${sessions.length})` : `Chat History (${sessions.length})`}
                  </p>
                  <div className="space-y-1">
                    {sessions.map((sess) => {
                      const isActive = sess.id === activeSessionId;
                      return (
                        <div
                          key={sess.id}
                          className={`group flex items-center gap-1 rounded-xl border transition-colors ${
                            isActive
                              ? 'bg-indigo-500/15 border-indigo-400/35'
                              : 'border-transparent hover:bg-[var(--acc-secondary)]/65'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenSession(sess)}
                            className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-left cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[var(--acc-muted)] shrink-0" />
                            <span className="flex-1 min-w-0">
                              <span className="block text-xs font-medium text-[var(--acc-text)] truncate">
                                {sess.title}
                              </span>
                              <span className="block text-[10px] text-[var(--acc-muted)]">
                                {formatSessionDate(sess.updatedAt, responseLang)}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(sess.id)}
                            aria-label={isHindi ? 'यह बातचीत हटाएँ' : 'Delete chat'}
                            className="w-7 h-7 mr-1 rounded-lg flex items-center justify-center text-[var(--acc-muted)] hover:text-rose-400 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Language Switch */}
              <div className="px-1 space-y-2 pt-2 border-t border-[var(--acc-border)]">
                <p className="text-[11px] font-medium text-[var(--acc-muted)] uppercase tracking-wider">
                  {isHindi ? 'उत्तर की भाषा' : 'Response Language'}
                </p>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)]">
                  <button
                    type="button"
                    onClick={() => handleLanguageSwitch('hi')}
                    className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      responseLang === 'hi'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                        : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                    }`}
                  >
                    हिंदी
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageSwitch('en')}
                    className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      responseLang === 'en'
                        ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                        : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              {/* Topics List */}
              {MENU_TOPICS.map((group) => (
                <div key={group.title} className="space-y-1">
                  <p className="px-2 pb-1 text-[11px] font-medium text-[var(--acc-muted)] uppercase tracking-wider">
                    {group.title}
                  </p>
                  {group.questions.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void sendMessage(item.query)}
                      className="w-full text-left px-3 py-2.5 rounded-xl text-[13px] text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer leading-snug"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              ))}

              {/* Learned Facts Memory Viewer */}
              <div className="space-y-2 pt-2 border-t border-[var(--acc-border)]">
                <p className="px-2 text-[11px] font-medium text-[var(--acc-muted)] uppercase tracking-wider">
                  {isHindi
                    ? `याद की गई बातें (${learnedFacts.length})`
                    : `Saved Facts (${learnedFacts.length})`}
                </p>
                <p className="px-2 text-[11px] text-[var(--acc-muted)] leading-relaxed">
                  {isHindi ? (
                    <>
                      कोई जानकारी लिखने के बाद{' '}
                      <span className="text-sky-300 font-medium">advice.ai.save</span> लिखें—मैं उसे याद रखूँगा।
                    </>
                  ) : (
                    <>
                      After sharing a fact, write{' '}
                      <span className="text-sky-300 font-medium">advice.ai.save</span> to save it.
                    </>
                  )}
                </p>
                {learnedFacts.length > 0 && (
                  <div className="space-y-1.5 px-1">
                    {learnedFacts.slice(0, 10).map((fact) => (
                      <div
                        key={fact.id}
                        className="flex items-start gap-2 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] px-2.5 py-2 text-xs text-[var(--acc-text)]"
                      >
                        <span className="flex-1 leading-snug break-words">{fact.factText}</span>
                        <button
                          type="button"
                          onClick={() => setLearnedFacts(removeLocalLearnedFact(fact.id))}
                          aria-label={
                            isHindi
                              ? 'इस जानकारी को इस फ़ोन से हटाएँ'
                              : 'Remove this fact from this device'
                          }
                          className="text-[var(--acc-muted)] hover:text-rose-400 p-0.5 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 border-t border-[var(--acc-border)] shrink-0 space-y-2">
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full h-10 rounded-xl flex items-center justify-center gap-2 text-xs font-medium text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 border border-[var(--acc-border)] transition-colors cursor-pointer"
              >
                <SquarePen className="w-3.5 h-3.5" />
                <span>{isHindi ? 'नई बातचीत' : 'New Chat'}</span>
              </button>

              <button
                type="button"
                onClick={handleOpenTrainingMode}
                className="w-full h-10 rounded-xl flex items-center justify-center gap-2 text-xs font-semibold text-sky-200 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/35 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-sky-300" />
                <span>Train AI Model</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Spacious Scrollable Conversation Area */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto w-full min-h-full flex flex-col">
          {messages.length === 0 ? (
            /* Clean Gemini-inspired Welcome Screen */
            <div className="flex-1 flex flex-col items-center justify-center py-10 sm:py-16 text-center space-y-8">
              <div className="space-y-3.5 max-w-md">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-sky-500/20 via-indigo-500/20 to-purple-500/25 border border-indigo-400/30 flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-sky-300" aria-hidden="true" />
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-balance bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 bg-clip-text text-transparent">
                  {responseLang === 'en'
                    ? 'Hello, how can I help you?'
                    : 'नमस्ते, मैं आपकी क्या मदद करूँ?'}
                </h1>

                <p className="text-sm text-[var(--acc-muted)] leading-relaxed">
                  {responseLang === 'en'
                    ? 'Ask anything—coaching, study topics, general knowledge, or teach me with advice.ai.save.'
                    : 'कोचिंग, पढ़ाई, सामान्य ज्ञान या वेबसाइट की किसी भी सुविधा के बारे में बेझिझक पूछें। नई बात सिखाने के लिए advice.ai.save लिखें।'}
                </p>
              </div>

              {/* Minimal Quiet Starter Prompts */}
              <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {WELCOME_SUGGESTIONS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void sendMessage(item.query)}
                    className="px-4 py-3 rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)]/70 hover:bg-[var(--acc-secondary)]/70 hover:border-indigo-400/40 text-sm text-[var(--acc-text)] transition-colors cursor-pointer text-left leading-snug"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Open Reading Conversation Stream */
            <div className="py-6 space-y-6">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex flex-col items-end gap-1">
                      <div className="max-w-[85%] sm:max-w-[75%] px-4 py-2.5 rounded-3xl rounded-br-lg bg-[var(--acc-secondary)] text-[var(--acc-text)] text-[15px] leading-relaxed whitespace-pre-wrap break-words border border-[var(--acc-border)]/70">
                        {msg.text}
                      </div>
                      {msg.status === 'failed' && (
                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() => void handleRetryMessage(msg)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-300 hover:text-rose-200 px-2 py-0.5 rounded-full hover:bg-rose-500/10 cursor-pointer disabled:opacity-45"
                        >
                          <AlertCircle className="w-3 h-3" />
                          <RotateCcw className="w-3 h-3" />
                          <span>{isHindi ? 'फिर से प्रयास करें' : 'Retry'}</span>
                        </button>
                      )}
                    </div>
                  );
                }

                const isSpeaking = speakingId === msg.id;
                const isCopied = copiedId === msg.id;
                const showFollowUp = msg.id === latestAssistantId && Boolean(msg.followUp);
                const primaryAction = msg.suggestedActions?.[0];

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <span className="w-7 h-7 mt-0.5 rounded-full bg-gradient-to-br from-sky-500/20 via-indigo-500/25 to-purple-500/25 border border-indigo-400/30 flex items-center justify-center shrink-0">
                      <Sparkles className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    </span>

                    <div className="flex-1 min-w-0 space-y-2.5">
                      <p className="text-[15px] leading-7 text-[var(--acc-text)] whitespace-pre-wrap break-words">
                        {msg.text}
                      </p>

                      {/* Quiet Utility Controls */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {speechReady && (
                          <button
                            type="button"
                            onClick={() => handleSpeakToggle(msg)}
                            aria-label={isSpeaking ? 'रोकें' : 'सुनें'}
                            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs transition-colors cursor-pointer ${
                              isSpeaking
                                ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40'
                                : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70'
                            }`}
                          >
                            {isSpeaking ? (
                              <VolumeX className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>{isSpeaking ? 'रोकें' : 'सुनें'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.text)}
                          aria-label={isHindi ? 'कॉपी करें' : 'Copy'}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span className="text-emerald-400">
                                {isHindi ? 'कॉपी हुआ' : 'Copied'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{isHindi ? 'कॉपी' : 'Copy'}</span>
                            </>
                          )}
                        </button>

                        {primaryAction && (
                          <button
                            type="button"
                            onClick={() => handleActionClick(primaryAction.action)}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/25 transition-colors cursor-pointer ml-1"
                          >
                            {primaryAction.action === 'call_teacher' && <Phone className="w-3 h-3" />}
                            {primaryAction.action === 'nav_notes' && <BookOpen className="w-3 h-3" />}
                            {primaryAction.action === 'open_maps' && <MapPin className="w-3 h-3" />}
                            {primaryAction.action === 'open_profile' && <UserCheck className="w-3 h-3" />}
                            <span>{primaryAction.label}</span>
                          </button>
                        )}
                      </div>

                      {/* At most ONE optional follow-up suggestion */}
                      {showFollowUp && msg.followUp && (
                        <button
                          type="button"
                          onClick={() => void sendMessage(msg.followUp!.question)}
                          className="mt-1 inline-block text-left text-[13px] text-indigo-300/90 hover:text-sky-200 underline decoration-indigo-400/35 underline-offset-4 transition-colors cursor-pointer"
                        >
                          {msg.followUp.question}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Subtle Typing Indicator */}
              {isGenerating && (
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-500/20 via-indigo-500/25 to-purple-500/25 border border-indigo-400/30 flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-sky-300 animate-pulse" aria-hidden="true" />
                  </span>
                  <div
                    className="flex items-center gap-1.5 py-2"
                    aria-label={isHindi ? 'जवाब तैयार हो रहा है' : 'Preparing answer'}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-300/80 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-300/80 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-300/80 animate-bounce" />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} className="h-2" />
            </div>
          )}
        </div>
      </main>

      {/* Modern Compact Gemini-Style Composer with Editable Voice Input */}
      <footer className="shrink-0 px-3 sm:px-6 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[var(--acc-bg)]/95 backdrop-blur-md">
        <div className="max-w-3xl mx-auto w-full space-y-1.5">
          {voiceNotice && (
            <p
              role="status"
              className="text-center text-xs text-amber-200/90 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-400/25 w-fit mx-auto"
            >
              {voiceNotice}
            </p>
          )}
          {isListening && (
            <p
              role="status"
              className="text-center text-xs text-sky-200 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 w-fit mx-auto flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
              <span>
                {isHindi
                  ? 'सुन रहा हूँ… बोलें, फिर भेजने से पहले चाहें तो बदल लें।'
                  : 'Listening… speak now, then edit before sending if needed.'}
              </span>
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputQuery);
            }}
            className={`flex items-end gap-1.5 rounded-[26px] bg-[var(--acc-card)] border pl-4 pr-2 py-1.5 shadow-lg transition-all ${
              isListening
                ? 'border-sky-400/70 ring-2 ring-sky-500/20'
                : 'border-[var(--acc-border)] focus-within:border-indigo-400/60 focus-within:ring-2 focus-within:ring-indigo-500/15'
            }`}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isGenerating}
              placeholder={
                isListening
                  ? isHindi
                    ? 'आपकी आवाज़ यहाँ लिखी जाएगी...'
                    : 'Your voice will appear here...'
                  : responseLang === 'en'
                    ? 'Ask Advice Assistant...'
                    : 'Advice Assistant से पूछिए...'
              }
              aria-label={isHindi ? 'अपना सवाल लिखें' : 'Type your question'}
              className="flex-1 bg-transparent text-[var(--acc-text)] text-[15px] leading-6 py-2 max-h-[124px] resize-none focus:outline-none placeholder:text-[var(--acc-muted)] disabled:opacity-60"
            />

            {/* Real Speech-to-Text Microphone Button */}
            <button
              type="button"
              onClick={handleMicToggle}
              disabled={isGenerating}
              aria-pressed={isListening}
              aria-label={
                isListening
                  ? isHindi
                    ? 'माइक बंद करें'
                    : 'Stop microphone'
                  : isHindi
                    ? 'बोलकर लिखें'
                    : 'Speak to type'
              }
              title={
                micReady
                  ? isListening
                    ? isHindi
                      ? 'सुनना बंद करें'
                      : 'Stop listening'
                    : isHindi
                      ? 'बोलकर सवाल लिखें'
                      : 'Voice input'
                  : isHindi
                    ? 'इस ब्राउज़र में माइक उपलब्ध नहीं है'
                    : 'Voice input unsupported'
              }
              className={`w-10 h-10 mb-0.5 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95 disabled:opacity-35 ${
                isListening
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-400/50 animate-pulse'
                  : 'text-[var(--acc-muted)] hover:text-sky-300 hover:bg-[var(--acc-secondary)]/80'
              }`}
            >
              {isListening ? <MicOff className="w-[18px] h-[18px]" /> : <Mic className="w-[18px] h-[18px]" />}
            </button>

            <button
              type="submit"
              disabled={!inputQuery.trim() || isGenerating}
              aria-label={isHindi ? 'संदेश भेजें' : 'Send message'}
              className="w-10 h-10 mb-0.5 rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 disabled:opacity-35 disabled:pointer-events-none text-white flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
}

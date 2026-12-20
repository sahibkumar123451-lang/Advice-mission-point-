import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  MapPin,
  Menu,
  Phone,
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
  loadAssistantLearnedFactsFromCloud,
  saveAssistantLearnedFactToCloud,
} from '../../utils/firebaseClient';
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
  suggestedActions?: ChatbotSuggestedAction[];
  followUp?: { question: string; topicId: string };
}

interface AssistantScreenProps {
  siteData: SiteData;
  onNavigate: (screen: AppScreen) => void;
  onBack: () => void;
  onOpenProfileModal?: () => void;
}

const CHAT_STORAGE_KEY = 'acc_assistant_history_v2';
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

function loadSavedMessages(): AssistantMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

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

export function AssistantScreen({
  siteData,
  onNavigate,
  onBack,
  onOpenProfileModal,
}: AssistantScreenProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>(() => loadSavedMessages());
  const [responseLang, setResponseLang] = useState<AssistantLang>(() => loadSavedResponseLang());
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => loadSavedAutoSpeak());
  const [inputQuery, setInputQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [learnedFacts, setLearnedFacts] = useState<LearnedFact[]>(() => loadLocalLearnedFacts());

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const contextRef = useRef<AssistantContext>({
    responseLanguage: responseLang,
  });

  // Load shared learned facts from Firestore once on mount (gracefully keeps local facts offline)
  useEffect(() => {
    let active = true;
    void loadAssistantLearnedFactsFromCloud().then((cloudFacts) => {
      if (!active || cloudFacts.length === 0) return;
      setLearnedFacts((prev) => {
        const merged = mergeLearnedFacts(prev, cloudFacts);
        saveLocalLearnedFacts(merged);
        return merged;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep context ref synchronized
  useEffect(() => {
    contextRef.current.responseLanguage = responseLang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, responseLang);
    } catch {
      // ignore storage errors
    }
  }, [responseLang]);

  // Persist messages locally
  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
      } else {
        localStorage.removeItem(CHAT_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  // Smooth auto-scroll on new messages or typing state
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isGenerating]);

  // Preload browser speech voices & persist auto-speak toggle
  useEffect(() => {
    primeSpeechEngine();
    return () => {
      stopAssistantSpeech();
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
        setVoiceNotice(
          lang === 'en'
            ? 'Voice playback is not supported in this browser.'
            : 'इस ब्राउज़र में बोलकर सुनाने की सुविधा उपलब्ध नहीं है।',
        );
      } else if (code === 'no-voice') {
        setVoiceNotice(
          lang === 'en'
            ? 'No matching voice is installed on this device.'
            : 'इस फ़ोन/ब्राउज़र में हिंदी आवाज़ उपलब्ध नहीं है।',
        );
      } else if (code === 'blocked') {
        setVoiceNotice(
          lang === 'en'
            ? 'Tap "Listen" to hear this answer.'
            : 'आवाज़ सुनने के लिए उत्तर के नीचे "सुनें" बटन दबाएँ।',
        );
      } else {
        setVoiceNotice(
          lang === 'en'
            ? 'Voice could not play on this device right now.'
            : 'अभी इस फ़ोन में आवाज़ नहीं चल सकी, कृपया "सुनें" दबाकर प्रयास करें।',
        );
      }
      window.setTimeout(() => {
        setVoiceNotice((prev) => (prev ? '' : prev));
      }, 4500);
    },
    [],
  );

  const startSpeakingMessage = useCallback(
    (msg: Pick<AssistantMessage, 'id' | 'text' | 'lang'>) => {
      setVoiceNotice('');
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
    [showVoiceErrorNotice],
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
            const finalNum = digits.startsWith('91') && digits.length > 10 ? digits : `91${digits.slice(-10)}`;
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
    [onNavigate, onOpenProfileModal, siteData],
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const query = rawText.trim();
      if (!query || isGenerating) return;

      // Unlock speech engine right inside the user gesture (click / Enter)
      primeSpeechEngine();
      stopAssistantSpeech();
      setSpeakingId(null);
      setVoiceNotice('');
      setMenuOpen(false);
      setInputQuery('');

      const userMessage: AssistantMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: query,
        lang: responseLang,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMessage]);
      setIsGenerating(true);

      try {
        const result = await processAssistantQuery(query, {
          siteData,
          context: {
            ...contextRef.current,
            responseLanguage: responseLang,
            learnedFacts,
            recentTurns: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          },
          enableSemanticModel: true,
        });

        if (result.responseLanguage !== responseLang) {
          setResponseLang(result.responseLanguage);
        }

        // Persist newly taught fact via `advice.ai.save` immediately locally & sync to Firestore for all users!
        if (result.factToPersist) {
          const updatedFacts = addLocalLearnedFact(result.factToPersist);
          setLearnedFacts(updatedFacts);
          void saveAssistantLearnedFactToCloud(result.factToPersist);
        }

        contextRef.current = {
          responseLanguage: result.responseLanguage,
          lastTopicId: result.topicId || contextRef.current.lastTopicId,
          lastFollowUpTopicId: result.followUp?.topicId,
          lastFollowUpQuestion: result.followUp?.question,
          pendingFactToSave: result.kind === 'save_confirmed'
            ? undefined
            : result.pendingFactToSave ?? contextRef.current.pendingFactToSave,
        };

        const assistantMessage: AssistantMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.text,
          lang: result.responseLanguage,
          createdAt: new Date().toISOString(),
          topicId: result.topicId,
          suggestedActions: result.suggestedActions,
          followUp: result.followUp,
        };

        // 1. Show text response first immediately
        setMessages((prev) => [...prev, assistantMessage]);

        // 2. Automatically speak the answer aloud right after text appears (user can stop anytime)
        if (autoSpeak && isSpeechSupported()) {
          startSpeakingMessage(assistantMessage);
        }
      } catch {
        const fallbackText =
          responseLang === 'en'
            ? 'Sorry, I could not process that right now. Please try again.'
            : 'माफ़ कीजिए, अभी उत्तर तैयार करने में समस्या आई। कृपया फिर से प्रयास करें।';
        const errMsg: AssistantMessage = {
          id: `a-err-${Date.now()}`,
          role: 'assistant',
          text: fallbackText,
          lang: responseLang,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, errMsg]);
        if (autoSpeak && isSpeechSupported()) {
          startSpeakingMessage(errMsg);
        }
      } finally {
        setIsGenerating(false);
        window.setTimeout(() => {
          textareaRef.current?.focus();
        }, 60);
      }
    },
    [autoSpeak, isGenerating, learnedFacts, messages, responseLang, siteData, startSpeakingMessage],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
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
      // Call synchronously inside click handler to keep mobile user gesture active
      primeSpeechEngine();
      startSpeakingMessage(msg);
    },
    [speakingId, startSpeakingMessage],
  );

  const handleCopy = useCallback((id: string, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    });
  }, []);

  const handleNewChat = useCallback(() => {
    stopAssistantSpeech();
    setSpeakingId(null);
    setMessages([]);
    setInputQuery('');
    setMenuOpen(false);
    contextRef.current = {
      responseLanguage: responseLang,
    };
  }, [responseLang]);

  const handleLanguageSwitch = useCallback((nextLang: AssistantLang) => {
    setResponseLang(nextLang);
    contextRef.current.responseLanguage = nextLang;
  }, []);

  const latestAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;
  const speechReady = isSpeechSupported();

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
              onBack();
            }}
            aria-label="वापस जाएं"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="विषय मेनू खोलें"
            title="विषय मेनू"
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
              title={autoSpeak ? 'आवाज़ चालू (बंद करने के लिए टैप करें)' : 'आवाज़ बंद (चालू करने के लिए टैप करें)'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                autoSpeak
                  ? 'text-sky-300 bg-sky-500/15 hover:bg-sky-500/25'
                  : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70'
              }`}
            >
              {autoSpeak ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" />}
            </button>
          )}

          <button
            type="button"
            onClick={handleNewChat}
            aria-label="नई बातचीत"
            title="नई बातचीत"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer shrink-0"
          >
            <SquarePen className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* Slide-out Compact 3-Line Menu Drawer */}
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
            className="w-[82vw] max-w-xs h-full bg-[var(--acc-card)] border-r border-[var(--acc-border)] flex flex-col justify-between shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 h-14 border-b border-[var(--acc-border)] shrink-0">
              <span className="font-display text-sm font-semibold text-[var(--acc-text)]">
                सहायता विषय
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="मेनू बंद करें"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--acc-muted)] hover:bg-[var(--acc-secondary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {/* Language Switch */}
              <div className="px-1 space-y-2">
                <p className="text-[11px] font-medium text-[var(--acc-muted)] uppercase tracking-wider">
                  उत्तर की भाषा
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
                  याद की गई बातें ({learnedFacts.length})
                </p>
                <p className="px-2 text-[11px] text-[var(--acc-muted)] leading-relaxed">
                  कोई जानकारी लिखने के बाद <span className="text-sky-300 font-medium">advice.ai.save</span> लिखें—मैं उसे याद रखूँगा।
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
                          aria-label="इस जानकारी को इस फ़ोन से हटाएँ"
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

            <div className="p-3 border-t border-[var(--acc-border)] shrink-0">
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full h-10 rounded-xl flex items-center justify-center gap-2 text-xs font-medium text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 border border-[var(--acc-border)] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>बातचीत साफ़ करें</span>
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
                    : 'नमस्ते जी, मैं आपकी क्या मदद करूँ?'}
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
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] px-4 py-2.5 rounded-3xl rounded-br-lg bg-[var(--acc-secondary)] text-[var(--acc-text)] text-[15px] leading-relaxed whitespace-pre-wrap break-words border border-[var(--acc-border)]/70">
                        {msg.text}
                      </div>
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
                          aria-label="कॉपी करें"
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 transition-colors cursor-pointer"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span className="text-emerald-400">कॉपी हुआ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>कॉपी</span>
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
                  <div className="flex items-center gap-1.5 py-2" aria-label="जवाब तैयार हो रहा है">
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

      {/* Modern Compact Gemini-Style Composer */}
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
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputQuery);
            }}
            className="flex items-end gap-2 rounded-[26px] bg-[var(--acc-card)] border border-[var(--acc-border)] focus-within:border-indigo-400/60 focus-within:ring-2 focus-within:ring-indigo-500/15 pl-4 pr-2 py-1.5 shadow-lg transition-all"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isGenerating}
              placeholder={
                responseLang === 'en'
                  ? 'Ask Advice Assistant...'
                  : 'Advice Assistant से पूछिए...'
              }
              aria-label="अपना सवाल लिखें"
              className="flex-1 bg-transparent text-[var(--acc-text)] text-[15px] leading-6 py-2 max-h-[124px] resize-none focus:outline-none placeholder:text-[var(--acc-muted)] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!inputQuery.trim() || isGenerating}
              aria-label="संदेश भेजें"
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

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  MoreVertical,
  Phone,
  RotateCcw,
  Settings,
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
  endActiveAssistantSession,
  startFreshAssistantSession,
  upsertSessionInList,
  type AssistantChatSession,
} from '../../utils/assistantSessions';
import type {
  AssistantContext,
  ChatbotActionType,
  ChatbotSuggestedAction,
} from '../../utils/chatbotKnowledgeBase';
import { runOfflineOcr } from '../../utils/ocrEngine';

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
  imagePreviewUrl?: string;
}

interface AssistantScreenProps {
  siteData: SiteData;
  onNavigate: (screen: AppScreen) => void;
  onBack: () => void;
  onOpenProfileModal?: () => void;
}

const LANG_STORAGE_KEY = 'acc_assistant_lang_v2';
const AUTOSPEAK_STORAGE_KEY = 'acc_assistant_autospeak_v1';

const WELCOME_SUGGESTIONS: Array<{ label: string; query: string }> = [
  { label: 'Notes पेज खोल दो', query: 'Notes पेज खोल दो' },
  { label: 'Class 12 English Ch 1 के Q&A बताओ', query: 'Prose Chapter 1 Indian Civilization and Culture question answer' },
  { label: 'Tenses आसानी से समझाइए', query: 'Tenses आसानी से समझाइए' },
  { label: 'Offline Mode और Self Notes बताइए', query: 'Offline Mode और Self Notes कैसे काम करता है?' },
];

const MENU_TOPICS: Array<{
  title: string;
  questions: Array<{ label: string; query: string }>;
}> = [
  {
    title: 'Coaching और Website Help',
    questions: [
      { label: 'Advice Coaching Classes का परिचय', query: 'Advice Coaching Classes के बारे में बताइए' },
      { label: 'सुरेंद्र सर की जानकारी', query: 'सुरेंद्र सर कौन हैं?' },
      { label: 'Notes, PDF और Self Notes', query: 'Notes और PDF कैसे देखें?' },
      { label: 'Offline OCR Scanner कैसे चलाएँ', query: 'फोटो से लिखावट स्कैन कैसे करें?' },
      { label: 'Profile और Login जानकारी', query: 'Login और Student Profile कैसे बदलें?' },
      { label: 'Settings और Offline Mode', query: 'Settings में क्या-क्या सुविधाएँ हैं?' },
      { label: 'ऐप Install कैसे करें', query: 'यह ऐप मोबाइल में कैसे इनस्टॉल करें?' },
      { label: 'पता, संपर्क और रेटिंग', query: 'कोचिंग का पता और संपर्क क्या है?' },
    ],
  },
  {
    title: 'English Grammar (Class 6–12)',
    questions: [
      { label: 'Tenses (काल के नियम)', query: 'English Tenses आसानी से समझाइए' },
      { label: 'Active & Passive Voice', query: 'Active and Passive Voice के नियम समझाइए' },
      { label: 'Direct & Indirect Narration', query: 'Narration के नियम समझाइए' },
      { label: 'Articles (A, An, The)', query: 'Articles a an the का प्रयोग समझाइए' },
      { label: 'Prepositions (In, On, At)', query: 'Prepositions समझाइए' },
      { label: 'Hindi–English Translation', query: 'Translation कैसे सीखें?' },
      { label: 'Application व Letter Format', query: 'English Application का format बताइए' },
    ],
  },
  {
    title: 'Class 12 English (Rainbow II)',
    questions: [
      { label: 'सभी Prose और Poetry Chapters', query: 'Class 12 English के सभी chapters बताइए' },
      { label: 'Indian Civilization and Culture', query: 'Indian Civilization and Culture का सारांश बताइए' },
      { label: 'Bharat Is My Home', query: 'Bharat Is My Home का सारांश बताइए' },
      { label: 'A Pinch of Snuff', query: 'A Pinch of Snuff का सारांश बताइए' },
      { label: 'Sweetest Love I Do Not Goe', query: 'Sweetest Love I Do Not Goe कविता समझाइए' },
      { label: 'The Soldier (Rupert Brooke)', query: 'The Soldier कविता समझाइए' },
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
}: AssistantScreenProps) {
  // Every time the Assistant opens, start a brand-new empty isolated conversation.
  // Older saved chats stay separately inside History and NEVER auto-load here.
  const initialRef = useRef<{
    sessions: AssistantChatSession[];
    activeSession: AssistantChatSession;
  } | null>(null);
  if (!initialRef.current) {
    initialRef.current = startFreshAssistantSession(loadSavedResponseLang());
  }

  const [sessions, setSessions] = useState<AssistantChatSession[]>(
    () => initialRef.current!.sessions,
  );
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => initialRef.current!.activeSession.id,
  );
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [responseLang, setResponseLang] = useState<AssistantLang>(
    () => initialRef.current!.activeSession.responseLang || loadSavedResponseLang(),
  );
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => loadSavedAutoSpeak());
  const [inputQuery, setInputQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isScanningPhoto, setIsScanningPhoto] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const autoNavTimerRef = useRef<number | null>(null);
  const micBaseTextRef = useRef<string>('');
  const isSendingRef = useRef<boolean>(false);
  const lastSubmitGuardRef = useRef<DuplicateSubmitGuardState | null>(null);
  const inFlightRetryIdsRef = useRef<Set<string>>(new Set());
  const activeSessionIdRef = useRef<string>(initialRef.current!.activeSession.id);
  const contextRef = useRef<AssistantContext>({
    responseLanguage: initialRef.current!.activeSession.responseLang || loadSavedResponseLang(),
  });
  const activeSessionCreatedAtRef = useRef<string>(
    initialRef.current!.activeSession.createdAt,
  );

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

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

  // Save completed non-empty conversation strictly into the separate History list
  useEffect(() => {
    if (messages.length === 0) return;
    const updatedSession: AssistantChatSession = {
      id: activeSessionId,
      title: deriveSessionTitle(messages, responseLang),
      createdAt: activeSessionCreatedAtRef.current,
      updatedAt: messages[messages.length - 1]?.createdAt || new Date().toISOString(),
      responseLang,
      messages: messages.map(({ imagePreviewUrl: _img, ...rest }) => rest),
      context: {
        responseLanguage: responseLang,
        lastTopicId: contextRef.current.lastTopicId,
        lastFollowUpTopicId: contextRef.current.lastFollowUpTopicId,
        lastFollowUpQuestion: contextRef.current.lastFollowUpQuestion,
      },
    };
    setSessions((prev) => upsertSessionInList(prev, updatedSession));
  }, [activeSessionId, messages, responseLang]);

  // Smooth auto-scroll on new messages or typing state
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isGenerating]);

  // On unmount / closing chat: stop audio & mic and explicitly end the active session
  useEffect(() => {
    primeSpeechEngine();
    return () => {
      stopAssistantSpeech();
      stopSpeechInput();
      endActiveAssistantSession();
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
      if (autoNavTimerRef.current) {
        window.clearTimeout(autoNavTimerRef.current);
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

  const handleMicToggle = useCallback(() => {
    if (isListening) {
      handleStopMic();
      return;
    }

    if (!isSpeechInputSupported()) {
      showMicErrorNotice('unsupported', responseLang);
      return;
    }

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
      primeSpeechEngine();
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
      endActiveAssistantSession();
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

  const sendMessage = useCallback(
    async (rawText: string, options?: { imagePreviewUrl?: string }) => {
      const query = rawText.trim();
      const nowMs = Date.now();
      if (!query || isSendingRef.current || isGenerating) return;
      if (shouldBlockDuplicateSubmit(lastSubmitGuardRef.current, query, nowMs)) {
        clearComposerImmediately();
        return;
      }

      isSendingRef.current = true;
      lastSubmitGuardRef.current = { textNorm: normalizeSubmitText(query), atMs: nowMs };

      if (autoNavTimerRef.current) {
        window.clearTimeout(autoNavTimerRef.current);
        autoNavTimerRef.current = null;
      }

      abortSpeechInput();
      setIsListening(false);
      primeSpeechEngine();
      stopAssistantSpeech();
      setSpeakingId(null);
      showNotice('');
      setMenuOpen(false);
      setMoreMenuOpen(false);
      clearComposerImmediately();

      const userMsgId = createClientMessageId('u');
      const userMessage: AssistantMessage = {
        id: userMsgId,
        role: 'user',
        text: query,
        lang: responseLang,
        status: 'sent',
        createdAt: new Date().toISOString(),
        imagePreviewUrl: options?.imagePreviewUrl,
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
          context: {
            ...contextRef.current,
            responseLanguage: responseLang,
            recentTurns: isolatedRecentTurns,
          },
        });

        if (targetSessionId !== activeSessionIdRef.current) {
          return;
        }

        if (result.responseLanguage !== responseLang) {
          setResponseLang(result.responseLanguage);
        }

        contextRef.current = {
          responseLanguage: result.responseLanguage,
          lastTopicId: result.topicId || contextRef.current.lastTopicId,
          lastFollowUpTopicId: result.followUp?.topicId,
          lastFollowUpQuestion: result.followUp?.question,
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

        setMessages((prev) => upsertReplyForUserMessage(prev, userMsgId, assistantMessage));

        if (autoSpeak && isSpeechSupported()) {
          startSpeakingMessage(assistantMessage);
        }

        if (result.autoNavigateAction) {
          const targetAction = result.autoNavigateAction;
          if (autoNavTimerRef.current) {
            window.clearTimeout(autoNavTimerRef.current);
          }
          autoNavTimerRef.current = window.setTimeout(() => {
            autoNavTimerRef.current = null;
            handleActionClick(targetAction);
          }, 1250);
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
      handleActionClick,
      isGenerating,
      messages,
      responseLang,
      showNotice,
      siteData,
      startSpeakingMessage,
    ],
  );

  const handlePhotoUploadChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || isScanningPhoto || isGenerating) return;
      if (!file.type.startsWith('image/')) {
        showNotice(
          responseLang === 'en'
            ? 'Please choose a photo (JPG, PNG, or WebP).'
            : 'कृपया प्रश्न की कोई सही फ़ोटो (JPG, PNG) चुनें।',
        );
        return;
      }

      stopAssistantSpeech();
      handleStopMic();
      setSpeakingId(null);
      showNotice('');

      const objectUrl = URL.createObjectURL(file);
      setScanPreviewUrl(objectUrl);
      setScanProgress(8);
      setIsScanningPhoto(true);

      let extracted = '';
      try {
        try {
          const res = await runOfflineOcr(file, {
            lang: 'eng+hin',
            enhanceContrast: true,
            onProgress: (info) => setScanProgress(info.progress),
          });
          extracted = res.cleanedText.trim();
        } catch {
          const resFallback = await runOfflineOcr(file, {
            lang: 'eng',
            enhanceContrast: true,
            onProgress: (info) => setScanProgress(info.progress),
          });
          extracted = resFallback.cleanedText.trim();
        }

        if (!extracted || extracted.length < 3) {
          showNotice(
            responseLang === 'en'
              ? 'Could not read clear text from this photo. Try a sharper photo or type the question.'
              : 'फ़ोटो में प्रश्न साफ़ नहीं पढ़ा जा सका। कृपया साफ़ रोशनी में नज़दीक से फोटो लें या लिखकर पूछें।',
            5500,
          );
          URL.revokeObjectURL(objectUrl);
          return;
        }

        // Send extracted question directly with the photo thumbnail attached to the message
        const previewKeep = objectUrl;
        setScanPreviewUrl(null);
        setIsScanningPhoto(false);
        await sendMessage(extracted, { imagePreviewUrl: previewKeep });
        return;
      } catch {
        URL.revokeObjectURL(objectUrl);
        showNotice(
          responseLang === 'en'
            ? 'Could not scan the photo right now. Please try again or type your question.'
            : 'अभी फ़ोटो स्कैन नहीं हो पाई। कृपया दोबारा प्रयास करें या लिखकर पूछें।',
          5000,
        );
      } finally {
        setIsScanningPhoto(false);
        setScanProgress(0);
        setScanPreviewUrl(null);
      }
    },
    [handleStopMic, isGenerating, isScanningPhoto, responseLang, sendMessage, showNotice],
  );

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
          context: {
            ...contextRef.current,
            responseLanguage: userMsg.lang || responseLang,
          },
        });
        if (targetSessionId !== activeSessionIdRef.current) return;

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
            ? 'Could not get a reply right now. Please try again.'
            : 'अभी जवाब नहीं मिल सका। कृपया दोबारा प्रयास करें।',
        );
      } finally {
        inFlightRetryIdsRef.current.delete(userMsg.id);
        isSendingRef.current = false;
        setIsGenerating(false);
      }
    },
    [autoSpeak, responseLang, showNotice, siteData, startSpeakingMessage],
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

  // End current chat cleanly (keeping it inside separate History) and start a brand-new empty session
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
        messages: messages.map(({ imagePreviewUrl: _img, ...rest }) => rest),
        context: {
          responseLanguage: responseLang,
          lastTopicId: contextRef.current.lastTopicId,
          lastFollowUpTopicId: contextRef.current.lastFollowUpTopicId,
          lastFollowUpQuestion: contextRef.current.lastFollowUpQuestion,
        },
      };
      setSessions((prev) => upsertSessionInList(prev, snapshot));
    }

    const fresh = createEmptySession(responseLang);
    endActiveAssistantSession();
    activeSessionCreatedAtRef.current = fresh.createdAt;
    contextRef.current = { responseLanguage: responseLang };
    setActiveSessionId(fresh.id);
    setMessages([]);
    setInputQuery('');
    micBaseTextRef.current = '';
    setMenuOpen(false);
    setMoreMenuOpen(false);
  }, [activeSessionId, handleStopMic, messages, responseLang, showNotice]);

  // View an old conversation separately from History (never auto-loaded on reopen)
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
        endActiveAssistantSession();
        activeSessionCreatedAtRef.current = fresh.createdAt;
        contextRef.current = { responseLanguage: responseLang };
        setActiveSessionId(fresh.id);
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

  const latestAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;
  const speechReady = isSpeechSupported();
  const micReady = isSpeechInputSupported();
  const isHindi = responseLang !== 'en';

  return (
    <div
      onPointerDown={() => primeSpeechEngine()}
      className="min-h-dvh h-dvh flex flex-col bg-[var(--acc-bg)] text-[var(--acc-text)] selection:bg-[#38BDF8]/25 overflow-hidden"
    >
      {/* Clean Top Bar */}
      <header className="shrink-0 h-14 px-3 sm:px-5 border-b border-[var(--acc-border)] bg-[var(--acc-bg)]/95 backdrop-blur-md flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopAssistantSpeech();
              handleStopMic();
              endActiveAssistantSession();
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

      {/* Compact Voice & Language Settings Dialog */}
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

              {speechReady && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] px-3.5 py-3">
                  <div>
                    <p className="text-xs font-medium text-[var(--acc-text)]">
                      {isHindi ? 'उत्तर अपने आप बोलें' : 'Auto-speak replies'}
                    </p>
                    <p className="text-[11px] text-[var(--acc-muted)]">
                      {isHindi
                        ? 'जवाब दिखते ही प्यारी व साफ़ आवाज़ में सुनाया जाएगा'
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
            </div>
          </div>
        </div>
      )}

      {/* Slide-out Menu Drawer with Separate Chat History & Focused Topics */}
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
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full h-10 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <SquarePen className="w-3.5 h-3.5" />
                <span>{isHindi ? 'नई बातचीत शुरू करें' : 'New Chat'}</span>
              </button>

              {sessions.length > 0 && (
                <div className="space-y-1.5">
                  <p className="px-2 text-[11px] font-medium text-[var(--acc-muted)] uppercase tracking-wider">
                    {isHindi ? `पिछली बातचीत (${sessions.length})` : `Chat History (${sessions.length})`}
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
            </div>

            <div className="p-3 border-t border-[var(--acc-border)] shrink-0">
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full h-10 rounded-xl flex items-center justify-center gap-2 text-xs font-medium text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 border border-[var(--acc-border)] transition-colors cursor-pointer"
              >
                <SquarePen className="w-3.5 h-3.5" />
                <span>{isHindi ? 'नई बातचीत' : 'New Chat'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Scrollable Conversation Area */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto w-full min-h-full flex flex-col">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 sm:py-16 text-center space-y-8">
              <div className="space-y-3.5 max-w-md">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-sky-500/20 via-indigo-500/20 to-purple-500/25 border border-indigo-400/30 flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-sky-300" aria-hidden="true" />
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-balance bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 bg-clip-text text-transparent">
                  {responseLang === 'en'
                    ? 'Hello! How can I help you?'
                    : 'नमस्ते जी, मैं आपकी क्या मदद करूँ?'}
                </h1>

                <p className="text-sm text-[var(--acc-muted)] leading-relaxed">
                  {responseLang === 'en'
                    ? 'Ask about Advice Coaching Classes website features or Class 6–12 English studies.'
                    : 'Advice Coaching Classes की वेबसाइट के फीचर्स या Class 6 से 12 की English पढ़ाई से जुड़ा कुछ भी पूछिए।'}
                </p>
              </div>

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
            <div className="py-6 space-y-6">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex flex-col items-end gap-1">
                      <div className="max-w-[85%] sm:max-w-[75%] px-4 py-2.5 rounded-3xl rounded-br-lg bg-[var(--acc-secondary)] text-[var(--acc-text)] text-[15px] leading-relaxed whitespace-pre-wrap break-words border border-[var(--acc-border)]/70 space-y-2">
                        {msg.imagePreviewUrl && (
                          <img
                            src={msg.imagePreviewUrl}
                            alt={isHindi ? 'अपलोड किया गया प्रश्न' : 'Uploaded question photo'}
                            className="max-h-40 rounded-xl border border-[var(--acc-border)]/60 object-contain"
                          />
                        )}
                        <span className="block">{msg.text}</span>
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

      {/* Compact Composer with Voice Input */}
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
                  ? 'सुन रही हूँ… बोलें, फिर भेजने से पहले चाहें तो बदल लें।'
                  : 'Listening… speak now, then edit before sending if needed.'}
              </span>
            </p>
          )}
          {isScanningPhoto && (
            <div
              role="status"
              className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[var(--acc-card)] border border-sky-400/35 w-fit mx-auto shadow-md"
            >
              {scanPreviewUrl && (
                <img
                  src={scanPreviewUrl}
                  alt={isHindi ? 'स्कैन हो रही फ़ोटो' : 'Scanning photo'}
                  className="w-10 h-10 rounded-lg object-cover border border-[var(--acc-border)] shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-sky-200 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>
                    {isHindi
                      ? `फ़ोटो से प्रश्न पढ़ा जा रहा है… ${scanProgress}%`
                      : `Reading question from photo… ${scanProgress}%`}
                  </span>
                </p>
                <div className="mt-1 h-1 w-36 rounded-full bg-[var(--acc-secondary)] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-200"
                    style={{ width: `${Math.max(8, scanProgress)}%` }}
                  />
                </div>
              </div>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputQuery);
            }}
            className={`flex items-end gap-1 rounded-[26px] bg-[var(--acc-card)] border pl-2 pr-2 py-1.5 shadow-lg transition-all ${
              isListening
                ? 'border-sky-400/70 ring-2 ring-sky-500/20'
                : 'border-[var(--acc-border)] focus-within:border-indigo-400/60 focus-within:ring-2 focus-within:ring-indigo-500/15'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePhotoUploadChange(e)}
              className="hidden"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isGenerating || isScanningPhoto}
              aria-label={isHindi ? 'प्रश्न की फ़ोटो अपलोड करें' : 'Upload question photo'}
              title={
                isHindi
                  ? 'प्रश्न की फ़ोटो से उत्तर पाएँ (मुफ़्त ऑफ़लाइन OCR)'
                  : 'Scan question from photo (free offline OCR)'
              }
              className="w-10 h-10 mb-0.5 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95 text-[var(--acc-muted)] hover:text-sky-300 hover:bg-[var(--acc-secondary)]/80 disabled:opacity-35"
            >
              {isScanningPhoto ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin text-sky-300" />
              ) : (
                <ImagePlus className="w-[18px] h-[18px]" />
              )}
            </button>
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
                    ? 'Ask about website or English...'
                    : 'वेबसाइट या English के बारे में पूछिए...'
              }
              aria-label={isHindi ? 'अपना सवाल लिखें' : 'Type your question'}
              className="flex-1 bg-transparent text-[var(--acc-text)] text-[15px] leading-6 py-2 max-h-[124px] resize-none focus:outline-none placeholder:text-[var(--acc-muted)] disabled:opacity-60"
            />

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

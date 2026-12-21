export type AssistantLang = 'hi' | 'en';

export type SpeakErrorCode = 'unsupported' | 'blocked' | 'no-voice' | 'failed';

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (code: SpeakErrorCode) => void;
}

const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let cachedVoices: SpeechSynthesisVoice[] = [];
let listenersBound = false;
let activeSpeechToken = 0;
let activeKeepAliveTimer: number | null = null;
let pendingStartTimer: number | null = null;
let activeWatchdogTimer: number | null = null;

// Persistent Web Audio API context — once resumed inside a tap/click,
// decoded MP3 buffers play reliably on Android Chrome, iOS Safari, & WebViews
// even AFTER async fetch() calls!
let sharedAudioCtx: AudioContext | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;

// Direct HTMLAudioElement fallback (used when AudioContext isn't available or decode fails)
let sharedAudioEl: HTMLAudioElement | null = null;
let audioElUnlocked = false;
let activeObjectUrl: string | null = null;
let activeAbortController: AbortController | null = null;

// Client-side MP3 ArrayBuffer cache for instant 0ms replay on Listen button taps
const clientTtsCache = new Map<string, ArrayBuffer>();
const CLIENT_CACHE_MAX = 40;

// Short backoff when /api/tts returns 404/405/502/503 or times out
let serverTtsDisabledUntil = 0;

function isBrowserSpeechAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function isHtmlAudioAvailable(): boolean {
  return typeof window !== 'undefined' && typeof Audio !== 'undefined';
}

function getAudioContextCtor(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

function getSharedAudioEl(): HTMLAudioElement | null {
  if (!isHtmlAudioAvailable()) return null;
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
    sharedAudioEl.preload = 'auto';
  }
  return sharedAudioEl;
}

function revokeActiveObjectUrl(): void {
  if (activeObjectUrl && typeof URL !== 'undefined') {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // ignore
    }
    activeObjectUrl = null;
  }
}

function refreshCachedVoices(): SpeechSynthesisVoice[] {
  if (!isBrowserSpeechAvailable()) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      cachedVoices = list;
    }
  } catch {
    // ignore
  }
  return cachedVoices;
}

function bindVoiceListener(): void {
  if (listenersBound || !isBrowserSpeechAvailable()) return;
  listenersBound = true;
  refreshCachedVoices();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      refreshCachedVoices();
    });
  } catch {
    try {
      window.speechSynthesis.onvoiceschanged = () => {
        refreshCachedVoices();
      };
    } catch {
      // ignore
    }
  }
}

/**
 * Unlock BOTH Web Audio API (AudioContext) AND HTMLAudioElement AND Web Speech API
 * right inside the user's tap/click/Enter gesture so audio plays immediately on every phone.
 */
export function primeSpeechEngine(): void {
  // 1. Unlock persistent AudioContext (best cross-mobile unlock mechanism)
  const ctx = getOrCreateAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      // Play 1-frame silent buffer to satisfy strict Android WebView & iOS autoplay gates
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  // 2. Unlock reusable HTMLAudioElement fallback
  const audio = getSharedAudioEl();
  if (audio && !audioElUnlocked) {
    audioElUnlocked = true;
    try {
      const prevMuted = audio.muted;
      audio.muted = true;
      audio.src = SILENT_UNLOCK_WAV;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            audio.pause();
            audio.currentTime = 0;
            audio.muted = prevMuted;
          })
          .catch(() => {
            audio.muted = prevMuted;
            audioElUnlocked = false;
          });
      } else {
        audio.muted = prevMuted;
      }
    } catch {
      audioElUnlocked = false;
    }
  }

  // 3. Prime Web Speech voices & unlock mobile speech synthesis gate cleanly when idle
  if (isBrowserSpeechAvailable()) {
    bindVoiceListener();
    refreshCachedVoices();
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) {
        synth.resume();
      }
      if (!synth.speaking && !synth.pending) {
        const silentWarmup = new SpeechSynthesisUtterance('');
        silentWarmup.volume = 0;
        silentWarmup.rate = 1;
        synth.speak(silentWarmup);
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Clean markdown and convert common English acronyms/ordinals/web/daily terms into natural Hindi
 * spoken equivalents when speaking in Hindi so pronunciation sounds human and effortless.
 */
export function prepareTextForSpeech(rawText: string, lang: AssistantLang): string {
  let text = rawText
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\n+\s*[•*-]\s+/g, lang === 'hi' ? '। ' : '. ')
    .replace(/\n+\s*\d+\.\s+/g, lang === 'hi' ? '। ' : '. ')
    .replace(/^\s*[•*-]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\n{2,}/g, lang === 'hi' ? '। ' : '. ')
    .replace(/\n/g, ', ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, '')
    .replace(/[()[\]{}"'“”‘’]/g, ' ')
    .replace(/\s*[—–|:]+\s*/g, ', ');

  if (lang === 'hi') {
    const replacements: Array<[RegExp, string]> = [
      [/\bM\.?\s*A\.?\b/gi, 'एम ए'],
      [/\bP\.?\s*S\.?\b/gi, 'पॉलिटिकल साइंस'],
      [/\bI\.?\s*T\.?\s*I\.?\b/gi, 'आई टी आई'],
      [/\bC\.?\s*I\.?\s*T\.?\s*S\.?\b/gi, 'सी आई टी एस'],
      [/\bB\.?\s*S\.?\s*E\.?\s*B\.?\b/gi, 'बिहार बोर्ड'],
      [/\bP\.?\s*D\.?\s*F\.?\b/gi, 'पी डी एफ'],
      [/\bO\.?\s*C\.?\s*R\.?\b/gi, 'ओ सी आर'],
      [/\bP\.?\s*W\.?\s*A\.?\b/gi, 'पी डब्ल्यू ए'],
      [/advice\.ai\.save/gi, 'एडवाइस ए आई सेव'],
      [/\bA\.?\s*I\.?\b/gi, 'ए आई'],
      [/\bA\.?\s*P\.?\s*I\b/gi, 'ए पी आई'],
      [/\bS\.?\s*E\.?\s*O\b/gi, 'एस ई ओ'],
      [/\bR\.?\s*B\.?\s*I\b/gi, 'आर बी आई'],
      [/\bV\.?\s*P\.?\s*N\b/gi, 'वी पी एन'],
      [/\bE\.?\s*M\.?\s*I\b/gi, 'ई एम आई'],
      [/\bS\.?\s*I\.?\s*P\b/gi, 'एस आई पी'],
      [/\bJSON\b/gi, 'जेसन'],
      [/\bH\.?\s*T\.?\s*T\.?\s*P\.?\s*S\b/gi, 'एच टी टी पी एस'],
      [/\bH\.?\s*T\.?\s*T\.?\s*P\b/gi, 'एच टी टी पी'],
      [/\bH\.?\s*T\.?\s*M\.?\s*L\b/gi, 'एच टी एम एल'],
      [/\bC\.?\s*S\.?\s*S\b/gi, 'सी एस एस'],
      [/\bU\.?\s*R\.?\s*L\b/gi, 'यू आर एल'],
      [/\bD\.?\s*N\.?\s*S\b/gi, 'डी एन एस'],
      [/\bI\.?\s*P\.?\b/gi, 'आई पी'],
      [/\bU\.?\s*P\.?\s*I\b/gi, 'यू पी आई'],
      [/\bO\.?\s*T\.?\s*P\b/gi, 'ओ टी पी'],
      [/\bA\.?\s*T\.?\s*M\b/gi, 'ए टी एम'],
      [/\bG\.?\s*S\.?\s*T\b/gi, 'जी एस टी'],
      [/\bP\.?\s*A\.?\s*N\b/gi, 'पैन'],
      [/\bS\.?\s*I\.?\s*M\b/gi, 'सिम'],
      [/\bQ\.?\s*R\.?\b/gi, 'क्यू आर'],
      [/\bG\.?\s*P\.?\s*S\b/gi, 'जी पी एस'],
      [/\bC\.?\s*P\.?\s*U\b/gi, 'सी पी यू'],
      [/\bR\.?\s*A\.?\s*M\b/gi, 'रैम'],
      [/\bR\.?\s*O\.?\s*M\b/gi, 'रोम'],
      [/\bI\.?\s*S\.?\s*R\.?\s*O\b/gi, 'इसरो'],
      [/\bWi-?Fi\b/gi, 'वाई फाई'],
      [/\b4G\b/gi, 'फोर जी'],
      [/\b5G\b/gi, 'फाइव जी'],
      [/\bGB\b/g, 'जी बी'],
      [/\bMB\b/g, 'एम बी'],
      [/°C/gi, ' डिग्री सेल्सियस'],
      [/°F/gi, ' डिग्री फ़ारेनहाइट'],
      [/(\d+(?:\.\d+)?)\s*%/g, '$1 प्रतिशत'],
      [/\bWhatsApp\b/gi, 'व्हाट्सएप'],
      [/\bGoogle Maps\b/gi, 'गूगल मैप्स'],
      [/\bTO STRUGGLE,\s*TAKE SUCCESS\.?/gi, 'टू स्ट्रगल, टेक सक्सेस'],
      [/\bRamauli\b/gi, 'रामौली'],
      [/\bDarbhanga\b/gi, 'दरभंगा'],
      [/\bBihar\b/gi, 'बिहार'],
      [/\bSurendra Sir\b/gi, 'सुरेंद्र सर'],
      [/\bHariom Kumar\b/gi, 'हरिओम कुमार'],
      [/\bAdvice Coaching Classes\b/gi, 'एडवाइस कोचिंग क्लासेस'],
      [/\bAdvice Mission Point\b/gi, 'एडवाइस मिशन पॉइंट'],
      [/\bCommerce stream\b/gi, 'कॉमर्स स्ट्रीम'],
      [/\bCommerce\b/gi, 'कॉमर्स'],
      [/\bEnglish\b/gi, 'इंग्लिश'],
      [/\bElectrician\b/gi, 'इलेक्ट्रीशियन'],
      [/\bFirst Student\b/gi, 'सबसे पहले छात्र'],
      [/\bFirst Division\b/gi, 'प्रथम श्रेणी'],
      [/\bClass\s*6\s*(?:to|से|-|–)\s*12\b/gi, 'कक्षा 6 से 12'],
      [/\b6th\b/gi, 'छठी'],
      [/\b7th\b/gi, 'सातवीं'],
      [/\b8th\b/gi, 'आठवीं'],
      [/\b9th\b/gi, 'नौवीं'],
      [/\b10th\b/gi, 'दसवीं'],
      [/\b11th\b/gi, 'ग्यारहवीं'],
      [/\b12th\b/gi, 'बारहवीं'],
      [/\bMy Notes\b/gi, 'माई नोट्स'],
      [/\bCreate Notes?\b/gi, 'क्रिएट नोट'],
      [/\bPhoto Notes?\b/gi, 'फोटो नोट्स'],
      [/\bSettings\b/gi, 'सेटिंग्स'],
      [/\bNotes\b/gi, 'नोट्स'],
      [/\bContact\b/gi, 'कॉन्टैक्ट'],
      [/\bAbout\b/gi, 'अबाउट'],
      [/\bHome\b/gi, 'होम'],
      [/\bInstall App\b/gi, 'इंस्टॉल ऐप'],
      [/\bDark\b/gi, 'डार्क'],
      [/\bLight\b/gi, 'लाइट'],
      [/\bNavy Blue\b/gi, 'नेवी ब्लू'],
      [/\bNavy\b/gi, 'नेवी'],
      [/\bFebruary\b/gi, 'फरवरी'],
      [/\bFeb\b/gi, 'फरवरी'],
      [/\byears?\b/gi, 'साल'],
      [/\bmarks?\b/gi, 'अंक'],
      [/\s*\/\s*/g, ' या '],
    ];

    for (const [pattern, replacement] of replacements) {
      text = text.replace(pattern, replacement);
    }

    text = text
      .replace(/।[\s।,.]+/g, '। ')
      .replace(/,\s*,+/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    text = text
      .replace(/\.[\s.,]+/g, '. ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  return text;
}

/**
 * Split responses into short conversational breath chunks so playback starts fast and sounds natural.
 */
export function splitTextIntoSpeechChunks(text: string, maxLen = 115): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const rawParts = cleaned.match(/[^।.?!]+[।.?!]*/g) || [cleaned];
  const chunks: string[] = [];
  let current = '';

  for (const part of rawParts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    if ((current + ' ' + trimmed).trim().length <= maxLen) {
      current = (current + ' ' + trimmed).trim();
    } else {
      if (current) {
        chunks.push(current);
        current = '';
      }
      if (trimmed.length <= maxLen) {
        current = trimmed;
      } else {
        // Prefer splitting on natural comma/clause pauses before falling back to arbitrary words
        const subClauses = trimmed.split(/(?<=,)\s+/);
        let piece = '';
        for (const clause of subClauses) {
          if ((piece + ' ' + clause).trim().length <= maxLen) {
            piece = (piece + ' ' + clause).trim();
          } else {
            if (piece) {
              chunks.push(piece);
              piece = '';
            }
            if (clause.length <= maxLen) {
              piece = clause;
            } else {
              const words = clause.split(/\s+/);
              for (const w of words) {
                if ((piece + ' ' + w).trim().length <= maxLen) {
                  piece = (piece + ' ' + w).trim();
                } else {
                  if (piece) chunks.push(piece);
                  piece = w;
                }
              }
            }
          }
        }
        if (piece) current = piece;
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function rankVoicesForLang(
  voices: SpeechSynthesisVoice[],
  lang: AssistantLang,
  preferOffline = false,
): SpeechSynthesisVoice[] {
  if (!voices || voices.length === 0) return [];

  const isRoboticVoice = (vn: string): boolean =>
    /(espeak|compact|eloquence|festival|pico|klatt)/i.test(vn);

  if (lang === 'hi') {
    const scoreHindi = (v: SpeechSynthesisVoice): number => {
      const vl = (v.lang || '').toLowerCase();
      const vn = (v.name || '').toLowerCase();
      let score = 0;
      if (vl === 'hi-in') score += 100;
      else if (vl.startsWith('hi')) score += 80;
      if (score === 0) return 0;

      const isMaleHindi =
        /(hi-in-x-hi[de]|madhur|prabhat|hemant|ravi|ankit|amit|arjun|rohan|raj|vikram|sagar|aditya|aarav|kabir|kunal|dev|neil|male|boy|man|mard|purush)/i.test(
          vn,
        );
      const isFemaleHindi =
        /(hi-in-x-hia|hi-in-x-hif|hi-in-x-cfn|swara|lekha|kiyara|neerja|kalpana|heera|veena|priya|ananya|shruti|female|woman|girl)/i.test(
          vn,
        );

      if (vn.includes('google') && (vn.includes('hindi') || vn.includes('हिन्दी'))) score += 35;
      if (vn.includes('natural') || vn.includes('neural') || vn.includes('wavenet')) score += 34;
      if (vn.includes('madhur') || vn.includes('prabhat') || vn.includes('hemant') || /hi-in-x-hi[de]/.test(vn)) {
        score += 40;
      }
      if (isMaleHindi) score += 85;
      if (isFemaleHindi) score -= 45;
      if (vn.includes('hindi') || vn.includes('हिन्दी')) score += 25;
      if (vn.includes('microsoft') && vl.startsWith('hi')) score += 20;
      if (isRoboticVoice(vn)) score -= 60;
      if (preferOffline && v.localService) score += 45;
      return Math.max(score, 1);
    };

    return voices
      .map((v) => ({ v, score: scoreHindi(v) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.v);
  }

  const scoreEnglish = (v: SpeechSynthesisVoice): number => {
    const vl = (v.lang || '').toLowerCase();
    const vn = (v.name || '').toLowerCase();
    let score = 0;
    if (vl === 'en-in') score += 100;
    else if (vl === 'en-gb') score += 80;
    else if (vl === 'en-us') score += 75;
    else if (vl.startsWith('en')) score += 60;
    if (score === 0) return 0;

    const isMaleEng =
      /(en-in-x-en[de]|en-gb-x-gbd|en-gb-x-rjs|en-us-x-iom|en-us-x-tpd|prabhat|ravi|hemant|rishi|neil|mark|david|george|daniel|ryan|guy|arthur|oliver|male|boy|man)/i.test(
        vn,
      );
    const isFemaleEng =
      /(en-in-x-ena|en-in-x-enc|en-in-x-ahp|neerja|heera|zira|susan|hazel|aria|jenny|sonia|libby|samantha|victoria|female|woman|girl)/i.test(
        vn,
      );

    if (vn.includes('google') && vl.startsWith('en')) score += 20;
    if (vn.includes('natural') || vn.includes('neural') || vn.includes('prabhat') || /en-in-x-en[de]/.test(vn)) {
      score += 32;
    }
    if (isMaleEng) score += 80;
    if (isFemaleEng) score -= 40;
    if (isRoboticVoice(vn)) score -= 55;
    if (preferOffline && v.localService) score += 40;
    return Math.max(score, 1);
  };

  return voices
    .map((v) => ({ v, score: scoreEnglish(v) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.v);
}

export function selectBestVoice(
  voices: SpeechSynthesisVoice[],
  lang: AssistantLang,
): SpeechSynthesisVoice | null {
  return rankVoicesForLang(voices, lang, false)[0] || null;
}

function clearTimers(): void {
  if (typeof window === 'undefined') return;
  if (activeKeepAliveTimer !== null) {
    window.clearInterval(activeKeepAliveTimer);
    activeKeepAliveTimer = null;
  }
  if (pendingStartTimer !== null) {
    window.clearTimeout(pendingStartTimer);
    pendingStartTimer = null;
  }
  if (activeWatchdogTimer !== null) {
    window.clearTimeout(activeWatchdogTimer);
    activeWatchdogTimer = null;
  }
}

export function stopAssistantSpeech(): void {
  activeSpeechToken += 1;
  clearTimers();

  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
    activeAbortController = null;
  }

  if (activeBufferSource) {
    try {
      activeBufferSource.onended = null;
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // ignore
    }
    activeBufferSource = null;
  }

  if (sharedAudioEl) {
    try {
      sharedAudioEl.onended = null;
      sharedAudioEl.onerror = null;
      sharedAudioEl.onplay = null;
      sharedAudioEl.pause();
      sharedAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
  }
  revokeActiveObjectUrl();

  if (isBrowserSpeechAvailable()) {
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
    } catch {
      // ignore
    }
  }
}

export function isSpeechSupported(): boolean {
  return Boolean(getAudioContextCtor()) || isHtmlAudioAvailable() || isBrowserSpeechAvailable();
}

const KNOWN_MALE_VOICE_RE =
  /(hi-in-x-hi[de]|en-in-x-en[de]|en-gb-x-gbd|en-gb-x-rjs|en-us-x-iom|en-us-x-tpd|madhur|prabhat|hemant|ravi|rishi|neil|ankit|amit|arjun|rohan|raj|vikram|sagar|aditya|aarav|kabir|kunal|dev|mark|david|george|daniel|ryan|guy|arthur|oliver|male|boy|man|mard|purush)/i;

/**
 * Shape energetic, friendly, expressive Indian male prosody so speech flows like a real,
 * warm, confident mentor rather than flat or slow synthetic delivery.
 */
export function getHumanProsody(
  chunkText: string,
  chunkIdx: number,
  lang: AssistantLang,
  voice?: SpeechSynthesisVoice | null,
): { rate: number; pitch: number } {
  const t = chunkText.trim();
  const isQuestion = /[?？]$/.test(t) || /^(?:क्या|कैसे|कौन|कब|कहाँ|क्यों)\s/u.test(t);
  const isExclaim = /[!！]$/.test(t);
  const isGreeting = /^(?:नमस्ते|प्रणाम|सुप्रभात|अरे|वाह|धन्यवाद|hello|hi|hey|namaste|good morning)/i.test(t);
  const isKnownMale = voice ? KNOWN_MALE_VOICE_RE.test(voice.name || '') : false;

  // Confident, approachable Indian male voice register.
  const basePitch = isKnownMale ? 0.95 : 0.78;
  const pitchOffset = isQuestion
    ? 0.025
    : isExclaim || isGreeting
      ? 0.015
      : chunkIdx % 2 === 0
        ? 0.0
        : -0.015;

  if (lang === 'en') {
    const rate = isQuestion ? 1.03 : isExclaim || isGreeting ? 1.06 : 1.04;
    return {
      rate,
      pitch: Number((basePitch + pitchOffset).toFixed(3)),
    };
  }

  const rate = isQuestion ? 1.03 : isExclaim || isGreeting ? 1.06 : 1.05;
  return {
    rate,
    pitch: Number((basePitch + pitchOffset).toFixed(3)),
  };
}

/**
 * Synchronous-start Web Speech API engine with expressive human prosody,
 * fast silent-hang watchdog, and seamless handoff to server MP3 if needed.
 */
function speakViaWebSpeechFallback(
  chunks: string[],
  lang: AssistantLang,
  myToken: number,
  callbacks: SpeakCallbacks,
  allowServerFallback = false,
): void {
  if (!isBrowserSpeechAvailable()) {
    if (allowServerFallback) {
      void playChunksMultiEngine(chunks, lang, myToken, callbacks);
    } else {
      callbacks.onError?.('unsupported');
    }
    return;
  }

  bindVoiceListener();
  const synth = window.speechSynthesis;
  const wasBusy = synth.speaking || synth.pending;
  if (wasBusy) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
  }

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const allVoices = refreshCachedVoices();
  const rankedLangVoices = rankVoicesForLang(allVoices, lang, isOffline);
  const attempts: Array<{ voice: SpeechSynthesisVoice | null; forceLang: boolean }> = [
    ...rankedLangVoices.slice(0, 2).map((v) => ({ voice: v, forceLang: true })),
    { voice: null, forceLang: true },
    { voice: null, forceLang: false },
  ];

  let attemptIndex = 0;
  let startedNotified = false;
  let chunkIndex = 0;

  const startKeepAlive = () => {
    if (activeKeepAliveTimer !== null) window.clearInterval(activeKeepAliveTimer);
    activeKeepAliveTimer = window.setInterval(() => {
      if (myToken !== activeSpeechToken || !synth.speaking) {
        if (activeKeepAliveTimer !== null) {
          window.clearInterval(activeKeepAliveTimer);
          activeKeepAliveTimer = null;
        }
        return;
      }
      if (synth.paused) {
        try {
          synth.resume();
        } catch {
          // ignore
        }
      }
    }, 5000);
  };

  const tryServerFallbackOrReport = (errCode?: string) => {
    const canUseServer =
      allowServerFallback &&
      !startedNotified &&
      (typeof navigator === 'undefined' || navigator.onLine) &&
      Date.now() >= serverTtsDisabledUntil;

    if (canUseServer) {
      void playChunksMultiEngine(chunks.slice(chunkIndex), lang, myToken, callbacks, false);
      return;
    }

    if (errCode === 'not-allowed') {
      callbacks.onError?.('blocked');
    } else if (errCode === 'language-unavailable' || errCode === 'voice-unavailable') {
      callbacks.onError?.('no-voice');
    } else {
      callbacks.onError?.('failed');
    }
  };

  const speakCurrentChunk = () => {
    if (myToken !== activeSpeechToken) return;
    if (chunkIndex >= chunks.length) {
      clearTimers();
      callbacks.onEnd?.();
      return;
    }

    try {
      if (synth.paused) synth.resume();
    } catch {
      // ignore
    }

    const attempt = attempts[attemptIndex] || { voice: null, forceLang: false };
    const chunkText = chunks[chunkIndex];
    const prosody = getHumanProsody(chunkText, chunkIndex, lang, attempt.voice);
    const utterance = new SpeechSynthesisUtterance(chunkText);
    if (attempt.voice) {
      utterance.voice = attempt.voice;
      utterance.lang = attempt.voice.lang || (lang === 'hi' ? 'hi-IN' : 'en-IN');
    } else if (attempt.forceLang) {
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    }
    utterance.rate = prosody.rate;
    utterance.pitch = prosody.pitch;
    utterance.volume = 1.0;

    let handled = false;
    let chunkStarted = false;

    const clearWatchdog = () => {
      if (activeWatchdogTimer !== null) {
        window.clearTimeout(activeWatchdogTimer);
        activeWatchdogTimer = null;
      }
    };

    const advanceOrFail = (errCode?: string) => {
      clearWatchdog();
      if (myToken !== activeSpeechToken || handled) return;
      handled = true;

      if (errCode === 'canceled' || errCode === 'interrupted') {
        clearTimers();
        return;
      }

      // If Web Speech is blocked by autoplay policy or silent-hanging, jump fast to AudioContext/MP3 if allowed
      if (
        !startedNotified &&
        allowServerFallback &&
        (errCode === 'not-allowed' ||
          (errCode === 'silent-hang' && (attemptIndex >= 1 || !attempt.voice)))
      ) {
        clearTimers();
        tryServerFallbackOrReport(errCode);
        return;
      }

      if (attemptIndex + 1 < attempts.length) {
        attemptIndex += 1;
        try {
          if (synth.speaking || synth.pending) synth.cancel();
        } catch {
          // ignore
        }
        pendingStartTimer = window.setTimeout(() => {
          pendingStartTimer = null;
          speakCurrentChunk();
        }, 35);
        return;
      }
      clearTimers();
      tryServerFallbackOrReport(errCode);
    };

    utterance.onstart = () => {
      if (myToken !== activeSpeechToken) return;
      chunkStarted = true;
      clearWatchdog();
      if (!startedNotified) {
        startedNotified = true;
        callbacks.onStart?.();
      }
      startKeepAlive();
    };

    utterance.onend = () => {
      clearWatchdog();
      if (myToken !== activeSpeechToken || handled) return;
      handled = true;
      const endedChunk = chunks[chunkIndex] || '';
      chunkIndex += 1;
      if (chunkIndex < chunks.length) {
        // Natural conversational breath pause between full sentences vs mid-sentence clauses
        const pauseMs = /[।.?!]$/.test(endedChunk.trim()) ? 110 : 50;
        pendingStartTimer = window.setTimeout(() => {
          pendingStartTimer = null;
          speakCurrentChunk();
        }, pauseMs);
      } else {
        clearTimers();
        callbacks.onEnd?.();
      }
    };

    utterance.onerror = (event) => {
      const errCode = (event as SpeechSynthesisErrorEvent)?.error || '';
      advanceOrFail(errCode);
    };

    try {
      synth.speak(utterance);
      if (synth.paused) synth.resume();

      clearWatchdog();
      activeWatchdogTimer = window.setTimeout(() => {
        if (!chunkStarted && !synth.speaking && myToken === activeSpeechToken && !handled) {
          advanceOrFail('silent-hang');
        }
      }, 550);
    } catch {
      advanceOrFail('failed');
    }
  };

  if (wasBusy) {
    pendingStartTimer = window.setTimeout(() => {
      pendingStartTimer = null;
      speakCurrentChunk();
    }, 35);
  } else {
    speakCurrentChunk();
  }
}

async function fetchTtsArrayBuffer(
  lang: AssistantLang,
  chunkText: string,
  signal: AbortSignal,
): Promise<ArrayBuffer | null> {
  const key = `${lang}:${chunkText}`;
  const cached = clientTtsCache.get(key);
  if (cached) {
    return cached.slice(0); // copy because decodeAudioData detaches buffer
  }

  const localController = new AbortController();
  const onParentAbort = () => localController.abort();
  signal.addEventListener('abort', onParentAbort, { once: true });
  const timeoutTimer =
    typeof window !== 'undefined'
      ? window.setTimeout(() => localController.abort(), 3500)
      : null;

  try {
    const url = `/api/tts?lang=${encodeURIComponent(lang)}&q=${encodeURIComponent(chunkText)}`;
    const res = await fetch(url, {
      signal: localController.signal,
      cache: 'no-store',
      headers: { Accept: 'audio/mpeg,*/*' },
    });
    if (!res.ok) {
      if (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503) {
        serverTtsDisabledUntil = Date.now() + 2 * 60 * 1000;
      }
      return null;
    }
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    // Guard against SPA index.html fallback being returned with 200 OK
    if (!ctype.includes('audio') && !ctype.includes('octet-stream')) {
      serverTtsDisabledUntil = Date.now() + 2 * 60 * 1000;
      return null;
    }
    const ab = await res.arrayBuffer();
    if (ab.byteLength < 100) return null;

    if (clientTtsCache.size >= CLIENT_CACHE_MAX) {
      const oldest = clientTtsCache.keys().next().value;
      if (oldest) clientTtsCache.delete(oldest);
    }
    clientTtsCache.set(key, ab.slice(0));
    return ab;
  } catch {
    if (!signal.aborted) {
      serverTtsDisabledUntil = Date.now() + 25 * 1000;
    }
    return null;
  } finally {
    if (timeoutTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timeoutTimer);
    }
    signal.removeEventListener('abort', onParentAbort);
  }
}

/**
 * Fallback playback rate on legacy browsers without Web Audio API decodeAudioData.
 */
function applyNaturalPlaybackRate(audio: HTMLAudioElement, lang: AssistantLang): void {
  const rate = lang === 'hi' ? 0.9 : 0.91;
  const el = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  try {
    el.preservesPitch = false;
    el.mozPreservesPitch = false;
    el.webkitPreservesPitch = false;
  } catch {
    // ignore
  }
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
}

/**
 * Clean Pitch-Synchronous WSOLA (Waveform Similarity Overlap-Add):
 * - Enforces strictly forward monotone frame progression (zero frame repeat buzz)
 * - Uses voiced/unvoiced guard so consonants (स, श, प, त, क) stay crisp & human
 * - Exact per-sample weight normalization for smooth, distortion-free adult male pitch
 */
export function timeCompressForMalePitch(
  input: Float32Array,
  sampleRate: number,
  compressRatio: number,
): Float32Array {
  if (
    !input ||
    input.length === 0 ||
    sampleRate <= 0 ||
    compressRatio >= 0.98 ||
    compressRatio <= 0.35
  ) {
    return input;
  }
  let winLen = Math.round(0.03 * sampleRate);
  if (winLen < 64) winLen = 64;
  if (winLen % 2 !== 0) winLen += 1;
  if (input.length < winLen * 2) return input;

  const halfWin = winLen >> 1;
  const outLen = Math.max(winLen, Math.round(input.length * compressRatio));
  const output = new Float32Array(outLen);
  const weightSum = new Float32Array(outLen);
  const hann = new Float32Array(winLen);
  for (let n = 0; n < winLen; n += 1) {
    hann[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / winLen));
  }

  // First frame: full gain on initial half, Hann taper on overlap tail
  for (let n = 0; n < halfWin; n += 1) {
    output[n] = input[n];
    weightSum[n] = 1;
  }
  for (let n = halfWin; n < winLen; n += 1) {
    output[n] = input[n] * hann[n];
    weightSum[n] = hann[n];
  }

  const maxInStart = input.length - winLen;
  const searchTol = Math.round(0.01 * sampleRate);
  const minStep = Math.round(halfWin * 0.88);
  let prevInPos = 0;

  for (let outPos = halfWin; outPos + winLen <= outLen; outPos += halfWin) {
    const idealIn = Math.min(maxInStart, Math.round((outPos / outLen) * maxInStart));
    const refStart = prevInPos + halfWin;

    const minFloor = Math.min(maxInStart, prevInPos + minStep);
    const minCand = Math.max(0, Math.max(idealIn - searchTol, minFloor));
    const maxCand = Math.min(maxInStart, Math.max(minCand, idealIn + searchTol));
    let bestPos = Math.min(maxCand, Math.max(minCand, idealIn));

    if (refStart + halfWin <= input.length && maxCand > minCand) {
      let refEnergy = 0;
      for (let i = 0; i < halfWin; i += 2) {
        const r = input[refStart + i];
        refEnergy += r * r;
      }

      if (refEnergy > 1e-5) {
        let bestScore = -Infinity;
        let bestRawCorr = 0;
        let matchedPos = bestPos;

        const scoreCand = (cand: number): number => {
          let dot = 0;
          let e1 = 0;
          for (let i = 0; i < halfWin; i += 2) {
            const a = input[cand + i];
            const b = input[refStart + i];
            dot += a * b;
            e1 += a * a;
          }
          return dot / (Math.sqrt(e1 * refEnergy) + 1e-6);
        };

        for (let cand = minCand; cand <= maxCand; cand += 2) {
          const corr = scoreCand(cand);
          const score = corr - 0.015 * (Math.abs(cand - idealIn) / (searchTol + 1));
          if (score > bestScore) {
            bestScore = score;
            bestRawCorr = corr;
            matchedPos = cand;
          }
        }
        for (
          let cand = Math.max(minCand, matchedPos - 1);
          cand <= Math.min(maxCand, matchedPos + 1);
          cand += 1
        ) {
          const corr = scoreCand(cand);
          const score = corr - 0.015 * (Math.abs(cand - idealIn) / (searchTol + 1));
          if (score > bestScore) {
            bestScore = score;
            bestRawCorr = corr;
            matchedPos = cand;
          }
        }

        // Only shift frame phase on clearly voiced speech; keep consonants & breaths cleanly aligned
        if (bestRawCorr >= 0.34) {
          bestPos = matchedPos;
        }
      }
    }

    for (let n = 0; n < winLen; n += 1) {
      const w = hann[n];
      output[outPos + n] += input[bestPos + n] * w;
      weightSum[outPos + n] += w;
    }
    prevInPos = bestPos;
  }

  for (let i = 0; i < outLen; i += 1) {
    const w = weightSum[i];
    if (w > 1e-4) {
      const v = output[i] / w;
      output[i] = v > 0.98 ? 0.98 : v < -0.98 ? -0.98 : v;
    }
  }

  return output;
}

/**
 * Play MP3 ArrayBuffer through the unlocked Web Audio API AudioContext
 * using clean pitch-synchronous WSOLA + Warm Human Male Vocal EQ (clear, natural, zero robotic buzz).
 * Returns 'ok', 'error', or 'aborted'.
 */
async function playViaAudioContext(
  ab: ArrayBuffer,
  lang: AssistantLang,
  myToken: number,
  onStarted: () => void,
): Promise<'ok' | 'error' | 'aborted'> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return 'error';
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (myToken !== activeSpeechToken) return 'aborted';

    const decoded = await ctx.decodeAudioData(ab.slice(0));
    if (myToken !== activeSpeechToken) return 'aborted';

    // Clear, friendly, energetic Indian male voice (~150 Hz @ 1.06x lively conversational speed)
    const pitchRate = lang === 'hi' ? 0.795 : 0.81;
    const targetSpeed = 1.06;
    const compressRatio = pitchRate / targetSpeed;

    const monoIn = new Float32Array(decoded.length);
    if (decoded.numberOfChannels <= 1) {
      monoIn.set(decoded.getChannelData(0));
    } else {
      const ch0 = decoded.getChannelData(0);
      const ch1 = decoded.getChannelData(1);
      for (let i = 0; i < decoded.length; i += 1) {
        monoIn[i] = 0.5 * (ch0[i] + ch1[i]);
      }
    }

    const stretched = timeCompressForMalePitch(monoIn, decoded.sampleRate, compressRatio);
    const playBuf = ctx.createBuffer(1, stretched.length, decoded.sampleRate);
    playBuf.getChannelData(0).set(stretched);

    return await new Promise<'ok' | 'error' | 'aborted'>((resolve) => {
      if (myToken !== activeSpeechToken) {
        resolve('aborted');
        return;
      }
      const source = ctx.createBufferSource();
      source.buffer = playBuf;
      source.playbackRate.value = pitchRate;
      try {
        if (typeof ctx.createBiquadFilter === 'function') {
          const subCut = ctx.createBiquadFilter();
          subCut.type = 'highpass';
          subCut.frequency.value = 85;
          subCut.Q.value = 0.7;

          const chestWarmth = ctx.createBiquadFilter();
          chestWarmth.type = 'lowshelf';
          chestWarmth.frequency.value = 155;
          chestWarmth.gain.value = 1.8;

          const antiBox = ctx.createBiquadFilter();
          antiBox.type = 'peaking';
          antiBox.frequency.value = 380;
          antiBox.Q.value = 1.0;
          antiBox.gain.value = -2.0;

          const dictionClarity = ctx.createBiquadFilter();
          dictionClarity.type = 'peaking';
          dictionClarity.frequency.value = 3200;
          dictionClarity.Q.value = 0.75;
          dictionClarity.gain.value = 2.2;

          const velvetTop = ctx.createBiquadFilter();
          velvetTop.type = 'lowpass';
          velvetTop.frequency.value = 9200;
          velvetTop.Q.value = 0.55;

          source.connect(subCut);
          subCut.connect(chestWarmth);
          chestWarmth.connect(antiBox);
          antiBox.connect(dictionClarity);
          dictionClarity.connect(velvetTop);
          velvetTop.connect(ctx.destination);
        } else {
          source.connect(ctx.destination);
        }
      } catch {
        source.connect(ctx.destination);
      }
      activeBufferSource = source;
      source.onended = () => {
        if (activeBufferSource === source) {
          activeBufferSource = null;
        }
        resolve(myToken === activeSpeechToken ? 'ok' : 'aborted');
      };
      onStarted();
      source.start(0);
    });
  } catch {
    return 'error';
  }
}

/**
 * Play MP3 via direct HTMLAudioElement (Blob URL or /api/tts URL) with natural pitch-preserved speed.
 */
async function playViaHtmlAudioUrl(
  srcUrl: string,
  lang: AssistantLang,
  myToken: number,
  onStarted: () => void,
): Promise<'ok' | 'blocked' | 'error' | 'aborted'> {
  const audio = getSharedAudioEl();
  if (!audio) return 'error';

  return new Promise((resolve) => {
    if (myToken !== activeSpeechToken) {
      resolve('aborted');
      return;
    }

    let settled = false;
    const finish = (status: 'ok' | 'blocked' | 'error' | 'aborted') => {
      if (settled) return;
      settled = true;
      audio.onplay = null;
      audio.onloadedmetadata = null;
      audio.onended = null;
      audio.onerror = null;
      resolve(status);
    };

    audio.muted = false;
    audio.volume = 1.0;
    audio.src = srcUrl;
    applyNaturalPlaybackRate(audio, lang);
    audio.onloadedmetadata = () => {
      applyNaturalPlaybackRate(audio, lang);
    };
    audio.onplay = () => {
      applyNaturalPlaybackRate(audio, lang);
      if (myToken === activeSpeechToken) onStarted();
    };
    audio.onended = () => finish(myToken === activeSpeechToken ? 'ok' : 'aborted');
    audio.onerror = () => finish(myToken === activeSpeechToken ? 'error' : 'aborted');

    try {
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.catch((err: unknown) => {
          const name =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name: string }).name)
              : '';
          if (myToken !== activeSpeechToken) finish('aborted');
          else if (name === 'NotAllowedError') finish('blocked');
          else finish('error');
        });
      }
    } catch {
      finish('error');
    }
  });
}

async function playChunksMultiEngine(
  chunks: string[],
  lang: AssistantLang,
  myToken: number,
  callbacks: SpeakCallbacks,
  allowWebSpeechFallback = true,
): Promise<void> {
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const canUseServer = isOnline && Date.now() >= serverTtsDisabledUntil;

  if (!canUseServer) {
    if (allowWebSpeechFallback) {
      speakViaWebSpeechFallback(chunks, lang, myToken, callbacks, false);
    } else {
      callbacks.onError?.('failed');
    }
    return;
  }

  const controller = new AbortController();
  activeAbortController = controller;

  let startedNotified = false;
  const notifyStart = () => {
    if (!startedNotified && myToken === activeSpeechToken) {
      startedNotified = true;
      callbacks.onStart?.();
    }
  };

  let nextBufferPromise: Promise<ArrayBuffer | null> | null = fetchTtsArrayBuffer(
    lang,
    chunks[0],
    controller.signal,
  );

  for (let i = 0; i < chunks.length; i += 1) {
    if (myToken !== activeSpeechToken) return;

    const ab = await nextBufferPromise;
    if (myToken !== activeSpeechToken) return;

    if (ab) {
      nextBufferPromise =
        i + 1 < chunks.length ? fetchTtsArrayBuffer(lang, chunks[i + 1], controller.signal) : null;

      // Engine 1: Web Audio API (plays reliably even after async fetch on strict Android/iOS!)
      const ctxResult = await playViaAudioContext(ab, lang, myToken, notifyStart);
      if (ctxResult === 'aborted' || myToken !== activeSpeechToken) return;
      if (ctxResult === 'ok') {
        if (i + 1 < chunks.length && typeof window !== 'undefined') {
          const gapMs = /[।.?!]$/.test(chunks[i].trim()) ? 130 : 60;
          await new Promise<void>((r) => window.setTimeout(r, gapMs));
          if (myToken !== activeSpeechToken) return;
        }
        continue;
      }

      // Engine 2: HTMLAudioElement Blob fallback
      revokeActiveObjectUrl();
      const objUrl = URL.createObjectURL(new Blob([ab], { type: 'audio/mpeg' }));
      activeObjectUrl = objUrl;
      const elResult = await playViaHtmlAudioUrl(objUrl, lang, myToken, notifyStart);
      revokeActiveObjectUrl();
      if (elResult === 'aborted' || myToken !== activeSpeechToken) return;
      if (elResult === 'ok') {
        if (i + 1 < chunks.length && typeof window !== 'undefined') {
          const gapMs = /[।.?!]$/.test(chunks[i].trim()) ? 130 : 60;
          await new Promise<void>((r) => window.setTimeout(r, gapMs));
          if (myToken !== activeSpeechToken) return;
        }
        continue;
      }
    }

    // Fallback to device Web Speech API when server TTS cannot play
    activeAbortController = null;
    if (allowWebSpeechFallback) {
      speakViaWebSpeechFallback(
        chunks.slice(i),
        lang,
        myToken,
        {
          onStart: notifyStart,
          onEnd: callbacks.onEnd,
          onError: callbacks.onError,
        },
        false,
      );
    } else if (myToken === activeSpeechToken) {
      callbacks.onError?.(startedNotified ? 'failed' : 'blocked');
    }
    return;
  }

  activeAbortController = null;
  revokeActiveObjectUrl();
  if (myToken === activeSpeechToken) {
    callbacks.onEnd?.();
  }
}

/**
 * Instant, human-sounding Hindi/English TTS player:
 * 1. Synchronous Web Speech API when device voices are available/pending (~50ms start inside tap gesture)
 *    with natural pitch contours, short breath chunks, and neural/Google/Microsoft voice ranking.
 * 2. Automatic handoff to unlocked AudioContext / HTMLAudioElement MP3 engine if Web Speech has
 *    no matching language voice or fails to start within 550ms.
 */
export function speakAssistantText(
  rawText: string,
  lang: AssistantLang,
  callbacks: SpeakCallbacks = {},
): boolean {
  if (!isSpeechSupported()) {
    callbacks.onError?.('unsupported');
    return false;
  }

  const cleanText = prepareTextForSpeech(rawText, lang);
  if (!cleanText) {
    callbacks.onEnd?.();
    return false;
  }

  const chunks = splitTextIntoSpeechChunks(cleanText, 140);
  if (chunks.length === 0) {
    callbacks.onEnd?.();
    return false;
  }

  stopAssistantSpeech();
  const myToken = activeSpeechToken;

  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const serverAllowed = isOnline && Date.now() >= serverTtsDisabledUntil;

  // Prefer native neural male Web Speech voices immediately when genuinely present on the device.
  // Otherwise (e.g. Android/Chrome default female Google हिन्दी), use Studio Male WSOLA DSP over /api/tts!
  if (isBrowserSpeechAvailable()) {
    bindVoiceListener();
    const allVoices = refreshCachedVoices();
    const matchingVoices = rankVoicesForLang(allVoices, lang, !isOnline);
    const hasVerifiedMaleVoice =
      matchingVoices.length > 0 && KNOWN_MALE_VOICE_RE.test(matchingVoices[0].name || '');

    if (hasVerifiedMaleVoice || !serverAllowed) {
      speakViaWebSpeechFallback(chunks, lang, myToken, callbacks, serverAllowed);
      return true;
    }
  }

  void playChunksMultiEngine(chunks, lang, myToken, callbacks, isBrowserSpeechAvailable());
  return true;
}

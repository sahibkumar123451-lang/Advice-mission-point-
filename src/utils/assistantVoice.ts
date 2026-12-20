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

// Short backoff only when /api/tts returns 404/405 (static host without backend)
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
 * right inside the user's tap/click/Enter gesture so audio plays smoothly on every phone.
 */
export function primeSpeechEngine(): void {
  // 1. Unlock persistent AudioContext (best cross-mobile unlock mechanism!)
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

  // 3. Prime Web Speech voices cache
  if (isBrowserSpeechAvailable()) {
    bindVoiceListener();
    refreshCachedVoices();
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Clean markdown and convert common English acronyms/ordinals into natural Hindi
 * spoken equivalents when speaking in Hindi.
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
    .replace(/^\s*[•*-]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\n{2,}/g, lang === 'hi' ? '। ' : '. ')
    .replace(/\n/g, lang === 'hi' ? ', ' : ', ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[()[\]{}"'“”‘’]/g, ' ')
    .replace(/\s*[—–|]+\s*/g, lang === 'hi' ? ' ' : ', ');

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
 * Split long responses into short sentence chunks so playback stays crisp and fast.
 */
export function splitTextIntoSpeechChunks(text: string, maxLen = 175): string[] {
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
        const words = trimmed.split(/\s+/);
        let piece = '';
        for (const w of words) {
          if ((piece + ' ' + w).trim().length <= maxLen) {
            piece = (piece + ' ' + w).trim();
          } else {
            if (piece) chunks.push(piece);
            piece = w;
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

  if (lang === 'hi') {
    const scoreHindi = (v: SpeechSynthesisVoice): number => {
      const vl = (v.lang || '').toLowerCase();
      const vn = (v.name || '').toLowerCase();
      let score = 0;
      if (vl === 'hi-in') score += 100;
      else if (vl.startsWith('hi')) score += 80;
      if (vn.includes('google') && (vn.includes('hindi') || vn.includes('हिन्दी'))) score += 35;
      if (vn.includes('swara') || vn.includes('madhur') || vn.includes('lekha')) score += 30;
      if (vn.includes('hindi') || vn.includes('हिन्दी')) score += 25;
      if (vn.includes('microsoft') && vl.startsWith('hi')) score += 20;
      if (score > 0 && preferOffline && v.localService) score += 45;
      return score;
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
    if (vn.includes('google') && vl.startsWith('en')) score += 20;
    if (vn.includes('natural') || vn.includes('neerja') || vn.includes('prabhat')) score += 25;
    if (score > 0 && preferOffline && v.localService) score += 40;
    return score;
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
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function isSpeechSupported(): boolean {
  return Boolean(getAudioContextCtor()) || isHtmlAudioAvailable() || isBrowserSpeechAvailable();
}

/**
 * Last-resort offline fallback: browser Web Speech API with multi-voice retry + silent-hang watchdog.
 */
function speakViaWebSpeechFallback(
  chunks: string[],
  lang: AssistantLang,
  myToken: number,
  callbacks: SpeakCallbacks,
): void {
  if (!isBrowserSpeechAvailable()) {
    callbacks.onError?.('unsupported');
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
    ...rankedLangVoices.map((v) => ({ voice: v, forceLang: true })),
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
    const utterance = new SpeechSynthesisUtterance(chunks[chunkIndex]);
    if (attempt.voice) {
      utterance.voice = attempt.voice;
      utterance.lang = attempt.voice.lang || (lang === 'hi' ? 'hi-IN' : 'en-IN');
    } else if (attempt.forceLang) {
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    }
    utterance.rate = lang === 'hi' ? 1.14 : 1.08;
    utterance.pitch = 1.0;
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
      if (attemptIndex + 1 < attempts.length) {
        attemptIndex += 1;
        try {
          synth.cancel();
        } catch {
          // ignore
        }
        pendingStartTimer = window.setTimeout(() => {
          pendingStartTimer = null;
          speakCurrentChunk();
        }, 45);
        return;
      }
      clearTimers();
      if (errCode === 'not-allowed') {
        callbacks.onError?.('blocked');
      } else if (errCode === 'language-unavailable' || errCode === 'voice-unavailable') {
        callbacks.onError?.('no-voice');
      } else {
        callbacks.onError?.('failed');
      }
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
      chunkIndex += 1;
      if (chunkIndex < chunks.length) {
        speakCurrentChunk();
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
      }, 1700);
    } catch {
      advanceOrFail('failed');
    }
  };

  if (wasBusy) {
    pendingStartTimer = window.setTimeout(() => {
      pendingStartTimer = null;
      speakCurrentChunk();
    }, 45);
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

  try {
    const url = `/api/tts?lang=${encodeURIComponent(lang)}&q=${encodeURIComponent(chunkText)}`;
    const res = await fetch(url, {
      signal,
      cache: 'no-store',
      headers: { Accept: 'audio/mpeg,*/*' },
    });
    if (!res.ok) {
      if (res.status === 404 || res.status === 405) {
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
    return null;
  }
}

/**
 * Enable browser pitch preservation so faster playback stays natural instead of high-pitched.
 */
function applyNaturalPlaybackRate(audio: HTMLAudioElement, lang: AssistantLang): void {
  const rate = lang === 'hi' ? 1.18 : 1.12;
  const el = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  try {
    el.preservesPitch = true;
    el.mozPreservesPitch = true;
    el.webkitPreservesPitch = true;
  } catch {
    // ignore
  }
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
}

/**
 * Play MP3 ArrayBuffer through the unlocked Web Audio API AudioContext.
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

    return await new Promise<'ok' | 'error' | 'aborted'>((resolve) => {
      if (myToken !== activeSpeechToken) {
        resolve('aborted');
        return;
      }
      const source = ctx.createBufferSource();
      source.buffer = decoded;
      // Keep AudioContext speed gentle so pitch remains natural (no chipmunk shift)
      source.playbackRate.value = lang === 'hi' ? 1.09 : 1.06;
      source.connect(ctx.destination);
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
): Promise<void> {
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const canUseServer = isOnline && Date.now() >= serverTtsDisabledUntil;

  if (!canUseServer) {
    speakViaWebSpeechFallback(chunks, lang, myToken, callbacks);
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

      // Engine 1: HTMLAudioElement Blob with preservesPitch=true (natural faster Hindi voice!)
      revokeActiveObjectUrl();
      const objUrl = URL.createObjectURL(new Blob([ab], { type: 'audio/mpeg' }));
      activeObjectUrl = objUrl;
      const elResult = await playViaHtmlAudioUrl(objUrl, lang, myToken, notifyStart);
      revokeActiveObjectUrl();
      if (elResult === 'aborted' || myToken !== activeSpeechToken) return;
      if (elResult === 'ok') continue;

      // Engine 2: Web Audio API fallback (strict Android WebViews / iOS autoplay fallback)
      const ctxResult = await playViaAudioContext(ab, lang, myToken, notifyStart);
      if (ctxResult === 'aborted' || myToken !== activeSpeechToken) return;
      if (ctxResult === 'ok') continue;
    }

    // Engine 3: Direct streaming URL via HTMLAudioElement (zero blob / zero fetch CORS issues)
    const directUrl = `/api/tts?lang=${encodeURIComponent(lang)}&q=${encodeURIComponent(chunks[i])}`;
    const directResult = await playViaHtmlAudioUrl(directUrl, lang, myToken, notifyStart);
    if (directResult === 'aborted' || myToken !== activeSpeechToken) return;
    if (directResult === 'ok') {
      nextBufferPromise =
        i + 1 < chunks.length ? fetchTtsArrayBuffer(lang, chunks[i + 1], controller.signal) : null;
      continue;
    }

    // Engine 4: Offline / device Web Speech API fallback for remaining chunks
    activeAbortController = null;
    speakViaWebSpeechFallback(chunks.slice(i), lang, myToken, {
      onStart: notifyStart,
      onEnd: callbacks.onEnd,
      onError: callbacks.onError,
    });
    return;
  }

  activeAbortController = null;
  revokeActiveObjectUrl();
  if (myToken === activeSpeechToken) {
    callbacks.onEnd?.();
  }
}

/**
 * Multi-layer natural & fast Hindi/English TTS player:
 * 1. HTMLAudioElement Blob playback with preservesPitch=true at 1.18x (hi) / 1.12x (en)
 * 2. Unlocked Web Audio API (AudioContext) fallback at 1.09x / 1.06x
 * 3. Direct streaming /api/tts URL fallback
 * 4. Offline browser Web Speech API fallback (1.14x / 1.08x, pitch 1.0)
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

  const chunks = splitTextIntoSpeechChunks(cleanText, 175);
  if (chunks.length === 0) {
    callbacks.onEnd?.();
    return false;
  }

  stopAssistantSpeech();
  const myToken = activeSpeechToken;

  // If offline or server TTS recently failed, jump straight into synchronous Web Speech API
  // so Android preserves the click gesture activation immediately!
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  if (!isOnline || Date.now() < serverTtsDisabledUntil) {
    speakViaWebSpeechFallback(chunks, lang, myToken, callbacks);
    return true;
  }

  void playChunksMultiEngine(chunks, lang, myToken, callbacks);
  return true;
}

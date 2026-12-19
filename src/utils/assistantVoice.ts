export type AssistantLang = 'hi' | 'en';

export type SpeakErrorCode = 'unsupported' | 'blocked' | 'no-voice' | 'failed';

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (code: SpeakErrorCode) => void;
}

// Tiny silent WAV used purely to unlock HTMLAudioElement inside a user gesture
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let cachedVoices: SpeechSynthesisVoice[] = [];
let listenersBound = false;
let activeSpeechToken = 0;
let activeKeepAliveTimer: number | null = null;
let pendingStartTimer: number | null = null;
let activeWatchdogTimer: number | null = null;
let sharedAudioEl: HTMLAudioElement | null = null;
let audioUnlocked = false;
let activeObjectUrl: string | null = null;
let activeAbortController: AbortController | null = null;
// Remember if server /api/tts is unavailable on static hosts so we skip repeated 404 waits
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

function getSharedAudio(): HTMLAudioElement | null {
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
 * Call early (on mount) and inside user gestures (Send / Click) to ensure:
 * 1. Browser voices are loaded/cached.
 * 2. The shared HTMLAudioElement is unlocked for autoplay after async replies.
 */
export function primeSpeechEngine(): void {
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

  // Unlock HTMLAudioElement during user gesture so subsequent MP3 chunks always play
  const audio = getSharedAudio();
  if (audio && !audioUnlocked) {
    audioUnlocked = true;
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
            audioUnlocked = false;
          });
      } else {
        audio.muted = prevMuted;
      }
    } catch {
      audioUnlocked = false;
    }
  }
}

/**
 * Clean markdown and convert common English acronyms/ordinals into natural Hindi
 * spoken equivalents when speaking in Hindi, so TTS avoids awkward pronunciation.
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
    .replace(/\n/g, lang === 'hi' ? '। ' : '. ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[()[\]{}"'“”‘’]/g, ' ')
    .replace(/\s*[—–|]+\s*/g, ', ');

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
 * Split long responses into short sentence chunks so playback stays smooth and fast.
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

/**
 * Rank available voices, preferring local offline-safe voices when offline.
 */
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
  return isHtmlAudioAvailable() || isBrowserSpeechAvailable();
}

/**
 * Fallback Engine: Web Speech API with aggressive voice fallback & silent-hang watchdog.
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
    utterance.rate = lang === 'hi' ? 0.92 : 0.96;
    utterance.pitch = lang === 'hi' ? 1.03 : 1.0;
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
      if (errCode === 'not-allowed') {
        clearTimers();
        callbacks.onError?.('blocked');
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
        }, 40);
        return;
      }
      clearTimers();
      if (errCode === 'language-unavailable' || errCode === 'voice-unavailable') {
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

      // Watchdog: if voice never triggers onstart within 1800ms, try next fallback voice
      clearWatchdog();
      activeWatchdogTimer = window.setTimeout(() => {
        if (!chunkStarted && !synth.speaking && myToken === activeSpeechToken && !handled) {
          advanceOrFail('silent-hang');
        }
      }, 1800);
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

/**
 * Primary Engine: Server-proxied MP3 audio (/api/tts) played through a gesture-unlocked
 * HTMLAudioElement, with seamless automatic fallback to browser Web Speech API when offline
 * or when /api/tts is unavailable.
 */
async function playViaServerTtsThenFallback(
  chunks: string[],
  lang: AssistantLang,
  myToken: number,
  callbacks: SpeakCallbacks,
): Promise<void> {
  const audio = getSharedAudio();
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;

  if (!audio || !isOnline || Date.now() < serverTtsDisabledUntil) {
    speakViaWebSpeechFallback(chunks, lang, myToken, callbacks);
    return;
  }

  const controller = new AbortController();
  activeAbortController = controller;

  const fetchChunkBlob = async (chunkText: string): Promise<Blob | null> => {
    try {
      const url = `/api/tts?lang=${encodeURIComponent(lang)}&q=${encodeURIComponent(chunkText)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        if (res.status === 404 || res.status === 405) {
          // Static deploy without /api/tts — skip server TTS for 5 minutes
          serverTtsDisabledUntil = Date.now() + 5 * 60 * 1000;
        }
        return null;
      }
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (!ctype.includes('audio')) return null;
      const blob = await res.blob();
      return blob.size > 100 ? blob : null;
    } catch {
      return null;
    }
  };

  let startedNotified = false;
  let nextBlobPromise: Promise<Blob | null> | null = fetchChunkBlob(chunks[0]);

  for (let i = 0; i < chunks.length; i += 1) {
    if (myToken !== activeSpeechToken) return;

    const blob = await nextBlobPromise;
    if (myToken !== activeSpeechToken) return;

    if (!blob) {
      // Seamless fallback to Web Speech API for remaining chunks
      activeAbortController = null;
      speakViaWebSpeechFallback(chunks.slice(i), lang, myToken, {
        onStart: () => {
          if (!startedNotified) {
            startedNotified = true;
            callbacks.onStart?.();
          }
        },
        onEnd: callbacks.onEnd,
        onError: callbacks.onError,
      });
      return;
    }

    // Prefetch next chunk in background while current chunk plays
    nextBlobPromise = i + 1 < chunks.length ? fetchChunkBlob(chunks[i + 1]) : null;

    const playedOk = await new Promise<'ok' | 'blocked' | 'error' | 'aborted'>((resolve) => {
      if (myToken !== activeSpeechToken) {
        resolve('aborted');
        return;
      }

      revokeActiveObjectUrl();
      const objUrl = URL.createObjectURL(blob);
      activeObjectUrl = objUrl;

      audio.muted = false;
      audio.volume = 1.0;
      audio.src = objUrl;
      audio.onplay = () => {
        if (myToken !== activeSpeechToken) return;
        if (!startedNotified) {
          startedNotified = true;
          callbacks.onStart?.();
        }
      };
      audio.onended = () => {
        resolve(myToken === activeSpeechToken ? 'ok' : 'aborted');
      };
      audio.onerror = () => {
        resolve(myToken === activeSpeechToken ? 'error' : 'aborted');
      };

      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.catch((err: unknown) => {
          const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
          if (myToken !== activeSpeechToken) {
            resolve('aborted');
          } else if (name === 'NotAllowedError') {
            resolve('blocked');
          } else {
            resolve('error');
          }
        });
      }
    });

    if (playedOk === 'aborted' || myToken !== activeSpeechToken) {
      return;
    }
    if (playedOk === 'blocked') {
      activeAbortController = null;
      revokeActiveObjectUrl();
      // Autoplay blocked on audio element -> try synchronous speechSynthesis or show gentle Listen prompt
      speakViaWebSpeechFallback(chunks.slice(i), lang, myToken, {
        onStart: callbacks.onStart,
        onEnd: callbacks.onEnd,
        onError: callbacks.onError,
      });
      return;
    }
    if (playedOk === 'error') {
      activeAbortController = null;
      revokeActiveObjectUrl();
      speakViaWebSpeechFallback(chunks.slice(i), lang, myToken, {
        onStart: callbacks.onStart,
        onEnd: callbacks.onEnd,
        onError: callbacks.onError,
      });
      return;
    }
  }

  activeAbortController = null;
  revokeActiveObjectUrl();
  if (myToken === activeSpeechToken) {
    callbacks.onEnd?.();
  }
}

/**
 * Speak assistant text reliably across Android, iOS, Desktop browsers, and iframes.
 * Uses real Hindi/English MP3 audio via /api/tts first, and seamlessly falls back
 * to browser Web Speech API when offline or on static hosts.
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

  // Stop any prior playback and claim a fresh token
  stopAssistantSpeech();
  const myToken = activeSpeechToken;

  void playViaServerTtsThenFallback(chunks, lang, myToken, callbacks);
  return true;
}

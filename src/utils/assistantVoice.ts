export type AssistantLang = 'hi' | 'en';

export type SpeakErrorCode = 'unsupported' | 'blocked' | 'no-voice' | 'failed';

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (code: SpeakErrorCode) => void;
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let listenersBound = false;
let activeSpeechToken = 0;
let activeKeepAliveTimer: number | null = null;
let pendingStartTimer: number | null = null;

function isBrowserSpeechAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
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
    // older browsers fallback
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
 * Call early (on mount) and inside user gestures (Send / Click) to ensure
 * voices are cached and mobile browsers unlock Web Speech playback.
 */
export function primeSpeechEngine(): void {
  if (!isBrowserSpeechAvailable()) return;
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
 * Split long responses into short sentence chunks so browsers (especially Chrome)
 * never cut off speech after ~15 seconds.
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
        // Hard-wrap oversized sentences on commas/spaces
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

/**
 * Pick the most natural available browser speech voice for Hindi or English.
 */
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
}

export function stopAssistantSpeech(): void {
  activeSpeechToken += 1;
  clearTimers();
  if (!isBrowserSpeechAvailable()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function isSpeechSupported(): boolean {
  return isBrowserSpeechAvailable();
}

/**
 * Speak assistant text reliably without breaking browser user-gesture activation.
 * - Starts synchronously when the queue is idle so mobile Chrome/Safari never drop it.
 * - Automatically splits long messages into chunks (fixes Chrome 15s cutoff).
 * - Automatically retries with fallback local/system voice if the preferred voice fails.
 */
export function speakAssistantText(
  rawText: string,
  lang: AssistantLang,
  callbacks: SpeakCallbacks = {},
): boolean {
  if (!isBrowserSpeechAvailable()) {
    callbacks.onError?.('unsupported');
    return false;
  }

  bindVoiceListener();
  const synth = window.speechSynthesis;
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

  // Cancel any prior speech and bump token so stale callbacks are ignored
  activeSpeechToken += 1;
  const myToken = activeSpeechToken;
  clearTimers();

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
  // Build ordered fallback attempts: ranked matching voices -> null (browser default) -> any Indian/English voice
  const attempts: Array<SpeechSynthesisVoice | null> = [...rankedLangVoices];
  attempts.push(null);

  let attemptIndex = 0;
  let startedNotified = false;
  let chunkIndex = 0;

  const startKeepAlive = () => {
    clearTimers();
    activeKeepAliveTimer = window.setInterval(() => {
      if (myToken !== activeSpeechToken) {
        clearTimers();
        return;
      }
      if (!synth.speaking) {
        clearTimers();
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
      if (synth.paused) {
        synth.resume();
      }
    } catch {
      // ignore
    }

    const utterance = new SpeechSynthesisUtterance(chunks[chunkIndex]);
    const voice = attempts[attemptIndex] ?? null;

    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || (lang === 'hi' ? 'hi-IN' : 'en-IN');
    } else {
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    }
    utterance.rate = lang === 'hi' ? 0.92 : 0.96;
    utterance.pitch = lang === 'hi' ? 1.03 : 1.0;
    utterance.volume = 1.0;

    let handled = false;
    utterance.onstart = () => {
      if (myToken !== activeSpeechToken) return;
      if (!startedNotified) {
        startedNotified = true;
        callbacks.onStart?.();
      }
      startKeepAlive();
    };

    utterance.onend = () => {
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
      if (myToken !== activeSpeechToken || handled) return;
      handled = true;
      const errCode = (event as SpeechSynthesisErrorEvent)?.error || '';

      // If canceled intentionally by a new speak/stop call, exit silently
      if (errCode === 'canceled' || errCode === 'interrupted') {
        clearTimers();
        return;
      }

      // If autoplay/user gesture blocked it, let UI know so Listen button can replay
      if (errCode === 'not-allowed') {
        clearTimers();
        callbacks.onError?.('blocked');
        return;
      }

      // Retry with next fallback voice if available
      if (attemptIndex + 1 < attempts.length) {
        attemptIndex += 1;
        speakCurrentChunk();
        return;
      }

      clearTimers();
      if (errCode === 'language-unavailable' || errCode === 'voice-unavailable') {
        callbacks.onError?.('no-voice');
      } else {
        callbacks.onError?.('failed');
      }
    };

    try {
      synth.speak(utterance);
      // Kick-start paused mobile engines right after queuing
      if (synth.paused) {
        synth.resume();
      }
    } catch {
      clearTimers();
      callbacks.onError?.('failed');
    }
  };

  // Start immediately if idle (preserves user gesture activation on mobile),
  // or after a tiny 45ms settle if we just called cancel() so Chrome doesn't drop the new utterance.
  if (wasBusy) {
    pendingStartTimer = window.setTimeout(() => {
      pendingStartTimer = null;
      speakCurrentChunk();
    }, 45);
  } else {
    speakCurrentChunk();
  }

  return true;
}

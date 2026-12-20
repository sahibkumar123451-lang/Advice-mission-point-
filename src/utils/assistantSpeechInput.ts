import type { AssistantLang } from './assistantVoice';

export type MicErrorCode = 'unsupported' | 'permission-denied' | 'no-speech' | 'network' | 'failed';

interface SpeechRecognitionResultItem {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultItem>;
}

interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechInputSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export interface SpeechInputCallbacks {
  onStart?: () => void;
  onTranscript?: (transcript: string, isFinal: boolean) => void;
  onEnd?: () => void;
  onError?: (code: MicErrorCode) => void;
}

let activeRecognition: SpeechRecognitionInstance | null = null;

export function stopSpeechInput(): void {
  if (activeRecognition) {
    try {
      activeRecognition.stop();
    } catch {
      try {
        activeRecognition.abort();
      } catch {
        // ignore
      }
    }
    activeRecognition = null;
  }
}

/**
 * Starts real browser Speech-to-Text microphone input in Hindi (hi-IN) or English (en-IN).
 * Streams transcript straight into the editable message box without auto-sending.
 */
export function startSpeechInput(
  lang: AssistantLang,
  callbacks: SpeechInputCallbacks,
): boolean {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError?.('unsupported');
    return false;
  }

  stopSpeechInput();

  try {
    const recognition = new Ctor();
    recognition.lang = lang === 'en' ? 'en-IN' : 'hi-IN';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalText = '';

    recognition.onstart = () => {
      callbacks.onStart?.();
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const part = res[0]?.transcript || '';
        if (res.isFinal) {
          finalText = `${finalText} ${part}`.trim();
        } else {
          interim = `${interim} ${part}`.trim();
        }
      }
      const combined = `${finalText} ${interim}`.trim();
      if (combined) {
        callbacks.onTranscript?.(combined, !interim);
      }
    };

    recognition.onerror = (event) => {
      const code = String(event?.error || '');
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        callbacks.onError?.('permission-denied');
      } else if (code === 'no-speech') {
        callbacks.onError?.('no-speech');
      } else if (code === 'network') {
        callbacks.onError?.('network');
      } else if (code !== 'aborted') {
        callbacks.onError?.('failed');
      }
    };

    recognition.onend = () => {
      if (activeRecognition === recognition) {
        activeRecognition = null;
      }
      callbacks.onEnd?.();
    };

    activeRecognition = recognition;
    recognition.start();
    return true;
  } catch {
    activeRecognition = null;
    callbacks.onError?.('failed');
    return false;
  }
}

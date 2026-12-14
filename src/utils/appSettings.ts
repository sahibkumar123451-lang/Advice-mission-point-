import type { AppLanguage } from '../i18n/translations';

export type AppTheme = 'navy' | 'dark' | 'light';

export interface AppSettings {
  theme: AppTheme;
  language: AppLanguage;
  soundEnabled: boolean;
}

export const THEME_STORAGE_KEY = 'acc_theme_v1';
export const LANGUAGE_STORAGE_KEY = 'acc_language_v1';
export const SOUND_STORAGE_KEY = 'acc_sound_enabled_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'navy',
  language: 'en',
  soundEnabled: false,
};

export function normalizeTheme(value: unknown): AppTheme {
  if (value === 'dark') return 'dark';
  if (value === 'light') return 'light';
  return 'navy';
}

export function normalizeLanguage(value: unknown): AppLanguage {
  return value === 'hi' ? 'hi' : 'en';
}

export function normalizeSoundEnabled(value: unknown): boolean {
  return value === true || value === 'true' || value === '1';
}

export function loadSavedAppSettings(): AppSettings {
  try {
    if (typeof localStorage === 'undefined') {
      return DEFAULT_APP_SETTINGS;
    }
    return {
      theme: normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY)),
      language: normalizeLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY)),
      soundEnabled: normalizeSoundEnabled(localStorage.getItem(SOUND_STORAGE_KEY)),
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function persistAppSettings(settings: AppSettings): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(THEME_STORAGE_KEY, settings.theme);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, settings.language);
    localStorage.setItem(SOUND_STORAGE_KEY, String(settings.soundEnabled));
  } catch {
    // Ignore restricted storage errors
  }
}

export function applyDocumentTheme(theme: AppTheme, language?: AppLanguage): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'light', 'navy');
  root.dataset.theme = theme;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.style.backgroundColor = '#040812';
  } else if (theme === 'navy') {
    root.classList.add('dark', 'navy');
    root.style.backgroundColor = '#071426';
  } else {
    root.classList.add('light');
    root.style.backgroundColor = '#F1F5F9';
  }
  if (language) {
    root.lang = language;
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      theme === 'light' ? '#F1F5F9' : theme === 'dark' ? '#040812' : '#071426',
    );
  }
}

let sharedAudioCtx: AudioContext | null = null;

export function playSubtleFeedbackTone(
  kind: 'tap' | 'save' | 'navigate',
  soundEnabled: boolean,
): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(
      kind === 'save' ? 660 : kind === 'navigate' ? 520 : 440,
      now,
    );
    if (kind === 'save') {
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.028, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch {
    // Audio feedback is strictly optional and never blocks interaction
  }
}

import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
  isInIframe: boolean;
}

const listeners = new Set<(state: PWAInstallState) => void>();
let initialized = false;

const sharedState: PWAInstallState = {
  deferredPrompt: null,
  isInstalled: false,
  isIOS: false,
  isInIframe: false,
};

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(ua);
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function emitState() {
  const snapshot: PWAInstallState = { ...sharedState };
  listeners.forEach((cb) => cb(snapshot));
}

export function initPWAInstallListener(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  sharedState.isInstalled = detectStandalone();
  sharedState.isIOS = detectIOS();
  sharedState.isInIframe = detectInIframe();

  const handleBeforeInstallPrompt = (event: Event) => {
    event.preventDefault();
    sharedState.deferredPrompt = event as BeforeInstallPromptEvent;
    emitState();
  };

  const handleAppInstalled = () => {
    sharedState.isInstalled = true;
    sharedState.deferredPrompt = null;
    emitState();
  };

  const displayMedia = window.matchMedia?.('(display-mode: standalone)');
  const handleDisplayModeChange = (ev: MediaQueryListEvent) => {
    if (ev.matches) {
      sharedState.isInstalled = true;
      sharedState.deferredPrompt = null;
      emitState();
    }
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  displayMedia?.addEventListener?.('change', handleDisplayModeChange);
}

// Initialize immediately on module load so early beforeinstallprompt events during
// the 2-second splash animation are never missed.
initPWAInstallListener();

export async function triggerNativePWAInstall(): Promise<
  'accepted' | 'dismissed' | 'unavailable'
> {
  const promptEvent = sharedState.deferredPrompt;
  if (!promptEvent) {
    return 'unavailable';
  }
  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    sharedState.deferredPrompt = null;
    if (outcome === 'accepted') {
      sharedState.isInstalled = true;
      emitState();
      return 'accepted';
    }
    emitState();
    return 'dismissed';
  } catch {
    sharedState.deferredPrompt = null;
    emitState();
    return 'unavailable';
  }
}

export function usePWAInstall() {
  const [state, setState] = useState<PWAInstallState>(() => {
    initPWAInstallListener();
    return { ...sharedState };
  });

  useEffect(() => {
    initPWAInstallListener();
    const handleUpdate = (next: PWAInstallState) => setState(next);
    listeners.add(handleUpdate);
    setState({ ...sharedState });
    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  const install = useCallback(async () => {
    const result = await triggerNativePWAInstall();
    return result === 'accepted';
  }, []);

  return {
    isInstallable: Boolean(state.deferredPrompt),
    isInstalled: state.isInstalled,
    isIOS: state.isIOS,
    isInIframe: state.isInIframe,
    install,
  };
}

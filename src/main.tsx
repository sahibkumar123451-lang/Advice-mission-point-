import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import {initPWAInstallListener} from './hooks/usePWAInstall.ts';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

// Capture browser beforeinstallprompt immediately before splash animation mounts
initPWAInstallListener();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || swReloaded) return;
      try {
        if (sessionStorage.getItem('acc_sw_reloaded_v1') === '1') return;
        sessionStorage.setItem('acc_sw_reloaded_v1', '1');
      } catch {
        // ignore storage errors
      }
      swReloaded = true;
      window.location.reload();
    });

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        void updateSW(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          void registration.update();
        }
      },
    });
  } else {
    void navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        void registration.unregister();
      }
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

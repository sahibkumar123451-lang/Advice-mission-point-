import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import type { AppLanguage } from '../../i18n/translations';
import { buttonTapMotion, modalBackdrop, modalCard } from '../../utils/motionPresets';

interface PWAInstallButtonProps {
  variant?: 'header' | 'hero' | 'drawer';
  language?: AppLanguage;
}

export function PWAInstallButton({
  variant = 'header',
  language = 'en',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [installing, setInstalling] = useState(false);
  const isHindi = language === 'hi';

  useEffect(() => {
    if (!showGuideModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowGuideModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuideModal]);

  if (isInstalled) {
    if (variant === 'header') {
      return null;
    }
    return (
      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{isHindi ? 'ऐप इंस्टॉल है' : 'Installed as App'}</span>
      </p>
    );
  }

  const baseClass =
    variant === 'drawer'
      ? 'w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70'
      : variant === 'hero'
        ? 'inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70'
        : 'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm disabled:opacity-70';

  const handleClick = async () => {
    if (installing) return;
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowGuideModal(true);
  };

  const modalMarkup = (
    <AnimatePresence>
      {showGuideModal && (
        <motion.div
          variants={modalBackdrop}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={() => setShowGuideModal(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <motion.div
            variants={modalCard}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[var(--acc-card)] border border-[var(--acc-border)] p-5 sm:p-6 shadow-2xl space-y-4 text-[var(--acc-text)] max-h-[calc(100dvh-2rem)] overflow-y-auto my-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/logo.png"
                  alt="Advice Coaching Classes"
                  className="w-8 h-8 rounded-full bg-white object-contain border border-[var(--acc-border)] shrink-0"
                />
                <h3
                  id="pwa-install-guide-title"
                  className="font-display text-base font-bold text-[var(--acc-text)] truncate"
                >
                  {isHindi ? 'ऐप इंस्टॉल करें' : 'Install Advice Coaching App'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install guide"
                className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg border border-[var(--acc-border)] text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {isInIframe && !isIOS && typeof window !== 'undefined' && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 space-y-2.5">
                <p className="text-xs text-[var(--acc-text)] leading-relaxed">
                  {isHindi
                    ? 'प्रिव्यू विंडो में 1-टैप इंस्टॉल के लिए ऐप को पूरे ब्राउज़र टैब में खोलें:'
                    : 'Open the app in a full browser tab to enable instant 1-tap app installation:'}
                </p>
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{isHindi ? 'फुल ब्राउज़र में खोलें' : 'Open Full App in Browser'}</span>
                </a>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[var(--acc-text)] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[var(--acc-accent)] mt-0.5 shrink-0">
                    1.
                  </span>
                  <span>
                    {isHindi ? 'Safari में ' : 'Tap the '}
                    <span className="inline-flex items-center gap-1 font-semibold">
                      Share <Share className="w-3.5 h-3.5 text-[var(--acc-accent)]" />
                    </span>
                    {isHindi ? ' बटन दबाएँ।' : ' button in Safari.'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[var(--acc-accent)] mt-0.5 shrink-0">
                    2.
                  </span>
                  <span>
                    {isHindi
                      ? 'नीचे स्क्रॉल कर "Add to Home Screen" चुनें।'
                      : 'Scroll down and tap "Add to Home Screen".'}
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[var(--acc-text)] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[var(--acc-accent)] mt-0.5 shrink-0">
                    1.
                  </span>
                  <span>
                    {isHindi ? 'ब्राउज़र मेन्यू (' : 'Open your browser menu ('}
                    <MoreVertical className="w-3.5 h-3.5 inline text-[var(--acc-accent)]" />
                    {isHindi ? ') पर टैप करें।' : ') at the top corner.'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[var(--acc-accent)] mt-0.5 shrink-0">
                    2.
                  </span>
                  <span>
                    {isHindi
                      ? '"Install App" या "Add to Home screen" चुनें ताकि ऐप ऑफ़लाइन भी तेज़ी से खुले।'
                      : 'Select "Install App" or "Add to Home screen" for fast, full-screen offline access.'}
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              {isHindi ? 'ठीक है' : 'Got It'}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <motion.button
        type="button"
        {...buttonTapMotion}
        disabled={installing}
        onClick={() => void handleClick()}
        aria-label={isHindi ? 'ऐप इंस्टॉल करें' : 'Install Advice Coaching Classes App'}
        className={baseClass}
      >
        {installing ? (
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
        ) : isIOS && !isInstallable ? (
          <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
        {variant === 'header' ? (
          <>
            <span className="sm:hidden">{isHindi ? 'इंस्टॉल' : 'Install'}</span>
            <span className="hidden sm:inline">{isHindi ? 'ऐप इंस्टॉल' : 'Install App'}</span>
          </>
        ) : (
          <span>{isHindi ? 'ऐप इंस्टॉल' : 'Install App'}</span>
        )}
      </motion.button>

      {typeof document !== 'undefined' ? createPortal(modalMarkup, document.body) : modalMarkup}
    </>
  );
}

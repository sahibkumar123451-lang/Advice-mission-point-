import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface GreyMovingLineLoaderProps {
  label?: string;
  className?: string;
}

export function GreyMovingLineLoader({
  label,
  className = '',
}: GreyMovingLineLoaderProps) {
  return (
    <div
      className={`w-full ${className}`}
      role="progressbar"
      aria-label={label || 'Loading'}
      aria-valuetext={label || 'Loading'}
    >
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-500/20">
        <div className="h-full w-2/5 rounded-full bg-[#38BDF8] animate-grey-line" />
      </div>
      {label ? (
        <p className="mt-1.5 text-xs text-slate-400">
          {label}
        </p>
      ) : null}
    </div>
  );
}

interface OpeningLogoRevealProps {
  tagline: string;
  brandName: string;
  isReady?: boolean;
  onComplete: () => void;
}

const SPLASH_SESSION_KEY = 'acc_opening_reveal_seen_v1';

export function shouldSkipOpeningReveal(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    return sessionStorage.getItem(SPLASH_SESSION_KEY) === '1';
  } catch {
    return true;
  }
}

export function OpeningLogoReveal({
  tagline,
  brandName,
  isReady = true,
  onComplete,
}: OpeningLogoRevealProps) {
  const [visible, setVisible] = useState(() => !shouldSkipOpeningReveal());
  const [minDelayPassed, setMinDelayPassed] = useState(false);

  useEffect(() => {
    if (!visible) {
      onComplete();
      return;
    }
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures
    }
    const minTimer = window.setTimeout(() => {
      setMinDelayPassed(true);
    }, 900);
    const maxCapTimer = window.setTimeout(() => {
      setVisible(false);
      onComplete();
    }, 2200);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxCapTimer);
    };
  }, [visible, onComplete]);

  useEffect(() => {
    if (!visible || !minDelayPassed || !isReady) return;
    const hideTimer = window.setTimeout(() => {
      setVisible(false);
      onComplete();
    }, 150);
    return () => window.clearTimeout(hideTimer);
  }, [visible, minDelayPassed, isReady, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--acc-bg,#071426)] px-6"
          aria-live="polite"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center max-w-sm w-full"
          >
            <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-sky-400/35 bg-[#0D2038] shadow-xl p-1.5">
              <img
                src="/logo.png"
                alt={brandName}
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <h1 className="mt-5 font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              {brandName}
            </h1>
            <p className="mt-1.5 text-xs font-medium tracking-wide text-sky-300/90">
              {tagline}
            </p>
            <div className="mt-7 w-48">
              <GreyMovingLineLoader />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

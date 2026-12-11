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
      <div className="h-[2px] w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div className="h-full w-1/3 rounded-full bg-slate-500 dark:bg-slate-400 animate-grey-line" />
      </div>
      {label ? (
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          {label}
        </p>
      ) : null}
    </div>
  );
}

interface OpeningLogoRevealProps {
  tagline: string;
  brandName: string;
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
  onComplete,
}: OpeningLogoRevealProps) {
  const [visible, setVisible] = useState(() => !shouldSkipOpeningReveal());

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
    const timer = window.setTimeout(() => {
      setVisible(false);
      onComplete();
    }, 950);
    return () => window.clearTimeout(timer);
  }, [visible, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F8FAFC] dark:bg-[#060E1F] px-6"
          aria-live="polite"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center max-w-sm w-full"
          >
            <div className="w-20 h-20 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] shadow-sm p-1">
              <img
                src="/logo.png"
                alt={brandName}
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <h1 className="mt-4 text-xl font-bold tracking-tight text-[#0F1E3D] dark:text-white">
              {brandName}
            </h1>
            <p className="mt-1 text-xs font-medium tracking-wide text-slate-600 dark:text-slate-300">
              {tagline}
            </p>
            <div className="mt-6 w-44">
              <GreyMovingLineLoader />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

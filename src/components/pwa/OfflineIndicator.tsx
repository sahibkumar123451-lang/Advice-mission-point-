import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { EASE_SMOOTH } from '../../utils/motionPresets';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [visible, setVisible] = useState(() => !isOnline);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (!isOnline) {
      setVisible(true);
      timerRef.current = window.setTimeout(() => {
        setVisible(false);
        timerRef.current = null;
      }, 1000);
    } else {
      setVisible(false);
    }

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isOnline]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.2, ease: EASE_SMOOTH }}
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white/95 dark:bg-[#0B162C]/95 backdrop-blur-md px-3 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-200 shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Offline Mode · Saved data active</span>
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Dismiss offline notice"
            className="ml-1 inline-flex items-center justify-center w-5 h-5 rounded-md hover:bg-amber-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

import { AnimatePresence, motion } from 'motion/react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { EASE_SMOOTH } from '../../utils/motionPresets';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.25, ease: EASE_SMOOTH }}
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white/95 dark:bg-[#0B162C]/95 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Offline Mode · Saved data active</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

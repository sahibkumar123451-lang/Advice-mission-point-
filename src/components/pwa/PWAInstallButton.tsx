import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { buttonTapMotion, modalBackdrop, modalCard } from '../../utils/motionPresets';

interface PWAInstallButtonProps {
  variant?: 'header' | 'hero' | 'drawer';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return (
      <p className="text-xs font-medium text-[#0D9488] dark:text-teal-400">
        Installed as App
      </p>
    );
  }

  const baseClass =
    variant === 'drawer'
      ? 'w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'hero'
        ? 'inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#0F1E3D] hover:bg-[#1D4ED8] text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        : 'inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <motion.button
        type="button"
        {...buttonTapMotion}
        onClick={() => void install()}
        aria-label="Install Advice Coaching Classes App"
        className={baseClass}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Install App</span>
      </motion.button>
    );
  }

  if (isIOS) {
    return (
      <>
        <motion.button
          type="button"
          {...buttonTapMotion}
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install app on iPhone or iPad"
          className={baseClass}
        >
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Install App</span>
        </motion.button>

        <AnimatePresence>
          {showIOSGuide && (
            <motion.div
              variants={modalBackdrop}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={() => setShowIOSGuide(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/80 backdrop-blur-xs p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-guide-title"
            >
              <motion.div
                variants={modalCard}
                initial="hidden"
                animate="visible"
                exit="exit"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl bg-[#0C1A35] border border-[#1E335C] p-6 shadow-2xl space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3
                    id="ios-install-guide-title"
                    className="font-display text-base font-bold text-white"
                  >
                    Install Advice Coaching Classes
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Close install guide"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#1E335C] text-slate-300 hover:text-white hover:bg-[#13264B] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <ol className="space-y-2.5 text-sm text-slate-200 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#F3D166] mt-0.5">1.</span>
                    <span>
                      Tap the{' '}
                      <span className="inline-flex items-center gap-1 font-semibold text-white">
                        Share <Share className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                      </span>{' '}
                      button in Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#F3D166] mt-0.5">2.</span>
                    <span>
                      Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                    </span>
                  </li>
                </ol>

                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-full py-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C150] text-xs font-bold text-[#060E1F] transition-colors cursor-pointer"
                >
                  Done
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return (
    <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
      Install via your browser menu (&ldquo;Add to Home screen&rdquo; or &ldquo;Install App&rdquo;).
    </p>
  );
}

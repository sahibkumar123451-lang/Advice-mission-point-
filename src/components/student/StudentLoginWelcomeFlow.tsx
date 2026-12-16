import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Check, ChevronDown, GraduationCap, User } from 'lucide-react';
import type { StudentProfile } from '../../types/coaching';
import { CLASS_LEVEL_OPTIONS } from '../../utils/coachingLogic';
import { saveStudentDirectoryProfileToCloud } from '../../utils/firebaseClient';
import {
  isProfileWelcomeDismissed,
  loadStudentProfile,
  resolvePostLoadingTarget,
  saveStudentProfile,
  setProfileWelcomeDismissed,
  validateStudentClassLevel,
  validateStudentFullName,
} from '../../utils/studentProfile';

interface StudentLoginWelcomeFlowProps {
  isHindi: boolean;
  mode?: 'initial' | 'resume';
  onComplete: (profile: StudentProfile | null) => void;
}

const LOADING_DURATION_MS = 2000;
const NAME_VALIDATION_DELAY_MS = 1000;

export function StudentLoginWelcomeFlow({
  isHindi,
  mode = 'initial',
  onComplete,
}: StudentLoginWelcomeFlowProps) {
  const [phase, setPhase] = useState<'loading' | 'login'>('loading');
  const [loadingProgress, setLoadingProgress] = useState(0);

  // Student Login Form state
  const [name, setName] = useState('');
  const [classLevel, setClassLevel] = useState('');
  const [isValidatingName, setIsValidatingName] = useState(false);
  const [isNameValid, setIsNameValid] = useState(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // 1. Play ~2 second Navy Blue opening animation on EVERY app open/resume, then enter active screen or Student Login
  useEffect(() => {
    if (phase !== 'loading') return;

    const finishLoading = () => {
      const existing = loadStudentProfile();
      if (mode === 'resume') {
        onCompleteRef.current(existing);
        return;
      }
      const target = resolvePostLoadingTarget(existing, isProfileWelcomeDismissed());
      if (target === 'home') {
        onCompleteRef.current(existing);
      } else {
        setPhase('login');
      }
    };

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setLoadingProgress(100);
      const fastTimer = window.setTimeout(finishLoading, 350);
      return () => window.clearTimeout(fastTimer);
    }

    let frameId = 0;
    let transitionTimer = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }
      const elapsed = Math.max(0, now - startTime);
      const ratio = Math.min(1, elapsed / LOADING_DURATION_MS);
      // Smooth ease-out curve reaching 100% cleanly around 2s
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      setLoadingProgress(Math.round(eased * 100));

      if (ratio < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        setLoadingProgress(100);
        transitionTimer = window.setTimeout(finishLoading, 120);
      }
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
      if (transitionTimer) window.clearTimeout(transitionTimer);
    };
  }, [mode, phase]);

  // 2. Smart Name Validation (~1 second after student stops typing)
  useEffect(() => {
    setIsNameValid(false);

    if (!name.trim()) {
      setIsValidatingName(false);
      return;
    }

    setIsValidatingName(true);
    const timer = window.setTimeout(() => {
      const check = validateStudentFullName(name);
      setIsValidatingName(false);
      setIsNameValid(check.valid);
    }, NAME_VALIDATION_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [name]);

  const isClassValid = validateStudentClassLevel(classLevel);
  const canContinue = isNameValid && !isValidatingName && isClassValid;

  const handleContinue = (e: FormEvent) => {
    e.preventDefault();
    if (!canContinue) return;

    const { normalized } = validateStudentFullName(name);
    const saved = saveStudentProfile({
      name: normalized,
      classLevel: classLevel.trim(),
      avatarId: 'scholar-blue',
    });
    setProfileWelcomeDismissed(true);
    void saveStudentDirectoryProfileToCloud(saved);
    onCompleteRef.current(saved);
  };

  const handleSkip = () => {
    setProfileWelcomeDismissed(true);
    onCompleteRef.current(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#051022] text-white select-none overflow-y-auto"
      data-testid="student-welcome-flow"
    >
      <AnimatePresence mode="wait">
        {phase === 'loading' ? (
          <motion.section
            key="loading-screen"
            aria-label="Loading Advice Coaching Classes"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.985 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="min-h-screen w-full flex flex-col items-center justify-center bg-gradient-to-b from-[#07162C] via-[#061327] to-[#040D1B] px-6 py-10 relative overflow-hidden"
          >
            {/* Subtle ambient navy radial highlight */}
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(14,165,233,0.16),transparent_60%)]" />

            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex flex-col items-center text-center max-w-md w-full"
            >
              {/* Logo centered with an elegant animated loading indicator beside it */}
              <div className="relative inline-flex items-center justify-center">
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full p-2 bg-white shadow-[0_0_40px_rgba(56,189,248,0.3)] border-2 border-sky-400/70 flex items-center justify-center">
                  <img
                    src="/logo.png"
                    alt="Advice Coaching Classes"
                    className="w-full h-full object-contain rounded-full"
                  />
                </div>

                {/* Small, elegant animated loading indicator beside the centered logo */}
                <div
                  aria-hidden="true"
                  className="absolute left-full ml-3.5 sm:ml-4 top-1/2 -translate-y-1/2 flex items-center gap-2 px-2.5 py-2 rounded-2xl bg-[#0C2242]/90 border border-cyan-400/35 shadow-[0_8px_24px_rgba(6,182,212,0.2)]"
                >
                  <span className="relative w-5 h-5 inline-flex items-center justify-center">
                    <span className="absolute inset-0 rounded-full border-2 border-sky-400/25" />
                    <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-cyan-300 border-r-amber-300 animate-spin-orbit" />
                  </span>
                  <span className="flex items-center gap-1">
                    <motion.span
                      animate={{ opacity: [0.35, 1, 0.35], scale: [0.85, 1.15, 0.85] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: 0 }}
                      className="w-1.5 h-1.5 rounded-full bg-sky-400"
                    />
                    <motion.span
                      animate={{ opacity: [0.35, 1, 0.35], scale: [0.85, 1.15, 0.85] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: 0.2 }}
                      className="w-1.5 h-1.5 rounded-full bg-cyan-300"
                    />
                    <motion.span
                      animate={{ opacity: [0.35, 1, 0.35], scale: [0.85, 1.15, 0.85] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: 0.4 }}
                      className="w-1.5 h-1.5 rounded-full bg-amber-300"
                    />
                  </span>
                </div>
              </div>

              {/* Brand Name & Tagline */}
              <div className="mt-7 space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  Advice Coaching Classes
                </h1>
                <p className="text-xs sm:text-sm font-semibold tracking-[0.2em] uppercase text-cyan-300">
                  TO Struggle, Take Success
                </p>
              </div>

              {/* Thick, bright modern progress line (Blue + Cyan + subtle Yellow accent + smooth moving glow) */}
              <div className="mt-8 w-full max-w-[280px] sm:max-w-[320px] space-y-2.5">
                <div
                  role="progressbar"
                  aria-label="Loading Advice Coaching Classes"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={loadingProgress}
                  className="relative h-3 w-full overflow-hidden rounded-full bg-[#0C203D] border border-sky-400/30 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6),0_0_20px_rgba(56,189,248,0.18)]"
                >
                  <div
                    className="relative h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-amber-300 shadow-[0_0_16px_rgba(34,211,238,0.75)] overflow-hidden"
                    style={{ width: `${loadingProgress}%` }}
                  >
                    {/* Smooth moving glow sweep inside the progress bar */}
                    <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent blur-[2px] animate-progress-glow" />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-medium text-sky-200/80 px-1 tabular-nums">
                  <span>{isHindi ? 'तैयार किया जा रहा है...' : 'Preparing your classroom...'}</span>
                  <span className="text-cyan-300 font-semibold">{loadingProgress}%</span>
                </div>
              </div>
            </motion.div>
          </motion.section>
        ) : (
          <motion.section
            key="student-login-screen"
            aria-label="Student Login"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="min-h-screen w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#051022] via-[#071832] to-[#040D1B] px-4 py-8 sm:px-6 relative overflow-hidden"
          >
            {/* Ambient background glow */}
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-sky-500/10 blur-3xl" />

            {/* Premium Blue Gradient Login Card (No Close X button, No outside dismissal) */}
            <div className="relative z-10 w-full max-w-md rounded-3xl bg-gradient-to-br from-[#10305A] via-[#0B2140] to-[#08172E] border border-sky-400/30 shadow-[0_24px_64px_rgba(0,0,0,0.6),0_0_40px_rgba(14,165,233,0.14)] overflow-hidden">
              {/* Top Card Header */}
              <div className="px-6 pt-8 pb-6 text-center border-b border-sky-400/15 bg-gradient-to-b from-sky-500/10 to-transparent">
                <div className="flex items-center justify-center gap-3 mb-4">
                  <div className="w-11 h-11 rounded-full bg-white p-1 border border-sky-300/60 shadow-md">
                    <img
                      src="/logo.png"
                      alt="Advice Coaching Classes"
                      className="w-full h-full object-contain rounded-full"
                    />
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500/30 to-cyan-500/20 border border-sky-300/40 text-cyan-300 flex items-center justify-center shadow-lg">
                    <GraduationCap className="w-7 h-7" aria-hidden="true" />
                  </div>
                </div>

                <h1 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-white">
                  Student Login
                </h1>
                <p className="text-xs sm:text-sm text-sky-100/80 mt-1.5 font-medium">
                  Welcome! Enter your details to continue.
                </p>
              </div>

              {/* Form */}
              <form onSubmit={handleContinue} className="p-6 sm:p-8 space-y-5" noValidate>
                {/* Field 1: Student Full Name */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="student-login-fullname"
                    className="block text-xs font-semibold text-sky-100 tracking-wide"
                  >
                    Student Full Name <span className="text-cyan-300">*</span>
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 text-sky-300/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="student-login-fullname"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isHindi ? 'उदा. राहुल कुमार वर्मा' : 'e.g. Rahul Kumar Verma'}
                      autoComplete="name"
                      className="w-full h-12 pl-10 pr-12 rounded-xl bg-[#071326]/90 border border-sky-400/30 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/30 transition-all shadow-inner"
                    />

                    {/* Right-side Smart Validation Green Tick (ONLY after ~1s pause & valid) */}
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center">
                      <AnimatePresence>
                        {!isValidatingName && isNameValid && (
                          <motion.span
                            key="name-valid-tick"
                            role="status"
                            aria-label="Valid full name"
                            initial={{ scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                            className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-[0_0_12px_rgba(16,185,129,0.6)]"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {/* Field 2: Class / Batch Dropdown */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="student-login-class"
                    className="block text-xs font-semibold text-sky-100 tracking-wide"
                  >
                    Class / Batch <span className="text-cyan-300">*</span>
                  </label>
                  <div className="relative">
                    <GraduationCap
                      className="w-4 h-4 text-sky-300/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <select
                      id="student-login-class"
                      value={classLevel}
                      onChange={(e) => setClassLevel(e.target.value)}
                      className={`w-full h-12 pl-10 pr-12 rounded-xl bg-[#071326]/90 border border-sky-400/30 text-sm focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/30 transition-all appearance-none cursor-pointer shadow-inner ${
                        classLevel ? 'text-white' : 'text-slate-400'
                      }`}
                    >
                      <option value="" className="bg-[#071326] text-slate-300">
                        {isHindi ? 'अपनी कक्षा / बैच चुनें...' : 'Select Class / Batch...'}
                      </option>
                      {CLASS_LEVEL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt} className="bg-[#071326] text-white">
                          {opt}
                        </option>
                      ))}
                    </select>

                    {/* Green Tick when Class is Selected, subtle dropdown chevron when unselected */}
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center">
                      <AnimatePresence mode="wait">
                        {isClassValid ? (
                          <motion.span
                            key="class-valid-tick"
                            role="status"
                            aria-label="Valid class selected"
                            initial={{ scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                            className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-[0_0_12px_rgba(16,185,129,0.6)]"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                          </motion.span>
                        ) : (
                          <ChevronDown
                            key="class-chevron"
                            className="w-4 h-4 text-sky-300/75"
                            aria-hidden="true"
                          />
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {/* Continue & Skip for Now Actions */}
                <div className="pt-2 space-y-3">
                  <button
                    type="submit"
                    disabled={!canContinue}
                    className={`w-full h-12 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                      canContinue
                        ? 'bg-gradient-to-r from-blue-500 via-sky-500 to-cyan-400 hover:from-blue-400 hover:via-sky-400 hover:to-cyan-300 text-white shadow-[0_10px_26px_rgba(14,165,233,0.35)] cursor-pointer active:scale-[0.99]'
                        : 'bg-slate-800/80 text-slate-400 border border-slate-700/80 cursor-not-allowed opacity-60'
                    }`}
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSkip}
                    className="w-full h-11 rounded-xl bg-white/5 hover:bg-white/10 border border-sky-300/20 text-sky-200 hover:text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    Skip for Now
                  </button>
                </div>

                <p className="text-[11px] text-center text-sky-200/60 pt-1">
                  Advice Coaching Classes · TO Struggle, Take Success
                </p>
              </form>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

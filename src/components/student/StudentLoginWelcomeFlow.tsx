import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, GraduationCap, Sparkles, User, ArrowRight } from 'lucide-react';
import type { TranslationBundle } from '../../i18n/translations';
import type { StudentProfile } from '../../types/coaching';
import { CLASS_LEVEL_OPTIONS } from '../../utils/coachingLogic';
import {
  saveStudentProfile,
  loadStudentProfile,
  isProfileWelcomeDismissed,
  setProfileWelcomeDismissed,
} from '../../utils/studentProfile';

interface StudentLoginWelcomeFlowProps {
  t: TranslationBundle;
  isHindi: boolean;
  onComplete: (profile: StudentProfile | null) => void;
}

export function StudentLoginWelcomeFlow({
  t,
  isHindi,
  onComplete,
}: StudentLoginWelcomeFlowProps) {
  const existing = loadStudentProfile();
  const alreadyDismissed = isProfileWelcomeDismissed();

  // If profile already exists or already skipped this session, skip the flow immediately
  const [phase, setPhase] = useState<'loading' | 'login'>(() => {
    if (existing || alreadyDismissed) {
      return 'login'; // Will be bypassed in effect if done
    }
    return 'loading';
  });

  const [loadingProgress, setLoadingProgress] = useState(0);

  // Login form state
  const [name, setName] = useState('');
  const [classLevel, setClassLevel] = useState('Class 12');
  const [isValidatingName, setIsValidatingName] = useState(false);
  const [isNameValid, setIsNameValid] = useState(false);

  // 1. Loading screen timer & progress animation (approx 2 seconds)
  useEffect(() => {
    if (existing || alreadyDismissed) {
      onComplete(existing || null);
      return;
    }

    if (phase === 'loading') {
      const startTime = Date.now();
      const duration = 2000; // 2 seconds

      const interval = window.setInterval(() => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(100, Math.floor((elapsed / duration) * 100));
        setLoadingProgress(progress);

        if (elapsed >= duration) {
          window.clearInterval(interval);
          setPhase('login');
        }
      }, 30);

      return () => window.clearInterval(interval);
    }
  }, [existing, alreadyDismissed, phase, onComplete]);

  // 2. Debounced Name Validation (~1 second after typing stops)
  useEffect(() => {
    if (!name.trim()) {
      setIsNameValid(false);
      setIsValidatingName(false);
      return;
    }

    setIsValidatingName(true);
    setIsNameValid(false);

    const timer = window.setTimeout(() => {
      setIsValidatingName(false);
      const clean = name.trim();
      // Valid if at least 2 characters and reasonable name format
      if (clean.length >= 2) {
        setIsNameValid(true);
      } else {
        setIsNameValid(false);
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [name]);

  const isClassValid = Boolean(classLevel.trim());
  const canContinue = isNameValid && isClassValid;

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canContinue) return;

    const profile = saveStudentProfile({
      name: name.trim(),
      classLevel,
      avatarId: 'scholar-blue',
    });
    setProfileWelcomeDismissed(true);
    onComplete(profile);
  };

  const handleSkip = () => {
    setProfileWelcomeDismissed(true);
    onComplete(null);
  };

  if (existing || alreadyDismissed) {
    return null;
  }

  return (
    <AnimatePresence mode="wait">
      {phase === 'loading' ? (
        <motion.div
          key="loading"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: 'easeInOut' }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#071426] px-6 select-none"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center max-w-sm w-full space-y-6"
          >
            {/* Logo with animated loading effect beside / around it */}
            <div className="relative">
              <div className="w-28 h-28 rounded-full overflow-hidden border-2 border-sky-400/50 bg-[#0D2038] shadow-2xl p-2 flex items-center justify-center relative z-10">
                <img
                  src="/logo.png"
                  alt={t.brandName}
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <div className="absolute -inset-2 rounded-full border-2 border-dashed border-sky-400/40 animate-spin-slow pointer-events-none" />
            </div>

            {/* Title & Tagline */}
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                {t.brandName}
              </h1>
              <p className="text-xs font-semibold tracking-wider text-sky-300 uppercase">
                {t.tagline}
              </p>
            </div>

            {/* Thick Modern Progress Line with Blue + Cyan + Yellow Accent & Moving Glow */}
            <div className="w-64 space-y-2 pt-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80 border border-sky-500/20 relative shadow-inner">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-amber-400 relative"
                  style={{ width: `${loadingProgress}%` }}
                  transition={{ ease: 'linear', duration: 0.05 }}
                >
                  <div className="absolute inset-0 bg-white/30 animate-pulse" />
                </motion.div>
              </div>
              <div className="flex justify-between items-center text-[10px] text-sky-300/80 font-medium px-0.5">
                <span>{isHindi ? 'लोड हो रहा है...' : 'Loading system...'}</span>
                <span>{loadingProgress}%</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : (
        <motion.div
          key="login"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426] p-4 sm:p-6 overflow-y-auto"
        >
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-br from-[#0F2D52] to-[#0A1A30] border border-sky-500/35 shadow-2xl overflow-hidden flex flex-col text-white my-auto">
            
            {/* Header Banner */}
            <div className="px-6 pt-8 pb-6 text-center border-b border-sky-500/20 bg-sky-950/30">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-400 flex items-center justify-center shadow-lg mb-4">
                <GraduationCap className="w-8 h-8" />
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                {isHindi ? 'स्टूडेंट लॉगिन' : 'Student Login'}
              </h2>
              <p className="text-xs text-sky-200/80 mt-1">
                {isHindi
                  ? 'स्वागत है! जारी रखने के लिए अपनी जानकारी दर्ज करें।'
                  : 'Welcome! Enter your details to continue.'}
              </p>
            </div>

            {/* Form Body */}
            <form onSubmit={handleContinue} className="p-6 sm:p-8 space-y-5">
              
              {/* Student Full Name Field */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-sky-200 tracking-wide">
                  {isHindi ? 'विद्यार्थी का पूरा नाम' : 'Student Full Name'} <span className="text-sky-400">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-sky-400/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isHindi ? 'उदा. राहुल कुमार वर्मा' : 'e.g. Rahul Kumar Verma'}
                    className="w-full h-12 pl-10 pr-12 rounded-xl bg-slate-900/80 border border-sky-500/30 text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400 transition-all shadow-inner"
                    autoFocus
                  />
                  
                  {/* Validation Icon (Loading / Green Tick) */}
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center">
                    {isValidatingName && (
                      <div className="w-5 h-5 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
                    )}
                    {!isValidatingName && isNameValid && (
                      <motion.div
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                        className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md"
                        title="Valid Name"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </motion.div>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 px-0.5">
                  {isHindi ? 'पूरा नाम टाइप करें (कम से कम 2 अक्षर)' : 'Type your full legal or preferred name'}
                </p>
              </div>

              {/* Class / Batch Selection Field */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-sky-200 tracking-wide">
                  {isHindi ? 'कक्षा / बैच' : 'Class / Batch'} <span className="text-sky-400">*</span>
                </label>
                <div className="relative">
                  <GraduationCap className="w-4 h-4 text-sky-400/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <select
                    value={classLevel}
                    onChange={(e) => setClassLevel(e.target.value)}
                    className="w-full h-12 pl-10 pr-12 rounded-xl bg-slate-900/80 border border-sky-500/30 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400 transition-all appearance-none cursor-pointer shadow-inner"
                  >
                    {CLASS_LEVEL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-slate-900 text-white">
                        {opt}
                      </option>
                    ))}
                  </select>

                  {/* Green Tick for Valid Class Selection */}
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center">
                    {isClassValid && (
                      <motion.div
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                        className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </motion.div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 space-y-3">
                <button
                  type="submit"
                  disabled={!canContinue}
                  className={`w-full h-12 rounded-xl font-bold text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    canContinue
                      ? 'bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 text-white shadow-sky-500/25 scale-[1.01]'
                      : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-60'
                  }`}
                >
                  <span>{isHindi ? 'जारी रखें (Continue)' : 'Continue to Website'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="w-full h-11 rounded-xl bg-slate-900/60 hover:bg-slate-900 border border-sky-500/20 text-sky-300 hover:text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isHindi ? 'अभी छोड़ें (Skip for Now)' : 'Skip for Now'}</span>
                </button>
              </div>

              <div className="text-[11px] text-center text-slate-400 pt-1">
                {isHindi
                  ? '🔒 आपकी जानकारी केवल आपके डिवाइस पर सुरक्षित रहती है।'
                  : '🔒 Your profile is stored securely on your device.'}
              </div>

            </form>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

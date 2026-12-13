import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Moon,
  Palette,
  Phone,
  Shield,
  Sun,
  UserCheck,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import type { AppLanguage, TranslationBundle } from '../../i18n/translations';
import type { AppSettings, AppTheme } from '../../utils/appSettings';
import { CLASS_LEVEL_OPTIONS } from '../../utils/coachingLogic';
import {
  loginStudentOnline,
  registerStudentOnline,
  submitStudentForgotPasswordRequest,
  type StoredStudentSession,
} from '../../utils/studentAuth';

interface StudentLoginViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  t: TranslationBundle;
  isOnline: boolean;
  coachingName?: string;
  tagline?: string;
  onLoginSuccess: (session: StoredStudentSession) => void;
  onSkipNow: () => void;
  onOpenAdmin: () => void;
}

export function StudentLoginView({
  settings,
  onUpdateSettings,
  t,
  isOnline,
  coachingName = 'Advice Coaching Classes',
  tagline = 'To Struggle, Take Success',
  onLoginSuccess,
  onSkipNow,
  onOpenAdmin,
}: StudentLoginViewProps) {
  const isHindi = settings.language === 'hi';

  const [mode, setMode] = useState<'landing' | 'login' | 'register' | 'forgot'>('landing');

  // Login form state
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regClassLevel, setRegClassLevel] = useState('Class 12');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [createdStudentId, setCreatedStudentId] = useState<string | null>(null);

  // Forgot password form state
  const [forgotMobile, setForgotMobile] = useState('');
  const [forgotStudentId, setForgotStudentId] = useState('');
  const [forgotNote, setForgotNote] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!mobile.trim() || !password) {
      setError(
        isHindi
          ? 'कृपया मोबाइल नंबर और पासवर्ड दोनों दर्ज करें।'
          : 'Please enter both mobile number and password.',
      );
      return;
    }

    if (!isOnline) {
      setError(
        isHindi
          ? 'पहली बार लॉगिन करने के लिए इंटरनेट कनेक्शन आवश्यक है।'
          : 'Internet connection is required for first-time online student login.',
      );
      return;
    }

    setLoading(true);
    try {
      const session = await loginStudentOnline(mobile, password);
      setPassword('');
      onLoginSuccess(session);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : isHindi
            ? 'लॉगिन असफल रहा। मोबाइल नंबर और पासवर्ड जांचें।'
            : 'Login failed. Please check mobile number and password.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!regName.trim() || !regMobile.trim() || !regPassword) {
      setError(
        isHindi ? 'कृपया सभी अनिवार्य विवरण भरें।' : 'Please fill in all required fields.',
      );
      return;
    }

    if (regPassword.length < 6) {
      setError(
        isHindi ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' : 'Password must be at least 6 characters.',
      );
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setError(
        isHindi ? 'पासवर्ड और कन्फ़र्म पासवर्ड मेल नहीं खाते।' : 'Passwords do not match.',
      );
      return;
    }

    if (!isOnline) {
      setError(
        isHindi
          ? 'नया अकाउंट बनाने के लिए इंटरनेट कनेक्शन आवश्यक है।'
          : 'Internet connection is required for student registration.',
      );
      return;
    }

    setLoading(true);
    try {
      const result = await registerStudentOnline({
        name: regName,
        mobile: regMobile,
        classLevel: regClassLevel,
        password: regPassword,
      });

      setCreatedStudentId(result.student.studentId);
      setSuccessMessage(
        isHindi
          ? `सफलतापूर्वक अकाउंट बन गया! आपकी Student ID: ${result.student.studentId} है। इसे सुरक्षित रखें।`
          : `Account created successfully! Your Student ID is ${result.student.studentId}. Please keep it safe.`,
      );
      // Auto login after 1.5s
      window.setTimeout(() => {
        onLoginSuccess(result);
      }, 1600);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : isHindi
            ? 'पंजीकरण असफल रहा। कृपया पुनः प्रयास करें।'
            : 'Registration failed. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!forgotMobile.trim() || !forgotStudentId.trim()) {
      setError(
        isHindi
          ? 'कृपया अपना मोबाइल नंबर और Student ID दर्ज करें।'
          : 'Please enter your Mobile Number and Student ID.',
      );
      return;
    }

    if (!isOnline) {
      setError(
        isHindi
          ? 'पासवर्ड रीसेट अनुरोध भेजने के लिए इंटरनेट चालू करें।'
          : 'Please connect to the internet to submit a password reset request.',
      );
      return;
    }

    setLoading(true);
    try {
      await submitStudentForgotPasswordRequest({
        mobile: forgotMobile,
        studentId: forgotStudentId,
        note: forgotNote,
      });
      setSuccessMessage(
        isHindi
          ? 'आपका पासवर्ड रीसेट अनुरोध Admin Panel में भेज दिया गया है। सुरेन्द्र सर / एडमिन से नया पासवर्ड प्राप्त करें।'
          : 'Your password reset request has been submitted to the Admin Panel. Please collect your new password from the Institute Admin.',
      );
      setForgotNote('');
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : isHindi
            ? 'अनुरोध नहीं भेजा जा सका। कृपया पुनः प्रयास करें।'
            : 'Unable to submit reset request. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const nextLanguage: AppLanguage = isHindi ? 'en' : 'hi';
  const nextTheme: AppTheme =
    settings.theme === 'navy' ? 'dark' : settings.theme === 'dark' ? 'light' : 'navy';
  const themeLabel =
    settings.theme === 'navy'
      ? 'Navy'
      : settings.theme === 'dark'
        ? 'Dark'
        : 'Light';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--acc-bg)] text-[var(--acc-text)] transition-colors duration-200">
      {/* Compact Header */}
      <header className="border-b border-[var(--acc-border)] bg-[var(--acc-bg)]/95 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMode('landing')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <img
              src="/logo.png"
              alt={coachingName}
              className="w-9 h-9 rounded-full object-contain bg-white border border-[var(--acc-border)] shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-bold text-[var(--acc-text)] truncate">
                {t.brandName || coachingName}
              </p>
              <p className="text-[11px] text-[var(--acc-muted)] truncate">{tagline}</p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onUpdateSettings({ language: nextLanguage })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--acc-border)] bg-[var(--acc-card)] text-xs font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)] transition-colors cursor-pointer"
              title="Switch Language"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--acc-accent)]" aria-hidden="true" />
              <span>{isHindi ? 'EN' : 'हिन्दी'}</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: nextTheme })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--acc-border)] bg-[var(--acc-card)] text-xs font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)] transition-colors cursor-pointer"
              title="Switch Theme"
            >
              {settings.theme === 'light' ? (
                <Sun className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              ) : settings.theme === 'dark' ? (
                <Moon className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              ) : (
                <Palette className="w-3.5 h-3.5 text-[var(--acc-accent)]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{themeLabel}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)] transition-colors cursor-pointer"
              title="Institute Admin Panel"
            >
              <Shield className="w-3.5 h-3.5 text-[var(--acc-accent)]" aria-hidden="true" />
              <span>{isHindi ? 'एडमिन' : 'Admin'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Auth Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md space-y-5">
          {!isOnline && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-300">
              <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" aria-hidden="true" />
              <p>
                {isHindi
                  ? 'आप ऑफ़लाइन हैं। पहला सफल लॉगिन ऑनलाइन होना ज़रूरी है।'
                  : 'You are offline. First-time login/registration requires internet.'}
              </p>
            </div>
          )}

          {/* LANDING MODE: 3 DISTINCT CHOICES */}
          {mode === 'landing' && (
            <div className="rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 sm:p-8 shadow-2xl space-y-6 text-center">
              <div className="space-y-2">
                <div className="w-16 h-16 rounded-2xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-[var(--acc-accent)] flex items-center justify-center mx-auto shadow-inner">
                  <UserCheck className="w-8 h-8" />
                </div>
                <h1 className="font-display text-2xl font-bold text-[var(--acc-text)]">
                  {isHindi ? 'एडवाइस कोचिंग क्लासेस' : 'Advice Coaching Classes'}
                </h1>
                <p className="text-xs sm:text-sm text-[var(--acc-muted)] leading-relaxed">
                  {isHindi
                    ? 'कक्षा 6 से 12 और अंग्रेज़ी विशेष तैयारी पोर्टल में आपका स्वागत है।'
                    : 'Welcome to your premium study portal. Choose an option below to get started.'}
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMessage(null);
                    setMode('login');
                  }}
                  className="w-full h-12 rounded-2xl bg-blue-600 hover:bg-blue-500 text-sm font-bold text-white transition-colors cursor-pointer shadow-lg shadow-blue-900/30 flex items-center justify-center gap-2"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{isHindi ? 'Student Login (विद्यार्थी लॉगिन)' : 'Student Login'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMessage(null);
                    setCreatedStudentId(null);
                    setMode('register');
                  }}
                  className="w-full h-12 rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-sm font-bold text-[var(--acc-text)] transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4 text-[var(--acc-accent)]" />
                  <span>{isHindi ? 'Create New Account (नया अकाउंट बनाएँ)' : 'Create New Account'}</span>
                </button>

                <button
                  type="button"
                  onClick={onSkipNow}
                  className="w-full h-11 rounded-2xl border border-transparent bg-transparent hover:bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-muted)] hover:text-[var(--acc-text)] transition-colors cursor-pointer"
                >
                  Skip Now
                </button>
              </div>
            </div>
          )}

          {/* STUDENT LOGIN FORM */}
          {mode === 'login' && (
            <div className="rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="space-y-2 text-center">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--acc-text)]">
                  {isHindi ? 'विद्यार्थी लॉगिन' : 'Student Login'}
                </h1>
                <p className="text-xs text-[var(--acc-muted)]">
                  {isHindi
                    ? 'अपने मोबाइल नंबर और पासवर्ड से प्रवेश करें।'
                    : 'Sign in with your registered mobile number and password.'}
                </p>
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-400">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'मोबाइल नंबर' : 'Mobile Number'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[var(--acc-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-[var(--acc-text)]">
                      {isHindi ? 'पासवर्ड' : 'Password'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSuccessMessage(null);
                        setMode('forgot');
                      }}
                      className="text-xs font-semibold text-[var(--acc-accent)] hover:underline cursor-pointer"
                    >
                      {isHindi ? 'पासवर्ड भूल गए?' : 'Forgot Password?'}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--acc-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full h-11 pl-10 pr-11 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="w-9 h-9 inline-flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-bold text-white transition-colors cursor-pointer"
                >
                  {loading ? 'Signing in...' : isHindi ? 'लॉगिन करें' : 'Login'}
                </button>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setMode('landing')}
                    className="text-xs font-semibold text-[var(--acc-muted)] hover:text-[var(--acc-text)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>

                  <button
                    type="button"
                    onClick={onSkipNow}
                    className="text-xs font-semibold text-[var(--acc-accent)] hover:underline cursor-pointer"
                  >
                    Skip Now
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* CREATE NEW ACCOUNT FORM */}
          {mode === 'register' && (
            <div className="rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="space-y-2 text-center">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--acc-text)]">
                  {isHindi ? 'नया विद्यार्थी पंजीकरण' : 'Student Registration'}
                </h1>
                <p className="text-xs text-[var(--acc-muted)]">
                  {isHindi
                    ? 'अपनी जानकारी भरें और तुरंत Unique Student ID प्राप्त करें।'
                    : 'Fill in your details to create your coaching account instantly.'}
                </p>
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-400">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {successMessage && (
                <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 space-y-2 text-xs text-emerald-300">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                    <span>{successMessage}</span>
                  </div>
                  {createdStudentId && (
                    <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-center">
                      <span className="text-[11px] block uppercase tracking-wider text-emerald-400 font-bold">
                        Your Unique Student ID
                      </span>
                      <span className="font-mono text-base font-extrabold text-white">
                        {createdStudentId}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'पूरा नाम' : 'Full Name'} *
                  </label>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Aman Kumar"
                    className="w-full h-11 px-4 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[var(--acc-text)]">
                      {isHindi ? 'मोबाइल नंबर' : 'Mobile Number'} *
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={regMobile}
                      onChange={(e) => setRegMobile(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full h-11 px-4 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[var(--acc-text)]">
                      {isHindi ? 'कक्षा' : 'Class'} *
                    </label>
                    <select
                      value={regClassLevel}
                      onChange={(e) => setRegClassLevel(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                    >
                      {CLASS_LEVEL_OPTIONS.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'नया पासवर्ड (कम से कम 6 अक्षर)' : 'Create Password (min 6 chars)'} *
                  </label>
                  <div className="relative">
                    <input
                      type={showRegPwd ? 'text' : 'password'}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Secure password"
                      className="w-full h-11 pl-4 pr-11 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                      minLength={6}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPwd((p) => !p)}
                      className="w-9 h-9 inline-flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showRegPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'पासवर्ड दोबारा लिखें' : 'Confirm Password'} *
                  </label>
                  <input
                    type="password"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    className="w-full h-11 px-4 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                    minLength={6}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || Boolean(successMessage)}
                  className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-bold text-white transition-colors cursor-pointer"
                >
                  {loading ? 'Creating Account...' : isHindi ? 'अकाउंट बनाएँ' : 'Register Account'}
                </button>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setMode('landing')}
                    className="text-xs font-semibold text-[var(--acc-muted)] hover:text-[var(--acc-text)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>

                  <button
                    type="button"
                    onClick={onSkipNow}
                    className="text-xs font-semibold text-[var(--acc-accent)] hover:underline cursor-pointer"
                  >
                    Skip Now
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* FORGOT PASSWORD FORM */}
          {mode === 'forgot' && (
            <div className="rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="space-y-2 text-center">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--acc-text)]">
                  {isHindi ? 'पासवर्ड रीसेट अनुरोध' : 'Forgot Password Request'}
                </h1>
                <p className="text-xs text-[var(--acc-muted)]">
                  {isHindi
                    ? 'अपना मोबाइल नंबर और Student ID दर्ज करें ताकि एडमिन नया पासवर्ड सेट कर सके।'
                    : 'Submit your mobile number and Student ID to notify Admin.'}
                </p>
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-400">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {successMessage && (
                <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMessage}</span>
                </div>
              )}

              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'मोबाइल नंबर' : 'Registered Mobile Number'} *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={forgotMobile}
                    onChange={(e) => setForgotMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full h-11 px-4 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'Student ID' : 'Student ID'} *
                  </label>
                  <input
                    type="text"
                    value={forgotStudentId}
                    onChange={(e) => setForgotStudentId(e.target.value)}
                    placeholder="ACC-2026-0001"
                    className="w-full h-11 px-4 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] uppercase"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'संदेश (वैकल्पिक)' : 'Note for Admin (Optional)'}
                  </label>
                  <textarea
                    rows={2}
                    value={forgotNote}
                    onChange={(e) => setForgotNote(e.target.value)}
                    placeholder="Please reset my password..."
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-bold text-white transition-colors cursor-pointer"
                >
                  {loading ? 'Submitting...' : isHindi ? 'अनुरोध भेजें' : 'Send Request'}
                </button>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="text-xs font-semibold text-[var(--acc-muted)] hover:text-[var(--acc-text)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Login</span>
                  </button>

                  <button
                    type="button"
                    onClick={onSkipNow}
                    className="text-xs font-semibold text-[var(--acc-accent)] hover:underline cursor-pointer"
                  >
                    Skip Now
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>

      {/* Mandatory Footer */}
      <footer className="py-5 text-center border-t border-[var(--acc-border)]">
        <p className="text-xs font-medium text-[var(--acc-muted)]">Developed by Hariom Kumar</p>
      </footer>
    </div>
  );
}

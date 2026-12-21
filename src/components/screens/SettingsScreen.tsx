import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Globe,
  HardDrive,
  History,
  Info,
  MapPin,
  Moon,
  Palette,
  PenLine,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  User,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type AppLanguage,
  type TranslationBundle,
} from '../../i18n/translations';
import type { SiteData, StudentProfile } from '../../types/coaching';
import type { AppSettings, AppTheme } from '../../utils/appSettings';
import { formatDisplayDate } from '../../utils/coachingLogic';
import { APP_UPDATE_HISTORY, CURRENT_APP_UPDATE } from '../../utils/seedData';
import { getAvatarPreset } from '../../utils/studentProfile';
import type { AdminTab } from '../AdminPanel';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { AdminAiTrainerCard } from '../settings/AdminAiTrainerCard';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  t: TranslationBundle;
  siteData: SiteData;
  studentProfile: StudentProfile | null;
  onBack?: () => void;
  onOpenProfileModal: () => void;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  syncError: string;
  onSyncPendingNow: () => void;
  selfNotesCount: number;
  onOpenSelfNotesLibrary: () => void;
  onCreateNewSelfNote: () => void;
  onExportSelfNotes: () => void;
  isAdminUnlocked: boolean;
  adminProofHash?: string | null;
  onOpenAdmin: (tab?: AdminTab) => void;
}

type PermissionStateLabel = 'granted' | 'denied' | 'prompt' | 'unsupported';

export function SettingsScreen({
  settings,
  onUpdateSettings,
  t,
  siteData,
  studentProfile,
  onBack,
  onOpenProfileModal,
  isOnline,
  isSyncing,
  pendingSyncCount,
  syncError,
  onSyncPendingNow,
  selfNotesCount,
  onOpenSelfNotesLibrary,
  onCreateNewSelfNote,
  onExportSelfNotes,
  isAdminUnlocked,
  adminProofHash = null,
  onOpenAdmin,
}: SettingsScreenProps) {
  const isHindi = settings.language === 'hi';
  const student = studentProfile;
  const avatar = getAvatarPreset(student?.avatarId);
  const appConfig = siteData.appConfig;

  const [notifPerm, setNotifPerm] = useState<PermissionStateLabel>('unsupported');
  const [cameraPerm, setCameraPerm] = useState<PermissionStateLabel>('prompt');
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);
  const [requestingPerm, setRequestingPerm] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showPreviousUpdates, setShowPreviousUpdates] = useState(false);

  const checkPermissionsStatus = useCallback(async () => {
    if (typeof window === 'undefined') return;
    if ('Notification' in window) {
      setNotifPerm(Notification.permission as PermissionStateLabel);
    } else {
      setNotifPerm('unsupported');
    }

    if (navigator.permissions?.query) {
      try {
        const cam = await navigator.permissions.query({ name: 'camera' as PermissionName });
        setCameraPerm(cam.state as PermissionStateLabel);
      } catch {
        setCameraPerm('prompt');
      }
    }

    if (navigator.storage?.persisted) {
      try {
        const persisted = await navigator.storage.persisted();
        setStoragePersisted(persisted);
      } catch {
        setStoragePersisted(null);
      }
    }
  }, []);

  useEffect(() => {
    void checkPermissionsStatus();
  }, [checkPermissionsStatus]);

  const setTheme = (theme: AppTheme) => onUpdateSettings({ theme });
  const setLanguage = (language: AppLanguage) => onUpdateSettings({ language });

  const handleRequestNotificationPermission = async () => {
    setNotifFeedback(null);
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifFeedback(
        isHindi
          ? 'यह ब्राउज़र नोटिफ़िकेशन का समर्थन नहीं करता।'
          : 'Notifications are not supported in this browser.',
      );
      return;
    }
    const result = await Notification.requestPermission();
    setNotifPerm(result as PermissionStateLabel);
    if (result === 'granted') {
      setNotifFeedback(
        isHindi
          ? 'नोटिफ़िकेशन अनुमति सक्रिय हो गई!'
          : 'Notifications enabled! You can test alerts anytime.',
      );
    } else if (result === 'denied') {
      setNotifFeedback(
        isHindi
          ? 'नोटिफ़िकेशन अवरुद्ध हैं — ब्राउज़र साइट सेटिंग्स से अनुमति चालू करें।'
          : 'Notifications blocked — allow notifications in Browser Site Settings.',
      );
    }
  };

  const handleTestNotification = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    new Notification(siteData.coaching.name || 'Advice Coaching Classes', {
      body: isHindi
        ? 'अध्ययन और कोचिंग सूचनाएँ सक्रिय हैं!'
        : 'Study & coaching notifications are active on this device.',
      icon: '/logo.png',
    });
  };

  const handleRequestCameraPermission = async () => {
    setPermFeedback(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraPerm('unsupported');
      setPermFeedback(
        isHindi
          ? 'इस डिवाइस/ब्राउज़र पर कैमरा एक्सेस उपलब्ध नहीं है।'
          : 'Camera access API is not supported in this browser.',
      );
      return;
    }
    setRequestingPerm(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      setCameraPerm('granted');
      setPermFeedback(
        isHindi
          ? 'कैमरा अनुमति सक्रिय हो गई (OCR नोट्स स्कैनर तैयार है)।'
          : 'Camera permission granted — OCR Note Scanner is ready.',
      );
    } catch {
      await checkPermissionsStatus();
      setPermFeedback(
        isHindi
          ? 'कैमरा अनुमति अस्वीकृत है। ब्राउज़र साइट सेटिंग्स से कैमरा चालू करें।'
          : 'Camera permission denied. Enable Camera under Browser Site Settings if needed.',
      );
    } finally {
      setRequestingPerm(false);
    }
  };

  const handleRequestPersistentStorage = async () => {
    setPermFeedback(null);
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
      setPermFeedback(
        isHindi
          ? 'ब्राउज़र सामान्य ऑफ़लाइन स्टोरेज उपयोग कर रहा है।'
          : 'Standard IndexedDB offline storage is already active.',
      );
      return;
    }
    setRequestingPerm(true);
    try {
      const granted = await navigator.storage.persist();
      setStoragePersisted(granted);
      setPermFeedback(
        granted
          ? isHindi
            ? 'स्थायी ऑफ़लाइन स्टोरेज सक्रिय हो गया है।'
            : 'Persistent offline storage enabled for notes & cache.'
          : isHindi
            ? 'ब्राउज़र ने डिफ़ॉल्ट ऑफ़लाइन स्टोरेज सक्रिय रखा है।'
            : 'Browser manages offline storage automatically for this PWA.',
      );
    } finally {
      setRequestingPerm(false);
    }
  };

  const handleShareWebsite = async () => {
    const shareUrl =
      appConfig?.canonicalUrl || (typeof window !== 'undefined' ? window.location.origin : '');
    const shareData = {
      title: siteData.coaching.name || 'Advice Coaching Classes',
      text:
        siteData.coaching.tagline ||
        'Structured Class 6 to 12 & Class 12 English Coaching in Ramauli, Darbhanga',
      url: shareUrl,
    };

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // Fall through to clipboard
      }
    }
    if (shareUrl && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleCopyWebsiteLink = async () => {
    const shareUrl =
      appConfig?.canonicalUrl || (typeof window !== 'undefined' ? window.location.origin : '');
    if (shareUrl && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const recentAnnouncements = (siteData.dailyUpdates || [])
    .filter((u) => u.published)
    .slice(0, 3);

  const permissionStatusText = (status: PermissionStateLabel) => {
    if (status === 'granted') return isHindi ? 'सक्रिय' : 'Enabled';
    if (status === 'denied') return isHindi ? 'अवरुद्ध' : 'Blocked';
    if (status === 'unsupported') return isHindi ? 'उपलब्ध नहीं' : 'Unsupported';
    return isHindi ? 'सेट नहीं' : 'Not set';
  };

  const permissionStatusColor = (status: PermissionStateLabel) => {
    if (status === 'granted') return 'text-emerald-400';
    if (status === 'denied') return 'text-rose-400';
    return 'text-[var(--acc-muted)]';
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <header className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => onBack?.()}
          aria-label="पीछे जाएं"
          className="w-10 h-10 mt-0.5 rounded-full inline-flex items-center justify-center bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-[var(--acc-accent)] cursor-pointer transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="space-y-1 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--acc-text)]">
            {t.settings.title}
          </h1>
          <p className="text-sm text-[var(--acc-muted)]">{t.settings.subtitle}</p>
        </div>
      </header>

      {/* Top Student Profile Summary Strip */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-lg overflow-hidden">
      <div className="bg-[var(--acc-card)] p-4 sm:p-5">
        {student ? (
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {student.photoUrl ? (
                <img
                  src={student.photoUrl}
                  alt={student.name}
                  className="w-14 h-14 rounded-2xl object-cover border border-[var(--acc-accent)] shrink-0"
                />
              ) : (
                <div
                  className="w-14 h-14 rounded-2xl border flex items-center justify-center text-xl shrink-0"
                  style={{
                    backgroundColor: avatar.bg,
                    borderColor: avatar.accent,
                    color: avatar.accent,
                  }}
                >
                  {avatar.emoji}
                </div>
              )}
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--acc-text)] truncate">
                  {student.name}
                </h2>
                <p className="text-xs text-[var(--acc-muted)] truncate">{student.classLevel}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenProfileModal}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] transition-colors cursor-pointer shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5 text-[var(--acc-accent)]" aria-hidden="true" />
              <span>{isHindi ? 'प्रोफाइल बदलें' : 'Edit Profile'}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-[var(--acc-accent)]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold text-[var(--acc-text)]">
                  {isHindi ? 'स्टूडेंट प्रोफाइल (वैकल्पिक)' : 'Student Profile (Optional)'}
                </h2>
                <p className="text-xs text-[var(--acc-muted)]">
                  {isHindi
                    ? 'होमपेज पर व्यक्तिगत ग्रीटिंग के लिए नाम व कक्षा जोड़ें।'
                    : 'Add your name and class for a personalized homepage greeting.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenProfileModal}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isHindi ? 'प्रोफाइल बनाएँ' : 'Create Profile'}</span>
            </button>
          </div>
        )}
      </div>
      </section>

      {/* Self Note Workspace Section */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--acc-muted)] px-1">
          {isHindi ? 'Self Note (मेरी कॉपी)' : 'Self Note'}
        </h2>
        <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-sm overflow-hidden">
        <div className="bg-[var(--acc-card)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-400 flex items-center justify-center shrink-0">
              <PenLine className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-bold text-[var(--acc-text)]">
                {isHindi ? 'Self Note कार्यस्थान' : 'Self Note Workspace'}
                <span className="ml-2 text-xs font-semibold text-[var(--acc-accent)] tabular-nums">
                  · {selfNotesCount} {isHindi ? 'सेव्ड कॉपियाँ' : 'saved copies'}
                </span>
              </p>
              <p className="text-xs text-[var(--acc-muted)]">
                {isHindi
                  ? 'ऑफ़लाइन नोटबुक खोलें, नई कॉपी बनाएँ या नोट्स का बैकअप डाउनलोड करें।'
                  : 'Open your offline copies, start a new note, or download a JSON backup.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSelfNotesLibrary}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
            >
              <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isHindi ? 'Self Notes खोलें' : 'Open Self Notes'}</span>
            </button>

            <button
              type="button"
              onClick={onCreateNewSelfNote}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>{isHindi ? 'नया नोट' : 'New Self Note'}</span>
            </button>

            <button
              type="button"
              disabled={selfNotesCount === 0}
              onClick={onExportSelfNotes}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>{isHindi ? 'बैकअप' : 'Export'}</span>
            </button>
          </div>
        </div>
        </section>
      </div>

      {/* Group 1: Preferences */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--acc-muted)] px-1">
          {isHindi ? 'पसंद और दिखावट' : 'Preferences'}
        </h2>
        <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-sm overflow-hidden">
        <div className="bg-[var(--acc-card)] divide-y divide-[var(--acc-border)] overflow-hidden">
          {/* Theme Segmented Control */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Palette className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[var(--acc-text)]">
                  {t.settings.appearanceHeading}
                </p>
                <p className="text-xs text-[var(--acc-muted)]">{t.settings.themeLabel}</p>
              </div>
            </div>

            <div
              role="group"
              aria-label={t.settings.appearanceHeading}
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] sm:w-72 shrink-0"
            >
              <button
                type="button"
                onClick={() => setTheme('navy')}
                aria-pressed={settings.theme === 'navy'}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  settings.theme === 'navy'
                    ? 'bg-[#173453] text-white border border-[#38BDF8]/60 shadow-xs'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" aria-hidden="true" />
                <span className="truncate">{isHindi ? 'नेवी' : 'Navy'}</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme('dark')}
                aria-pressed={settings.theme === 'dark'}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  settings.theme === 'dark'
                    ? 'bg-zinc-900 text-white border border-blue-400/60 shadow-xs'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{isHindi ? 'डार्क' : 'Dark'}</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme('light')}
                aria-pressed={settings.theme === 'light'}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  settings.theme === 'light'
                    ? 'bg-white text-slate-900 border border-sky-500/60 shadow-xs'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                <span className="truncate">{isHindi ? 'लाइट' : 'Light'}</span>
              </button>
            </div>
          </div>

          {/* Language Segmented Control */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Globe className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[var(--acc-text)]">
                  {t.settings.languageHeading}
                </p>
                <p className="text-xs text-[var(--acc-muted)]">
                  {isHindi ? 'ऐप इंटरफ़ेस की भाषा चुनें' : 'Choose app display language'}
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label={t.settings.languageHeading}
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] sm:w-56 shrink-0"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  aria-pressed={settings.language === lang.code}
                  className={`inline-flex items-center justify-center min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    settings.language === lang.code
                      ? 'bg-[var(--acc-card)] text-[var(--acc-accent)] border border-[var(--acc-accent)]/60 shadow-xs'
                      : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                  }`}
                >
                  {lang.nativeLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Sound Toggle */}
          <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--acc-muted)] mt-0.5 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--acc-text)]">
                  {t.settings.soundLabel}
                </p>
                <p className="text-xs text-[var(--acc-muted)]">{t.settings.soundHint}</p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.soundEnabled}
              aria-label={t.settings.soundLabel}
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              className={`w-12 h-7 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                settings.soundEnabled ? 'bg-blue-600' : 'bg-slate-600'
              }`}
            >
              <span
                className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                  settings.soundEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
        </section>
      </div>

      {/* Group 2: Offline Notes, Permissions & App */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--acc-muted)] px-1">
          {isHindi ? 'ऑफ़लाइन नोट्स, अनुमतियाँ और ऐप' : 'Offline Notes, Permissions & App'}
        </h2>
        <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-sm overflow-hidden">
        <div className="bg-[var(--acc-card)] divide-y divide-[var(--acc-border)] overflow-hidden">
          {/* Network & Sync */}
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                {isOnline ? (
                  <Wifi className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[var(--acc-text)]">
                    {isOnline ? t.settings.networkOnline : t.settings.networkOffline}
                  </p>
                  <p className="text-xs text-[var(--acc-muted)] tabular-nums">
                    {t.settings.pendingSyncLabel}: {pendingSyncCount}
                    {syncError ? <span className="text-amber-400"> · {syncError}</span> : null}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onSyncPendingNow}
                disabled={isSyncing || !isOnline}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] disabled:opacity-50 cursor-pointer self-start sm:self-auto shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.settings.syncNow}</span>
              </button>
            </div>

            {isSyncing ? <GreyMovingLineLoader label={t.status.syncing} /> : null}
          </div>

          {/* Notifications */}
          <div className="p-4 sm:p-5 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Bell className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'नोटिफ़िकेशन' : 'Notifications'}
                    <span className={`ml-2 text-xs font-medium ${permissionStatusColor(notifPerm)}`}>
                      · {permissionStatusText(notifPerm)}
                    </span>
                  </p>
                  <p className="text-xs text-[var(--acc-muted)]">
                    {isHindi
                      ? 'क्लास सूचनाओं और नई अध्ययन सामग्री के लिए अलर्ट।'
                      : 'Instant alerts for class notices and new study notes.'}
                  </p>
                </div>
              </div>

              {notifPerm === 'granted' ? (
                <button
                  type="button"
                  onClick={handleTestNotification}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] cursor-pointer self-start sm:self-auto shrink-0"
                >
                  <Bell className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>{isHindi ? 'टेस्ट भेजें' : 'Send Test'}</span>
                </button>
              ) : notifPerm !== 'unsupported' ? (
                <button
                  type="button"
                  onClick={() => void handleRequestNotificationPermission()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer self-start sm:self-auto shrink-0"
                >
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isHindi ? 'चालू करें' : 'Enable'}</span>
                </button>
              ) : null}
            </div>
            {notifFeedback ? (
              <p className="text-xs text-[var(--acc-accent)] pl-7">{notifFeedback}</p>
            ) : null}
          </div>

          {/* Camera Permission */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Camera className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[var(--acc-text)]">
                  {isHindi ? 'कैमरा (OCR स्कैनर)' : 'Camera (OCR Scanner)'}
                  <span className={`ml-2 text-xs font-medium ${permissionStatusColor(cameraPerm)}`}>
                    · {permissionStatusText(cameraPerm)}
                  </span>
                </p>
                <p className="text-xs text-[var(--acc-muted)]">
                  {isHindi
                    ? 'कॉपी/किताब के पेज स्कैन करके नोट्स बनाने के लिए।'
                    : 'Used strictly when scanning study pages into Self Notes.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={requestingPerm || cameraPerm === 'granted'}
              onClick={() => void handleRequestCameraPermission()}
              className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] disabled:opacity-50 cursor-pointer self-start sm:self-auto shrink-0"
            >
              {cameraPerm === 'granted'
                ? isHindi
                  ? 'सक्रिय'
                  : 'Enabled'
                : isHindi
                  ? 'अनुमति दें'
                  : 'Allow Camera'}
            </button>
          </div>

          {/* Offline Storage Persistence */}
          <div className="p-4 sm:p-5 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <HardDrive className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'ऑफ़लाइन स्टोरेज' : 'Offline Storage'}
                    <span className="ml-2 text-xs font-medium text-emerald-400">
                      · {storagePersisted ? (isHindi ? 'स्थायी' : 'Persisted') : 'IndexedDB'}
                    </span>
                  </p>
                  <p className="text-xs text-[var(--acc-muted)]">
                    {isHindi
                      ? 'बिना इंटरनेट नोट्स और कैश्ड सामग्री सुरक्षित रखता है।'
                      : 'Keeps your private Self Notes & cached materials available offline.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                {!storagePersisted ? (
                  <button
                    type="button"
                    disabled={requestingPerm}
                    onClick={() => void handleRequestPersistentStorage()}
                    className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] disabled:opacity-50 cursor-pointer"
                  >
                    {isHindi ? 'स्थायी करें' : 'Make Persistent'}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void checkPermissionsStatus()}
                  aria-label={isHindi ? 'स्थिति रीफ्रेश करें' : 'Refresh permissions status'}
                  className="inline-flex items-center justify-center min-h-[40px] w-10 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-[var(--acc-text)] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            {permFeedback ? (
              <p className="text-xs text-[var(--acc-accent)] pl-7">{permFeedback}</p>
            ) : null}
          </div>

          {/* Install PWA App */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Smartphone className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[var(--acc-text)]">
                  {t.settings.installHeading}
                </p>
                <p className="text-xs text-[var(--acc-muted)]">{t.settings.installHint}</p>
              </div>
            </div>
            <div className="shrink-0 self-start sm:self-auto">
              <PWAInstallButton variant="hero" language={settings.language} />
            </div>
          </div>
        </div>
        </section>
      </div>

      {/* Group 3: Coaching, Share & Management */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--acc-muted)] px-1">
          {isHindi ? 'संस्थान, शेयर और प्रबंधन' : 'Coaching, Share & Management'}
        </h2>
        <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-sm overflow-hidden">
        <div className="bg-[var(--acc-card)] divide-y divide-[var(--acc-border)] overflow-hidden">
          {/* Coaching Info */}
          <div className="p-4 sm:p-5 flex items-start gap-3">
            <Building2 className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-semibold text-[var(--acc-text)]">
                {siteData.coaching.name || 'Advice Coaching Classes'}
                <span className="font-normal text-[var(--acc-muted)]">
                  {' '}
                  · {siteData.teacher.name || 'Surendra Sir'}
                </span>
              </p>
              <p className="text-xs text-[var(--acc-muted)] inline-flex items-center gap-1.5 flex-wrap">
                <MapPin className="w-3.5 h-3.5 text-[var(--acc-accent)] shrink-0" aria-hidden="true" />
                <span>{siteData.coaching.address || 'Ramauli, Darbhanga, Bihar'}</span>
                <span>·</span>
                <span>{siteData.coaching.officeHours || 'Mon–Sat: 6:00 AM – 6:00 PM'}</span>
              </p>
            </div>
          </div>

          {/* App Update Number, Changelog & Recent Notices */}
          <div className="p-4 sm:p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Info className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'ऐप अपडेट और बदलाव (Update History)' : 'App Update & Changelog'}
                  </p>
                  <p className="text-xs text-[var(--acc-muted)]">
                    {isHindi ? CURRENT_APP_UPDATE.titleHi : CURRENT_APP_UPDATE.titleEn}
                    {' · '}
                    <span className="tabular-nums">{formatDisplayDate(CURRENT_APP_UPDATE.date)}</span>
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono font-semibold text-[var(--acc-accent)] bg-[var(--acc-secondary)] border border-[var(--acc-border)] px-2.5 py-1 rounded-lg shrink-0">
                Update #{CURRENT_APP_UPDATE.updateNumber} · v{CURRENT_APP_UPDATE.version}
              </span>
            </div>

            {/* Current Update Changes */}
            <div className="pl-7 space-y-2">
              <ul className="space-y-1 text-xs text-[var(--acc-muted)] leading-relaxed list-disc pl-4">
                {(isHindi ? CURRENT_APP_UPDATE.changesHi : CURRENT_APP_UPDATE.changesEn).map(
                  (line, idx) => (
                    <li key={idx}>{line}</li>
                  ),
                )}
              </ul>

              {appConfig?.appVersion &&
              appConfig.appVersion !== CURRENT_APP_UPDATE.version &&
              appConfig.appReleaseNotes ? (
                <div className="rounded-lg border border-[var(--acc-border)] bg-[var(--acc-secondary)]/50 px-3 py-2 text-xs text-[var(--acc-muted)]">
                  <span className="font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'एडमिन नोट (' : 'Admin Note ('}
                    {appConfig.appVersion}
                    {'): '}
                  </span>
                  {appConfig.appReleaseNotes}
                </div>
              ) : null}

              {/* Expandable Previous Updates History */}
              {APP_UPDATE_HISTORY.length > 1 ? (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPreviousUpdates((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--acc-accent)] hover:underline cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {showPreviousUpdates
                        ? isHindi
                          ? 'पिछले अपडेट छिपाएँ'
                          : 'Hide Previous Updates'
                        : isHindi
                          ? `पिछले अपडेट देखें (${APP_UPDATE_HISTORY.length - 1})`
                          : `View Previous Updates (${APP_UPDATE_HISTORY.length - 1})`}
                    </span>
                    {showPreviousUpdates ? (
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>

                  {showPreviousUpdates ? (
                    <div className="mt-2.5 space-y-2.5 border-l-2 border-[var(--acc-border)] pl-3">
                      {APP_UPDATE_HISTORY.slice(1).map((entry) => (
                        <div key={entry.updateNumber} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[var(--acc-text)]">
                              Update #{entry.updateNumber} · v{entry.version}
                            </span>
                            <span className="text-[11px] text-[var(--acc-muted)] tabular-nums">
                              {formatDisplayDate(entry.date)}
                            </span>
                          </div>
                          <ul className="space-y-0.5 text-xs text-[var(--acc-muted)] list-disc pl-4">
                            {(isHindi ? entry.changesHi : entry.changesEn).map((ch, i) => (
                              <li key={i}>{ch}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {recentAnnouncements.length > 0 ? (
              <div className="pl-7 space-y-2 border-l-2 border-[var(--acc-border)] ml-2 pt-1">
                {recentAnnouncements.map((item) => (
                  <div key={item.id} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--acc-text)] truncate">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-[var(--acc-muted)] shrink-0 tabular-nums">
                        {formatDisplayDate(item.date)}
                      </span>
                    </div>
                    {item.description ? (
                      <p className="text-xs text-[var(--acc-muted)] line-clamp-1">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Share Website */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Share2 className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[var(--acc-text)]">
                  {isHindi ? 'वेबसाइट साझा करें' : 'Share Website'}
                </p>
                <p className="text-xs text-[var(--acc-muted)]">
                  {isHindi
                    ? 'अन्य छात्रों के साथ कोचिंग ऐप का लिंक साझा करें।'
                    : 'Share Advice Coaching Classes link with students.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => void handleShareWebsite()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isHindi ? 'शेयर' : 'Share'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyWebsiteLink()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {copiedLink
                    ? isHindi
                      ? 'कॉपी हुआ'
                      : 'Copied!'
                    : isHindi
                      ? 'लिंक कॉपी'
                      : 'Copy Link'}
                </span>
              </button>
            </div>
          </div>

          {/* Typing Assets Partner */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/Screenshot_20261207-191038_3_8378b95c.jpg"
                alt="Typing Assets Logo"
                className="w-10 h-10 rounded-xl object-cover border border-[var(--acc-border)] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--acc-text)] truncate">
                  Typing Assets
                </p>
                <p className="text-xs text-[var(--acc-muted)] truncate">
                  StudyType — Type • Learn • Improve
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
              {appConfig?.typingAssetsUrl ? (
                <a
                  href={appConfig.typingAssetsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isHindi ? 'खोलें' : 'Open'}</span>
                </a>
              ) : null}

              {appConfig?.typingAssetsInstallUrl ? (
                <a
                  href={appConfig.typingAssetsInstallUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)]"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--acc-accent)]" aria-hidden="true" />
                  <span>{isHindi ? 'इंस्टॉल लिंक' : 'Install App'}</span>
                </a>
              ) : null}

              {!appConfig?.typingAssetsUrl && !appConfig?.typingAssetsInstallUrl ? (
                <span className="text-xs text-[var(--acc-muted)]">
                  {isHindi ? 'जल्द उपलब्ध' : 'Not configured yet'}
                </span>
              ) : null}
            </div>
          </div>

          {/* Admin Panel Row */}
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Shield className="w-4 h-4 text-[var(--acc-accent)] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[var(--acc-text)]">
                    {t.settings.adminHeading}
                  </p>
                  <p className="text-xs text-[var(--acc-muted)]">{t.settings.adminHint}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                {isAdminUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onOpenAdmin('seo')}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-[var(--acc-accent)]" aria-hidden="true" />
                    <span>{isHindi ? 'SEO सेटिंग्स' : 'SEO Settings'}</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => onOpenAdmin('dashboard')}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 text-[var(--acc-accent)]" aria-hidden="true" />
                  <span>{t.settings.openAdmin}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--acc-muted)]" aria-hidden="true" />
                </button>
              </div>
            </div>

            {isAdminUnlocked ? (
              <div className="pl-7 flex flex-wrap items-center gap-3 text-xs text-[var(--acc-accent)]">
                <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="hover:underline">
                  /robots.txt
                </a>
                <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:underline">
                  /sitemap.xml
                </a>
              </div>
            ) : null}
          </div>
        </div>
        </section>
      </div>

      {/* Admin-only AI Training section — completely hidden from regular users */}
      {isAdminUnlocked ? (
        <AdminAiTrainerCard isHindi={isHindi} adminProofHash={adminProofHash} />
      ) : null}

      {/* Attribution Footer */}
      <footer className="pt-4 pb-2 text-center border-t border-[var(--acc-border)]">
        <p className="text-xs font-medium text-[var(--acc-footer)]">Developed by Hariom Kumar</p>
      </footer>
    </div>
  );
}

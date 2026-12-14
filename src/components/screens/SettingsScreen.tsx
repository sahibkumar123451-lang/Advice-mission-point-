import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  Info,
  KeyRound,
  LogIn,
  LogOut,
  MapPin,
  Mic,
  Moon,
  Palette,
  RefreshCw,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Upload,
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
import { CLASS_LEVEL_OPTIONS, formatDisplayDate } from '../../utils/coachingLogic';
import { AVATAR_PRESETS, getAvatarPreset } from '../../utils/studentProfile';
import type { AdminTab } from '../AdminPanel';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  t: TranslationBundle;
  siteData: SiteData;
  studentProfile: StudentProfile | null;
  onOpenProfileModal: () => void;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  syncError: string;
  onSyncPendingNow: () => void;
  isAdminUnlocked: boolean;
  onOpenAdmin: (tab?: AdminTab) => void;
}

type PermissionStateLabel = 'granted' | 'denied' | 'prompt' | 'unsupported';

export function SettingsScreen({
  settings,
  onUpdateSettings,
  t,
  siteData,
  studentProfile,
  onOpenProfileModal,
  isOnline,
  isSyncing,
  pendingSyncCount,
  syncError,
  onSyncPendingNow,
  isAdminUnlocked,
  onOpenAdmin,
}: SettingsScreenProps) {
  const isHindi = settings.language === 'hi';
  const student = studentProfile;
  const avatar = getAvatarPreset(student?.avatarId);
  const appConfig = siteData.appConfig;

  // 1. Account Settings state
  const [accountActionMessage, setAccountActionMessage] = useState<string | null>(null);
  const [accountActionError, setAccountActionError] = useState<string | null>(null);

  const [showEditProfile, setShowEditProfile] = useState(false);
  const [editName, setEditName] = useState(student?.name || '');
  const [editClassLevel, setEditClassLevel] = useState(student?.classLevel || 'Class 12');
  const [editAvatarId, setEditAvatarId] = useState(student?.avatarId || 'scholar-blue');
  const [editPhotoUrl, setEditPhotoUrl] = useState(student?.photoUrl || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrPwd, setShowCurrPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfPwd, setShowConfPwd] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [requestingReset, setRequestingReset] = useState(false);

  // 4 & 5. Notifications & Permissions state
  const [notifPerm, setNotifPerm] = useState<PermissionStateLabel>('unsupported');
  const [cameraPerm, setCameraPerm] = useState<PermissionStateLabel>('prompt');
  const [micPerm, setMicPerm] = useState<PermissionStateLabel>('prompt');
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);
  const [requestingPerm, setRequestingPerm] = useState(false);

  // 6. Share & Copy Link state
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (student) {
      setEditName(student.name);
      setEditClassLevel(student.classLevel);
      setEditAvatarId(student.avatarId || 'scholar-blue');
      setEditPhotoUrl(student.photoUrl || '');
    }
  }, [student]);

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
      try {
        const mic = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        setMicPerm(mic.state as PermissionStateLabel);
      } catch {
        setMicPerm('prompt');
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
          : 'Notifications enabled! You can test alerts below.',
      );
    } else if (result === 'denied') {
      setNotifFeedback(
        isHindi
          ? 'नोटिफ़िकेशन अवरुद्ध हैं — ब्राउज़र साइट सेटिंग्स में जाकर अनुमति चालू करें।'
          : 'Notifications blocked — open browser Site Settings to allow notifications.',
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
          ? 'कैमरा अनुमति अस्वीकृत है। ब्राउज़र एड्रेस बार के लॉक आइकन > Permissions से कैमरा चालू करें।'
          : 'Camera permission denied. Enable Camera under Browser Site Settings if needed for OCR.',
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
            : 'Persistent offline storage enabled cleanly for notes & cache.'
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

  const badgeClass = (status: PermissionStateLabel) =>
    status === 'granted'
      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
      : status === 'denied'
        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
        : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <header className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--acc-text)]">
          {t.settings.title}
        </h1>
        <p className="text-sm sm:text-base text-[var(--acc-muted)]">{t.settings.subtitle}</p>
      </header>

      {/* 1. OPTIONAL STUDENT PROFILE */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 sm:p-6 space-y-4 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
            <User className="w-4 h-4 text-[var(--acc-accent)]" />
            <span>{isHindi ? 'स्टूडेंट प्रोफाइल' : 'Student Profile'}</span>
          </h2>
          <span className="px-2.5 py-0.5 rounded-md border border-sky-500/35 bg-sky-500/10 text-sky-400 text-[11px] font-semibold">
            {isHindi ? 'वैकल्पिक (Optional)' : 'Optional'}
          </span>
        </div>

        {student ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {student.photoUrl ? (
                <img
                  src={student.photoUrl}
                  alt={student.name}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-[var(--acc-accent)] shrink-0"
                />
              ) : (
                <div
                  className="w-16 h-16 rounded-2xl border-2 flex items-center justify-center text-2xl shrink-0"
                  style={{
                    backgroundColor: avatar.bg,
                    borderColor: avatar.accent,
                    color: avatar.accent,
                  }}
                >
                  {avatar.emoji}
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <h3 className="font-display text-lg font-bold text-[var(--acc-text)] truncate">
                  {student.name}
                </h3>
                <p className="text-xs text-[var(--acc-muted)] font-medium">
                  {student.classLevel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-text)] hover:border-sky-400 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                <span>{isHindi ? 'प्रोफाइल बदलें' : 'Edit Profile'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--acc-text)]">
                {isHindi ? 'कोई प्रोफाइल नहीं बनाई गई है।' : 'No student profile created yet.'}
              </p>
              <p className="text-xs text-[var(--acc-muted)]">
                {isHindi
                  ? 'अपना नाम और कक्षा जोड़कर होमपेज पर व्यक्तिगत ग्रीटिंग प्राप्त करें। (वेबसाइट का उपयोग बिना प्रोफाइल के भी पूरी तरह संभव है)'
                  : 'Add your name and class for a personalized homepage greeting. All features are fully accessible without a profile.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white shrink-0 cursor-pointer shadow-md"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isHindi ? 'प्रोफाइल बनाएँ' : 'Create Profile'}</span>
            </button>
          </div>
        )}
      </section>

      {/* 2. APPEARANCE (NAVY BLUE DEFAULT / DARK / LIGHT) */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
            <Palette className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
            <span>{t.settings.appearanceHeading}</span>
          </h2>
          <p className="text-xs text-[var(--acc-muted)] mt-0.5">{t.settings.themeLabel}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setTheme('navy')}
            aria-pressed={settings.theme === 'navy'}
            className={`flex items-center gap-3 h-12 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              settings.theme === 'navy'
                ? 'border-[#38BDF8] bg-[#173453] text-white'
                : 'border-[var(--acc-border)] bg-[var(--acc-secondary)] text-[var(--acc-text)]'
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#38BDF8] shrink-0" aria-hidden="true" />
            <span>{t.settings.themeNavy}</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={settings.theme === 'dark'}
            className={`flex items-center gap-3 h-12 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              settings.theme === 'dark'
                ? 'border-blue-400 bg-zinc-900 text-white'
                : 'border-[var(--acc-border)] bg-[var(--acc-secondary)] text-[var(--acc-text)]'
            }`}
          >
            <Moon className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <span>{t.settings.themeDark}</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={settings.theme === 'light'}
            className={`flex items-center gap-3 h-12 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              settings.theme === 'light'
                ? 'border-[#0284C7] bg-sky-50 text-[#0F172A]'
                : 'border-[var(--acc-border)] bg-[var(--acc-secondary)] text-[var(--acc-text)]'
            }`}
          >
            <Sun className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
            <span>{t.settings.themeLight}</span>
          </button>
        </div>
      </section>

      {/* 3. LANGUAGE & SOUND */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-5">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[var(--acc-text)]">
              {t.settings.languageHeading}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                aria-pressed={settings.language === lang.code}
                className={`flex items-center justify-between h-12 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                  settings.language === lang.code
                    ? 'border-[var(--acc-accent)] bg-[var(--acc-secondary)] text-[var(--acc-accent)]'
                    : 'border-[var(--acc-border)] bg-[var(--acc-bg)]/40 text-[var(--acc-text)]'
                }`}
              >
                <span>{lang.nativeLabel}</span>
                <span className="text-xs font-normal text-[var(--acc-muted)]">{lang.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--acc-border)] flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--acc-muted)]" aria-hidden="true" />
              )}
              <h3 className="font-display text-sm font-bold text-[var(--acc-text)]">
                {t.settings.soundLabel}
              </h3>
            </div>
            <p className="text-xs text-[var(--acc-muted)] max-w-xl">{t.settings.soundHint}</p>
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
      </section>

      {/* 4. NOTIFICATIONS */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
              <span>{isHindi ? 'नोटिफ़िकेशन' : 'Notifications'}</span>
            </h2>
            <p className="text-xs text-[var(--acc-muted)] mt-0.5">
              {isHindi
                ? 'क्लास अपडेट और नई अध्ययन सामग्री की सूचनाओं के लिए अनुमति प्रबंधित करें।'
                : 'Manage instant alerts for class notices and new study materials.'}
            </p>
          </div>

          <span
            className={`px-2.5 py-1 rounded border text-[11px] font-semibold uppercase self-start ${badgeClass(notifPerm)}`}
          >
            {notifPerm}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void handleRequestNotificationPermission()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{isHindi ? 'नोटिफ़िकेशन चालू करें' : 'Enable Notifications'}</span>
            </button>
          )}
          {notifPerm === 'granted' && (
            <button
              type="button"
              onClick={handleTestNotification}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)] cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-emerald-400" />
              <span>{isHindi ? 'टेस्ट नोटिफ़िकेशन भेजें' : 'Send Test Notification'}</span>
            </button>
          )}
        </div>

        {notifFeedback && <p className="text-xs text-[var(--acc-accent)]">{notifFeedback}</p>}
      </section>

      {/* 5. PERMISSIONS (EXPLICIT CLICK-ONLY REQUESTS & CLEAR PURPOSE) */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
              <span>{isHindi ? 'ऐप अनुमतियाँ (Permissions)' : 'App Permissions'}</span>
            </h2>
            <p className="text-xs text-[var(--acc-muted)] mt-0.5">
              {isHindi
                ? 'अनुमतियाँ केवल आपके क्लिक करने पर ही माँगी जाती हैं।'
                : 'Permissions are requested strictly when you click to grant them.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void checkPermissionsStatus()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-text)] cursor-pointer self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isHindi ? 'स्थिति जांचें' : 'Refresh'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--acc-text)] inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[var(--acc-accent)]" />
                  <span>{isHindi ? 'कैमरा (OCR स्कैनर)' : 'Camera (OCR Scanner)'}</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase ${badgeClass(cameraPerm)}`}
                >
                  {cameraPerm}
                </span>
              </div>
              <p className="text-[11px] text-[var(--acc-muted)]">
                {isHindi
                  ? 'कॉपी/किताब के पेज स्कैन करके नोट्स बनाने के लिए।'
                  : 'Used only when scanning handwritten or book pages into Self Notes.'}
              </p>
            </div>
            <button
              type="button"
              disabled={requestingPerm || cameraPerm === 'granted'}
              onClick={() => void handleRequestCameraPermission()}
              className="w-full py-1.5 rounded-lg border border-[var(--acc-border)] bg-[var(--acc-card)] text-[11px] font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)] disabled:opacity-50 cursor-pointer"
            >
              {cameraPerm === 'granted'
                ? isHindi
                  ? 'सक्रिय'
                  : 'Enabled'
                : isHindi
                  ? 'कैमरा अनुमति दें'
                  : 'Allow Camera Access'}
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--acc-text)] inline-flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isHindi ? 'ऑफ़लाइन स्टोरेज' : 'Offline Storage'}</span>
                </span>
                <span className="px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                  {storagePersisted ? 'persisted' : 'indexeddb'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--acc-muted)]">
                {isHindi
                  ? 'आपके नोट्स और PDF बिना इंटरनेट पढ़ने के लिए सुरक्षित रखता है।'
                  : 'Keeps your private Self Notes & cached materials available offline.'}
              </p>
            </div>
            <button
              type="button"
              disabled={requestingPerm || storagePersisted === true}
              onClick={() => void handleRequestPersistentStorage()}
              className="w-full py-1.5 rounded-lg border border-[var(--acc-border)] bg-[var(--acc-card)] text-[11px] font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)] disabled:opacity-50 cursor-pointer"
            >
              {storagePersisted
                ? isHindi
                  ? 'स्थायी स्टोरेज सक्रिय'
                  : 'Persistent Storage Active'
                : isHindi
                  ? 'स्थायी स्टोरेज अनुरोध करें'
                  : 'Request Persistent Storage'}
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--acc-text)] inline-flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-sky-400" />
                  <span>{isHindi ? 'माइक्रोफ़ोन / गैलरी' : 'Media & Gallery'}</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase ${badgeClass(micPerm)}`}
                >
                  {micPerm}
                </span>
              </div>
              <p className="text-[11px] text-[var(--acc-muted)]">
                {isHindi
                  ? 'फ़ोटो गैलरी केवल तब खुलती है जब आप प्रोफ़ाइल फ़ोटो या OCR इमेज चुनते हैं।'
                  : 'Gallery access opens strictly via system file picker when uploading a photo.'}
              </p>
            </div>
          </div>
        </div>

        {permFeedback && <p className="text-xs text-[var(--acc-accent)]">{permFeedback}</p>}
      </section>

      {/* 6. PWA & APP INFORMATION (INSTALL, OFFLINE SYNC, VERSION, SHARE & TYPING ASSETS) */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--acc-accent)]" />
              <span>{isHindi ? 'PWA और ऐप जानकारी' : 'PWA & App Information'}</span>
            </h2>
            <p className="text-xs flex items-center gap-1.5 text-[var(--acc-muted)]">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-400" aria-hidden="true" />
              )}
              <span>{isOnline ? t.settings.networkOnline : t.settings.networkOffline}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onSyncPendingNow}
            disabled={isSyncing || !isOnline || !student}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-text)] disabled:opacity-50 cursor-pointer self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.settings.syncNow}</span>
          </button>
        </div>

        {isSyncing ? <GreyMovingLineLoader label={t.status.syncing} /> : null}

        <div className="text-xs text-[var(--acc-muted)] flex flex-wrap items-center gap-3">
          <span className="tabular-nums">
            {t.settings.pendingSyncLabel}: {pendingSyncCount}
          </span>

          {syncError ? <span className="text-amber-400">· {syncError}</span> : null}
        </div>

        <div className="p-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--acc-text)]">
              {t.settings.installHeading}
            </h3>
            <p className="text-xs text-[var(--acc-muted)]">{t.settings.installHint}</p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton variant="hero" language={settings.language} />
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--acc-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-[var(--acc-accent)]" />
              <h3 className="font-display text-sm font-bold text-[var(--acc-text)]">
                {isHindi ? 'ऐप अपडेट और नोट्स' : 'App Version & Notices'}
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-[11px] font-mono text-[var(--acc-accent)]">
              {appConfig?.appVersion || 'v2.5.0'}
            </span>
          </div>

          {appConfig?.appReleaseNotes && (
            <p className="text-xs text-[var(--acc-muted)] leading-relaxed">
              {appConfig.appReleaseNotes}
            </p>
          )}

          {recentAnnouncements.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--acc-muted)]">
                {isHindi ? 'संस्थान की नवीनतम सूचनाएँ' : 'Recent Coaching Notices'}
              </p>
              {recentAnnouncements.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-bg)]/50 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--acc-text)]">{item.title}</span>
                    <span className="text-[11px] text-[var(--acc-muted)] shrink-0">
                      {formatDisplayDate(item.date)}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-xs text-[var(--acc-muted)] line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Share Website + Typing Assets Partner */}
        <div className="pt-4 border-t border-[var(--acc-border)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--acc-text)] flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
                <span>{isHindi ? 'ऐप साझा करें' : 'Share Website & App'}</span>
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleShareWebsite()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{isHindi ? 'ऐप शेयर करें' : 'Share Website'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyWebsiteLink()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-text)] cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>
                  {copiedLink
                    ? isHindi
                      ? 'लिंक कॉपी हुआ'
                      : 'Copied!'
                    : isHindi
                      ? 'लिंक कॉपी करें'
                      : 'Copy Link'}
                </span>
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src="/assets/aistudio/Screenshot_20261207-191038_3_8378b95c.jpg"
                alt="Typing Assets Logo"
                className="w-12 h-12 rounded-xl object-cover border border-[var(--acc-border)] shrink-0"
              />
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-[var(--acc-text)]">
                  Typing Assets
                </h3>
                <p className="text-xs text-[var(--acc-muted)]">
                  StudyType — Type • Learn • Improve
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {appConfig?.typingAssetsUrl ? (
                <a
                  href={appConfig.typingAssetsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isHindi ? 'Typing Assets खोलें' : 'Open Typing Assets'}</span>
                </a>
              ) : null}

              {appConfig?.typingAssetsInstallUrl ? (
                <a
                  href={appConfig.typingAssetsInstallUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-xs font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)]"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--acc-accent)]" />
                  <span>{isHindi ? 'ऐप इंस्टॉल लिंक' : 'Install Typing Assets'}</span>
                </a>
              ) : null}

              {!appConfig?.typingAssetsUrl && !appConfig?.typingAssetsInstallUrl && (
                <span className="text-[11px] text-[var(--acc-muted)] italic">
                  {isHindi
                    ? 'एडमिन द्वारा लिंक जोड़ने के बाद यहाँ दिखाई देगा'
                    : 'Official link will appear once configured in Admin Settings'}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 7. WEBSITE INFORMATION & DISCREET INSTITUTE ADMIN ACCESS */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-4">
        <div className="space-y-2">
          <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[var(--acc-accent)]" />
            <span>{isHindi ? 'वेबसाइट और संस्थान जानकारी' : 'Website Information'}</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] space-y-0.5">
              <p className="font-bold text-[var(--acc-text)]">
                {siteData.coaching.name || 'Advice Coaching Classes'}
              </p>
              <p className="text-[var(--acc-muted)]">
                {siteData.coaching.tagline || 'To Struggle, Take Success'} ·{' '}
                {siteData.teacher.name || 'Surendra Sir'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] space-y-0.5">
              <p className="font-bold text-[var(--acc-text)] inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--acc-accent)]" />
                <span>{siteData.coaching.address || 'Ramauli, Darbhanga, Bihar'}</span>
              </p>
              <p className="text-[var(--acc-muted)]">
                {siteData.coaching.officeHours || 'Mon–Sat: 6:00 AM – 6:00 PM'}
              </p>
            </div>
          </div>
        </div>

        {isAdminUnlocked && (
          <div className="p-4 rounded-xl border border-sky-500/40 bg-sky-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-[var(--acc-text)] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[var(--acc-accent)]" />
                <span>SEO Settings Active (Admin Unlocked)</span>
              </p>
              <div className="flex flex-wrap gap-3 text-[11px] text-[var(--acc-accent)]">
                <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="hover:underline">
                  /robots.txt
                </a>
                <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:underline">
                  /sitemap.xml
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenAdmin('seo')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer self-start"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Open SEO Settings</span>
            </button>
          </div>
        )}

        <div className="pt-3 border-t border-[var(--acc-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-display text-sm font-bold text-[var(--acc-text)] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--acc-accent)]" />
              <span>{t.settings.adminHeading}</span>
            </h3>
            <p className="text-xs text-[var(--acc-muted)]">{t.settings.adminHint}</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAdmin('dashboard')}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-[var(--acc-text)] text-xs font-semibold cursor-pointer self-start shrink-0"
          >
            <Shield className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
            <span>{t.settings.openAdmin}</span>
          </button>
        </div>
      </section>

      {/* Mandatory Attribution Footer */}
      <footer className="pt-4 pb-2 text-center border-t border-[var(--acc-border)]">
        <p className="text-xs font-medium text-[var(--acc-footer)]">Developed by Hariom Kumar</p>
      </footer>
    </div>
  );
}

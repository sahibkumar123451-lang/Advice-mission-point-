import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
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
  LogOut,
  Mic,
  Moon,
  Palette,
  RefreshCw,
  Share2,
  Shield,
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
import {
  AVATAR_PRESETS,
  changeStudentPasswordOnline,
  getAvatarPreset,
  submitStudentForgotPasswordRequest,
  updateStudentProfileOnline,
  uploadStudentAvatarOnline,
  type StoredStudentSession,
} from '../../utils/studentAuth';
import type { AdminTab } from '../AdminPanel';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  t: TranslationBundle;
  siteData: SiteData;
  studentSession: StoredStudentSession | null;
  onStudentUpdated: (student: StudentProfile) => void;
  onSessionUpdated: (session: StoredStudentSession) => void;
  onLogout: () => void;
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
  studentSession,
  onStudentUpdated,
  onSessionUpdated,
  onLogout,
  isOnline,
  isSyncing,
  pendingSyncCount,
  syncError,
  onSyncPendingNow,
  isAdminUnlocked,
  onOpenAdmin,
}: SettingsScreenProps) {
  const isHindi = settings.language === 'hi';
  const student = studentSession?.student || null;
  const appConfig = siteData.appConfig;

  // Section A: Account states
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

  // Section D: Live Permissions states
  const [notifPerm, setNotifPerm] = useState<PermissionStateLabel>('unsupported');
  const [cameraPerm, setCameraPerm] = useState<PermissionStateLabel>('prompt');
  const [micPerm, setMicPerm] = useState<PermissionStateLabel>('prompt');
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);

  // Section F: Share & Copy states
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

  const handlePhotoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !studentSession) return;
    if (!isOnline) {
      setAccountActionError(
        isHindi
          ? 'फ़ोटो अपलोड करने के लिए इंटरनेट कनेक्शन आवश्यक है।'
          : 'Internet connection is required to upload a profile photo.',
      );
      return;
    }

    setUploadingPhoto(true);
    setAccountActionError(null);
    setAccountActionMessage(null);
    try {
      const uploadedUrl = await uploadStudentAvatarOnline(studentSession.token, file);
      setEditPhotoUrl(uploadedUrl);
      const updated = await updateStudentProfileOnline(studentSession.token, {
        photoUrl: uploadedUrl,
      });
      onStudentUpdated(updated);
      setAccountActionMessage(
        isHindi ? 'प्रोफ़ाइल फ़ोटो अपडेट हो गई।' : 'Profile photo uploaded and saved.',
      );
    } catch (err) {
      setAccountActionError(
        err instanceof Error ? err.message : 'Failed to upload profile photo.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentSession) return;
    if (!isOnline) {
      setAccountActionError(
        isHindi
          ? 'प्रोफ़ाइल सहेजने के लिए ऑनलाइन होना आवश्यक है।'
          : 'You must be online to save profile changes.',
      );
      return;
    }
    setSavingProfile(true);
    setAccountActionError(null);
    setAccountActionMessage(null);
    try {
      const updated = await updateStudentProfileOnline(studentSession.token, {
        name: editName.trim(),
        classLevel: editClassLevel.trim(),
        avatarId: editAvatarId,
        photoUrl: editPhotoUrl,
      });
      onStudentUpdated(updated);
      setShowEditProfile(false);
      setAccountActionMessage(
        isHindi ? 'प्रोफ़ाइल सफलतापूर्वक अपडेट की गई।' : 'Profile updated successfully.',
      );
    } catch (err) {
      setAccountActionError(
        err instanceof Error ? err.message : 'Could not update profile.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentSession) return;
    setAccountActionError(null);
    setAccountActionMessage(null);

    if (newPassword.length < 6) {
      setAccountActionError(
        isHindi
          ? 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
          : 'New password must be at least 6 characters.',
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setAccountActionError(
        isHindi ? 'नया पासवर्ड और कन्फ़र्म पासवर्ड मेल नहीं खाते।' : 'New passwords do not match.',
      );
      return;
    }
    if (!isOnline) {
      setAccountActionError(
        isHindi
          ? 'पासवर्ड बदलने के लिए इंटरनेट कनेक्शन आवश्यक है।'
          : 'Internet connection is required to change your password.',
      );
      return;
    }

    setChangingPassword(true);
    try {
      const nextSession = await changeStudentPasswordOnline(
        studentSession.token,
        currentPassword,
        newPassword,
      );
      if (nextSession) {
        onSessionUpdated(nextSession);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowChangePassword(false);
      setAccountActionMessage(
        isHindi
          ? 'पासवर्ड सफलतापूर्वक बदल दिया गया।'
          : 'Password updated securely. Never share your password.',
      );
    } catch (err) {
      setAccountActionError(
        err instanceof Error ? err.message : 'Failed to change password.',
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSendForgotRequest = async () => {
    if (!student) return;
    if (!isOnline) {
      setAccountActionError(
        isHindi
          ? 'रीसेट अनुरोध भेजने के लिए इंटरनेट चालू करें।'
          : 'Connect to the internet to submit a reset request.',
      );
      return;
    }
    setRequestingReset(true);
    setAccountActionError(null);
    setAccountActionMessage(null);
    try {
      const result = await submitStudentForgotPasswordRequest({
        mobile: student.mobile,
        studentId: student.studentId,
        note: 'Requested from Settings Account menu',
      });
      setAccountActionMessage(result.message);
    } catch (err) {
      setAccountActionError(
        err instanceof Error ? err.message : 'Could not send reset request.',
      );
    } finally {
      setRequestingReset(false);
    }
  };

  const handleRequestNotificationPermission = async () => {
    setPermFeedback(null);
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermFeedback(
        isHindi
          ? 'यह ब्राउज़र पुश नोटिफ़िकेशन का समर्थन नहीं करता।'
          : 'Notifications are not supported in this browser.',
      );
      return;
    }
    const result = await Notification.requestPermission();
    setNotifPerm(result as PermissionStateLabel);
    if (result === 'granted') {
      setPermFeedback(
        isHindi
          ? 'नोटिफ़िकेशन अनुमति सक्रिय हो गई!'
          : 'Notifications enabled! You can test alerts below.',
      );
    } else if (result === 'denied') {
      setPermFeedback(
        isHindi
          ? 'नोटिफ़िकेशन अवरुद्ध हैं — कृपया ब्राउज़र साइट सेटिंग्स से अनुमति दें।'
          : 'Notifications blocked in browser settings. Enable them from Site Settings.',
      );
    }
  };

  const handleTestNotification = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    new Notification(siteData.coaching.name || 'Advice Coaching Classes', {
      body: isHindi
        ? 'अध्ययन नोटिफ़िकेशन सही ढंग से काम कर रहे हैं!'
        : 'Study & update notifications are active on this device.',
      icon: '/logo.png',
    });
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
        // Fall through to copy link if user cancels or platform restricts share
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

  const avatar = getAvatarPreset(student?.avatarId);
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

      {/* SECTION A: ACCOUNT SETTINGS */}
      {student && (
        <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 sm:p-6 space-y-5 shadow-lg">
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
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-[var(--acc-text)] truncate">
                    {student.name}
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-[11px] font-mono font-bold text-[var(--acc-accent)]">
                    {student.studentId}
                  </span>
                </div>
                <p className="text-xs text-[var(--acc-muted)]">
                  {student.classLevel} · {isHindi ? 'मोबाइल' : 'Mobile'}:{' '}
                  <span className="font-mono text-[var(--acc-text)]">{student.mobile}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowEditProfile((prev) => !prev);
                  setShowChangePassword(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--acc-accent)]" />
                <span>{isHindi ? 'प्रोफ़ाइल संपादित करें' : 'Edit Profile'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowChangePassword((prev) => !prev);
                  setShowEditProfile(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-text)] hover:border-[var(--acc-accent)] cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>{isHindi ? 'पासवर्ड बदलें' : 'Change Password'}</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isHindi ? 'लॉगआउट' : 'Logout'}</span>
              </button>
            </div>
          </div>

          {accountActionMessage && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{accountActionMessage}</span>
            </div>
          )}

          {accountActionError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400">
              {accountActionError}
            </div>
          )}

          {/* Edit Profile & Photo/Avatar Picker */}
          {showEditProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="pt-4 border-t border-[var(--acc-border)] space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--acc-text)] mb-1">
                    {isHindi ? 'विद्यार्थी का नाम' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] focus:outline-none focus:ring-2 focus:ring-[var(--acc-accent)]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--acc-text)] mb-1">
                    {isHindi ? 'कक्षा' : 'Class'}
                  </label>
                  <select
                    value={editClassLevel}
                    onChange={(e) => setEditClassLevel(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] focus:outline-none focus:ring-2 focus:ring-[var(--acc-accent)]"
                  >
                    {CLASS_LEVEL_OPTIONS.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--acc-text)]">
                  {isHindi ? 'प्रोफ़ाइल फ़ोटो अपलोड या अवतार चुनें' : 'Profile Photo or Avatar Preset'}
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingPhoto
                        ? isHindi
                          ? 'अपलोड हो रहा है...'
                          : 'Uploading...'
                        : isHindi
                          ? 'फ़ोटो अपलोड करें'
                          : 'Upload Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handlePhotoFileChange(e)}
                      className="sr-only"
                    />
                  </label>

                  {editPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setEditPhotoUrl('')}
                      className="px-3 py-2 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-xs font-semibold text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
                    >
                      {isHindi ? 'फ़ोटो हटाकर अवतार लगाएँ' : 'Remove Photo (Use Avatar)'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                  {AVATAR_PRESETS.map((preset) => {
                    const selected = !editPhotoUrl && editAvatarId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setEditPhotoUrl('');
                          setEditAvatarId(preset.id);
                        }}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                          selected
                            ? 'border-[var(--acc-accent)] ring-1 ring-[var(--acc-accent)] bg-[var(--acc-secondary)]'
                            : 'border-[var(--acc-border)] bg-[var(--acc-bg)]/40 hover:border-[var(--acc-accent)]/60'
                        }`}
                      >
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center text-base border"
                          style={{
                            backgroundColor: preset.bg,
                            borderColor: preset.accent,
                          }}
                        >
                          {preset.emoji}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--acc-text)]">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSendForgotRequest()}
                  disabled={requestingReset}
                  className="text-xs font-semibold text-[var(--acc-accent)] hover:underline cursor-pointer"
                >
                  {requestingReset
                    ? isHindi
                      ? 'अनुरोध भेजा जा रहा है...'
                      : 'Sending request...'
                    : isHindi
                      ? 'एडमिन को पासवर्ड रीसेट अनुरोध भेजें'
                      : 'Need password reset? Notify Admin'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEditProfile(false)}
                    className="px-3 py-2 rounded-xl border border-[var(--acc-border)] text-xs font-semibold text-[var(--acc-muted)] cursor-pointer"
                  >
                    {t.notes.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingProfile ? 'Saving...' : isHindi ? 'सहेजें' : 'Save Profile'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Change Password Panel */}
          {showChangePassword && (
            <form
              onSubmit={handleChangePassword}
              className="pt-4 border-t border-[var(--acc-border)] space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--acc-text)] mb-1">
                    {isHindi ? 'वर्तमान पासवर्ड' : 'Current Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrPwd ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full h-10 pl-3 pr-9 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrPwd((p) => !p)}
                      aria-label="Toggle current password visibility"
                      className="w-8 h-8 inline-flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showCurrPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--acc-text)] mb-1">
                    {isHindi ? 'नया पासवर्ड' : 'New Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      minLength={6}
                      className="w-full h-10 pl-3 pr-9 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((p) => !p)}
                      aria-label="Toggle new password visibility"
                      className="w-8 h-8 inline-flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--acc-text)] mb-1">
                    {isHindi ? 'नया पासवर्ड दोहराएँ' : 'Confirm New Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showConfPwd ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      minLength={6}
                      className="w-full h-10 pl-3 pr-9 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfPwd((p) => !p)}
                      aria-label="Toggle confirm password visibility"
                      className="w-8 h-8 inline-flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showConfPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleSendForgotRequest()}
                  disabled={requestingReset}
                  className="text-xs font-semibold text-[var(--acc-accent)] hover:underline cursor-pointer"
                >
                  {isHindi
                    ? 'पासवर्ड भूल गए? एडमिन को रीसेट अनुरोध भेजें'
                    : 'Forgot current password? Request Admin reset'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowChangePassword(false)}
                    className="px-3 py-2 rounded-xl border border-[var(--acc-border)] text-xs font-semibold text-[var(--acc-muted)] cursor-pointer"
                  >
                    {t.notes.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
                  >
                    {changingPassword
                      ? 'Updating...'
                      : isHindi
                        ? 'पासवर्ड अपडेट करें'
                        : 'Update Password'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>
      )}

      {/* SECTION B: APPEARANCE (NAVY BLUE DEFAULT / DARK / LIGHT) */}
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

      {/* SECTION C: LANGUAGE & SOUND SETTINGS */}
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

      {/* SECTION D: PERMISSIONS & NOTIFICATIONS */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
              <span>
                {isHindi ? 'अनुमतियाँ और नोटिफ़िकेशन' : 'Permissions & Notifications'}
              </span>
            </h2>
            <p className="text-xs text-[var(--acc-muted)] mt-0.5">
              {isHindi
                ? 'नोटिफ़िकेशन, कैमरा (OCR स्कैन), और ऑफ़लाइन स्टोरेज स्थिति जांचें।'
                : 'Live device permission states for coaching notifications, OCR camera, and offline storage.'}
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

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[var(--acc-muted)]">
              <Bell className="w-3.5 h-3.5" />
              <span>{isHindi ? 'नोटिफ़िकेशन' : 'Notifications'}</span>
            </div>
            <span
              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${badgeClass(notifPerm)}`}
            >
              {notifPerm}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[var(--acc-muted)]">
              <Camera className="w-3.5 h-3.5" />
              <span>{isHindi ? 'कैमरा' : 'Camera'}</span>
            </div>
            <span
              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${badgeClass(cameraPerm)}`}
            >
              {cameraPerm}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[var(--acc-muted)]">
              <Mic className="w-3.5 h-3.5" />
              <span>{isHindi ? 'माइक्रोफ़ोन' : 'Microphone'}</span>
            </div>
            <span
              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${badgeClass(micPerm)}`}
            >
              {micPerm}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[var(--acc-muted)]">
              <HardDrive className="w-3.5 h-3.5" />
              <span>{isHindi ? 'ऑफ़लाइन स्टोरेज' : 'Offline Storage'}</span>
            </div>
            <span className="inline-block px-2 py-0.5 rounded border text-[11px] font-semibold uppercase bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
              {storagePersisted === true ? 'persisted' : 'indexeddb'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void handleRequestNotificationPermission()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {isHindi ? 'नोटिफ़िकेशन अनुमति दें' : 'Enable Notifications'}
              </span>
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
          {permFeedback && <p className="text-xs text-[var(--acc-accent)]">{permFeedback}</p>}
        </div>
      </section>

      {/* SECTION E: APP SETTINGS (PWA INSTALL + OFFLINE SYNC + APP UPDATES & INFO) */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[var(--acc-text)]">
              {isHindi ? 'ऐप सेटिंग्स और ऑफ़लाइन सिंक' : 'App Settings, Offline & Updates'}
            </h2>
            <p className="text-xs flex items-center gap-1.5 text-[var(--acc-muted)]">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-400" aria-hidden="true" />
              )}
              <span>
                {isOnline ? t.settings.networkOnline : t.settings.networkOffline}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onSyncPendingNow}
            disabled={isSyncing || !isOnline}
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
          {studentSession?.offlineGrant?.expiresAt && (
            <span>
              · {isHindi ? 'ऑफ़लाइन सत्र वैधता' : 'Offline session valid until'}:{' '}
              <strong className="text-[var(--acc-text)]">
                {new Date(studentSession.offlineGrant.expiresAt).toLocaleDateString()}
              </strong>
            </span>
          )}
          {syncError ? <span className="text-amber-400">· {syncError}</span> : null}
        </div>

        {/* PWA Install block */}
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

        {/* Consolidated App Updates & Info (replaced standalone Updates tab) */}
        <div className="pt-4 border-t border-[var(--acc-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-[var(--acc-accent)]" />
              <h3 className="font-display text-sm font-bold text-[var(--acc-text)]">
                {isHindi ? 'ऐप अपडेट और जानकारी' : 'App Updates & Info'}
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-md bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-[11px] font-mono text-[var(--acc-accent)]">
              {appConfig?.appVersion || 'v2.4.0'}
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
      </section>

      {/* SECTION F: SHARE & LINKS (INCLUDING TYPING ASSETS CARD) */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
              <span>{isHindi ? 'शेयर और उपयोगी लिंक' : 'Share & Official Links'}</span>
            </h2>
            <p className="text-xs text-[var(--acc-muted)] mt-0.5">
              {isHindi
                ? 'ऐप का लिंक साझा करें और हमारे सहयोगी Typing Assets प्लेटफॉर्म से जुड़ें।'
                : 'Share Advice Coaching Classes with classmates or open Typing Assets.'}
            </p>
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

        {/* Typing Assets Partner Card */}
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
      </section>

      {/* SECTION G: SEO SETTINGS (VISIBLE ONLY WHEN ADMIN IS AUTHENTICATED) */}
      {isAdminUnlocked && (
        <section className="rounded-2xl border border-blue-500/40 bg-[var(--acc-card)] p-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-[var(--acc-text)] flex items-center gap-2">
                <Globe className="w-4 h-4 text-[var(--acc-accent)]" />
                <span>SEO Settings (Admin Only)</span>
              </h2>
              <p className="text-xs text-[var(--acc-muted)]">
                Active Title: <strong className="text-[var(--acc-text)]">{appConfig?.seoTitle || siteData.coaching.name}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAdmin('seo')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer self-start"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Edit SEO &amp; Typing Links</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-[var(--acc-accent)]">
            <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="hover:underline">
              /robots.txt
            </a>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:underline">
              /sitemap.xml
            </a>
          </div>
        </section>
      )}

      {/* Discreet Institute Admin Access */}
      <section className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-sm font-bold text-[var(--acc-text)] flex items-center gap-2">
            <User className="w-4 h-4 text-[var(--acc-accent)]" />
            <span>{t.settings.adminHeading}</span>
          </h2>
          <p className="text-xs text-[var(--acc-muted)]">{t.settings.adminHint}</p>
        </div>
        <button
          type="button"
          onClick={() => onOpenAdmin('coaching')}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-[var(--acc-text)] text-xs font-semibold cursor-pointer self-start shrink-0"
        >
          <Shield className="w-4 h-4 text-[var(--acc-accent)]" aria-hidden="true" />
          <span>{t.settings.openAdmin}</span>
        </button>
      </section>

      {/* Mandatory Footer */}
      <footer className="pt-4 pb-2 text-center border-t border-[var(--acc-border)]">
        <p className="text-xs font-medium text-[var(--acc-footer)]">Developed by Hariom Kumar</p>
      </footer>
    </div>
  );
}

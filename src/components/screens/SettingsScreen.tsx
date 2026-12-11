import { Globe, Moon, RefreshCw, Shield, Sun, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type AppLanguage,
  type TranslationBundle,
} from '../../i18n/translations';
import type { AppSettings, AppTheme } from '../../utils/appSettings';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  t: TranslationBundle;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  syncError: string;
  onSyncPendingNow: () => void;
  onOpenAdmin: () => void;
}

export function SettingsScreen({
  settings,
  onUpdateSettings,
  t,
  isOnline,
  isSyncing,
  pendingSyncCount,
  syncError,
  onSyncPendingNow,
  onOpenAdmin,
}: SettingsScreenProps) {
  const setTheme = (theme: AppTheme) => onUpdateSettings({ theme });
  const setLanguage = (language: AppLanguage) => onUpdateSettings({ language });

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <header className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white">
          {t.settings.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
          {t.settings.subtitle}
        </p>
      </header>

      {/* Appearance: Light / Dark Theme */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
            {t.settings.appearanceHeading}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.settings.themeLabel}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={settings.theme === 'light'}
            className={`flex items-center gap-3 h-12 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              settings.theme === 'light'
                ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]'
                : 'border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200'
            }`}
          >
            <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.settings.themeLight}</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={settings.theme === 'dark'}
            className={`flex items-center gap-3 h-12 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              settings.theme === 'dark'
                ? 'border-[#60A5FA] bg-[#1D4ED8]/20 text-white'
                : 'border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200'
            }`}
          >
            <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.settings.themeDark}</span>
          </button>
        </div>
      </section>

      {/* Language Selector (Hindi & English, extensible) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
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
                  ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8] dark:border-[#60A5FA] dark:bg-[#1D4ED8]/20 dark:text-white'
                  : 'border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200'
              }`}
            >
              <span>{lang.nativeLabel}</span>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                {lang.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Sound Effects Toggle (Default OFF) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
            )}
            <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
              {t.settings.soundLabel}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
            {t.settings.soundHint}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.soundEnabled}
          aria-label={t.settings.soundLabel}
          onClick={() =>
            onUpdateSettings({ soundEnabled: !settings.soundEnabled })
          }
          className={`w-12 h-7 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
            settings.soundEnabled
              ? 'bg-[#1D4ED8]'
              : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
              settings.soundEnabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </section>

      {/* Offline & Pending Sync Queue */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
              {t.settings.syncHeading}
            </h2>
            <p className="text-xs flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-500" aria-hidden="true" />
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
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-white disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.settings.syncNow}</span>
          </button>
        </div>

        {isSyncing ? <GreyMovingLineLoader label={t.status.syncing} /> : null}

        <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-3">
          <span className="tabular-nums">
            {t.settings.pendingSyncLabel}: {pendingSyncCount}
          </span>
          {syncError ? (
            <span className="text-amber-700 dark:text-amber-400">
              · {syncError}
            </span>
          ) : null}
        </div>
      </section>

      {/* App Install & Discreet Admin Panel Access */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
            {t.settings.installHeading}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.settings.installHint}
          </p>
          <div className="pt-1">
            <PWAInstallButton />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
            {t.settings.adminHeading}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.settings.adminHint}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              <Shield className="w-4 h-4" aria-hidden="true" />
              <span>{t.settings.openAdmin}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

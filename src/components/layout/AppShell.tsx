import { useState, type ReactNode } from 'react';
import {
  Bell,
  BookOpen,
  FileText,
  Home,
  Info,
  Menu,
  PenLine,
  Phone,
  Settings,
  Shield,
  Video,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { TranslationBundle } from '../../i18n/translations';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

export type AppScreen =
  | 'home'
  | 'notes'
  | 'about'
  | 'updates'
  | 'settings'
  | 'video'
  | 'pdf'
  | 'self-notes'
  | 'contact';

interface AppShellProps {
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  onOpenAdmin: () => void;
  t: TranslationBundle;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  children: ReactNode;
}

export function AppShell({
  activeScreen,
  onNavigate,
  onOpenAdmin,
  t,
  isOnline,
  isSyncing,
  pendingSyncCount,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryLinks: Array<{ id: AppScreen; label: string }> = [
    { id: 'home', label: t.nav.home },
    { id: 'notes', label: t.nav.notes },
    { id: 'about', label: t.nav.about },
    { id: 'updates', label: t.nav.updates },
    { id: 'settings', label: t.nav.settings },
  ];

  const mobileTabs: Array<{ id: AppScreen; label: string; icon: typeof Home }> = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'notes', label: t.nav.notes, icon: BookOpen },
    { id: 'about', label: t.nav.about, icon: Info },
    { id: 'updates', label: t.nav.updates, icon: Bell },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  const handleMobileNav = (screen: AppScreen) => {
    setMobileMenuOpen(false);
    onNavigate(screen);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F1E3D] dark:bg-[#060E1F] dark:text-[#F8FAFC]">
      {/* Desktop & Mobile Top Navigation Bar (Strict 3-zone contract on desktop; compact bar on mobile) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#09142A]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[52px] md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Brand lockup (single-line wordmark with circular logo) */}
          <button
            type="button"
            onClick={() => handleMobileNav('home')}
            className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-lg py-1 pr-1"
          >
            <img
              src="/logo.png"
              alt={t.brandName}
              className="w-8 h-8 md:w-9 md:h-9 rounded-full object-contain bg-white border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <span className="font-display text-sm sm:text-base font-bold tracking-tight text-[#0F1E3D] dark:text-white whitespace-nowrap shrink-0">
              {t.brandName}
            </span>
          </button>

          {/* Zone 2: Clean single-line typography navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {primaryLinks.map((item) => {
              const isCurrent =
                activeScreen === item.id ||
                (item.id === 'notes' && activeScreen === 'self-notes');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`nav-underline py-2 px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded ${
                    isCurrent
                      ? 'text-[#1D4ED8] dark:text-[#60A5FA] font-semibold'
                      : 'text-slate-600 hover:text-[#0F1E3D] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action + Settings access */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              aria-label={t.nav.settings}
              title={t.nav.settings}
              className={`hidden md:inline-flex items-center justify-center w-10 h-10 rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                activeScreen === 'settings'
                  ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8] dark:border-[#60A5FA] dark:text-[#60A5FA]'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => handleMobileNav('self-notes')}
              className="hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#0F1E3D] text-white hover:bg-[#1D4ED8] dark:bg-[#1D4ED8] dark:hover:bg-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.nav.selfNotes}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={t.nav.menu}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg text-[#0F1E3D] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Thin subtle sync line when cloud/local sync is actively processing */}
        {isSyncing ? <GreyMovingLineLoader /> : null}
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full ${
          activeScreen === 'self-notes'
            ? ''
            : 'pb-20 md:pb-10'
        }`}
      >
        {children}
      </main>

      {/* Quiet Footer (shown on main browsing screens, omitted inside the dedicated distraction-free editor) */}
      {activeScreen !== 'self-notes' && (
        <footer className="border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#081226] pb-20 md:pb-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-[#0F1E3D] dark:text-slate-200">
                {t.brandName}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t.home.locationValue}</span>
              <span aria-hidden="true">·</span>
              <span>{t.tagline}</span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                {isOnline ? (
                  <Wifi className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                )}
                <span>{isOnline ? t.status.online : t.status.offline}</span>
                {pendingSyncCount > 0 ? (
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    ({pendingSyncCount})
                  </span>
                ) : null}
              </span>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="hover:text-[#0F1E3D] dark:hover:text-white transition-colors cursor-pointer"
              >
                {t.nav.settings}
              </button>

              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1 hover:text-[#0F1E3D] dark:hover:text-white transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.nav.admin}</span>
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Compact Mobile Thumb Navigation Bar (56px high -> total mobile sticky = 108px <= 15% of 844px) */}
      {activeScreen !== 'self-notes' && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 dark:bg-[#09142A]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5"
        >
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleMobileNav(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="truncate max-w-[64px]">{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label={t.nav.menu}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              activeScreen === 'about' ||
              activeScreen === 'contact' ||
              activeScreen === 'settings'
                ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            <span className="truncate max-w-[64px]">{t.nav.menu}</span>
          </button>
        </nav>
      )}

      {/* Mobile Drawer / More Sheet */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.nav.menu}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-2xl bg-white dark:bg-[#0B162C] border-t border-slate-200 dark:border-slate-800 p-5 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <img
                  src="/logo.png"
                  alt={t.brandName}
                  className="w-8 h-8 rounded-full object-contain bg-white border border-slate-200 dark:border-slate-700"
                />
                <span className="font-display text-sm font-bold text-[#0F1E3D] dark:text-white">
                  {t.brandName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleMobileNav('self-notes')}
                className="col-span-2 flex items-center justify-center gap-2 h-11 rounded-xl bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
              >
                <PenLine className="w-4 h-4" aria-hidden="true" />
                <span>{t.nav.selfNotes}</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('about')}
                className="flex items-center gap-2.5 px-3.5 h-11 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-[#0F1E3D] dark:text-slate-100 cursor-pointer"
              >
                <Info className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                <span>{t.nav.about}</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('contact')}
                className="flex items-center gap-2.5 px-3.5 h-11 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-[#0F1E3D] dark:text-slate-100 cursor-pointer"
              >
                <Phone className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                <span>{t.nav.contact}</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('settings')}
                className="flex items-center gap-2.5 px-3.5 h-11 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-[#0F1E3D] dark:text-slate-100 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                <span>{t.nav.settings}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAdmin();
                }}
                className="flex items-center gap-2.5 px-3.5 h-11 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-[#0F1E3D] dark:text-slate-100 cursor-pointer"
              >
                <Shield className="w-4 h-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                <span>{t.nav.admin}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

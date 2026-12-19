import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Bot,
  Home,
  Info,
  Menu,
  Moon,
  PenLine,
  Phone,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { AppLanguage, TranslationBundle } from '../../i18n/translations';
import type { StudentProfile } from '../../types/coaching';
import type { AppTheme } from '../../utils/appSettings';
import { getAvatarPreset } from '../../utils/studentProfile';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

export type AppScreen =
  | 'home'
  | 'notes'
  | 'about'
  | 'settings'
  | 'self-notes'
  | 'note-reader'
  | 'contact'
  | 'assistant';

interface AppShellProps {
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  t: TranslationBundle;
  language?: AppLanguage;
  theme?: AppTheme;
  onChangeTheme?: (theme: AppTheme) => void;
  student?: StudentProfile | null;
  onOpenProfileModal: () => void;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  children: ReactNode;
}

export function AppShell({
  activeScreen,
  onNavigate,
  t,
  language = 'en',
  theme = 'navy',
  onChangeTheme,
  student,
  onOpenProfileModal,
  isSyncing,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryLinks: Array<{ id: AppScreen; label: string }> = [
    { id: 'home', label: t.nav.home },
    { id: 'notes', label: t.nav.notes },
    { id: 'about', label: t.nav.about },
    { id: 'settings', label: t.nav.settings },
  ];

  const mobileTabs: Array<{ id: AppScreen; label: string; icon: typeof Home }> = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'notes', label: t.nav.notes, icon: BookOpen },
    { id: 'about', label: t.nav.about, icon: Info },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  const handleMobileNav = (screen: AppScreen) => {
    setMobileMenuOpen(false);
    onNavigate(screen);
  };

  const avatar = getAvatarPreset(student?.avatarId);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--acc-bg)] text-[var(--acc-text)] transition-colors duration-200">
      {/* Header (Hidden on dedicated Assistant screen) */}
      {activeScreen !== 'assistant' && (
        <header className="sticky top-0 z-30 border-b border-[var(--acc-border)] bg-[var(--acc-bg)]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[56px] md:h-16 flex items-center justify-between gap-3 md:gap-8">
          {/* Zone 1: Brand lockup */}
          <button
            type="button"
            onClick={() => handleMobileNav('home')}
            className="inline-flex items-center gap-2 text-left whitespace-nowrap min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--acc-accent)] rounded-lg py-1 pr-1"
          >
            <img
              src="/logo.png"
              alt={t.brandName}
              className="w-8 h-8 md:w-9 md:h-9 rounded-full object-contain bg-white border border-[var(--acc-border)] shrink-0"
            />
            <span className="font-display text-xs sm:text-base font-bold tracking-tight text-[var(--acc-text)] truncate max-w-[164px] sm:max-w-none">
              {t.brandName}
            </span>
          </button>

          {/* Zone 2: Desktop Primary Links (Updates removed cleanly) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {primaryLinks.map((item) => {
              const isCurrent =
                activeScreen === item.id ||
                (item.id === 'notes' &&
                  (activeScreen === 'self-notes' || activeScreen === 'note-reader'));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`nav-underline py-2 px-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--acc-accent)] rounded ${
                    isCurrent
                      ? 'text-[var(--acc-accent)] font-semibold'
                      : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Selector + PWA Install Button + Student Profile + Self Notes + Mobile Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onChangeTheme && (
              <div
                role="group"
                aria-label={language === 'hi' ? 'थीम बदलें' : 'Theme selector'}
                data-testid="header-theme-selector"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] shrink-0"
              >
                <button
                  type="button"
                  onClick={() => onChangeTheme('navy')}
                  aria-label="Navy Theme"
                  aria-pressed={theme === 'navy'}
                  title="Navy Blue Theme"
                  className={`inline-flex items-center gap-1 h-7 px-1.5 lg:px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    theme === 'navy'
                      ? 'bg-[#173453] text-white border border-[#38BDF8]/60 shadow-xs'
                      : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline">Navy</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('dark')}
                  aria-label="Dark Theme"
                  aria-pressed={theme === 'dark'}
                  title="Dark Theme"
                  className={`inline-flex items-center gap-1 h-7 px-1.5 lg:px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    theme === 'dark'
                      ? 'bg-zinc-900 text-white border border-blue-400/60 shadow-xs'
                      : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline">Dark</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('light')}
                  aria-label="Light Theme"
                  aria-pressed={theme === 'light'}
                  title="Light Theme"
                  className={`inline-flex items-center gap-1 h-7 px-1.5 lg:px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    theme === 'light'
                      ? 'bg-white text-slate-900 border border-sky-500/60 shadow-xs'
                      : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline">Light</span>
                </button>
              </div>
            )}

            <PWAInstallButton variant="header" language={language} />

            {student ? (
              <button
                type="button"
                onClick={onOpenProfileModal}
                title={student.name}
                className="hidden sm:inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-[var(--acc-border)] bg-[var(--acc-card)] hover:border-sky-400 transition-colors cursor-pointer"
              >
                {student.photoUrl ? (
                  <img
                    src={student.photoUrl}
                    alt={student.name}
                    className="w-6 h-6 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span
                    className="w-6 h-6 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 border"
                    style={{
                      backgroundColor: avatar.bg,
                      borderColor: avatar.accent,
                      color: avatar.accent,
                    }}
                  >
                    {avatar.emoji}
                  </span>
                )}
                <span className="text-xs font-semibold text-[var(--acc-text)] max-w-[96px] truncate">
                  {student.name.split(' ')[0]}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-xs font-semibold text-sky-300 transition-colors cursor-pointer"
              >
                <span>👤</span>
                <span>{language === 'hi' ? 'प्रोफाइल' : 'Profile'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleMobileNav('self-notes')}
              className="hidden md:inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.nav.selfNotes}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={t.nav.menu}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-[var(--acc-text)] hover:bg-[var(--acc-secondary)] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Thin subtle sync line */}
        {isSyncing && activeScreen !== 'self-notes' && activeScreen !== 'note-reader' ? (
          <div className="absolute bottom-0 left-0 right-0 pointer-events-none">
            <GreyMovingLineLoader />
          </div>
        ) : null}
      </header>
      )}

      {/* Main Content */}
      <main
        className={`flex-1 w-full ${
          activeScreen === 'self-notes' || activeScreen === 'note-reader' || activeScreen === 'assistant'
            ? ''
            : 'pb-20 md:pb-10'
        }`}
      >
        {children}
      </main>

      {/* Compact Mobile Thumb Navigation Bar (4 tabs: Home, Notes, About, Settings) */}
      {activeScreen !== 'self-notes' && activeScreen !== 'note-reader' && activeScreen !== 'assistant' && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[var(--acc-bg)]/95 backdrop-blur-md border-t border-[var(--acc-border)] grid grid-cols-4"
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
                    ? 'text-[var(--acc-accent)] font-bold'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="truncate max-w-[72px]">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-16 px-4"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.nav.menu}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[var(--acc-card)] border border-[var(--acc-border)] p-5 space-y-4 shadow-2xl text-[var(--acc-text)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--acc-border)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/logo.png"
                  alt={t.brandName}
                  className="w-8 h-8 rounded-full object-contain bg-white border border-[var(--acc-border)] shrink-0"
                />
                <div className="min-w-0">
                  <span className="font-display text-sm font-bold text-[var(--acc-text)] block truncate">
                    {t.brandName}
                  </span>
                  {student && (
                    <span className="text-[11px] text-[var(--acc-muted)] block truncate">
                      {student.name} · {student.classLevel}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--acc-muted)] hover:bg-[var(--acc-secondary)] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleMobileNav('self-notes')}
                className="col-span-2 flex items-center justify-center gap-2 h-11 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
              >
                <PenLine className="w-4 h-4" aria-hidden="true" />
                <span>{t.nav.selfNotes}</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('assistant')}
                className="col-span-2 flex items-center justify-center gap-2 h-11 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-sm font-semibold cursor-pointer hover:opacity-95 transition-opacity"
              >
                <Bot className="w-4 h-4 text-sky-100" aria-hidden="true" />
                <span>Advice Assistant</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('about')}
                className="flex items-center gap-2.5 px-3.5 h-11 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-sm font-medium text-[var(--acc-text)] cursor-pointer"
              >
                <Info className="w-4 h-4 text-blue-400" aria-hidden="true" />
                <span>{t.nav.about}</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('contact')}
                className="flex items-center gap-2.5 px-3.5 h-11 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-sm font-medium text-[var(--acc-text)] cursor-pointer"
              >
                <Phone className="w-4 h-4 text-teal-400" aria-hidden="true" />
                <span>{t.nav.contact}</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('settings')}
                className="col-span-2 flex items-center justify-center gap-2.5 px-3.5 h-11 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] text-sm font-medium text-[var(--acc-text)] cursor-pointer"
              >
                <Settings className="w-4 h-4 text-sky-400" aria-hidden="true" />
                <span>{t.nav.settings}</span>
              </button>

              <div className="col-span-2 pt-1">
                <PWAInstallButton variant="drawer" language={language} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

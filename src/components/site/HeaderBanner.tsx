import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Lock,
  MapPin,
  Menu,
  PhoneCall,
  PlaySquare,
  X,
} from 'lucide-react';
import type { CoachingInfo } from '../../types/coaching';
import {
  isVideoFileOrUrl,
  resolveHeroCaptionDisplay,
} from '../../utils/coachingLogic';
import { ResilientImage } from '../ResilientImage';
import {
  buttonTapMotion,
  EASE_SMOOTH,
  staggerContainer,
  staggerItem,
} from '../../utils/motionPresets';

export type NavCardTarget = 'videos' | 'pdfs' | 'notes' | 'contact';

interface HeaderBannerProps {
  coaching: CoachingInfo;
  counts: {
    videos: number;
    pdfs: number;
    notes: number;
  };
  onNavigateSection: (target: NavCardTarget) => void;
  onOpenAdmin: () => void;
}

export function HeaderBanner({
  coaching,
  counts,
  onNavigateSection,
  onOpenAdmin,
}: HeaderBannerProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [drawerOpen]);

  const heroMediaUrl = coaching.heroMediaUrl?.trim() || '';
  const heroIsVideo =
    coaching.heroMediaType === 'video' || isVideoFileOrUrl(heroMediaUrl);
  const heroCaption = resolveHeroCaptionDisplay(coaching);

  const navCards: Array<{
    id: NavCardTarget;
    label: string;
    detail: string;
    icon: typeof PlaySquare;
    count?: number;
  }> = [
    {
      id: 'videos',
      label: 'Video',
      detail: counts.videos > 0 ? `${counts.videos} uploaded` : 'Recorded classes',
      icon: PlaySquare,
      count: counts.videos,
    },
    {
      id: 'pdfs',
      label: 'PDF',
      detail: counts.pdfs > 0 ? `${counts.pdfs} sheets` : 'Study PDFs',
      icon: FileText,
      count: counts.pdfs,
    },
    {
      id: 'notes',
      label: 'Notes',
      detail: counts.notes > 0 ? `${counts.notes} guides` : 'Class 12 & Notes',
      icon: BookOpen,
      count: counts.notes,
    },
    {
      id: 'contact',
      label: 'Contact',
      detail: coaching.address || 'Ramauli, Darbhanga',
      icon: PhoneCall,
    },
  ];

  const handleLinkClick = (target: NavCardTarget) => {
    setDrawerOpen(false);
    onNavigateSection(target);
  };

  return (
    <>
      {/* Sticky Single-Row Dark Navy Header */}
      <motion.header
        initial={{ y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: EASE_SMOOTH }}
        className="sticky top-0 z-40 w-full bg-[#060E1F]/92 backdrop-blur-md border-b border-[#1E335C]"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <a
            href="#top"
            className="flex items-center gap-2.5 sm:gap-3 min-w-0 group focus:outline-none"
          >
            <motion.img
              src="/logo.png"
              alt="Advice Coaching Classes Logo"
              width={40}
              height={40}
              whileHover={{ scale: 1.08, rotate: 4 }}
              transition={{ duration: 0.25, ease: EASE_SMOOTH }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-contain shrink-0"
            />
            <div className="min-w-0">
              <span className="block font-display text-sm sm:text-base font-bold text-white tracking-tight truncate group-hover:text-[#F3D166] transition-colors">
                {coaching.name || 'Advice Coaching Classes'}
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-[#F3D166] tracking-wide truncate">
                {coaching.address || 'Ramauli, Darbhanga'}
              </span>
            </div>
          </a>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
              {navCards.map((item) => (
                <motion.button
                  key={item.id}
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleLinkClick(item.id)}
                  className="nav-underline px-3.5 py-2 text-sm font-medium text-slate-200 hover:text-[#F3D166] hover:bg-[#0C1A35] rounded-lg transition-colors cursor-pointer"
                >
                  {item.label}
                </motion.button>
              ))}
            </nav>

            {/* Discreet Three-Line Menu */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-[#1E335C] bg-[#0C1A35]/70 text-slate-200 hover:text-[#F3D166] hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </motion.button>
          </div>
        </div>
      </motion.header>

      {/* Slide-Over Three-Line Menu Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-[#030712]/75 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-72 max-w-[85vw] h-full bg-[#091329] border-l border-[#1E335C] flex flex-col justify-between p-5 shadow-2xl"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#1E335C]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src="/logo.png"
                      alt="Advice Coaching Classes Logo"
                      className="w-9 h-9 rounded-full object-contain shrink-0"
                    />
                    <span className="font-display text-sm font-bold text-white truncate">
                      {coaching.name || 'Advice Coaching Classes'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close menu"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#1E335C] text-slate-300 hover:text-white hover:bg-[#0C1A35] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <nav aria-label="Mobile menu navigation" className="space-y-1.5">
                  {navCards.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.25, delay: 0.05 + idx * 0.05, ease: EASE_SMOOTH }}
                        whileHover={{ x: 3 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => handleLinkClick(item.id)}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0C1A35]/60 hover:bg-[#13264B] border border-transparent hover:border-[#D4AF37]/40 text-left transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
                          <Icon className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
                          <span>{item.label}</span>
                        </span>
                        <span className="text-xs text-slate-400 tabular-nums">{item.detail}</span>
                      </motion.button>
                    );
                  })}
                </nav>
              </div>

              <div className="pt-4 border-t border-[#1E335C] space-y-3">
                <p className="text-xs text-slate-400 leading-relaxed">
                  {coaching.address || 'Ramauli, Darbhanga'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenAdmin();
                  }}
                  aria-label="Admin Access"
                  className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#1E335C] bg-[#060E1F] text-xs font-medium text-slate-300 hover:text-[#F3D166] hover:border-[#D4AF37]/40 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                  <span>Admin Access</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Animated Hero Banner + 4 Clean Navigation Cards */}
      <section
        id="top"
        aria-labelledby="hero-institute-heading"
        className="relative overflow-hidden border-b border-[#1E335C] bg-gradient-to-b from-[#09152E] via-[#060E1F] to-[#060E1F]"
      >
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.55, 0.95, 0.55], scale: [1, 1.06, 1] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[44rem] h-[24rem] rounded-full bg-[#D4AF37]/8 blur-3xl"
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-10 sm:pb-12">
          <div
            className={`grid gap-8 lg:gap-12 items-center ${
              heroMediaUrl ? 'lg:grid-cols-12' : 'lg:grid-cols-1 max-w-4xl mx-auto text-center'
            }`}
          >
            {/* Brand Identity & Headline Column */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE_SMOOTH }}
              className={`${
                heroMediaUrl
                  ? 'lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left'
                  : 'flex flex-col items-center text-center'
              } space-y-5`}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.45, delay: 0.05, ease: EASE_SMOOTH }}
                className="flex flex-col sm:flex-row items-center gap-4"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.85, rotate: -6 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  transition={{ duration: 0.55, ease: EASE_SMOOTH }}
                  whileHover={{ scale: 1.05 }}
                  className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0"
                >
                  <motion.span
                    aria-hidden="true"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
                    className="pointer-events-none absolute -inset-1.5 rounded-full border border-dashed border-[#D4AF37]/35"
                  />
                  <img
                    src="/logo.png"
                    alt="Advice Coaching Classes Official Circular Logo"
                    width={112}
                    height={112}
                    className="relative w-full h-full object-contain rounded-full drop-shadow-[0_6px_24px_rgba(212,175,55,0.22)]"
                  />
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.45, delay: 0.12, ease: EASE_SMOOTH }}
                  className="space-y-1"
                >
                  <p className="font-mono text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-[#F3D166]">
                    {coaching.tagline || 'TO STRUGGLE, TAKE SUCCESS.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                      <span>{coaching.address || 'Ramauli, Darbhanga'}</span>
                    </span>
                    {coaching.classesRangeText?.trim() && coaching.classesRangeText.trim().length <= 32 && (
                      <>
                        <span aria-hidden="true" className="text-slate-500">·</span>
                        <span>{coaching.classesRangeText}</span>
                      </>
                    )}
                  </div>
                  {coaching.classesRangeText?.trim() && coaching.classesRangeText.trim().length > 32 && (
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {coaching.classesRangeText}
                    </p>
                  )}
                </motion.div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.16, ease: EASE_SMOOTH }}
                className="space-y-3"
              >
                <h1
                  id="hero-institute-heading"
                  className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight text-balance leading-[1.12]"
                >
                  {coaching.name || 'Advice Coaching Classes'}
                </h1>

                {coaching.welcomeSubtitle?.trim() && (
                  <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
                    {coaching.welcomeSubtitle}
                  </p>
                )}
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.22, ease: EASE_SMOOTH }}
                className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1"
              >
                <motion.button
                  type="button"
                  {...buttonTapMotion}
                  onClick={() => handleLinkClick('notes')}
                  className="group inline-flex items-center gap-2 px-5 py-3 text-sm font-bold text-[#060E1F] bg-[#D4AF37] hover:bg-[#E5C150] rounded-xl transition-colors cursor-pointer shadow-lg shadow-[#D4AF37]/15"
                >
                  <span>Class 12 English &amp; Notes</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                </motion.button>

                <motion.button
                  type="button"
                  {...buttonTapMotion}
                  onClick={() => handleLinkClick('contact')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0C1A35] hover:bg-[#13264B] border border-[#1E335C] hover:border-[#D4AF37]/50 rounded-xl transition-colors cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
                  <span>Contact Institute</span>
                </motion.button>
              </motion.div>
            </motion.div>

            {/* Optional Campus / Hero Media Frame */}
            {heroMediaUrl && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.12 }}
                className="lg:col-span-5"
              >
                <div className="rounded-2xl overflow-hidden border border-[#1E335C] bg-[#0C1A35] shadow-2xl">
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#060E1F]">
                    {heroIsVideo ? (
                      <video
                        src={heroMediaUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ResilientImage
                        src={heroMediaUrl}
                        alt={heroCaption.title || coaching.name || 'Advice Coaching Classes Campus'}
                        className="w-full h-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                      />
                    )}
                  </div>

                  {heroCaption.visible && (
                    <div className="px-4 py-3.5 border-t border-[#1E335C] bg-[#0C1A35]">
                      {heroCaption.title && (
                        <div className="text-xs font-bold uppercase tracking-wider text-[#F3D166]">
                          {heroCaption.title}
                        </div>
                      )}
                      {heroCaption.text && (
                        <p className="mt-1 text-sm text-slate-200 leading-snug">
                          {heroCaption.text}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </div>

          {/* Strictly 4 Navigation Cards: Video, PDF, Notes, Contact */}
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="mt-8 sm:mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
            role="navigation"
            aria-label="Quick section cards"
          >
            {navCards.map((card) => {
              const Icon = card.icon;
              return (
                <motion.button
                  key={card.id}
                  type="button"
                  variants={staggerItem}
                  whileHover={{ y: -4, scale: 1.015 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleLinkClick(card.id)}
                  className="group text-left p-4 sm:p-5 rounded-xl bg-[#0C1A35]/90 hover:bg-[#13264B] border border-[#1E335C] hover:border-[#D4AF37]/60 transition-colors cursor-pointer flex items-center justify-between gap-3 shadow-sm hover:shadow-lg hover:shadow-[#D4AF37]/5"
                >
                  <div className="min-w-0">
                    <div className="font-display text-base sm:text-lg font-bold text-white group-hover:text-[#F3D166] transition-colors">
                      {card.label}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-300 truncate tabular-nums">
                      {card.detail}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-[#060E1F] border border-[#1E335C] group-hover:border-[#D4AF37]/50 text-[#D4AF37] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                </motion.button>
              );
            })}
          </motion.div>
        </div>
      </section>
    </>
  );
}

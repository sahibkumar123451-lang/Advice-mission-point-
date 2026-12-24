import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  BookOpen,
  ChevronRight,
  Facebook,
  GraduationCap,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Sparkles,
  Youtube,
} from 'lucide-react';
import type { SiteData, StudentProfile } from '../../types/coaching';
import type { AppLanguage, TranslationBundle } from '../../i18n/translations';
import { normalizeExternalUrl, normalizeWhatsAppUrl } from '../../utils/coachingLogic';
import { ResilientImage } from '../ResilientImage';
import type { AppScreen } from '../layout/AppShell';

interface HomeScreenProps {
  siteData: SiteData;
  t: TranslationBundle;
  language?: AppLanguage;
  student?: StudentProfile | null;
  onNavigate: (screen: AppScreen) => void;
}

export function getTimeOfDayGreeting(
  hour: number,
  language: AppLanguage = 'en',
): string {
  if (language === 'hi') {
    if (hour >= 5 && hour < 12) return 'सुप्रभात (Good Morning)';
    if (hour >= 12 && hour < 17) return 'नमस्कार (Good Afternoon)';
    if (hour >= 17 && hour < 21) return 'शुभ संध्या (Good Evening)';
    return 'शुभ रात्रि (Good Night)';
  }
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  if (hour >= 17 && hour < 21) return 'Good Evening';
  return 'Good Night';
}

export function HomeScreen({
  siteData,
  t,
  language = 'en',
  student,
  onNavigate,
}: HomeScreenProps) {
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const whatsappUrl = normalizeWhatsAppUrl(siteData.socialLinks.whatsapp || '');
  const instagramUrl = normalizeExternalUrl(siteData.socialLinks.instagram || '');
  const facebookUrl = normalizeExternalUrl(siteData.socialLinks.facebook || '');
  const youtubeUrl = normalizeExternalUrl(siteData.socialLinks.youtube || '');
  const emailUrl = siteData.coaching.email ? `mailto:${siteData.coaching.email}` : '';

  const uniquePhotos = Array.from(
    new Map(
      (siteData.gallery || [])
        .filter((item) => item.mediaType === 'image' && item.mediaUrl)
        .map((item) => [item.mediaUrl, item]),
    ).values(),
  );

  return (
    <div className="min-h-screen bg-[var(--acc-bg)] text-[var(--acc-text)] flex flex-col justify-between selection:bg-[#38BDF8]/30 pb-20">
      <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-5 space-y-4 sm:space-y-5">
        {/* Clean & Compact Student Welcome Section */}
        {student && (
          <section aria-label="Student Welcome" className="py-1 space-y-1.5">
            <div className="text-[10px] font-bold text-[var(--acc-accent)] uppercase tracking-widest">
              WELCOME
            </div>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-[#38BDF8]/60 bg-[var(--acc-card)] shadow-md shrink-0 flex items-center justify-center">
                {student.photoUrl ? (
                  <ResilientImage
                    src={student.photoUrl}
                    alt={student.name}
                    className="w-full h-full object-cover"
                    fallbackLabel={student.name}
                  />
                ) : (
                  <span className="text-xl font-bold text-[#38BDF8]">
                    {student.name.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <h1 className="font-display text-base sm:text-lg font-extrabold text-[var(--acc-text)] truncate">
                  {student.name}
                </h1>
                <p className="text-xs sm:text-sm font-semibold text-[var(--acc-accent)]">
                  {getTimeOfDayGreeting(currentHour, language)}
                  {student.classLevel ? ` · ${student.classLevel}` : ''}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Compact Coaching Overview Banner */}
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-lg"
        >
        <div className="relative rounded-2xl overflow-hidden bg-[var(--acc-card)] p-4 sm:p-5 space-y-3.5">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.14),transparent_70%)] pointer-events-none" />

          {/* Banner Header: Logo + Title */}
          <div className="flex items-center gap-3 relative z-10">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white p-1 shadow-md border border-[#38BDF8]/60 shrink-0">
              <img
                src="/logo.png"
                alt="Advice Coaching Classes"
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[var(--acc-text)]">
                {siteData.coaching.name || t.brandName}
              </h2>
              <p className="text-[11px] text-[var(--acc-accent)] font-medium">
                {siteData.coaching.tagline || t.tagline}
              </p>
            </div>
          </div>

          {/* Banner Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 relative z-10 pt-2 border-t border-[var(--acc-border)] text-xs">
            <div className="bg-[var(--acc-secondary)]/65 border border-[var(--acc-border)] rounded-xl px-3 py-2 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#38BDF8]/15 flex items-center justify-center text-[var(--acc-accent)] shrink-0">
                <GraduationCap className="w-3.5 h-3.5" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--acc-accent)] font-semibold block uppercase">
                  {t.home.teacherSectionTitle}
                </span>
                <span className="font-bold text-[var(--acc-text)]">
                  {siteData.teacher.name || t.home.teacherName}
                </span>
              </div>
            </div>

            <div className="bg-[var(--acc-secondary)]/65 border border-[var(--acc-border)] rounded-xl px-3 py-2 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-teal-500/15 flex items-center justify-center text-teal-400 shrink-0">
                <MapPin className="w-3.5 h-3.5" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--acc-accent)] font-semibold block uppercase">
                  {t.home.locationLabel}
                </span>
                <span className="font-bold text-[var(--acc-text)]">
                  {siteData.coaching.address || t.home.locationValue}
                </span>
              </div>
            </div>

            <div className="bg-[var(--acc-secondary)]/65 border border-[var(--acc-border)] rounded-xl px-3 py-2 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-indigo-500/15 flex items-center justify-center text-indigo-400 shrink-0">
                <BookOpen className="w-3.5 h-3.5" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--acc-accent)] font-semibold block uppercase">
                  {t.home.classRangeLabel}
                </span>
                <span className="font-bold text-[var(--acc-text)]">
                  {siteData.coaching.classesRangeText || t.home.classRangeValue}
                </span>
              </div>
            </div>

            <div className="bg-[var(--acc-secondary)]/65 border border-[var(--acc-border)] rounded-xl px-3 py-2 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-amber-500/15 flex items-center justify-center text-amber-400 shrink-0">
                <Award className="w-3.5 h-3.5" />
              </div>
              <div>
                <span className="text-[10px] text-[var(--acc-accent)] font-semibold block uppercase">
                  {t.home.subjectFocusLabel}
                </span>
                <span className="font-bold text-[var(--acc-text)]">
                  {t.home.subjectFocusValue}
                </span>
              </div>
            </div>
          </div>
        </div>
        </motion.div>

        {/* Advice Assistant Entry Card with Smooth Blue-Purple Moving Light Strip */}
        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          aria-label="Advice Assistant खोलें"
          className="acc-assistant-beam-border relative w-full p-[1.5px] rounded-2xl text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <div className="relative rounded-[14.5px] bg-[var(--acc-card)] px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 transition-colors group-hover:bg-[var(--acc-secondary)]/85">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/20 via-indigo-500/25 to-purple-500/25 border border-indigo-400/35 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-sky-300" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-sm sm:text-[15px] font-semibold text-[var(--acc-text)] truncate">
                  Advice Assistant
                </h3>
                <p className="text-xs text-[var(--acc-muted)] truncate">
                  कोचिंग, सुरेंद्र सर, कक्षा 6–12 या नोट्स से जुड़ा सवाल पूछिए
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 group-hover:text-sky-200 shrink-0 pl-2">
              <span>खोलें</span>
              <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </div>
        </button>

        {/* Official Channels (Icons ONLY) */}
        <section className="space-y-2.5 pt-1">
          <p className="text-xs font-semibold text-[var(--acc-accent)] uppercase tracking-wider text-center">
            {t.contact.socialsHeading}
          </p>
          <div className="flex items-center justify-center gap-5 sm:gap-7 py-1.5">
            {emailUrl && (
              <a
                href={emailUrl}
                aria-label="Email"
                className="w-11 h-11 rounded-full bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] border border-[var(--acc-border)] flex items-center justify-center text-[var(--acc-accent)] transition-all cursor-pointer shadow-md hover:scale-110"
              >
                <Mail className="w-5 h-5" />
              </a>
            )}

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="w-11 h-11 rounded-full bg-[var(--acc-card)] hover:bg-teal-600/30 border border-teal-500/30 flex items-center justify-center text-teal-400 transition-all cursor-pointer shadow-md hover:scale-110"
              >
                <MessageCircle className="w-5 h-5" />
              </a>
            )}

            {facebookUrl && (
              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="w-11 h-11 rounded-full bg-[var(--acc-card)] hover:bg-blue-700/30 border border-blue-500/30 flex items-center justify-center text-blue-400 transition-all cursor-pointer shadow-md hover:scale-110"
              >
                <Facebook className="w-5 h-5" />
              </a>
            )}

            {youtubeUrl && (
              <a
                href={youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="w-11 h-11 rounded-full bg-[var(--acc-card)] hover:bg-red-600/30 border border-red-500/30 flex items-center justify-center text-red-400 transition-all cursor-pointer shadow-md hover:scale-110"
              >
                <Youtube className="w-5 h-5" />
              </a>
            )}

            {instagramUrl && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="w-11 h-11 rounded-full bg-[var(--acc-card)] hover:bg-pink-600/30 border border-pink-500/30 flex items-center justify-center text-pink-400 transition-all cursor-pointer shadow-md hover:scale-110"
              >
                <Instagram className="w-5 h-5" />
              </a>
            )}
          </div>
        </section>

        {/* Coaching Photos */}
        {uniquePhotos.length > 0 && (
          <section className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {uniquePhotos.map((photo) => (
                <div
                  key={photo.id || photo.mediaUrl}
                  className="rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] overflow-hidden shadow-lg aspect-[4/3]"
                >
                  <div className="w-full h-full overflow-hidden bg-[var(--acc-card)]">
                    <ResilientImage
                      src={photo.mediaUrl}
                      alt="Coaching Photo"
                      className="w-full h-full object-cover"
                      fallbackLabel="Advice Coaching Classes"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Footer: Advice Coaching Classes & Created by Hariom Kumar */}
      <footer className="mt-8 border-t border-[var(--acc-border)] bg-[var(--acc-footer)] py-5 text-center space-y-1">
        <p className="font-display text-xs sm:text-sm font-bold text-[var(--acc-text)] tracking-tight">
          Advice Coaching Classes
        </p>
        <p className="text-[11px] text-[var(--acc-muted)] font-medium">
          Created by <span className="text-[var(--acc-accent)] font-semibold">Hariom Kumar</span> · Website Developer
        </p>
      </footer>
    </div>
  );
}

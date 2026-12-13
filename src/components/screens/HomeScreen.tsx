import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  BookOpen,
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

export function cleanTeacherSummary(raw: string, fallback: string): string {
  const withoutDecor = raw
    .replace(/[━🌟📚❤️🎯📖✨🚀✅💡💎🔹🌺👉🏿🎓•]+/gu, ' ')
    .replace(/WELCOME TO Advice Coaching Classes/gi, '')
    .replace(/शिक्षा\s*ज्ञान\s*मार्गदर्शन\s*सफलता/g, '')
    .replace(/ABOUT US\s*\|\s*हमारे बारे में/gi, '')
    .replace(/Advice Coaching Classes/gi, 'Advice Coaching Classes')
    .replace(/\s+/g, ' ')
    .trim();
  if (!withoutDecor || withoutDecor.length < 18) return fallback;
  return withoutDecor.length > 260 ? `${withoutDecor.slice(0, 257).trim()}...` : withoutDecor;
}

export function getTimeOfDayGreeting(
  hour: number,
  studentName: string,
  language: AppLanguage = 'en',
): { primary: string; subtitle: string } {
  const safeName = studentName.trim() || (language === 'hi' ? 'विद्यार्थी' : 'Student');
  if (language === 'hi') {
    if (hour >= 4 && hour < 12) {
      return {
        primary: `सुप्रभात, ${safeName}`,
        subtitle: 'आज के अध्ययन और नोट्स के लिए शुभकामनाएँ।',
      };
    }
    if (hour >= 12 && hour < 17) {
      return {
        primary: `नमस्कार, ${safeName}`,
        subtitle: 'दोपहर के अभ्यास और रिवीजन में निरंतर बने रहें।',
      };
    }
    return {
      primary: `शुभ संध्या, ${safeName}`,
      subtitle: 'शाम के अध्ययन सत्र और नोट्स रिवीजन के लिए तैयार रहें।',
    };
  }

  if (hour >= 4 && hour < 12) {
    return {
      primary: `Good Morning, ${safeName}`,
      subtitle: 'Ready for today’s classes, study notes, and revision.',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      primary: `Good Afternoon, ${safeName}`,
      subtitle: 'Keep building concepts and practicing your notes.',
    };
  }
  return {
    primary: `Good Evening, ${safeName}`,
    subtitle: 'Great time to review lessons and organize your notes.',
  };
}

export function HomeScreen({
  siteData,
  t,
  language = 'en',
  student,
}: HomeScreenProps) {
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const greeting = student
    ? getTimeOfDayGreeting(currentHour, student.name, language)
    : null;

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
      <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-5 space-y-5 sm:space-y-6">
        {/* Personalized Real-Time Greeting Card */}
        {greeting && student && (
          <section
            aria-label="Student Greeting"
            className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] px-4 py-3.5 sm:px-5 sm:py-4 shadow-md flex items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--acc-accent)] uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{student.studentId}</span>
                {student.classLevel ? <span>· {student.classLevel}</span> : null}
              </div>
              <h1 className="font-display text-lg sm:text-xl font-extrabold text-[var(--acc-text)] truncate">
                {greeting.primary}
              </h1>
              <p className="text-xs text-[var(--acc-muted)] line-clamp-1">
                {greeting.subtitle}
              </p>
            </div>
          </section>
        )}

        {/* Compact, Animated, Mobile-Friendly Professional Banner */}
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          className="relative rounded-2xl overflow-hidden bg-[var(--acc-card)] border border-[var(--acc-border)] p-4 sm:p-5 shadow-lg space-y-3.5"
        >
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
        </motion.div>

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
                  className="rounded-3xl overflow-hidden border border-[var(--acc-border)] bg-[var(--acc-card)] shadow-lg aspect-[4/3]"
                >
                  <ResilientImage
                    src={photo.mediaUrl}
                    alt="Coaching Photo"
                    className="w-full h-full object-cover"
                    fallbackLabel="Advice Coaching"
                  />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Footer: Advice Coaching Classes & Developed by Hariom Kumar */}
      <footer className="mt-8 border-t border-[var(--acc-border)] bg-[var(--acc-footer)] py-5 text-center space-y-1">
        <p className="font-display text-xs sm:text-sm font-bold text-[var(--acc-text)] tracking-tight">
          Advice Coaching Classes
        </p>
        <p className="text-[11px] text-[var(--acc-muted)] font-medium">
          Developed by <span className="text-[var(--acc-accent)] font-semibold">Hariom Kumar</span>
        </p>
      </footer>
    </div>
  );
}

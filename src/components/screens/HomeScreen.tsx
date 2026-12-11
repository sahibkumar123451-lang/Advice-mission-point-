import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  GraduationCap,
  MapPin,
  PenLine,
  Phone,
  Video,
} from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import { normalizeExternalUrl, normalizeWhatsAppUrl } from '../../utils/coachingLogic';
import { getFeaturedCampusPhotos } from '../../utils/studyFilters';
import { ResilientImage } from '../ResilientImage';
import type { AppScreen } from '../layout/AppShell';

interface HomeScreenProps {
  siteData: SiteData;
  t: TranslationBundle;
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

export function HomeScreen({ siteData, t, onNavigate }: HomeScreenProps) {
  const featuredPhotos = getFeaturedCampusPhotos(siteData.gallery || [], 4);
  const heroPhoto = siteData.coaching.heroMediaUrl?.trim() || featuredPhotos[0]?.mediaUrl || '';
  const teacherPhoto = siteData.teacher.photoUrl?.trim() || '';

  const whatsappUrl = normalizeWhatsAppUrl(siteData.socialLinks.whatsapp || '');
  const instagramUrl = normalizeExternalUrl(siteData.socialLinks.instagram || '');
  const facebookUrl = normalizeExternalUrl(siteData.socialLinks.facebook || '');
  const youtubeUrl = normalizeExternalUrl(siteData.socialLinks.youtube || '');
  const mapsUrl = normalizeExternalUrl(
    siteData.coaching.googleMapsUrl ||
      'https://www.google.com/maps/search/?api=1&query=Ramauli+Darbhanga',
  );

  const teacherBio = cleanTeacherSummary(
    siteData.teacher.introduction || '',
    t.home.teacherDefaultBio,
  );
  const aboutPreview = cleanTeacherSummary(
    siteData.coaching.aboutDescription || '',
    t.home.heroSummary,
  );

  const identityMetrics = [
    { label: t.home.classRangeLabel, value: t.home.classRangeValue },
    { label: t.home.subjectFocusLabel, value: t.home.subjectFocusValue },
    { label: t.home.experienceLabel, value: t.home.experienceValue },
    { label: t.home.locationLabel, value: t.home.locationValue },
  ];

  const workspaceCards: Array<{
    screen: AppScreen;
    title: string;
    desc: string;
    icon: typeof BookOpen;
  }> = [
    { screen: 'notes', title: t.nav.notes, desc: t.home.cardNotesDesc, icon: BookOpen },
    { screen: 'video', title: t.nav.video, desc: t.home.cardVideoDesc, icon: Video },
    { screen: 'pdf', title: t.nav.pdf, desc: t.home.cardPdfDesc, icon: FileText },
    { screen: 'contact', title: t.nav.contact, desc: t.home.cardContactDesc, icon: Phone },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-12 sm:space-y-16">
      {/* 1. Hero Section */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {t.home.eyebrow}
            </p>

            <div className="flex items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white dark:bg-[#0B162C] border border-slate-200 dark:border-slate-800 p-1 shadow-xs shrink-0">
                <img
                  src="/logo.png"
                  alt={siteData.coaching.name || t.brandName}
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <div>
                <p className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] dark:text-white">
                  {siteData.coaching.name || t.brandName}
                </p>
                <p className="text-sm font-medium text-[#0D9488] dark:text-teal-400">
                  {siteData.coaching.tagline || t.tagline}
                </p>
              </div>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight leading-[1.12] text-[#0F1E3D] dark:text-white text-balance">
              {t.home.heroHeadline}
            </h1>

            <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">
              {t.home.heroSummary}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('notes')}
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                <span>{t.home.primaryCta}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('self-notes')}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B162C] hover:border-[#1D4ED8] text-[#0F1E3D] dark:text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PenLine className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                <span>{t.home.secondaryCta}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="h-full min-h-[240px] sm:min-h-[300px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C]">
              {heroPhoto ? (
                <div className="relative h-full w-full">
                  <ResilientImage
                    src={heroPhoto}
                    alt={siteData.coaching.heroCaptionTitle || t.brandName}
                    className="w-full h-full object-cover min-h-[240px] lg:h-full"
                    fallbackLabel={`${t.brandName} · ${t.home.locationValue}`}
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white">
                    <p className="text-sm font-semibold">
                      {siteData.coaching.heroCaptionTitle || t.brandName}
                    </p>
                    <p className="text-xs text-slate-200 mt-0.5">
                      {siteData.coaching.address || t.home.locationValue}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center p-8 text-center">
                  <img
                    src="/logo.png"
                    alt={t.brandName}
                    className="w-24 h-24 object-contain rounded-full"
                  />
                  <p className="mt-4 font-display text-base font-bold text-[#0F1E3D] dark:text-white">
                    {t.brandName}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t.home.locationValue}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Academic Identity Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {identityMetrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] px-4 py-3.5"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {metric.label}
              </p>
              <p className="mt-1 font-display text-sm sm:text-base font-bold text-[#0F1E3D] dark:text-white tabular-nums">
                {metric.value}
              </p>
            </div>
          ))}
        </div>
      </motion.section>

      {/* 2. Teacher Profile Section */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-5 sm:p-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="md:col-span-4 lg:col-span-3">
            <div className="aspect-[4/5] max-w-[260px] mx-auto md:mx-0 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              {teacherPhoto ? (
                <ResilientImage
                  src={teacherPhoto}
                  alt={t.home.teacherName}
                  className="w-full h-full object-cover"
                  fallbackLabel={t.home.teacherName}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                  <GraduationCap className="w-10 h-10 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-[#0F1E3D] dark:text-white">
                    {t.home.teacherName}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-8 lg:col-span-9 space-y-3">
            <p className="text-xs font-medium text-[#0D9488] dark:text-teal-400">
              {t.home.teacherSectionTitle}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white">
              {t.home.teacherName}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
              <span className="font-medium text-[#0F1E3D] dark:text-slate-100">
                {t.home.teacherQualifications}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t.home.teacherExperience}</span>
            </div>
            <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-3xl">
              {teacherBio}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                <span>{t.home.aboutPreviewLink}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. About Coaching Summary + Study Workspace Navigation */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#0F1E3D] dark:text-white">
            {t.home.aboutPreviewTitle}
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {aboutPreview}
          </p>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{siteData.coaching.address || t.home.locationValue}</span>
            {siteData.coaching.officeHours ? (
              <span>{siteData.coaching.officeHours}</span>
            ) : null}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F1E3D] dark:text-white">
              {t.home.studyAccessTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              {t.home.studyAccessSubtitle}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {workspaceCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.screen}
                  type="button"
                  onClick={() => onNavigate(card.screen)}
                  className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] hover:border-[#1D4ED8] dark:hover:border-[#60A5FA] p-5 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <Icon
                      className="w-5 h-5 text-[#1D4ED8] dark:text-[#60A5FA]"
                      aria-hidden="true"
                    />
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-[#0F1E3D] dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {card.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. 2–4 Actual Coaching & Classroom Photos (hidden cleanly when none uploaded) */}
      {featuredPhotos.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] dark:text-white">
              {t.home.campusGalleryTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredPhotos.map((photo) => (
              <article
                key={photo.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                  <ResilientImage
                    src={photo.mediaUrl}
                    alt={photo.title}
                    className="w-full h-full object-cover"
                    fallbackLabel={photo.title}
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <h3 className="font-display text-sm font-bold text-[#0F1E3D] dark:text-white line-clamp-1">
                    {photo.title}
                  </h3>
                  {photo.caption ? (
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
                      {photo.caption}
                    </p>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* 5. Connect & Location Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-[#0F1E3D] dark:text-white">
            {t.home.connectTitle}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
            <span>{siteData.coaching.address || t.home.locationValue}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-xs font-semibold text-[#0F1E3D] dark:text-slate-100 transition-colors"
            >
              {t.contact.whatsapp}
            </a>
          ) : null}
          {instagramUrl ? (
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-xs font-semibold text-[#0F1E3D] dark:text-slate-100 transition-colors"
            >
              {t.contact.instagram}
            </a>
          ) : null}
          {facebookUrl ? (
            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-xs font-semibold text-[#0F1E3D] dark:text-slate-100 transition-colors"
            >
              {t.contact.facebook}
            </a>
          ) : null}
          {youtubeUrl ? (
            <a
              href={youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-xs font-semibold text-[#0F1E3D] dark:text-slate-100 transition-colors"
            >
              {t.contact.youtube}
            </a>
          ) : null}
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white text-xs font-semibold hover:opacity-95 transition-opacity"
          >
            {t.home.openMaps}
          </a>
        </div>
      </section>
    </div>
  );
}

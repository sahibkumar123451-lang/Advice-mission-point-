import { BookOpen, Clock, GraduationCap, MapPin } from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import { ResilientImage } from '../ResilientImage';
import { cleanTeacherSummary } from './HomeScreen';

interface AboutScreenProps {
  siteData: SiteData;
  t: TranslationBundle;
}

export function AboutScreen({ siteData, t }: AboutScreenProps) {
  const teacherPhoto = siteData.teacher.photoUrl?.trim() || '';
  const cleanedAbout = (siteData.coaching.aboutDescription || '')
    .replace(/[━🌟📚❤️🎯📖✨🚀✅💡💎🔹🌺👉🏿🎓]+/gu, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const cleanedSkills = (siteData.teacher.skills || [])
    .map((s) => s.replace(/[━🌟📚❤️🎯📖✨🚀✅💡💎🔹🌺👉🏿🎓]+/gu, '').trim())
    .filter((s) => s.length > 4 && !s.startsWith('TEACHING SKILLS'));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white text-balance">
          {t.about.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
          {t.about.subtitle}
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-4">
          <div className="aspect-[4/5] max-w-[240px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
            {teacherPhoto ? (
              <ResilientImage
                src={teacherPhoto}
                alt={t.home.teacherName}
                className="w-full h-full object-cover"
                fallbackLabel={t.home.teacherName}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <GraduationCap className="w-10 h-10 text-[#1D4ED8]" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-8 space-y-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] dark:text-white">
              {t.home.teacherName}
            </h2>
            <p className="text-sm text-[#0D9488] dark:text-teal-400 font-medium mt-0.5">
              {siteData.teacher.roleTitle || 'Founder & Teacher'}
            </p>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">
                {t.about.qualificationsLabel}
              </dt>
              <dd className="font-semibold text-[#0F1E3D] dark:text-white mt-0.5">
                {t.home.teacherQualifications}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">
                {t.about.experienceLabel}
              </dt>
              <dd className="font-semibold text-[#0F1E3D] dark:text-white mt-0.5">
                {t.home.teacherExperience}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">
                {t.about.classesLabel}
              </dt>
              <dd className="font-semibold text-[#0F1E3D] dark:text-white mt-0.5">
                {t.home.classRangeValue}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">
                {t.about.subjectsLabel}
              </dt>
              <dd className="font-semibold text-[#0F1E3D] dark:text-white mt-0.5">
                {t.home.subjectFocusValue}
              </dd>
            </div>
          </dl>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {cleanTeacherSummary(siteData.teacher.introduction || '', t.home.teacherDefaultBio)}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 sm:p-8 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#0F1E3D] dark:text-white flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
          <span>{t.about.visionHeading}</span>
        </h2>
        <div className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
          {cleanedAbout || t.home.heroSummary}
        </div>
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-6 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
            <span>{siteData.coaching.address || t.home.locationValue}</span>
          </span>
          {siteData.coaching.officeHours ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>{siteData.coaching.officeHours}</span>
            </span>
          ) : null}
        </div>
      </section>

      {cleanedSkills.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0F1E3D] dark:text-white">
            {t.about.skillsHeading}
          </h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-700 dark:text-slate-300">
            {cleanedSkills.slice(0, 8).map((skill, idx) => (
              <li
                key={idx}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#09142A] px-4 py-3"
              >
                {skill}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

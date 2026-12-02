import { motion } from 'motion/react';
import { Award, Briefcase, GraduationCap, MapPin } from 'lucide-react';
import type { TeacherProfile } from '../../types/coaching';
import { ResilientImage } from '../ResilientImage';
import {
  cardHoverMotion,
  headingReveal,
  sectionReveal,
  staggerContainer,
  staggerItem,
  VIEWPORT_ONCE,
} from '../../utils/motionPresets';

interface TeacherSectionProps {
  teacher: TeacherProfile;
  address: string;
}

export function TeacherSection({ teacher, address }: TeacherSectionProps) {
  const hasPhoto = Boolean(teacher.photoUrl?.trim());
  const hasPhotoCaption = Boolean(teacher.photoCaption?.trim());
  const hasIntro = Boolean(teacher.introduction?.trim());
  const hasSubjects = (teacher.subjectsTaught || []).length > 0;
  const hasSkills = (teacher.skills || []).length > 0;

  return (
    <motion.section
      id="teacher"
      aria-labelledby="teacher-section-heading"
      variants={sectionReveal}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_ONCE}
      className="py-12 sm:py-16 border-b border-[#1E335C]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <motion.div
          variants={headingReveal}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="mb-8"
        >
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F3D166]">
            {teacher.roleTitle || 'Founder & Teacher'}
          </p>
          <h2
            id="teacher-section-heading"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
          >
            {teacher.name || 'Surendra Sir'}
          </h2>
        </motion.div>

        <div
          className={`grid gap-8 items-start ${
            hasPhoto ? 'lg:grid-cols-12' : 'lg:grid-cols-1'
          }`}
        >
          {hasPhoto && (
            <motion.div
              variants={staggerItem}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              whileHover={{ y: -3 }}
              className="lg:col-span-5"
            >
              <div className="rounded-2xl overflow-hidden border border-[#1E335C] hover:border-[#D4AF37]/50 bg-[#0C1A35] shadow-xl transition-colors">
                <div className="aspect-[4/4.2] w-full overflow-hidden bg-[#091329]">
                  <ResilientImage
                    src={teacher.photoUrl}
                    alt={teacher.name || 'Surendra Sir'}
                    className="w-full h-full object-cover object-top transition-transform duration-500 hover:scale-[1.03]"
                  />
                </div>
                {hasPhotoCaption && (
                  <p className="px-4 py-3 text-sm text-slate-200 border-t border-[#1E335C] bg-[#0C1A35] leading-snug">
                    {teacher.photoCaption}
                  </p>
                )}
              </div>
            </motion.div>
          )}

          <div className={`${hasPhoto ? 'lg:col-span-7' : ''} space-y-6`}>
            {/* Key Credentials */}
            <motion.dl
              variants={staggerContainer}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <motion.div
                variants={staggerItem}
                {...cardHoverMotion}
                className="p-4 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors"
              >
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D166]">
                  <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Experience</span>
                </dt>
                <dd className="mt-1.5 text-base font-bold text-white">
                  {teacher.experience || '8 years'}
                </dd>
              </motion.div>

              <motion.div
                variants={staggerItem}
                {...cardHoverMotion}
                className="p-4 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors"
              >
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D166]">
                  <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Qualifications</span>
                </dt>
                <dd className="mt-1.5 text-base font-bold text-white">
                  {teacher.qualifications || 'M.A. (P.S.), ITI, CITS (Electrician)'}
                </dd>
              </motion.div>

              <motion.div
                variants={staggerItem}
                {...cardHoverMotion}
                className="p-4 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors"
              >
                <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D166]">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Location</span>
                </dt>
                <dd className="mt-1.5 text-base font-bold text-white">
                  {address || 'Ramauli, Darbhanga'}
                </dd>
              </motion.div>

              {teacher.classesTaught && (
                <motion.div
                  variants={staggerItem}
                  {...cardHoverMotion}
                  className="p-4 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors"
                >
                  <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D166]">
                    <Award className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Classes</span>
                  </dt>
                  <dd className="mt-1.5 text-base font-bold text-white">
                    {teacher.classesTaught}
                  </dd>
                </motion.div>
              )}
            </motion.dl>

            {hasIntro && (
              <motion.p
                variants={headingReveal}
                initial="hidden"
                whileInView="visible"
                viewport={VIEWPORT_ONCE}
                className="text-base text-slate-200 leading-relaxed max-w-[65ch] whitespace-pre-line"
              >
                {teacher.introduction}
              </motion.p>
            )}

            {hasSubjects && (
              <motion.div
                variants={headingReveal}
                initial="hidden"
                whileInView="visible"
                viewport={VIEWPORT_ONCE}
                className="space-y-1.5"
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Subjects Taught
                </h3>
                <p className="text-sm sm:text-base font-medium text-white">
                  {teacher.subjectsTaught.join(' · ')}
                </p>
              </motion.div>
            )}

            {hasSkills && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Teaching Approach &amp; Highlights
                </h3>
                <motion.ul
                  variants={staggerContainer}
                  initial="hidden"
                  whileInView="visible"
                  viewport={VIEWPORT_ONCE}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                >
                  {teacher.skills.map((skill, idx) => (
                    <motion.li
                      key={`${skill}-${idx}`}
                      variants={staggerItem}
                      whileHover={{ x: 4 }}
                      className="flex items-start gap-2.5 text-sm text-slate-200 p-3 rounded-lg bg-[#091329] border border-[#1E335C] hover:border-[#D4AF37]/45 transition-colors"
                    >
                      <span className="font-mono text-xs font-bold text-[#F3D166] mt-0.5 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{skill}</span>
                    </motion.li>
                  ))}
                </motion.ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
}

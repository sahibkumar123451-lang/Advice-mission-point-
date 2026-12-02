import { motion } from 'motion/react';
import type { CoachingInfo } from '../../types/coaching';
import {
  headingReveal,
  sectionReveal,
  staggerItem,
  VIEWPORT_ONCE,
} from '../../utils/motionPresets';

interface AboutSectionProps {
  coaching: CoachingInfo;
}

export function AboutSection({ coaching }: AboutSectionProps) {
  const description = coaching.aboutDescription?.trim() || '';
  if (!description) {
    return null;
  }

  return (
    <motion.section
      id="about"
      aria-labelledby="about-coaching-heading"
      variants={sectionReveal}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_ONCE}
      className="py-12 sm:py-16 border-b border-[#1E335C]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <motion.div
          variants={staggerItem}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          whileHover={{ y: -2 }}
          className="relative overflow-hidden p-6 sm:p-8 lg:p-10 rounded-2xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/45 transition-colors space-y-4 shadow-sm"
        >
          <motion.div
            variants={headingReveal}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F3D166]">
                Institute Overview
              </p>
              <h2
                id="about-coaching-heading"
                className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
              >
                {coaching.aboutHeading || `About ${coaching.name}`}
              </h2>
            </div>

            {coaching.classesRangeText?.trim() && (
              <span className="font-mono text-xs sm:text-sm font-semibold text-[#F3D166]">
                {coaching.classesRangeText}
              </span>
            )}
          </motion.div>

          <motion.p
            variants={headingReveal}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-[68ch] whitespace-pre-line"
          >
            {description}
          </motion.p>
        </motion.div>
      </div>
    </motion.section>
  );
}

import { motion } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';
import {
  cardHoverMotion,
  headingReveal,
  sectionReveal,
  staggerContainer,
  staggerItem,
  VIEWPORT_ONCE,
} from '../../utils/motionPresets';

interface FeaturesSectionProps {
  features?: string[];
}

export function FeaturesSection({ features }: FeaturesSectionProps) {
  const cleanFeatures = (features || []).map((f) => f.trim()).filter(Boolean);
  if (cleanFeatures.length === 0) {
    return null;
  }

  return (
    <motion.section
      id="features"
      aria-labelledby="coaching-features-heading"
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
            Why Students Trust Us
          </p>
          <h2
            id="coaching-features-heading"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
          >
            Coaching Features
          </h2>
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {cleanFeatures.map((feature, idx) => (
            <motion.div
              key={`${feature}-${idx}`}
              variants={staggerItem}
              {...cardHoverMotion}
              className="group p-5 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors flex items-start gap-3.5 shadow-sm hover:shadow-lg hover:shadow-[#D4AF37]/5"
            >
              <div className="w-8 h-8 rounded-lg bg-[#060E1F] border border-[#1E335C] group-hover:border-[#D4AF37]/50 text-[#D4AF37] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="space-y-1 min-w-0">
                <span className="font-mono text-[11px] font-semibold text-[#F3D166] tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <p className="text-sm sm:text-base font-medium text-white leading-snug">
                  {feature}
                </p>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </motion.section>
  );
}

import { motion } from 'motion/react';
import { Clock, ExternalLink, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import type { CoachingInfo, SocialLinks } from '../../types/coaching';
import { normalizeExternalUrl, normalizeWhatsAppUrl } from '../../utils/coachingLogic';
import {
  cardHoverMotion,
  headingReveal,
  sectionReveal,
  staggerContainer,
  staggerItem,
  VIEWPORT_ONCE,
} from '../../utils/motionPresets';

interface ContactSectionProps {
  coaching: CoachingInfo;
  socialLinks: SocialLinks;
}

export function ContactSection({ coaching, socialLinks }: ContactSectionProps) {
  const mapsUrl = normalizeExternalUrl(coaching.googleMapsUrl);
  const whatsappUrl = normalizeWhatsAppUrl(socialLinks.whatsapp);
  const visibleCardCount = [
    coaching.address?.trim(),
    coaching.phone?.trim(),
    coaching.email?.trim(),
    coaching.officeHours?.trim(),
  ].filter(Boolean).length;

  const gridColsClass =
    visibleCardCount === 4 || visibleCardCount === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : visibleCardCount === 1
        ? 'grid-cols-1 max-w-md'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <motion.section
      id="contact"
      aria-labelledby="contact-section-heading"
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
            Visit Or Reach Out
          </p>
          <h2
            id="contact-section-heading"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
          >
            Contact Information
          </h2>
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className={`grid ${gridColsClass} gap-4`}
        >
          {coaching.address?.trim() && (
            <motion.div
              variants={staggerItem}
              {...cardHoverMotion}
              className="p-5 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors space-y-2 shadow-sm hover:shadow-lg hover:shadow-[#D4AF37]/5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D166]">
                <MapPin className="w-4 h-4" aria-hidden="true" />
                <span>Institute Address</span>
              </div>
              <p className="text-base font-semibold text-white leading-snug">
                {coaching.address}
              </p>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F3D166] hover:underline underline-offset-4 pt-1"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </motion.div>
          )}

          {coaching.phone?.trim() && (
            <motion.div
              variants={staggerItem}
              {...cardHoverMotion}
              className="p-5 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors space-y-2 shadow-sm hover:shadow-lg hover:shadow-[#D4AF37]/5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D166]">
                <Phone className="w-4 h-4" aria-hidden="true" />
                <span>Phone Number</span>
              </div>
              <a
                href={`tel:${coaching.phone.replace(/[^\d+]/g, '')}`}
                className="block text-base sm:text-lg font-bold text-white hover:text-[#F3D166] transition-colors"
              >
                {coaching.phone}
              </a>
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F3D166] hover:underline underline-offset-4 pt-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Message on WhatsApp</span>
                </a>
              )}
            </motion.div>
          )}

          {coaching.email?.trim() && (
            <motion.div
              variants={staggerItem}
              {...cardHoverMotion}
              className="p-5 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors space-y-2 shadow-sm hover:shadow-lg hover:shadow-[#D4AF37]/5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D166]">
                <Mail className="w-4 h-4" aria-hidden="true" />
                <span>Email</span>
              </div>
              <a
                href={`mailto:${coaching.email}`}
                className="block text-[13px] xl:text-sm font-semibold text-white hover:text-[#F3D166] break-words transition-colors"
              >
                {coaching.email}
              </a>
            </motion.div>
          )}

          {coaching.officeHours?.trim() && (
            <motion.div
              variants={staggerItem}
              {...cardHoverMotion}
              className="p-5 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors space-y-2 shadow-sm hover:shadow-lg hover:shadow-[#D4AF37]/5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D166]">
                <Clock className="w-4 h-4" aria-hidden="true" />
                <span>Coaching Hours</span>
              </div>
              <p className="text-base font-semibold text-white leading-snug">
                {coaching.officeHours}
              </p>
            </motion.div>
          )}
        </motion.div>
      </div>
    </motion.section>
  );
}

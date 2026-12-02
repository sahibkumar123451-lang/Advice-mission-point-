import { motion } from 'motion/react';
import type { CoachingInfo, SocialLinks } from '../../types/coaching';
import { normalizeExternalUrl, normalizeWhatsAppUrl } from '../../utils/coachingLogic';
import { EASE_SMOOTH, sectionReveal, VIEWPORT_ONCE } from '../../utils/motionPresets';
import type { NavCardTarget } from './HeaderBanner';

interface FooterSectionProps {
  coaching: CoachingInfo;
  socialLinks: SocialLinks;
  onNavigateSection: (target: NavCardTarget) => void;
}

export function FooterSection({
  coaching,
  socialLinks,
  onNavigateSection,
}: FooterSectionProps) {
  const whatsappUrl = normalizeWhatsAppUrl(socialLinks.whatsapp);
  const instagramUrl = normalizeExternalUrl(socialLinks.instagram);
  const facebookUrl = normalizeExternalUrl(socialLinks.facebook);
  const mapsUrl = normalizeExternalUrl(coaching.googleMapsUrl);

  return (
    <motion.footer
      variants={sectionReveal}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_ONCE}
      className="bg-[#040914] border-t border-[#1E335C] py-10"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-3.5 min-w-0 group">
          <motion.img
            src="/logo.png"
            alt="Advice Coaching Classes Logo"
            width={44}
            height={44}
            whileHover={{ scale: 1.08, rotate: 4 }}
            transition={{ duration: 0.25, ease: EASE_SMOOTH }}
            className="w-11 h-11 rounded-full object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display text-base font-bold text-white truncate">
              {coaching.name || 'Advice Coaching Classes'}
            </div>
            <p className="text-xs text-[#F3D166] truncate">
              {coaching.tagline || 'TO STRUGGLE, TAKE SUCCESS.'} · {coaching.address || 'Ramauli, Darbhanga'}
            </p>
          </div>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm">
          <motion.button
            type="button"
            whileHover={{ y: -1.5 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onNavigateSection('videos')}
            className="text-slate-300 hover:text-[#F3D166] transition-colors cursor-pointer"
          >
            Video
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ y: -1.5 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onNavigateSection('pdfs')}
            className="text-slate-300 hover:text-[#F3D166] transition-colors cursor-pointer"
          >
            PDF
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ y: -1.5 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onNavigateSection('notes')}
            className="text-slate-300 hover:text-[#F3D166] transition-colors cursor-pointer"
          >
            Notes
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ y: -1.5 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onNavigateSection('contact')}
            className="text-slate-300 hover:text-[#F3D166] transition-colors cursor-pointer"
          >
            Contact
          </motion.button>
          {whatsappUrl && (
            <motion.a
              whileHover={{ y: -1.5 }}
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-[#F3D166] transition-colors"
            >
              WhatsApp
            </motion.a>
          )}
          {instagramUrl && (
            <motion.a
              whileHover={{ y: -1.5 }}
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-[#F3D166] transition-colors"
            >
              Instagram
            </motion.a>
          )}
          {facebookUrl && (
            <motion.a
              whileHover={{ y: -1.5 }}
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-[#F3D166] transition-colors"
            >
              Facebook
            </motion.a>
          )}
          {mapsUrl && (
            <motion.a
              whileHover={{ y: -1.5 }}
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-[#F3D166] transition-colors"
            >
              Maps
            </motion.a>
          )}
        </nav>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-[#1E335C]/60 text-xs text-slate-400">
        © {new Date().getFullYear()} {coaching.name || 'Advice Coaching Classes'}. All rights reserved.
      </div>
    </motion.footer>
  );
}

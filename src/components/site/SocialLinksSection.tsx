import { motion } from 'motion/react';
import { ExternalLink, Facebook, Instagram, MapPin, MessageCircle, Youtube } from 'lucide-react';
import type { SocialLinks } from '../../types/coaching';
import { normalizeExternalUrl, normalizeWhatsAppUrl } from '../../utils/coachingLogic';
import {
  EASE_SMOOTH,
  headingReveal,
  sectionReveal,
  staggerContainer,
  staggerItem,
  VIEWPORT_ONCE,
} from '../../utils/motionPresets';

interface SocialLinksSectionProps {
  socialLinks: SocialLinks;
  googleMapsUrl: string;
}

export function SocialLinksSection({ socialLinks, googleMapsUrl }: SocialLinksSectionProps) {
  const whatsappUrl = normalizeWhatsAppUrl(socialLinks.whatsapp);
  const instagramUrl = normalizeExternalUrl(socialLinks.instagram);
  const facebookUrl = normalizeExternalUrl(socialLinks.facebook);
  const youtubeUrl = normalizeExternalUrl(socialLinks.youtube);
  const mapsUrl = normalizeExternalUrl(googleMapsUrl);

  const items = [
    whatsappUrl
      ? {
          id: 'whatsapp',
          label: 'WhatsApp',
          subtitle: 'Chat & quick updates',
          href: whatsappUrl,
          icon: MessageCircle,
        }
      : null,
    instagramUrl
      ? {
          id: 'instagram',
          label: 'Instagram',
          subtitle: 'Photos & highlights',
          href: instagramUrl,
          icon: Instagram,
        }
      : null,
    facebookUrl
      ? {
          id: 'facebook',
          label: 'Facebook',
          subtitle: 'Community & notices',
          href: facebookUrl,
          icon: Facebook,
        }
      : null,
    youtubeUrl
      ? {
          id: 'youtube',
          label: 'YouTube',
          subtitle: 'Recorded lectures',
          href: youtubeUrl,
          icon: Youtube,
        }
      : null,
    mapsUrl
      ? {
          id: 'maps',
          label: 'Google Maps',
          subtitle: 'Find coaching location',
          href: mapsUrl,
          icon: MapPin,
        }
      : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);

  if (items.length === 0) {
    return null;
  }

  return (
    <motion.section
      id="social-links"
      aria-labelledby="social-links-heading"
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
            Connect Directly
          </p>
          <h2
            id="social-links-heading"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
          >
            Official Social Channels &amp; Location
          </h2>
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <motion.a
                key={item.id}
                variants={staggerItem}
                whileHover={{ y: -4, scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group p-4 sm:p-5 rounded-xl bg-[#0C1A35] hover:bg-[#13264B] border border-[#1E335C] hover:border-[#D4AF37]/60 transition-colors flex items-center justify-between gap-3 shadow-sm hover:shadow-lg hover:shadow-[#D4AF37]/5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#060E1F] border border-[#1E335C] group-hover:border-[#D4AF37]/60 text-[#D4AF37] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-base font-bold text-white group-hover:text-[#F3D166] transition-colors">
                      {item.label}
                    </div>
                    <div className="text-xs text-slate-300 truncate">{item.subtitle}</div>
                  </div>
                </div>
                <ExternalLink
                  className="w-4 h-4 text-slate-400 group-hover:text-[#F3D166] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </motion.a>
            );
          })}
        </motion.div>
      </div>
    </motion.section>
  );
}

import {
  Award,
  BookOpen,
  Facebook,
  GraduationCap,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Youtube,
} from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import { normalizeExternalUrl, normalizeWhatsAppUrl } from '../../utils/coachingLogic';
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

export function HomeScreen({ siteData }: HomeScreenProps) {
  const whatsappUrl = normalizeWhatsAppUrl(siteData.socialLinks.whatsapp || '');
  const instagramUrl = normalizeExternalUrl(siteData.socialLinks.instagram || '');
  const facebookUrl = normalizeExternalUrl(siteData.socialLinks.facebook || '');
  const youtubeUrl = normalizeExternalUrl(siteData.socialLinks.youtube || '');
  const emailUrl = siteData.coaching.email ? `mailto:${siteData.coaching.email}` : '';

  // Ensure unique photos without duplicate URLs
  const uniquePhotos = Array.from(
    new Map((siteData.gallery || []).filter(item => item.mediaType === 'image' && item.mediaUrl).map(item => [item.mediaUrl, item])).values()
  );

  return (
    <div className="min-h-screen bg-[#09142A] text-white flex flex-col justify-between selection:bg-blue-600/30 pb-20">
      <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6 sm:space-y-8">
        
        {/* Top Header: Pure White Coaching Name & Logo (Handled in AppShell, clean spacing here) */}

        {/* Stable Non-Blinking Professional Banner with Design Elements */}
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-tr from-[#0F1E42] via-[#152959] to-[#0D1836] border border-blue-400/40 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left relative z-10">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white p-1.5 shadow-xl border-2 border-blue-400 shrink-0">
              <img
                src="/logo.png"
                alt="Banner Logo"
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Advice Coaching Classes
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-blue-300 tracking-wider uppercase">
                TO Struggle, Take Success
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 relative z-10 pt-2 border-t border-white/10">
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 backdrop-blur-xs flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-600/30 flex items-center justify-center text-blue-300 shrink-0">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] text-blue-300 uppercase font-semibold block">TEACHER</span>
                <span className="text-sm font-bold text-white">Surendra Sir</span>
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 backdrop-blur-xs flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-teal-600/30 flex items-center justify-center text-teal-300 shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] text-blue-300 uppercase font-semibold block">LOCATION</span>
                <span className="text-sm font-bold text-white">Ramauli Darbhanga</span>
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 backdrop-blur-xs flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-indigo-600/30 flex items-center justify-center text-indigo-300 shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] text-blue-300 uppercase font-semibold block">CLASSES</span>
                <span className="text-sm font-bold text-white">6th to 12th</span>
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 backdrop-blur-xs flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-600/30 flex items-center justify-center text-amber-300 shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] text-blue-300 uppercase font-semibold block">PRIMARY FOCUS</span>
                <span className="text-sm font-bold text-white">12th English</span>
              </div>
            </div>
          </div>
        </div>

        {/* Contact for Official Channels (Icons ONLY) */}
        <section className="space-y-3 pt-2">
          <p className="text-xs font-semibold text-blue-300 uppercase tracking-wider text-center">
            CONTACT FOR OFFICIAL CHANNEL
          </p>
          <div className="flex items-center justify-center gap-6 sm:gap-8 py-2">
            {emailUrl && (
              <a
                href={emailUrl}
                aria-label="Email"
                className="w-12 h-12 rounded-full bg-blue-600/20 hover:bg-blue-600/40 border border-blue-500/30 flex items-center justify-center text-blue-300 hover:text-white transition-all cursor-pointer shadow-md hover:scale-110"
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
                className="w-12 h-12 rounded-full bg-teal-600/20 hover:bg-teal-600/40 border border-teal-500/30 flex items-center justify-center text-teal-300 hover:text-white transition-all cursor-pointer shadow-md hover:scale-110"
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
                className="w-12 h-12 rounded-full bg-blue-700/20 hover:bg-blue-700/40 border border-blue-600/30 flex items-center justify-center text-blue-400 hover:text-white transition-all cursor-pointer shadow-md hover:scale-110"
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
                className="w-12 h-12 rounded-full bg-red-600/20 hover:bg-red-600/40 border border-red-500/30 flex items-center justify-center text-red-400 hover:text-white transition-all cursor-pointer shadow-md hover:scale-110"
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
                className="w-12 h-12 rounded-full bg-pink-600/20 hover:bg-pink-600/40 border border-pink-500/30 flex items-center justify-center text-pink-400 hover:text-white transition-all cursor-pointer shadow-md hover:scale-110"
              >
                <Instagram className="w-5 h-5" />
              </a>
            )}
          </div>
        </section>

        {/* Coaching Photos (ONLY photos, zero text anywhere, unique items) */}
        {uniquePhotos.length > 0 && (
          <section className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {uniquePhotos.map((photo) => (
                <div
                  key={photo.id || photo.mediaUrl}
                  className="rounded-3xl overflow-hidden border border-white/10 bg-[#122245] shadow-lg aspect-[4/3]"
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

      {/* Footer: Coaching name and Developer Hariom Kumar only */}
      <footer className="mt-12 border-t border-white/10 bg-[#070F22] py-6 text-center space-y-1.5">
        <p className="font-display text-sm font-bold text-white tracking-tight">
          Advice Coaching Classes
        </p>
        <p className="text-xs text-blue-300 font-medium">
          Developer: <span className="text-white font-semibold">Hariom Kumar</span>
        </p>
      </footer>
    </div>
  );
}

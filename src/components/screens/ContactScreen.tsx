import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Mail, MapPin, Phone, Star } from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import {
  normalizeExternalUrl,
  normalizeWhatsAppUrl,
  validateFeedbackInput,
} from '../../utils/coachingLogic';
import { submitFeedbackToCloud } from '../../utils/firebaseClient';

interface ContactScreenProps {
  siteData: SiteData;
  t: TranslationBundle;
  onBack?: () => void;
  onFeedbackSound?: () => void;
}

export function ContactScreen({
  siteData,
  t,
  onBack,
  onFeedbackSound,
}: ContactScreenProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const whatsappUrl = normalizeWhatsAppUrl(siteData.socialLinks.whatsapp || '');
  const instagramUrl = normalizeExternalUrl(siteData.socialLinks.instagram || '');
  const facebookUrl = normalizeExternalUrl(siteData.socialLinks.facebook || '');
  const youtubeUrl = normalizeExternalUrl(siteData.socialLinks.youtube || '');
  const mapsUrl = normalizeExternalUrl(
    siteData.coaching.googleMapsUrl ||
      'https://www.google.com/maps/search/?api=1&query=Ramauli+Darbhanga',
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitted(false);

    const validation = validateFeedbackInput({
      fullName,
      email,
      rating,
      feedback,
    });
    if (!validation.valid || !validation.rating) {
      setErrorMsg(validation.error || t.feedback.requiredNameAndRating);
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitFeedbackToCloud({
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        rating: validation.rating,
        feedback: feedback.trim(),
      });
      if (!result.ok) {
        throw new Error(result.error || 'Could not submit feedback');
      }

      setFullName('');
      setEmail('');
      setFeedback('');
      setRating(5);
      setSubmitted(true);
      onFeedbackSound?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <header className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => onBack?.()}
          aria-label="पीछे जाएं"
          className="w-10 h-10 mt-0.5 rounded-full inline-flex items-center justify-center bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-[var(--acc-accent)] cursor-pointer transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="space-y-1 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white">
            {t.contact.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            {t.contact.subtitle}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
          <div className="bg-white dark:bg-[#0B162C] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#0D9488] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.contact.addressLabel}
                </p>
                <p className="text-sm font-semibold text-[#0F1E3D] dark:text-white mt-0.5">
                  {siteData.coaching.address || t.home.locationValue}
                </p>
              </div>
            </div>

            {siteData.coaching.phone ? (
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-[#1D4ED8] dark:text-[#60A5FA] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.contact.phoneLabel}
                  </p>
                  <a
                    href={`tel:${siteData.coaching.phone.replace(/\s+/g, '')}`}
                    className="text-sm font-semibold text-[#0F1E3D] dark:text-white hover:underline mt-0.5 block tabular-nums"
                  >
                    {siteData.coaching.phone}
                  </a>
                </div>
              </div>
            ) : null}

            {siteData.coaching.email ? (
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-[#1D4ED8] dark:text-[#60A5FA] mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.contact.emailLabel}
                  </p>
                  <a
                    href={`mailto:${siteData.coaching.email}`}
                    className="text-sm font-semibold text-[#0F1E3D] dark:text-white hover:underline mt-0.5 block break-all"
                  >
                    {siteData.coaching.email}
                  </a>
                </div>
              </div>
            ) : null}

            {siteData.coaching.officeHours ? (
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.contact.hoursLabel}
                  </p>
                  <p className="text-sm font-semibold text-[#0F1E3D] dark:text-white mt-0.5">
                    {siteData.coaching.officeHours}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="pt-2">
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center w-full h-11 rounded-xl bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
              >
                {t.home.openMaps}
              </a>
            </div>
          </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
          <div className="bg-white dark:bg-[#0B162C] p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
              {t.contact.socialsHeading}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-11 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-sm font-semibold text-[#0F1E3D] dark:text-white transition-colors"
                >
                  {t.contact.whatsapp}
                </a>
              ) : null}
              {instagramUrl ? (
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-11 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-sm font-semibold text-[#0F1E3D] dark:text-white transition-colors"
                >
                  {t.contact.instagram}
                </a>
              ) : null}
              {facebookUrl ? (
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-11 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-sm font-semibold text-[#0F1E3D] dark:text-white transition-colors"
                >
                  {t.contact.facebook}
                </a>
              ) : null}
              {youtubeUrl ? (
                <a
                  href={youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-11 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-sm font-semibold text-[#0F1E3D] dark:text-white transition-colors"
                >
                  {t.contact.youtube}
                </a>
              ) : null}
            </div>
          </div>
          </div>
        </div>

        {/* Validated Feedback & Rating Form */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
        <div className="bg-white dark:bg-[#0B162C] p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold text-[#0F1E3D] dark:text-white">
            {t.contact.feedbackHeading}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.contact.feedbackSubtitle}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="feedback-name"
                className="block text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 mb-1.5"
              >
                {t.contact.nameLabel}
              </label>
              <input
                id="feedback-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#09142A] text-sm text-[#0F1E3D] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="feedback-email"
                className="block text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 mb-1.5"
              >
                {t.contact.emailInputLabel}
              </label>
              <input
                id="feedback-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#09142A] text-sm text-[#0F1E3D] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 mb-1.5">
                {t.contact.ratingLabel}
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`${star} star rating`}
                    className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= rating
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-slate-300 dark:text-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="feedback-message"
                className="block text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 mb-1.5"
              >
                {t.contact.messageLabel}
              </label>
              <textarea
                id="feedback-message"
                rows={4}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#09142A] text-sm text-[#0F1E3D] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            {errorMsg ? (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {errorMsg}
              </p>
            ) : null}

            {submitted ? (
              <p
                role="status"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#0D9488] dark:text-teal-400"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{t.contact.feedbackThanks}</span>
              </p>
            ) : null}

            <div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center h-11 px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting ? t.contact.submitting : t.contact.submitFeedback}
              </button>
            </div>
          </form>
        </div>
        </div>
      </div>

      {/* Footer: Advice Coaching Classes & Created by Hariom Kumar */}
      <footer className="mt-8 border-t border-[var(--acc-border)] bg-[var(--acc-footer)] rounded-2xl py-5 text-center space-y-1">
        <p className="font-display text-xs sm:text-sm font-bold text-[var(--acc-text)] tracking-tight">
          Advice Coaching Classes
        </p>
        <p className="text-[11px] text-[var(--acc-muted)] font-medium">
          Created by <span className="text-[var(--acc-accent)] font-semibold">Hariom Kumar</span> · Website Developer
        </p>
      </footer>
    </div>
  );
}

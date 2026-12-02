import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Send, Star } from 'lucide-react';
import type { PublicFeedbackItem } from '../../types/coaching';
import {
  formatDisplayDate,
  PREDEFINED_FEEDBACK_SUGGESTIONS,
  validateFeedbackInput,
} from '../../utils/coachingLogic';
import { submitFeedbackToCloud } from '../../utils/firebaseClient';
import {
  buttonTapMotion,
  cardHoverMotion,
  chipMotion,
  headingReveal,
  sectionReveal,
  staggerContainer,
  staggerItem,
  VIEWPORT_ONCE,
} from '../../utils/motionPresets';

interface FeedbackSectionProps {
  publicFeedbacks: PublicFeedbackItem[];
}

export function FeedbackSection({ publicFeedbacks }: FeedbackSectionProps) {
  const [fullName, setFullName] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [selectedSuggestions, setSelectedSuggestions] = useState<string[]>([]);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const toggleSuggestion = (suggestion: string) => {
    setSelectedSuggestions((prev) =>
      prev.includes(suggestion)
        ? prev.filter((item) => item !== suggestion)
        : [...prev, suggestion],
    );
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const validation = validateFeedbackInput({
      fullName,
      rating,
      suggestions: selectedSuggestions,
      feedback,
    });

    if (!validation.valid || !validation.rating) {
      setErrorMsg(validation.error || 'Please enter your name and select a star rating.');
      return;
    }

    const cleanId = `fb-${crypto.randomUUID().slice(0, 16)}`;
    const payload = {
      id: cleanId,
      fullName: fullName.trim(),
      rating: validation.rating,
      suggestions: validation.suggestions || [],
      feedback: feedback.trim(),
    };

    setSubmitting(true);
    try {
      let apiSucceeded = false;
      let cloudSucceeded = false;
      let apiError: string | undefined;

      try {
        const res = await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          apiSucceeded = true;
        } else {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          apiError = data.error;
        }
      } catch {
        // Static/cloud hosting fallback handled by Firestore submission below
      }

      try {
        const cloudRes = await submitFeedbackToCloud(payload);
        if (cloudRes.ok) {
          cloudSucceeded = true;
        }
      } catch {
        // Ignore if Firestore offline and API succeeded
      }

      if (apiSucceeded || cloudSucceeded) {
        setFullName('');
        setRating(5);
        setSelectedSuggestions([]);
        setFeedback('');
        setSuccessMsg(
          'Thank you! Your rating and feedback have been submitted privately for review.',
        );
      } else {
        setErrorMsg(apiError || 'Unable to submit feedback right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const displayedStar = hoverRating ?? rating;

  return (
    <motion.section
      id="feedback"
      aria-labelledby="feedback-section-heading"
      variants={sectionReveal}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_ONCE}
      className="py-12 sm:py-16 border-b border-[#1E335C]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          <motion.div
            variants={headingReveal}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="lg:col-span-5 space-y-3"
          >
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F3D166]">
              Student &amp; Parent Feedback
            </p>
            <h2
              id="feedback-section-heading"
              className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
            >
              Rate Your Experience
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-[44ch]">
              Share a quick 1–5 star rating with just your name. Submitted feedback stays private to the coaching administration unless approved for display.
            </p>
          </motion.div>

          <motion.form
            onSubmit={handleSubmit}
            variants={staggerItem}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="lg:col-span-7 p-5 sm:p-7 rounded-2xl bg-[#0C1A35] border border-[#1E335C] space-y-5 shadow-sm"
          >
            {/* 1-5 Star Selector */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Select Star Rating *
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const active = starVal <= displayedStar;
                  return (
                    <motion.button
                      key={starVal}
                      id={`fb-star-${starVal}`}
                      type="button"
                      whileHover={{ scale: 1.18 }}
                      whileTap={{ scale: 0.86 }}
                      onClick={() => setRating(starVal)}
                      onMouseEnter={() => setHoverRating(starVal)}
                      onMouseLeave={() => setHoverRating(null)}
                      aria-label={`Rate ${starVal} star${starVal > 1 ? 's' : ''}`}
                      className="p-1.5 rounded-lg hover:bg-[#13264B] transition-colors cursor-pointer"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${
                          active ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                    </motion.button>
                  );
                })}
                <span className="ml-2 font-mono text-sm font-bold text-[#F3D166] tabular-nums">
                  {rating} / 5
                </span>
              </div>
            </div>

            {/* Name Input ONLY (No phone or email required) */}
            <div>
              <label
                htmlFor="fb-name-input"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
              >
                Your Name *
              </label>
              <input
                id="fb-name-input"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full px-3.5 py-2.5 text-sm bg-[#060E1F] border border-[#1E335C] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D4AF37] transition-colors"
              />
            </div>

            {/* Predefined Suggestions */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Quick Feedback Highlights (Optional)
              </span>
              <div className="flex flex-wrap gap-2">
                {PREDEFINED_FEEDBACK_SUGGESTIONS.map((suggestion) => {
                  const selected = selectedSuggestions.includes(suggestion);
                  return (
                    <motion.button
                      key={suggestion}
                      type="button"
                      {...chipMotion}
                      onClick={() => toggleSuggestion(suggestion)}
                      aria-pressed={selected}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                          : 'bg-[#060E1F] text-slate-200 border-[#1E335C] hover:border-[#D4AF37]/50'
                      }`}
                    >
                      {suggestion}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Optional Written Feedback */}
            <div>
              <label
                htmlFor="fb-comment-input"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
              >
                Written Feedback (Optional)
              </label>
              <textarea
                id="fb-comment-input"
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Write a message about classes, notes, or your learning experience..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#060E1F] border border-[#1E335C] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D4AF37] transition-colors"
              />
            </div>

            <AnimatePresence mode="wait">
              {errorMsg && (
                <motion.p
                  key="fb-err"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  role="alert"
                  className="text-sm font-medium text-red-400"
                >
                  {errorMsg}
                </motion.p>
              )}

              {successMsg && (
                <motion.div
                  key="fb-ok"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4 }}
                  role="status"
                  className="flex items-center gap-2 p-3 rounded-xl bg-[#060E1F] border border-[#D4AF37]/50 text-sm font-medium text-[#F3D166]"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{successMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              type="submit"
              disabled={submitting}
              {...buttonTapMotion}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-bold text-[#060E1F] bg-[#D4AF37] hover:bg-[#E5C150] disabled:opacity-60 rounded-xl transition-colors cursor-pointer shadow-lg shadow-[#D4AF37]/10"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Submitting...' : 'Submit Feedback'}</span>
            </motion.button>
          </motion.form>
        </div>

        {/* Admin-Approved Public Reviews (rendered strictly if approved) */}
        {publicFeedbacks.length > 0 && (
          <div className="space-y-4 pt-6 border-t border-[#1E335C]">
            <motion.h3
              variants={headingReveal}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              className="font-display text-xl font-bold text-white"
            >
              Approved Student Reviews
            </motion.h3>
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {publicFeedbacks.map((item) => (
                <motion.article
                  key={item.id}
                  variants={staggerItem}
                  {...cardHoverMotion}
                  className="p-5 rounded-xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors space-y-2.5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-white">{item.fullName}</span>
                    <span className="inline-flex items-center gap-0.5" aria-label={`${item.rating} stars`}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= item.rating ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                  </div>
                  {item.suggestions && item.suggestions.length > 0 && (
                    <p className="font-mono text-xs text-[#F3D166]">
                      {item.suggestions.join(' · ')}
                    </p>
                  )}
                  {item.feedback && (
                    <p className="text-sm text-slate-200 leading-relaxed">{item.feedback}</p>
                  )}
                  <p className="text-[11px] font-mono text-slate-400">
                    {formatDisplayDate(item.createdAt)}
                  </p>
                </motion.article>
              ))}
            </motion.div>
          </div>
        )}
      </div>
    </motion.section>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, X, ZoomIn } from 'lucide-react';
import type { GalleryCategory, GalleryItem } from '../../types/coaching';
import { getPublicPhotoItems } from '../../utils/coachingLogic';
import { ResilientImage } from '../ResilientImage';
import {
  cardHoverMotion,
  chipMotion,
  EASE_SMOOTH,
  headingReveal,
  modalBackdrop,
  modalCard,
  sectionReveal,
  staggerContainer,
  staggerItem,
  VIEWPORT_ONCE,
} from '../../utils/motionPresets';

interface PhotoGallerySectionProps {
  gallery: GalleryItem[];
}

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Photos',
  coaching: 'Coaching Campus',
  classroom: 'Classroom',
  activities: 'Activities',
  events: 'Events',
};

export function PhotoGallerySection({ gallery }: PhotoGallerySectionProps) {
  const photos = useMemo(() => getPublicPhotoItems(gallery), [gallery]);
  const [selectedCategory, setSelectedCategory] = useState<GalleryCategory | 'all'>('all');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const availableCategories = useMemo(() => {
    const cats = Array.from(new Set(photos.map((p) => p.category)));
    return cats;
  }, [photos]);

  const visiblePhotos = useMemo(() => {
    if (selectedCategory === 'all') return photos;
    return photos.filter((p) => p.category === selectedCategory);
  }, [photos, selectedCategory]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev + 1) % visiblePhotos.length,
        );
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + visiblePhotos.length) % visiblePhotos.length,
        );
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIdx, visiblePhotos.length]);

  if (photos.length === 0) {
    return null;
  }

  const activePhoto = lightboxIdx !== null ? visiblePhotos[lightboxIdx] : null;

  return (
    <motion.section
      id="gallery"
      aria-labelledby="photo-gallery-heading"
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
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8"
        >
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F3D166]">
              Campus &amp; Classroom
            </p>
            <h2
              id="photo-gallery-heading"
              className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
            >
              Classroom &amp; Coaching Gallery
            </h2>
          </div>

          {availableCategories.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {(['all', ...availableCategories] as const).map((cat) => (
                <motion.button
                  key={cat}
                  type="button"
                  {...chipMotion}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setLightboxIdx(null);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                      : 'bg-[#0C1A35] text-slate-200 border-[#1E335C] hover:border-[#D4AF37]/50'
                  }`}
                >
                  {CATEGORY_LABELS[cat] || cat}
                </motion.button>
              ))}
            </div>
          )}
        </motion.div>

        <motion.div
          key={selectedCategory}
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {visiblePhotos.map((item, idx) => (
            <motion.article
              key={item.id}
              variants={staggerItem}
              {...cardHoverMotion}
              className="group rounded-2xl overflow-hidden bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/50 transition-colors flex flex-col shadow-sm hover:shadow-xl hover:shadow-[#D4AF37]/5"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(idx)}
                aria-label={`View photo: ${item.title}`}
                className="relative aspect-[16/10] w-full overflow-hidden bg-[#060E1F] cursor-pointer block text-left"
              >
                <ResilientImage
                  src={item.mediaUrl}
                  alt={item.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute right-3 bottom-3 w-8 h-8 rounded-lg bg-[#060E1F]/80 border border-[#1E335C] text-[#F3D166] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 group-hover:scale-105">
                  <ZoomIn className="w-4 h-4" aria-hidden="true" />
                </span>
              </button>

              <div className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-white leading-snug group-hover:text-[#F3D166] transition-colors">
                    {item.title}
                  </h3>
                  <span className="text-[11px] font-mono text-[#F3D166] shrink-0">
                    {CATEGORY_LABELS[item.category] || item.category}
                  </span>
                </div>
                {item.caption?.trim() && (
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {item.caption}
                  </p>
                )}
              </div>
            </motion.article>
          ))}
        </motion.div>
      </div>

      {/* Animated Lightbox Modal */}
      <AnimatePresence>
        {activePhoto && (
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 bg-[#030712]/90 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activePhoto.title}
            onClick={() => setLightboxIdx(null)}
          >
            <motion.div
              variants={modalCard}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="relative max-w-4xl w-full rounded-2xl bg-[#0C1A35] border border-[#1E335C] overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-[#1E335C] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white truncate">
                    {activePhoto.title}
                  </h3>
                  {activePhoto.caption?.trim() && (
                    <p className="text-xs text-slate-300 truncate">{activePhoto.caption}</p>
                  )}
                </div>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setLightboxIdx(null)}
                  aria-label="Close photo preview"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#1E335C] text-slate-200 hover:bg-[#13264B] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </motion.button>
              </div>

              <div className="relative bg-[#060E1F] max-h-[75vh] flex items-center justify-center overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activePhoto.id}
                    src={activePhoto.mediaUrl}
                    alt={activePhoto.title}
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                    className="max-h-[75vh] w-auto max-w-full object-contain"
                  />
                </AnimatePresence>
                {visiblePhotos.length > 1 && (
                  <>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      aria-label="Previous photo"
                      onClick={() =>
                        setLightboxIdx(
                          (prev) =>
                            ((prev ?? 0) - 1 + visiblePhotos.length) % visiblePhotos.length,
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#060E1F]/85 border border-[#1E335C] text-white hover:border-[#D4AF37] flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      aria-label="Next photo"
                      onClick={() =>
                        setLightboxIdx((prev) => ((prev ?? 0) + 1) % visiblePhotos.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#060E1F]/85 border border-[#1E335C] text-white hover:border-[#D4AF37] flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" aria-hidden="true" />
                    </motion.button>
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

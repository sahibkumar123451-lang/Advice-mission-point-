import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  Play,
  PlaySquare,
  Search,
  X,
} from 'lucide-react';
import type { GalleryItem, LearningResource } from '../../types/coaching';
import {
  getPublicNoteItems,
  getPublicPdfItems,
  getPublicVideoItems,
  getYouTubeEmbedUrl,
  isClass12EnglishResource,
  normalizeSafeMediaOrExternalUrl,
  type UnifiedPdfItem,
} from '../../utils/coachingLogic';
import { ResilientImage } from '../ResilientImage';
import {
  buttonTapMotion,
  cardHoverMotion,
  chipMotion,
  headingReveal,
  modalBackdrop,
  modalCard,
  sectionReveal,
  staggerContainer,
  staggerItem,
  VIEWPORT_ONCE,
} from '../../utils/motionPresets';

interface StudyResourcesSectionProps {
  gallery: GalleryItem[];
  learningHub: LearningResource[];
}

export function StudyResourcesSection({
  gallery,
  learningHub,
}: StudyResourcesSectionProps) {
  const videos = useMemo(() => getPublicVideoItems(gallery), [gallery]);
  const pdfs = useMemo(
    () => getPublicPdfItems(gallery, learningHub),
    [gallery, learningHub],
  );
  const notes = useMemo(() => getPublicNoteItems(learningHub), [learningHub]);

  const [videoFilter, setVideoFilter] = useState('all');
  const [videoSearch, setVideoSearch] = useState('');
  const [activeVideo, setActiveVideo] = useState<GalleryItem | null>(null);

  const [pdfFilter, setPdfFilter] = useState('all');
  const [pdfSearch, setPdfSearch] = useState('');
  const [activePdf, setActivePdf] = useState<UnifiedPdfItem | null>(null);

  const [noteFilter, setNoteFilter] = useState('all');
  const [noteSearch, setNoteSearch] = useState('');
  const [activeNote, setActiveNote] = useState<LearningResource | null>(null);

  const hasClass12EnglishVideos = useMemo(
    () => videos.some((v) => isClass12EnglishResource(v)),
    [videos],
  );
  const videoClasses = useMemo(
    () =>
      Array.from(
        new Set(videos.map((v) => v.classLevel?.trim()).filter(Boolean) as string[]),
      ),
    [videos],
  );
  const filteredVideos = useMemo(() => {
    const q = videoSearch.trim().toLowerCase();
    return videos.filter((v) => {
      if (videoFilter === 'c12eng' && !isClass12EnglishResource(v)) return false;
      if (
        videoFilter !== 'all' &&
        videoFilter !== 'c12eng' &&
        (v.classLevel || '').trim() !== videoFilter
      ) {
        return false;
      }
      if (!q) return true;
      return `${v.title} ${v.caption} ${v.classLevel || ''} ${v.subject || ''} ${v.chapter || ''} ${v.topic || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [videos, videoFilter, videoSearch]);

  const hasClass12EnglishPdfs = useMemo(
    () => pdfs.some((p) => isClass12EnglishResource(p)),
    [pdfs],
  );
  const pdfClasses = useMemo(
    () =>
      Array.from(
        new Set(pdfs.map((p) => p.classLevel?.trim()).filter(Boolean) as string[]),
      ),
    [pdfs],
  );
  const filteredPdfs = useMemo(() => {
    const q = pdfSearch.trim().toLowerCase();
    return pdfs.filter((p) => {
      if (pdfFilter === 'c12eng' && !isClass12EnglishResource(p)) return false;
      if (
        pdfFilter !== 'all' &&
        pdfFilter !== 'c12eng' &&
        (p.classLevel || '').trim() !== pdfFilter
      ) {
        return false;
      }
      if (!q) return true;
      return `${p.title} ${p.description} ${p.classLevel || ''} ${p.subject || ''} ${p.chapter || ''} ${p.topic || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [pdfs, pdfFilter, pdfSearch]);

  const hasClass12EnglishNotes = useMemo(
    () => notes.some((n) => isClass12EnglishResource(n)),
    [notes],
  );
  const noteClasses = useMemo(
    () =>
      Array.from(
        new Set(notes.map((n) => n.classLevel?.trim()).filter(Boolean) as string[]),
      ),
    [notes],
  );
  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return notes.filter((n) => {
      if (noteFilter === 'c12eng' && !isClass12EnglishResource(n)) return false;
      if (
        noteFilter !== 'all' &&
        noteFilter !== 'c12eng' &&
        (n.classLevel || '').trim() !== noteFilter
      ) {
        return false;
      }
      if (!q) return true;
      return `${n.title} ${n.topicArea} ${n.summary} ${n.content} ${n.classLevel || ''} ${n.subject || ''} ${n.chapter || ''} ${n.topic || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [notes, noteFilter, noteSearch]);

  return (
    <>
      {/* 1. Video Classes Section */}
      {videos.length > 0 && (
        <motion.section
          id="videos"
          aria-labelledby="videos-section-heading"
          variants={sectionReveal}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="py-12 sm:py-16 border-b border-[#1E335C]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            <motion.div
              variants={headingReveal}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              className="flex flex-col md:flex-row md:items-end justify-between gap-4"
            >
              <div>
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F3D166]">
                  Video Lectures
                </p>
                <h2
                  id="videos-section-heading"
                  className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
                >
                  Study Videos
                </h2>
              </div>

              <div className="relative md:w-72">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={videoSearch}
                  onChange={(e) => setVideoSearch(e.target.value)}
                  placeholder="Search class, chapter, or topic..."
                  aria-label="Search study videos"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#0C1A35] border border-[#1E335C] rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:border-[#D4AF37] transition-colors"
                />
              </div>
            </motion.div>

            {(hasClass12EnglishVideos || videoClasses.length > 0) && (
              <div className="flex flex-wrap gap-2">
                <motion.button
                  type="button"
                  {...chipMotion}
                  onClick={() => setVideoFilter('all')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    videoFilter === 'all'
                      ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                      : 'bg-[#0C1A35] text-slate-200 border-[#1E335C] hover:border-[#D4AF37]/50'
                  }`}
                >
                  All Videos
                </motion.button>
                {hasClass12EnglishVideos && (
                  <motion.button
                    type="button"
                    {...chipMotion}
                    onClick={() => setVideoFilter('c12eng')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      videoFilter === 'c12eng'
                        ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                        : 'bg-[#0C1A35] text-[#F3D166] border-[#1E335C] hover:border-[#D4AF37]/60'
                    }`}
                  >
                    Class 12 English — Chapter-Wise
                  </motion.button>
                )}
                {videoClasses.map((cls) => (
                  <motion.button
                    key={cls}
                    type="button"
                    {...chipMotion}
                    onClick={() => setVideoFilter(cls)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      videoFilter === cls
                        ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                        : 'bg-[#0C1A35] text-slate-200 border-[#1E335C] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {cls}
                  </motion.button>
                ))}
              </div>
            )}

            {filteredVideos.length === 0 ? (
              <p className="text-sm text-slate-300 py-6">
                No videos match your search or filter.
              </p>
            ) : (
              <motion.div
                key={`vid-${videoFilter}-${videoSearch}`}
                variants={staggerContainer}
                initial="hidden"
                whileInView="visible"
                viewport={VIEWPORT_ONCE}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
              >
                {filteredVideos.map((vid) => {
                  const meta = [vid.classLevel, vid.subject, vid.chapter, vid.topic]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <motion.article
                      key={vid.id}
                      variants={staggerItem}
                      {...cardHoverMotion}
                      className="group rounded-2xl overflow-hidden bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/60 transition-colors flex flex-col justify-between shadow-sm hover:shadow-xl hover:shadow-[#D4AF37]/5"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveVideo(vid)}
                        aria-label={`Play video: ${vid.title}`}
                        className="relative aspect-video w-full overflow-hidden bg-[#060E1F] cursor-pointer block"
                      >
                        {vid.thumbnailUrl?.trim() ? (
                          <ResilientImage
                            src={vid.thumbnailUrl}
                            alt={vid.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#091329] to-[#13264B]">
                            <PlaySquare className="w-12 h-12 text-[#D4AF37]/80 transition-transform duration-300 group-hover:scale-105" aria-hidden="true" />
                          </div>
                        )}
                        <span className="absolute inset-0 flex items-center justify-center bg-[#060E1F]/35 group-hover:bg-[#060E1F]/20 transition-colors">
                          <span className="w-12 h-12 rounded-full bg-[#D4AF37] text-[#060E1F] flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:scale-110">
                            <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                          </span>
                        </span>
                      </button>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          {meta && (
                            <p className="font-mono text-[11px] font-semibold text-[#F3D166]">
                              {meta}
                            </p>
                          )}
                          <h3 className="text-base font-bold text-white leading-snug group-hover:text-[#F3D166] transition-colors">
                            {vid.title}
                          </h3>
                          {vid.caption?.trim() && (
                            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-2">
                              {vid.caption}
                            </p>
                          )}
                        </div>

                        <motion.button
                          type="button"
                          whileHover={{ x: 3 }}
                          whileTap={{ scale: 0.96 }}
                          onClick={() => setActiveVideo(vid)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F3D166] hover:text-white cursor-pointer self-start"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Watch Video</span>
                        </motion.button>
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>
            )}
          </div>
        </motion.section>
      )}

      {/* 2. Study PDFs Section */}
      {pdfs.length > 0 && (
        <motion.section
          id="pdfs"
          aria-labelledby="pdfs-section-heading"
          variants={sectionReveal}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="py-12 sm:py-16 border-b border-[#1E335C]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            <motion.div
              variants={headingReveal}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              className="flex flex-col md:flex-row md:items-end justify-between gap-4"
            >
              <div>
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F3D166]">
                  Downloadable Material
                </p>
                <h2
                  id="pdfs-section-heading"
                  className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
                >
                  Study PDFs &amp; Worksheets
                </h2>
              </div>

              <div className="relative md:w-72">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={pdfSearch}
                  onChange={(e) => setPdfSearch(e.target.value)}
                  placeholder="Search PDFs or chapters..."
                  aria-label="Search study PDFs"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#0C1A35] border border-[#1E335C] rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:border-[#D4AF37] transition-colors"
                />
              </div>
            </motion.div>

            {(hasClass12EnglishPdfs || pdfClasses.length > 0) && (
              <div className="flex flex-wrap gap-2">
                <motion.button
                  type="button"
                  {...chipMotion}
                  onClick={() => setPdfFilter('all')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    pdfFilter === 'all'
                      ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                      : 'bg-[#0C1A35] text-slate-200 border-[#1E335C] hover:border-[#D4AF37]/50'
                  }`}
                >
                  All PDFs
                </motion.button>
                {hasClass12EnglishPdfs && (
                  <motion.button
                    type="button"
                    {...chipMotion}
                    onClick={() => setPdfFilter('c12eng')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      pdfFilter === 'c12eng'
                        ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                        : 'bg-[#0C1A35] text-[#F3D166] border-[#1E335C] hover:border-[#D4AF37]/60'
                    }`}
                  >
                    Class 12 English — Chapter-Wise
                  </motion.button>
                )}
                {pdfClasses.map((cls) => (
                  <motion.button
                    key={cls}
                    type="button"
                    {...chipMotion}
                    onClick={() => setPdfFilter(cls)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      pdfFilter === cls
                        ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                        : 'bg-[#0C1A35] text-slate-200 border-[#1E335C] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {cls}
                  </motion.button>
                ))}
              </div>
            )}

            {filteredPdfs.length === 0 ? (
              <p className="text-sm text-slate-300 py-6">
                No PDFs match your search or filter.
              </p>
            ) : (
              <motion.div
                key={`pdf-${pdfFilter}-${pdfSearch}`}
                variants={staggerContainer}
                initial="hidden"
                whileInView="visible"
                viewport={VIEWPORT_ONCE}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
              >
                {filteredPdfs.map((pdf) => {
                  const safeUrl = normalizeSafeMediaOrExternalUrl(pdf.pdfUrl);
                  const meta = [pdf.classLevel, pdf.subject, pdf.chapter, pdf.topic]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <motion.article
                      key={`${pdf.source}-${pdf.id}`}
                      variants={staggerItem}
                      {...cardHoverMotion}
                      className="group p-5 rounded-2xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/60 transition-colors flex flex-col justify-between gap-4 shadow-sm hover:shadow-xl hover:shadow-[#D4AF37]/5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-lg bg-[#060E1F] border border-[#1E335C] group-hover:border-[#D4AF37]/50 text-[#D4AF37] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                            <FileText className="w-5 h-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            {meta && (
                              <p className="font-mono text-[11px] font-semibold text-[#F3D166]">
                                {meta}
                              </p>
                            )}
                            <h3 className="text-base font-bold text-white leading-snug group-hover:text-[#F3D166] transition-colors">
                              {pdf.title}
                            </h3>
                          </div>
                        </div>

                        {pdf.description?.trim() && (
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                            {pdf.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1E335C]">
                        <motion.button
                          type="button"
                          {...buttonTapMotion}
                          onClick={() => setActivePdf(pdf)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#060E1F] bg-[#D4AF37] hover:bg-[#E5C150] rounded-lg transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>View PDF</span>
                        </motion.button>
                        {safeUrl && (
                          <motion.a
                            {...buttonTapMotion}
                            href={safeUrl}
                            download={pdf.pdfName || `${pdf.title}.pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#060E1F] hover:bg-[#13264B] border border-[#1E335C] rounded-lg transition-colors"
                          >
                            <Download className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                            <span>Download</span>
                          </motion.a>
                        )}
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>
            )}
          </div>
        </motion.section>
      )}

      {/* 3. Chapter-Wise Notes Section */}
      {notes.length > 0 && (
        <motion.section
          id="notes"
          aria-labelledby="notes-section-heading"
          variants={sectionReveal}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="py-12 sm:py-16 border-b border-[#1E335C]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            <motion.div
              variants={headingReveal}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              className="flex flex-col md:flex-row md:items-end justify-between gap-4"
            >
              <div>
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F3D166]">
                  Chapter-Wise Revision
                </p>
                <h2
                  id="notes-section-heading"
                  className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
                >
                  Study Notes &amp; Class 12 English Guides
                </h2>
              </div>

              <div className="relative md:w-80">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  placeholder="Search notes, chapters, topics..."
                  aria-label="Search study notes"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#0C1A35] border border-[#1E335C] rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:border-[#D4AF37] transition-colors"
                />
              </div>
            </motion.div>

            {(hasClass12EnglishNotes || noteClasses.length > 0) && (
              <div className="flex flex-wrap gap-2">
                <motion.button
                  type="button"
                  {...chipMotion}
                  onClick={() => setNoteFilter('all')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    noteFilter === 'all'
                      ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                      : 'bg-[#0C1A35] text-slate-200 border-[#1E335C] hover:border-[#D4AF37]/50'
                  }`}
                >
                  All Notes
                </motion.button>
                {hasClass12EnglishNotes && (
                  <motion.button
                    type="button"
                    {...chipMotion}
                    onClick={() => setNoteFilter('c12eng')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      noteFilter === 'c12eng'
                        ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                        : 'bg-[#0C1A35] text-[#F3D166] border-[#1E335C] hover:border-[#D4AF37]/60'
                    }`}
                  >
                    Class 12 English — Chapter-Wise
                  </motion.button>
                )}
                {noteClasses.map((cls) => (
                  <motion.button
                    key={cls}
                    type="button"
                    {...chipMotion}
                    onClick={() => setNoteFilter(cls)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      noteFilter === cls
                        ? 'bg-[#D4AF37] text-[#060E1F] border-[#D4AF37]'
                        : 'bg-[#0C1A35] text-slate-200 border-[#1E335C] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {cls}
                  </motion.button>
                ))}
              </div>
            )}

            {filteredNotes.length === 0 ? (
              <p className="text-sm text-slate-300 py-6">
                No study notes match your search or filter.
              </p>
            ) : (
              <motion.div
                key={`note-${noteFilter}-${noteSearch}`}
                variants={staggerContainer}
                initial="hidden"
                whileInView="visible"
                viewport={VIEWPORT_ONCE}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
              >
                {filteredNotes.map((note) => {
                  const meta = [
                    note.classLevel,
                    note.subject || note.topicArea,
                    note.chapter,
                    note.topic,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  const safeNotePdf = note.pdfUrl
                    ? normalizeSafeMediaOrExternalUrl(note.pdfUrl)
                    : '';
                  return (
                    <motion.article
                      key={note.id}
                      variants={staggerItem}
                      {...cardHoverMotion}
                      className="group p-5 rounded-2xl bg-[#0C1A35] border border-[#1E335C] hover:border-[#D4AF37]/60 transition-colors flex flex-col justify-between gap-4 shadow-sm hover:shadow-xl hover:shadow-[#D4AF37]/5"
                    >
                      <div className="space-y-2">
                        {meta && (
                          <p className="font-mono text-[11px] font-semibold text-[#F3D166]">
                            {meta}
                          </p>
                        )}
                        <h3 className="text-base sm:text-lg font-bold text-white leading-snug group-hover:text-[#F3D166] transition-colors">
                          {note.title}
                        </h3>
                        {note.summary?.trim() && (
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-3">
                            {note.summary}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1E335C]">
                        <div className="flex flex-wrap items-center gap-2">
                          <motion.button
                            type="button"
                            {...buttonTapMotion}
                            onClick={() => setActiveNote(note)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#060E1F] bg-[#D4AF37] hover:bg-[#E5C150] rounded-lg transition-colors cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Read Notes</span>
                          </motion.button>
                          {safeNotePdf && (
                            <motion.a
                              {...buttonTapMotion}
                              href={safeNotePdf}
                              download={note.pdfName || `${note.title}.pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#060E1F] hover:bg-[#13264B] border border-[#1E335C] rounded-lg transition-colors"
                            >
                              <Download className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                              <span>PDF</span>
                            </motion.a>
                          )}
                        </div>
                        {note.languageNote && (
                          <span className="text-[11px] text-slate-400">{note.languageNote}</span>
                        )}
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>
            )}
          </div>
        </motion.section>
      )}

      {/* Animated Video Player Modal */}
      <AnimatePresence>
        {activeVideo && (
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 bg-[#030712]/90 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activeVideo.title}
            onClick={() => setActiveVideo(null)}
          >
            <motion.div
              variants={modalCard}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="w-full max-w-4xl rounded-2xl bg-[#0C1A35] border border-[#1E335C] overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-[#1E335C] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white truncate">
                    {activeVideo.title}
                  </h3>
                  {(activeVideo.classLevel || activeVideo.subject || activeVideo.chapter) && (
                    <p className="text-xs text-[#F3D166] truncate">
                      {[activeVideo.classLevel, activeVideo.subject, activeVideo.chapter, activeVideo.topic]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setActiveVideo(null)}
                  aria-label="Close video player"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#1E335C] text-slate-200 hover:bg-[#13264B] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </motion.button>
              </div>

              <div className="aspect-video w-full bg-[#060E1F]">
                {(() => {
                  const embedUrl = getYouTubeEmbedUrl(activeVideo.mediaUrl);
                  if (embedUrl) {
                    return (
                      <iframe
                        src={embedUrl}
                        title={activeVideo.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    );
                  }
                  return (
                    <video
                      src={activeVideo.mediaUrl}
                      controls
                      autoPlay
                      playsInline
                      className="w-full h-full"
                    />
                  );
                })()}
              </div>

              {activeVideo.caption?.trim() && (
                <p className="p-4 text-sm text-slate-200 border-t border-[#1E335C]">
                  {activeVideo.caption}
                </p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Animated PDF Reader Modal */}
      <AnimatePresence>
        {activePdf && (
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 bg-[#030712]/90 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activePdf.title}
            onClick={() => setActivePdf(null)}
          >
            <motion.div
              variants={modalCard}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="w-full max-w-4xl h-[85vh] rounded-2xl bg-[#0C1A35] border border-[#1E335C] overflow-hidden shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-[#1E335C] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white truncate">
                    {activePdf.title}
                  </h3>
                  {(activePdf.classLevel || activePdf.subject || activePdf.chapter) && (
                    <p className="text-xs text-[#F3D166] truncate">
                      {[activePdf.classLevel, activePdf.subject, activePdf.chapter, activePdf.topic]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <motion.a
                    {...buttonTapMotion}
                    href={normalizeSafeMediaOrExternalUrl(activePdf.pdfUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#060E1F] bg-[#D4AF37] hover:bg-[#E5C150] rounded-lg"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open File</span>
                  </motion.a>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => setActivePdf(null)}
                    aria-label="Close PDF viewer"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#1E335C] text-slate-200 hover:bg-[#13264B] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </motion.button>
                </div>
              </div>

              <div className="flex-1 bg-[#060E1F]">
                <iframe
                  src={normalizeSafeMediaOrExternalUrl(activePdf.pdfUrl)}
                  title={activePdf.title}
                  className="w-full h-full border-0"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Animated Study Note Reader Modal */}
      <AnimatePresence>
        {activeNote && (
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 bg-[#030712]/90 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activeNote.title}
            onClick={() => setActiveNote(null)}
          >
            <motion.div
              variants={modalCard}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="w-full max-w-3xl max-h-[88vh] rounded-2xl bg-[#0C1A35] border border-[#1E335C] overflow-hidden shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-[#1E335C] flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="font-mono text-xs font-semibold text-[#F3D166]">
                    {[
                      activeNote.classLevel,
                      activeNote.subject || activeNote.topicArea,
                      activeNote.chapter,
                      activeNote.topic,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                    {activeNote.title}
                  </h3>
                </div>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setActiveNote(null)}
                  aria-label="Close study note"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#1E335C] text-slate-200 hover:bg-[#13264B] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </motion.button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {activeNote.summary?.trim() && (
                  <p className="text-sm sm:text-base font-medium text-[#F3D166] leading-relaxed">
                    {activeNote.summary}
                  </p>
                )}

                {activeNote.content?.trim() && (
                  <div className="text-sm sm:text-base text-slate-200 leading-relaxed whitespace-pre-line">
                    {activeNote.content}
                  </div>
                )}

                {activeNote.keyFormulas.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#060E1F] border border-[#1E335C] space-y-2">
                    <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#F3D166]">
                      Key Points &amp; Formulas
                    </h4>
                    <ul className="space-y-1.5 text-sm text-slate-200 font-mono">
                      {activeNote.keyFormulas.map((formula, idx) => (
                        <li key={idx}>• {formula}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeNote.pdfUrl && (
                  <div className="pt-2 flex flex-wrap gap-3">
                    <motion.a
                      {...buttonTapMotion}
                      href={normalizeSafeMediaOrExternalUrl(activeNote.pdfUrl)}
                      download={activeNote.pdfName || `${activeNote.title}.pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#060E1F] bg-[#D4AF37] hover:bg-[#E5C150] rounded-lg"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Download Attached PDF</span>
                    </motion.a>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

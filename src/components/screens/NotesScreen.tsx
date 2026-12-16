import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  PenLine,
  Plus,
  ScanText,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GalleryItem, SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import type { SelfNoteDocument } from '../../utils/selfNotesLogic';
import { clampZoom, zoomInStep, zoomOutStep } from '../../utils/selfNotesLogic';
import type { UnifiedPdfItem } from '../../utils/coachingLogic';
import { normalizeSafeMediaOrExternalUrl } from '../../utils/coachingLogic';
import { filterAndSortPdfs } from '../../utils/studyFilters';
import { ResilientImage } from '../ResilientImage';
import { NoteOcrModal } from '../notes/NoteOcrModal';
import { SavedCopiesLibrary } from '../notes/SavedCopiesLibrary';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

interface NotesScreenProps {
  siteData: SiteData;
  selfNotes: SelfNoteDocument[];
  t: TranslationBundle;
  initialSubView?: NotesSubView;
  onOpenSelfNote: (noteId?: string) => void;
  onReadSelfNote: (noteId: string) => void;
  onCreateNewSelfNote: () => void;
  onCreateSelfNoteWithText?: (title: string, text: string) => void;
  onToggleFavoriteNote: (noteId: string) => void;
  onRenameSelfNote: (noteId: string, newTitle: string) => void;
  onDuplicateSelfNote: (noteId: string) => void;
  onTrashSelfNote: (noteId: string) => void;
  onRestoreSelfNote: (noteId: string) => void;
  onDeleteSelfNote: (noteId: string) => void;
  onNavigate?: (screen: any) => void;
}

export type NotesSubView = 'menu' | 'pdf' | 'photo' | 'mynotes';

export function NotesScreen({
  siteData,
  selfNotes,
  t,
  initialSubView = 'menu',
  onOpenSelfNote,
  onReadSelfNote,
  onCreateNewSelfNote,
  onCreateSelfNoteWithText,
  onToggleFavoriteNote,
  onRenameSelfNote,
  onDuplicateSelfNote,
  onTrashSelfNote,
  onRestoreSelfNote,
  onDeleteSelfNote,
}: NotesScreenProps) {
  const [subView, setSubView] = useState<NotesSubView>(initialSubView);
  const [searchQuery, setSearchQuery] = useState('');
  const [activePhoto, setActivePhoto] = useState<GalleryItem | null>(null);
  const [activePdf, setActivePdf] = useState<UnifiedPdfItem | null>(null);
  const [pdfZoom, setPdfZoom] = useState(1);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [isOcrOpen, setIsOcrOpen] = useState(false);
  const [ocrSeedImageUrl, setOcrSeedImageUrl] = useState('');
  const [ocrSeedTitle, setOcrSeedTitle] = useState('');

  const openOcrModal = (seedImageUrl = '', seedTitle = '') => {
    setOcrSeedImageUrl(seedImageUrl);
    setOcrSeedTitle(seedTitle);
    setIsOcrOpen(true);
  };

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);

  const openInlinePdf = (item: UnifiedPdfItem) => {
    setPdfZoom(1);
    setFrameLoaded(false);
    setActivePdf(item);
  };

  const activeSafePdfUrl = activePdf
    ? normalizeSafeMediaOrExternalUrl(activePdf.pdfUrl)
    : '';
  const isDataPdf = activeSafePdfUrl.startsWith('data:application/pdf');

  const activeCopiesCount = useMemo(
    () => selfNotes.filter((n) => !n.isTrashed).length,
    [selfNotes],
  );

  const pdfItems = useMemo(
    () => filterAndSortPdfs(siteData.gallery || [], siteData.learningHub || [], searchQuery, false),
    [siteData.gallery, siteData.learningHub, searchQuery],
  );

  const photoNotesList = useMemo(() => {
    const list = siteData.gallery || [];
    return list.filter(
      (g) => g.mediaType === 'image' && (searchQuery === '' || g.title.toLowerCase().includes(searchQuery.toLowerCase())),
    );
  }, [siteData.gallery, searchQuery]);

  return (
    <div className="min-h-screen bg-[var(--acc-bg)] text-[var(--acc-text)] flex flex-col justify-between selection:bg-[#38BDF8]/30 pb-20">
      <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
        
        {/* Header with Back button when inside sub-views */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[var(--acc-border)]">
          <div className="space-y-1">
            {subView !== 'menu' && (
              <button
                type="button"
                onClick={() => setSubView('menu')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--acc-accent)] hover:underline mb-2 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Notes Menu</span>
              </button>
            )}
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--acc-text)]">
              {subView === 'menu' && t.notes.title}
              {subView === 'pdf' && 'PDF Notes & Handouts'}
              {subView === 'photo' && 'Photo Notes & Board Diagrams'}
              {subView === 'mynotes' && 'Saved Copies Library'}
            </h1>
            <p className="text-sm text-[var(--acc-muted)]">
              {subView === 'menu' && t.notes.subtitle}
              {subView === 'pdf' && 'Browse and read coaching PDF study materials'}
              {subView === 'photo' && 'Inspect classroom board captures and study photos'}
              {subView === 'mynotes' && 'Search, organize, read, duplicate, and edit your digital copies'}
            </p>
          </div>
        </header>

        {/* 1. Main Menu View: 4 Professional Boxes (PDF Notes, Photo Notes, My Notes, Create Notes) */}
        {subView === 'menu' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {/* PDF Notes */}
            <button
              type="button"
              onClick={() => setSubView('pdf')}
              className="p-6 rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] hover:border-[#38BDF8]/50 text-left transition-all cursor-pointer shadow-lg flex items-center gap-5 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-teal-600/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shrink-0 group-hover:scale-110 transition-transform">
                <FileText className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[var(--acc-text)]">PDF Notes</h2>
                <p className="text-xs text-[var(--acc-muted)]">Access chapter study PDFs and handouts</p>
              </div>
            </button>

            {/* Photo Notes */}
            <button
              type="button"
              onClick={() => setSubView('photo')}
              className="p-6 rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] hover:border-[#38BDF8]/50 text-left transition-all cursor-pointer shadow-lg flex items-center gap-5 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-[#38BDF8] shrink-0 group-hover:scale-110 transition-transform">
                <ImageIcon className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[var(--acc-text)]">Photo Notes</h2>
                <p className="text-xs text-[var(--acc-muted)]">View whiteboard diagrams and book captures</p>
              </div>
            </button>

            {/* My Notes */}
            <button
              type="button"
              onClick={() => setSubView('mynotes')}
              className="p-6 rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] hover:border-[#38BDF8]/50 text-left transition-all cursor-pointer shadow-lg flex items-center gap-5 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0 group-hover:scale-110 transition-transform">
                <PenLine className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[var(--acc-text)]">My Notes</h2>
                <p className="text-xs text-[var(--acc-muted)]">{activeCopiesCount} saved copies (Open, Read & Edit)</p>
              </div>
            </button>

            {/* Create Notes */}
            <button
              type="button"
              onClick={onCreateNewSelfNote}
              className="p-6 rounded-3xl border border-[var(--acc-border)] bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] hover:border-[#38BDF8]/50 text-left transition-all cursor-pointer shadow-lg flex items-center gap-5 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-600/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 group-hover:scale-110 transition-transform">
                <Plus className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[var(--acc-text)]">Create Notes</h2>
                <p className="text-xs text-[var(--acc-muted)]">Open digital notebook to write new copy</p>
              </div>
            </button>

            {/* Scan Photo to Notes (OCR) */}
            <button
              type="button"
              onClick={() => openOcrModal()}
              className="sm:col-span-2 p-6 rounded-3xl border border-sky-400/35 bg-gradient-to-r from-[var(--acc-card)] to-sky-950/30 hover:border-cyan-400/70 text-left transition-all cursor-pointer shadow-lg flex items-center justify-between gap-4 group"
            >
              <div className="flex items-center gap-5">
                <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0 group-hover:scale-110 transition-transform">
                  <ScanText className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-[var(--acc-text)]">
                    Scan Photo (OCR)
                  </h2>
                  <p className="text-xs text-[var(--acc-muted)]">
                    Capture or upload textbook/board photo and convert text directly into Self Notes
                  </p>
                </div>
              </div>
              <span className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-xs font-semibold text-sky-300 shrink-0">
                Open OCR
              </span>
            </button>
          </div>
        )}

        {/* 2. PDF Notes Sub-View */}
        {subView === 'pdf' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search PDF notes..."
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-sm text-[var(--acc-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {pdfItems.length === 0 ? (
              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-8 text-center text-sm text-[var(--acc-muted)]">
                No PDF notes found.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pdfItems.map((item) => {
                  const pdfUrl = normalizeSafeMediaOrExternalUrl(item.pdfUrl);
                  return (
                    <article key={item.id} className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-5 flex flex-col justify-between gap-4">
                      <div>
                        <p className="text-xs text-blue-300">{[item.classLevel, item.subject, item.chapter].filter(Boolean).join(' · ')}</p>
                        <h3 className="mt-1 font-display text-base font-bold text-[var(--acc-text)]">{item.title}</h3>
                      </div>
                      <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                        <span className="text-xs text-[var(--acc-muted)] truncate max-w-[180px]">
                          {item.pdfName || 'PDF Document'}
                        </span>
                        {pdfUrl ? (
                          <button
                            type="button"
                            onClick={() => openInlinePdf(item)}
                            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Open PDF</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Unavailable</span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3. Photo Notes Sub-View */}
        {subView === 'photo' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search photo notes..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-sm text-[var(--acc-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                type="button"
                onClick={() => openOcrModal()}
                className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                <ScanText className="w-4 h-4" aria-hidden="true" />
                <span>Scan Photo (OCR)</span>
              </button>
            </div>
            {photoNotesList.length === 0 ? (
              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-8 text-center text-sm text-[var(--acc-muted)]">
                No photo notes found.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {photoNotesList.map((photo) => (
                  <article key={photo.id} className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] overflow-hidden flex flex-col">
                    <div
                      onClick={() => setActivePhoto(photo)}
                      className="aspect-[4/3] bg-slate-900 overflow-hidden cursor-pointer"
                    >
                      <ResilientImage src={photo.mediaUrl} alt={photo.title} className="w-full h-full object-cover hover:scale-105 transition-transform" />
                    </div>
                    <div className="p-4">
                      <h3 className="font-display text-sm font-bold text-[var(--acc-text)] line-clamp-1">{photo.title}</h3>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. My Notes / Saved Copies Sub-View */}
        {subView === 'mynotes' && (
          <SavedCopiesLibrary
            notes={selfNotes}
            untitledLabel={t.editor.untitled}
            placeholderPreview={t.editor.canvasPlaceholder}
            onCreateNewCopy={onCreateNewSelfNote}
            onOpenCopy={(id) => onOpenSelfNote(id)}
            onReadCopy={(id) => onReadSelfNote(id)}
            onToggleFavorite={onToggleFavoriteNote}
            onRenameCopy={onRenameSelfNote}
            onDuplicateCopy={onDuplicateSelfNote}
            onTrashCopy={onTrashSelfNote}
            onRestoreCopy={onRestoreSelfNote}
            onDeleteForever={onDeleteSelfNote}
          />
        )}

      </div>

      {/* Photo Preview Modal */}
      {activePhoto &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setActivePhoto(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[var(--acc-bg)] border border-blue-500/30 overflow-hidden shadow-2xl text-[var(--acc-text)]"
            >
              <div className="px-5 py-3 border-b border-[var(--acc-border)] flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[var(--acc-text)] truncate">
                  {activePhoto.title}
                </h3>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const photoToScan = activePhoto;
                      setActivePhoto(null);
                      openOcrModal(photoToScan.mediaUrl, photoToScan.title);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    <ScanText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Scan OCR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePhoto(null)}
                    aria-label="Close photo preview"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--acc-muted)] hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="p-4 flex-1 flex items-center justify-center bg-slate-950">
                <img
                  src={normalizeSafeMediaOrExternalUrl(activePhoto.mediaUrl)}
                  alt={activePhoto.title}
                  className="max-h-[75vh] w-auto object-contain rounded-lg"
                />
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Inline Scroll & Zoom PDF Reader Modal */}
      {activePdf &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
            onClick={() => setActivePdf(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={activePdf.title}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-5xl h-[90dvh] flex flex-col rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-bg)] overflow-hidden shadow-2xl text-[var(--acc-text)]"
            >
              <div className="px-4 py-3 border-b border-[var(--acc-border)] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-sm sm:text-base font-bold text-[var(--acc-text)] truncate">
                    {activePdf.title}
                  </h3>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPdfZoom((z) => zoomOutStep(z))}
                    aria-label={t.editor.zoomOut}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--acc-border)] text-[var(--acc-text)] cursor-pointer"
                  >
                    <ZoomOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfZoom(1)}
                    className="h-9 px-2.5 rounded-lg border border-[var(--acc-border)] text-xs font-mono tabular-nums text-[var(--acc-text)] cursor-pointer"
                  >
                    {Math.round(clampZoom(pdfZoom) * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfZoom((z) => zoomInStep(z))}
                    aria-label={t.editor.zoomIn}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--acc-border)] text-[var(--acc-text)] cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4" aria-hidden="true" />
                  </button>

                  {activeSafePdfUrl ? (
                    <a
                      href={activeSafePdfUrl}
                      download={activePdf.pdfName || `${activePdf.title}.pdf`}
                      aria-label={t.pdf.downloadPdf}
                      title={t.pdf.downloadPdf}
                      className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--acc-border)] text-[var(--acc-text)]"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                    </a>
                  ) : null}

                  {activeSafePdfUrl && !isDataPdf ? (
                    <a
                      href={activeSafePdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t.pdf.openExternal}
                      title={t.pdf.openExternal}
                      className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--acc-border)] text-[var(--acc-text)]"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setActivePdf(null)}
                    aria-label={t.pdf.closeViewer}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--acc-muted)] hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {!frameLoaded ? <GreyMovingLineLoader /> : null}

              <div className="flex-1 overflow-auto bg-slate-950 p-2 sm:p-4">
                <div
                  style={{
                    width: `${Math.round(clampZoom(pdfZoom) * 100)}%`,
                    minWidth: '100%',
                    height: `${Math.round(clampZoom(pdfZoom) * 100)}%`,
                    minHeight: '100%',
                  }}
                >
                  <iframe
                    src={`${activeSafePdfUrl}#toolbar=0&navpanes=0`}
                    title={activePdf.title}
                    onLoad={() => setFrameLoaded(true)}
                    className="w-full h-full min-h-[68vh] rounded-xl border border-[var(--acc-border)] bg-white"
                  />
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      <NoteOcrModal
        isOpen={isOcrOpen}
        mode="create"
        initialImageUrl={ocrSeedImageUrl}
        initialTitle={ocrSeedTitle}
        onClose={() => setIsOcrOpen(false)}
        onApplyText={(text, title) => {
          setIsOcrOpen(false);
          onCreateSelfNoteWithText?.(title, text);
        }}
      />

      {/* Footer: Developed by Hariom Kumar */}
      <footer className="mt-12 border-t border-[var(--acc-border)] bg-[var(--acc-footer)] py-6 text-center space-y-1.5">
        <p className="font-display text-sm font-bold text-[var(--acc-text)] tracking-tight">
          Advice Coaching Classes
        </p>
        <p className="text-xs text-[var(--acc-muted)] font-medium">
          Developed by <span className="text-[#38BDF8] font-semibold">Hariom Kumar</span>
        </p>
      </footer>
    </div>
  );
}

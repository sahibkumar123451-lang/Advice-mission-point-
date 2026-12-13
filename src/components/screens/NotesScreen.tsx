import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  FileText,
  Image as ImageIcon,
  PenLine,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { GalleryItem, SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import type { SelfNoteDocument } from '../../utils/selfNotesLogic';
import { normalizeSafeMediaOrExternalUrl } from '../../utils/coachingLogic';
import { filterAndSortPdfs } from '../../utils/studyFilters';
import { ResilientImage } from '../ResilientImage';
import { SavedCopiesLibrary } from '../notes/SavedCopiesLibrary';

interface NotesScreenProps {
  siteData: SiteData;
  selfNotes: SelfNoteDocument[];
  t: TranslationBundle;
  initialSubView?: NotesSubView;
  onOpenSelfNote: (noteId?: string) => void;
  onReadSelfNote: (noteId: string) => void;
  onCreateNewSelfNote: () => void;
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

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);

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
                      <div className="pt-3 border-t border-white/15 flex justify-end">
                        <a
                          href={pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Open PDF</span>
                        </a>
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
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search photo notes..."
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-sm text-[var(--acc-text)] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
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
      {activePhoto && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setActivePhoto(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[var(--acc-bg)] border border-blue-500/30 overflow-hidden shadow-2xl text-[var(--acc-text)]">
            <div className="px-5 py-3 border-b border-[var(--acc-border)] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[var(--acc-text)]">{activePhoto.title}</h3>
              <button type="button" onClick={() => setActivePhoto(null)} className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--acc-muted)] hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 flex items-center justify-center bg-slate-950">
              <img src={normalizeSafeMediaOrExternalUrl(activePhoto.mediaUrl)} alt={activePhoto.title} className="max-h-[75vh] w-auto object-contain rounded-lg" />
            </div>
          </div>
        </div>
      )}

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

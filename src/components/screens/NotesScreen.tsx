import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  FileText,
  Image as ImageIcon,
  PenLine,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { GalleryItem, SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import type { SelfNoteDocument } from '../../utils/selfNotesLogic';
import {
  formatDisplayDate,
  normalizeSafeMediaOrExternalUrl,
} from '../../utils/coachingLogic';
import { filterAndSortPdfs } from '../../utils/studyFilters';
import { ResilientImage } from '../ResilientImage';

interface NotesScreenProps {
  siteData: SiteData;
  selfNotes: SelfNoteDocument[];
  t: TranslationBundle;
  onOpenSelfNote: (noteId?: string) => void;
  onCreateNewSelfNote: () => void;
  onDeleteSelfNote: (noteId: string) => void;
  onNavigate?: (screen: any) => void;
}

type NotesSubView = 'menu' | 'pdf' | 'photo' | 'mynotes';

export function NotesScreen({
  siteData,
  selfNotes,
  t,
  onOpenSelfNote,
  onCreateNewSelfNote,
  onDeleteSelfNote,
}: NotesScreenProps) {
  const [subView, setSubView] = useState<NotesSubView>('menu');
  const [searchQuery, setSearchQuery] = useState('');
  const [activePhoto, setActivePhoto] = useState<GalleryItem | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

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
    <div className="min-h-screen bg-[#09142A] text-white flex flex-col justify-between selection:bg-blue-600/30 pb-20">
      <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
        
        {/* Header with Back button when inside sub-views */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/10">
          <div className="space-y-1">
            {subView !== 'menu' && (
              <button
                type="button"
                onClick={() => setSubView('menu')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 hover:text-white mb-2 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Notes Menu</span>
              </button>
            )}
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {subView === 'menu' && t.notes.title}
              {subView === 'pdf' && 'PDF Notes & Handouts'}
              {subView === 'photo' && 'Photo Notes & Board Diagrams'}
              {subView === 'mynotes' && 'My Saved Notes'}
            </h1>
            <p className="text-sm text-blue-300">
              {subView === 'menu' && t.notes.subtitle}
              {subView === 'pdf' && 'Browse and read coaching PDF study materials'}
              {subView === 'photo' && 'Inspect classroom board captures and study photos'}
              {subView === 'mynotes' && 'View, open, and edit your personal created notes'}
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
              className="p-6 rounded-3xl border border-blue-500/30 bg-gradient-to-br from-[#122245] to-[#0A152E] hover:border-blue-400 text-left transition-all cursor-pointer shadow-lg flex items-center gap-5 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-teal-600/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shrink-0 group-hover:scale-110 transition-transform">
                <FileText className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-white">PDF Notes</h2>
                <p className="text-xs text-slate-300">Access chapter study PDFs and handouts</p>
              </div>
            </button>

            {/* Photo Notes */}
            <button
              type="button"
              onClick={() => setSubView('photo')}
              className="p-6 rounded-3xl border border-blue-500/30 bg-gradient-to-br from-[#122245] to-[#0A152E] hover:border-blue-400 text-left transition-all cursor-pointer shadow-lg flex items-center gap-5 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0 group-hover:scale-110 transition-transform">
                <ImageIcon className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-white">Photo Notes</h2>
                <p className="text-xs text-slate-300">View whiteboard diagrams and book captures</p>
              </div>
            </button>

            {/* My Notes */}
            <button
              type="button"
              onClick={() => setSubView('mynotes')}
              className="p-6 rounded-3xl border border-blue-500/30 bg-gradient-to-br from-[#122245] to-[#0A152E] hover:border-blue-400 text-left transition-all cursor-pointer shadow-lg flex items-center gap-5 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0 group-hover:scale-110 transition-transform">
                <PenLine className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-white">My Notes</h2>
                <p className="text-xs text-slate-300">{selfNotes.length} saved notes (Open & Edit)</p>
              </div>
            </button>

            {/* Create Notes */}
            <button
              type="button"
              onClick={onCreateNewSelfNote}
              className="p-6 rounded-3xl border border-blue-500/30 bg-gradient-to-br from-[#122245] to-[#0A152E] hover:border-blue-400 text-left transition-all cursor-pointer shadow-lg flex items-center gap-5 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-600/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 group-hover:scale-110 transition-transform">
                <Plus className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-white">Create Notes</h2>
                <p className="text-xs text-slate-300">Open digital notebook to write new note</p>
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
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-white/10 bg-[#122245] text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {pdfItems.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#122245] p-8 text-center text-sm text-slate-300">
                No PDF notes found.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pdfItems.map((item) => {
                  const pdfUrl = normalizeSafeMediaOrExternalUrl(item.pdfUrl);
                  return (
                    <article key={item.id} className="rounded-2xl border border-white/10 bg-[#122245] p-5 flex flex-col justify-between gap-4">
                      <div>
                        <p className="text-xs text-blue-300">{[item.classLevel, item.subject, item.chapter].filter(Boolean).join(' · ')}</p>
                        <h3 className="mt-1 font-display text-base font-bold text-white">{item.title}</h3>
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
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-white/10 bg-[#122245] text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {photoNotesList.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#122245] p-8 text-center text-sm text-slate-300">
                No photo notes found.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {photoNotesList.map((photo) => (
                  <article key={photo.id} className="rounded-2xl border border-white/10 bg-[#122245] overflow-hidden flex flex-col">
                    <div
                      onClick={() => setActivePhoto(photo)}
                      className="aspect-[4/3] bg-slate-900 overflow-hidden cursor-pointer"
                    >
                      <ResilientImage src={photo.mediaUrl} alt={photo.title} className="w-full h-full object-cover hover:scale-105 transition-transform" />
                    </div>
                    <div className="p-4">
                      <h3 className="font-display text-sm font-bold text-white line-clamp-1">{photo.title}</h3>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. My Notes Sub-View (List of saved self notes that can be opened and edited) */}
        {subView === 'mynotes' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">Your Saved Notes</h2>
              <button
                type="button"
                onClick={onCreateNewSelfNote}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create New Note</span>
              </button>
            </div>

            {selfNotes.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#122245] p-8 text-center space-y-3">
                <p className="text-sm text-slate-300">No saved notes found. Click below to create your first note.</p>
                <button
                  type="button"
                  onClick={onCreateNewSelfNote}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  <PenLine className="w-4 h-4" />
                  <span>Create Note</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {selfNotes.map((note) => {
                  const previewText = note.content.trim().slice(0, 100);
                  return (
                    <article key={note.id} className="rounded-2xl border border-white/10 bg-[#122245] p-5 flex flex-col justify-between gap-4 shadow-md">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-blue-300">
                          <span className="tabular-nums">{formatDisplayDate(note.updatedAt)}</span>
                        </div>
                        <h3 className="mt-1.5 font-display text-base font-bold text-white line-clamp-1">
                          {note.title || t.editor.untitled}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300 line-clamp-2 min-h-[2rem]">
                          {previewText || t.editor.canvasPlaceholder}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
                        <button
                          type="button"
                          onClick={() => onOpenSelfNote(note.id)}
                          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                        >
                          <PenLine className="w-3.5 h-3.5" />
                          <span>Open & Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(note.id)}
                          aria-label={`Delete note ${note.title || t.editor.untitled}`}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </div>

      {/* Photo Preview Modal */}
      {activePhoto && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setActivePhoto(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#09142A] border border-blue-500/30 overflow-hidden shadow-2xl text-white">
            <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">{activePhoto.title}</h3>
              <button type="button" onClick={() => setActivePhoto(null)} className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 flex items-center justify-center bg-slate-950">
              <img src={normalizeSafeMediaOrExternalUrl(activePhoto.mediaUrl)} alt={activePhoto.title} className="max-h-[75vh] w-auto object-contain rounded-lg" />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDeleteId && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setPendingDeleteId(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#122245] p-6 space-y-4 shadow-xl text-white">
            <h3 className="font-display text-lg font-bold text-white">
              {t.notes.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-slate-300">
              {t.notes.confirmDeleteBody}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteId(null)}
                className="h-10 px-4 rounded-xl border border-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                {t.notes.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteSelfNote(pendingDeleteId);
                  setPendingDeleteId(null);
                }}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                {t.notes.deleteNote}
              </button>
            </div>
          </div>
        </div>
      )}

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

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Copy,
  Edit3,
  FilePlus2,
  PenLine,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { formatDisplayDate } from '../../utils/coachingLogic';
import {
  extractNotePreviewAndSearchText,
  getDominantPageStyle,
  type SelfNoteDocument,
} from '../../utils/selfNotesLogic';

type LibraryTab = 'all' | 'favorites' | 'trash';
type SortOption = 'newest' | 'oldest' | 'alpha';

interface SavedCopiesLibraryProps {
  notes: SelfNoteDocument[];
  untitledLabel: string;
  placeholderPreview: string;
  onCreateNewCopy: () => void;
  onOpenCopy: (noteId: string) => void;
  onReadCopy: (noteId: string) => void;
  onToggleFavorite: (noteId: string) => void;
  onRenameCopy: (noteId: string, newTitle: string) => void;
  onDuplicateCopy: (noteId: string) => void;
  onTrashCopy: (noteId: string) => void;
  onRestoreCopy: (noteId: string) => void;
  onDeleteForever: (noteId: string) => void;
}

export function SavedCopiesLibrary({
  notes,
  untitledLabel,
  placeholderPreview,
  onCreateNewCopy,
  onOpenCopy,
  onReadCopy,
  onToggleFavorite,
  onRenameCopy,
  onDuplicateCopy,
  onTrashCopy,
  onRestoreCopy,
  onDeleteForever,
}: SavedCopiesLibraryProps) {
  const [activeTab, setActiveTab] = useState<LibraryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notebookFilter, setNotebookFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [renameTarget, setRenameTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleteForeverId, setDeleteForeverId] = useState<string | null>(null);

  const trashCount = useMemo(
    () => notes.filter((n) => Boolean(n.isTrashed)).length,
    [notes],
  );
  const favoritesCount = useMemo(
    () => notes.filter((n) => !n.isTrashed && Boolean(n.isFavorite)).length,
    [notes],
  );
  const allActiveCount = useMemo(
    () => notes.filter((n) => !n.isTrashed).length,
    [notes],
  );

  const notebooksList = useMemo(() => {
    const set = new Set<string>();
    for (const note of notes) {
      const nb = (note.notebook || 'General').trim();
      if (nb) set.add(nb);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = notes.filter((note) => {
      const isTrashed = Boolean(note.isTrashed);
      if (activeTab === 'trash' && !isTrashed) return false;
      if (activeTab !== 'trash' && isTrashed) return false;
      if (activeTab === 'favorites' && !note.isFavorite) return false;

      if (notebookFilter !== 'ALL') {
        const nb = (note.notebook || 'General').trim();
        if (nb !== notebookFilter) return false;
      }

      if (q) {
        const title = (note.title || '').toLowerCase();
        const subject = (note.subject || '').toLowerCase();
        const body = extractNotePreviewAndSearchText(note).toLowerCase();
        if (!title.includes(q) && !subject.includes(q) && !body.includes(q)) {
          return false;
        }
      }

      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'oldest') {
        return a.updatedAt.localeCompare(b.updatedAt);
      }
      if (sortBy === 'alpha') {
        return (a.title || untitledLabel).localeCompare(
          b.title || untitledLabel,
        );
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [notes, activeTab, notebookFilter, searchQuery, sortBy, untitledLabel]);

  return (
    <div className="space-y-5">
      {/* Header Row with New Copy Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Tabs: All Copies, Favorites, Trash (count) */}
        <div className="inline-flex items-center rounded-xl bg-[#09142A] border border-white/10 p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'all'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            All Copies ({allActiveCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('favorites')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'favorites'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Favorites ({favoritesCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('trash')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'trash'
                ? 'bg-red-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Trash ({trashCount})
          </button>
        </div>

        <button
          type="button"
          onClick={onCreateNewCopy}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shadow-md"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>New Copy</span>
        </button>
      </div>

      {/* Live Search & Filters Row */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="relative sm:col-span-6">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Title, Subject, or Note Content..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-white/10 bg-[#122245] text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="sm:col-span-3">
          <select
            value={notebookFilter}
            onChange={(e) => setNotebookFilter(e.target.value)}
            aria-label="Filter by notebook"
            className="w-full h-10 px-3 rounded-xl border border-white/10 bg-[#122245] text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Notebooks</option>
            {notebooksList.map((nb) => (
              <option key={nb} value={nb}>
                {nb}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort copies"
            className="w-full h-10 px-3 rounded-xl border border-white/10 bg-[#122245] text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="alpha">Alphabetical A–Z</option>
          </select>
        </div>
      </div>

      {/* Empty State vs Cards Grid */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#122245] p-8 text-center space-y-3">
          <p className="text-sm text-slate-300">
            {activeTab === 'trash'
              ? 'Trash is empty.'
              : activeTab === 'favorites'
                ? 'No favorite copies yet. Star any copy to pin it here.'
                : searchQuery
                  ? 'No copies match your search.'
                  : 'No saved copies yet. Create your first digital notebook copy.'}
          </p>
          {activeTab === 'all' && !searchQuery && (
            <button
              type="button"
              onClick={onCreateNewCopy}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <PenLine className="w-4 h-4" />
              <span>Create First Copy</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNotes.map((note) => {
            const pageStyleLabel = getDominantPageStyle(note);
            const preview = extractNotePreviewAndSearchText(note);
            const subjectLabel = (note.subject || 'General').trim();
            const notebookLabel = (note.notebook || 'General').trim();
            const pageCount = Array.isArray(note.pages) ? note.pages.length : 1;

            return (
              <article
                key={note.id}
                className="rounded-2xl border border-white/10 bg-[#122245] p-5 flex flex-col justify-between gap-3.5 shadow-lg hover:border-blue-500/40 transition-colors"
              >
                <div className="space-y-2">
                  {/* Top Title + Style Badge + Favorite Star */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                            pageStyleLabel === 'Hindi Page'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                          }`}
                        >
                          {pageStyleLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white/5 text-slate-300 border border-white/10 tabular-nums">
                          {pageCount} {pageCount === 1 ? 'Page' : 'Pages'}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-bold text-white line-clamp-1">
                        {note.title || untitledLabel}
                      </h3>
                    </div>

                    {activeTab !== 'trash' && (
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(note.id)}
                        aria-label={
                          note.isFavorite
                            ? 'Remove from favorites'
                            : 'Add to favorites'
                        }
                        title={
                          note.isFavorite
                            ? 'Remove from favorites'
                            : 'Mark as Favorite'
                        }
                        className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            note.isFavorite
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-400'
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {/* Metadata Line: Subject · Notebook · Updated Date */}
                  <p className="text-[11px] font-medium text-blue-300 truncate tabular-nums">
                    {subjectLabel} · {notebookLabel} ·{' '}
                    {formatDisplayDate(note.updatedAt)}
                  </p>

                  {/* 3-line Content Preview */}
                  <p className="text-xs leading-relaxed text-slate-300 line-clamp-3 min-h-[3.25rem] whitespace-pre-line">
                    {preview || placeholderPreview}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  {activeTab === 'trash' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onRestoreCopy(note.id)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteForeverId(note.id)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-red-200 hover:text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Forever</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenCopy(note.id)}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <PenLine className="w-3.5 h-3.5" />
                          <span>Open</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onReadCopy(note.id)}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-teal-300" />
                          <span>Read</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRenameTarget({
                              id: note.id,
                              title: note.title || '',
                            })
                          }
                          title="Rename"
                          aria-label={`Rename ${note.title || untitledLabel}`}
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateCopy(note.id)}
                          title="Duplicate"
                          aria-label={`Duplicate ${note.title || untitledLabel}`}
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onTrashCopy(note.id)}
                          title="Move to Trash"
                          aria-label={`Trash ${note.title || untitledLabel}`}
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRenameTarget(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (renameTarget.title.trim()) {
                onRenameCopy(renameTarget.id, renameTarget.title.trim());
                setRenameTarget(null);
              }
            }}
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#122245] p-6 space-y-4 shadow-2xl text-white"
          >
            <h3 className="font-display text-base font-bold">Rename Copy</h3>
            <input
              type="text"
              autoFocus
              value={renameTarget.title}
              onChange={(e) =>
                setRenameTarget({ ...renameTarget, title: e.target.value })
              }
              placeholder="Enter new title..."
              className="w-full h-10 px-3 rounded-xl bg-[#09142A] border border-white/15 text-sm text-white focus:outline-none focus:border-blue-400"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="h-9 px-4 rounded-xl border border-white/20 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Forever Confirmation Modal */}
      {deleteForeverId && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDeleteForeverId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#122245] p-6 space-y-4 shadow-2xl text-white"
          >
            <h3 className="font-display text-lg font-bold">Delete Forever?</h3>
            <p className="text-sm text-slate-300">
              This copy will be permanently erased and cannot be restored.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteForeverId(null)}
                className="h-9 px-4 rounded-xl border border-white/20 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteForever(deleteForeverId);
                  setDeleteForeverId(null);
                }}
                className="h-9 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-semibold text-white cursor-pointer"
              >
                Delete Forever
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

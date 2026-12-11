import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  FileText,
  Image as ImageIcon,
  PenLine,
  Plus,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { LearningResource, GalleryItem, SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import type { SelfNoteDocument } from '../../utils/selfNotesLogic';
import {
  formatDisplayDate,
  isClass12EnglishResource,
  normalizeSafeMediaOrExternalUrl,
} from '../../utils/coachingLogic';
import {
  extractAvailableChapters,
  filterAndSortNotes,
  type SortOrder,
} from '../../utils/studyFilters';
import { ResilientImage } from '../ResilientImage';

interface NotesScreenProps {
  siteData: SiteData;
  selfNotes: SelfNoteDocument[];
  t: TranslationBundle;
  onOpenSelfNote: (noteId?: string) => void;
  onCreateNewSelfNote: () => void;
  onDeleteSelfNote: (noteId: string) => void;
}

type NotesCategoryTab = 'all' | 'pdf' | 'photo' | 'written' | 'video' | 'self';

export function NotesScreen({
  siteData,
  selfNotes,
  t,
  onOpenSelfNote,
  onCreateNewSelfNote,
  onDeleteSelfNote,
}: NotesScreenProps) {
  const [activeTab, setActiveTab] = useState<NotesCategoryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [class12Only, setClass12Only] = useState(false);
  const [chapterFilter, setChapterFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [activeNote, setActiveNote] = useState<LearningResource | null>(null);
  const [activePhoto, setActivePhoto] = useState<GalleryItem | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const allTeacherNotes = useMemo(
    () =>
      filterAndSortNotes(siteData.learningHub || [], {
        searchQuery: '',
        class12EnglishOnly: false,
        chapterFilter: 'all',
        sortOrder: 'newest',
      }),
    [siteData.learningHub],
  );

  const availableChapters = useMemo(
    () => extractAvailableChapters(allTeacherNotes),
    [allTeacherNotes],
  );

  const visibleTeacherNotes = useMemo(
    () =>
      filterAndSortNotes(siteData.learningHub || [], {
        searchQuery,
        class12EnglishOnly: class12Only,
        chapterFilter,
        sortOrder,
      }),
    [siteData.learningHub, searchQuery, class12Only, chapterFilter, sortOrder],
  );

  // 5 Categories breakdown
  const pdfNotesList = useMemo(
    () => visibleTeacherNotes.filter((n) => Boolean(n.pdfUrl) || n.resourceKind === 'pdf'),
    [visibleTeacherNotes],
  );

  const photoNotesList = useMemo(() => {
    const list = siteData.gallery || [];
    return list.filter(
      (g) => g.mediaType === 'image' && (searchQuery === '' || g.title.toLowerCase().includes(searchQuery.toLowerCase())),
    );
  }, [siteData.gallery, searchQuery]);

  const writtenNotesList = useMemo(
    () => visibleTeacherNotes.filter((n) => !n.pdfUrl && n.resourceKind !== 'pdf'),
    [visibleTeacherNotes],
  );

  const videoLessonsList = useMemo(() => {
    const list = siteData.gallery || [];
    return list.filter(
      (g) => g.mediaType === 'video' && (searchQuery === '' || g.title.toLowerCase().includes(searchQuery.toLowerCase())),
    );
  }, [siteData.gallery, searchQuery]);

  const noteAttachmentUrl = activeNote?.pdfUrl
    ? normalizeSafeMediaOrExternalUrl(activeNote.pdfUrl)
    : '';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white">
            {t.notes.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            {t.notes.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNewSelfNote}
          className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{t.notes.createSelfNote}</span>
        </button>
      </header>

      {/* 5 Category Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'all'
              ? 'bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white shadow-xs'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>All Notes Hub</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pdf')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'pdf'
              ? 'bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white shadow-xs'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
          }`}
        >
          <FileText className="w-4 h-4 text-teal-600" />
          <span>PDF Notes ({pdfNotesList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('photo')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'photo'
              ? 'bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white shadow-xs'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
          }`}
        >
          <ImageIcon className="w-4 h-4 text-blue-600" />
          <span>Photo Notes ({photoNotesList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('written')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'written'
              ? 'bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white shadow-xs'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
          }`}
        >
          <BookOpen className="w-4 h-4 text-indigo-600" />
          <span>Written Notes ({writtenNotesList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('video')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'video'
              ? 'bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white shadow-xs'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
          }`}
        >
          <Video className="w-4 h-4 text-red-600" />
          <span>Video Lessons ({videoLessonsList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('self')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'self'
              ? 'bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white shadow-xs'
              : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] text-slate-700 dark:text-slate-300 hover:border-[#1D4ED8]'
          }`}
        >
          <PenLine className="w-4 h-4 text-amber-600" />
          <span>Self Create Notes ({selfNotes.length})</span>
        </button>
      </div>

      {/* Search & Filters */}
      {(activeTab === 'all' || activeTab === 'pdf' || activeTab === 'written') && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.notes.searchPlaceholder}
              aria-label={t.notes.searchPlaceholder}
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B162C] text-sm text-[#0F1E3D] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setClass12Only(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  !class12Only
                    ? 'bg-white dark:bg-[#0B162C] text-[#0F1E3D] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.notes.allSubjects}
              </button>
              <button
                type="button"
                onClick={() => setClass12Only(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  class12Only
                    ? 'bg-white dark:bg-[#0B162C] text-[#1D4ED8] dark:text-[#60A5FA] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.notes.class12EnglishOnly}
              </button>
            </div>

            {availableChapters.length > 0 && (
              <select
                aria-label={t.notes.allChapters}
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B162C] text-xs font-medium text-[#0F1E3D] dark:text-slate-100"
              >
                <option value="all">{t.notes.allChapters}</option>
                {availableChapters.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B162C] text-xs font-medium text-[#0F1E3D] dark:text-slate-100 cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{sortOrder === 'newest' ? t.notes.sortNewest : t.notes.sortOldest}</span>
            </button>
          </div>
        </div>
      )}

      {/* 1. Self Create Notes Section */}
      {(activeTab === 'all' || activeTab === 'self') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] dark:text-white flex items-center gap-2">
              <PenLine className="w-5 h-5 text-amber-600" />
              <span>{t.notes.mySelfNotesTitle}</span>
            </h2>
            <button
              type="button"
              onClick={onCreateNewSelfNote}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.notes.newBlankNote}</span>
            </button>
          </div>

          {selfNotes.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t.notes.mySelfNotesEmpty}
              </p>
              <button
                type="button"
                onClick={onCreateNewSelfNote}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-white hover:border-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>{t.notes.newBlankNote}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {selfNotes.map((note) => {
                const previewText = note.content.trim().slice(0, 120);
                return (
                  <article
                    key={note.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-5 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums">{formatDisplayDate(note.updatedAt)}</span>
                        <span>·</span>
                        <span>{note.syncStatus === 'synced' ? t.editor.statusSaved : t.editor.statusOfflineSaved}</span>
                      </div>
                      <h3 className="mt-1.5 font-display text-base font-bold text-[#0F1E3D] dark:text-white line-clamp-1">
                        {note.title || t.editor.untitled}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2 min-h-[2rem]">
                        {previewText || t.editor.canvasPlaceholder}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onOpenSelfNote(note.id)}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
                      >
                        <PenLine className="w-3.5 h-3.5" />
                        <span>{t.notes.editNote}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(note.id)}
                        aria-label={`${t.notes.deleteNote} ${note.title || t.editor.untitled}`}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. PDF Notes Section */}
      {(activeTab === 'all' || activeTab === 'pdf') && (
        <section className="space-y-4">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] dark:text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-teal-600" />
            <span>PDF Notes & Handouts</span>
          </h2>
          {pdfNotesList.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 text-sm text-slate-500">
              No PDF notes match the current filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pdfNotesList.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {[item.classLevel, item.subject, item.chapter, formatDisplayDate(item.updatedAt)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-[#0F1E3D] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {item.summary || item.content}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-xs text-teal-600 font-semibold">PDF Document</span>
                    <button
                      type="button"
                      onClick={() => setActiveNote(item)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{t.notes.openReader}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Photo Notes Section */}
      {(activeTab === 'all' || activeTab === 'photo') && (
        <section className="space-y-4">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] dark:text-white flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-blue-600" />
            <span>Photo Notes & Board Diagrams</span>
          </h2>
          {photoNotesList.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 text-sm text-slate-500">
              No photo notes uploaded yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photoNotesList.map((photo) => (
                <article
                  key={photo.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] overflow-hidden flex flex-col"
                >
                  <div
                    onClick={() => setActivePhoto(photo)}
                    className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden cursor-pointer"
                  >
                    <ResilientImage
                      src={photo.mediaUrl}
                      alt={photo.title}
                      className="w-full h-full object-cover hover:scale-105 transition-transform"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#0F1E3D] dark:text-white line-clamp-1">
                        {photo.title}
                      </h3>
                      {photo.caption && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {photo.caption}
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Written Notes Section */}
      {(activeTab === 'all' || activeTab === 'written') && (
        <section className="space-y-4">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] dark:text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            <span>Written Notes & Chapter Summaries</span>
          </h2>
          {writtenNotesList.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 text-sm text-slate-500">
              No written notes match the current filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {writtenNotesList.map((item) => {
                const isC12 = isClass12EnglishResource(item);
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isC12 ? `${t.home.subjectFocusValue} · ` : ''}
                        {[item.classLevel, item.subject, item.chapter, formatDisplayDate(item.updatedAt)]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <h3 className="mt-1 font-display text-base font-bold text-[#0F1E3D] dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                        {item.summary || item.content}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-xs text-slate-500">{item.languageNote || 'Hindi + English'}</span>
                      <button
                        type="button"
                        onClick={() => setActiveNote(item)}
                        className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{t.notes.openReader}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 5. Video Lessons Section */}
      {(activeTab === 'all' || activeTab === 'video') && (
        <section className="space-y-4">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] dark:text-white flex items-center gap-2">
            <Video className="w-5 h-5 text-red-600" />
            <span>Video Lessons & Lectures</span>
          </h2>
          {videoLessonsList.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 text-sm text-slate-500">
              No video lessons published yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {videoLessonsList.map((video) => {
                const vidUrl = normalizeSafeMediaOrExternalUrl(video.mediaUrl);
                return (
                  <article
                    key={video.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] overflow-hidden flex flex-col justify-between"
                  >
                    <div className="p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span>{video.classLevel || 'Class 12'}</span>
                        <span>·</span>
                        <span>{video.subject || 'English'}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white line-clamp-1">
                        {video.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {video.caption || video.topic || 'Video lecture'}
                      </p>
                    </div>
                    <div className="p-4 pt-0">
                      <a
                        href={vidUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
                      >
                        <Video className="w-4 h-4" />
                        <span>{t.video.watchVideo}</span>
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Note Reader Modal */}
      {activeNote && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setActiveNote(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeNote.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] overflow-hidden shadow-xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {[activeNote.classLevel, activeNote.subject, activeNote.chapter, formatDisplayDate(activeNote.updatedAt)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-[#0F1E3D] dark:text-white">
                  {activeNote.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveNote(null)}
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {activeNote.summary && (
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeNote.summary}
                </p>
              )}
              {activeNote.content && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#09142A] p-4 text-sm leading-7 text-[#0F1E3D] dark:text-slate-100 whitespace-pre-wrap">
                  {activeNote.content}
                </div>
              )}
              {noteAttachmentUrl && (
                <div className="pt-2">
                  <a
                    href={noteAttachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white text-xs font-semibold"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{t.notes.attachedPdf}</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Photo Preview Modal */}
      {activePhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActivePhoto(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activePhoto.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#0B162C] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
                {activePhoto.title}
              </h3>
              <button
                type="button"
                onClick={() => setActivePhoto(null)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 flex items-center justify-center bg-slate-950">
              <img
                src={normalizeSafeMediaOrExternalUrl(activePhoto.mediaUrl)}
                alt={activePhoto.title}
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDeleteId && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingDeleteId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.notes.confirmDeleteTitle}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-[#0F1E3D] dark:text-white">
              {t.notes.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.notes.confirmDeleteBody}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteId(null)}
                className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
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
    </div>
  );
}

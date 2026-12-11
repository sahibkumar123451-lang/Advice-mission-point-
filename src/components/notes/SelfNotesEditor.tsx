import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowLeft,
  Check,
  FilePlus2,
  FolderOpen,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { TranslationBundle } from '../../i18n/translations';
import {
  clampZoom,
  computeScaledBoxSize,
  createHistoryState,
  measureCanvasSheetSize,
  pushHistorySnapshot,
  stepRedo,
  stepUndo,
  zoomInStep,
  zoomOutStep,
  type NoteHistoryState,
  type SelfNoteDocument,
} from '../../utils/selfNotesLogic';
import { formatDisplayDate } from '../../utils/coachingLogic';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

interface SelfNotesEditorProps {
  notes: SelfNoteDocument[];
  activeNoteId: string;
  isOnline: boolean;
  t: TranslationBundle;
  onSelectNote: (noteId: string) => void;
  onCreateNote: () => void;
  onSaveNote: (note: SelfNoteDocument) => Promise<SelfNoteDocument>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onBackToNotes: () => void;
}

export function SelfNotesEditor({
  notes,
  activeNoteId,
  isOnline,
  t,
  onSelectNote,
  onCreateNote,
  onSaveNote,
  onDeleteNote,
  onBackToNotes,
}: SelfNotesEditorProps) {
  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || notes[0] || null,
    [notes, activeNoteId],
  );

  const [title, setTitle] = useState(activeNote?.title || t.editor.untitled);
  const [content, setContent] = useState(activeNote?.content || '');
  const [zoom, setZoom] = useState(1);
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved' | 'dirty'>('idle');
  const [listOpen, setListOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const historyRef = useRef<NoteHistoryState>(createHistoryState(activeNote?.content || ''));
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
  const sheetEditableRef = useRef<HTMLDivElement>(null);
  const loadedNoteIdRef = useRef<string | null>(null);
  const titleDirtyRef = useRef(false);
  const contentDirtyRef = useRef(false);

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    });
  }, []);

  // Load new note into custom editable sheet only when activeNote changes ID
  useEffect(() => {
    if (!activeNote) return;
    if (loadedNoteIdRef.current !== activeNote.id) {
      loadedNoteIdRef.current = activeNote.id;
      setTitle(activeNote.title);
      setContent(activeNote.content);
      historyRef.current = createHistoryState(activeNote.content);
      syncHistoryMeta();
      titleDirtyRef.current = false;
      contentDirtyRef.current = false;
      setSavePhase('saved');
      if (sheetEditableRef.current) {
        sheetEditableRef.current.textContent = activeNote.content;
      }
    }
  }, [activeNote, syncHistoryMeta]);

  const flushSave = useCallback(async () => {
    if (!activeNote) return;
    setSavePhase('saving');
    const saved = await onSaveNote({
      ...activeNote,
      title: title.trim() || t.editor.untitled,
      content,
    });
    titleDirtyRef.current = false;
    contentDirtyRef.current = false;
    setSavePhase(saved ? 'saved' : 'idle');
  }, [activeNote, content, onSaveNote, t.editor.untitled, title]);

  // Debounced autosave while editing
  useEffect(() => {
    if (!activeNote) return;
    if (!titleDirtyRef.current && !contentDirtyRef.current) return;
    setSavePhase('dirty');
    const timer = window.setTimeout(() => {
      void flushSave();
    }, 550);
    return () => window.clearTimeout(timer);
  }, [activeNote, title, content, flushSave]);

  const applyProgrammaticContent = useCallback(
    (nextContent: string) => {
      setContent(nextContent);
      contentDirtyRef.current = true;
      if (sheetEditableRef.current) {
        sheetEditableRef.current.textContent = nextContent;
        // Move caret to end so keyboard continuation feels immediate
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(sheetEditableRef.current);
          range.collapse(false);
          selection.removeAllRanges();
          selection.addRange(range);
        }
      }
    },
    [],
  );

  const handleUndo = useCallback(() => {
    const nextState = stepUndo(historyRef.current);
    if (nextState.present === historyRef.current.present) return;
    historyRef.current = nextState;
    syncHistoryMeta();
    applyProgrammaticContent(nextState.present);
  }, [applyProgrammaticContent, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const nextState = stepRedo(historyRef.current);
    if (nextState.present === historyRef.current.present) return;
    historyRef.current = nextState;
    syncHistoryMeta();
    applyProgrammaticContent(nextState.present);
  }, [applyProgrammaticContent, syncHistoryMeta]);

  const readEditablePlainText = (): string => {
    const el = sheetEditableRef.current;
    if (!el) return '';
    // innerText accurately preserves visual line breaks in contentEditable
    const raw = (el.innerText ?? el.textContent ?? '').replace(/\r\n/g, '\n');
    // Browsers sometimes append one trailing newline inside empty/newline-terminated blocks
    return raw.endsWith('\n') && raw.length > 1 && el.innerHTML.endsWith('<br>')
      ? raw.slice(0, -1)
      : raw;
  };

  const commitInputFromDom = useCallback(() => {
    const nextText = readEditablePlainText();
    setContent(nextText);
    contentDirtyRef.current = true;
    historyRef.current = pushHistorySnapshot(historyRef.current, nextText);
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const insertPlainTextAtSelection = useCallback(
    (textToInsert: string) => {
      const el = sheetEditableRef.current;
      if (!el) return;
      el.focus();
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        if (el.contains(range.commonAncestorContainer)) {
          range.deleteContents();
          const node = document.createTextNode(textToInsert);
          range.insertNode(node);
          range.setStartAfter(node);
          range.collapse(true);
          selection.removeAllRanges();
          selection.addRange(range);
          commitInputFromDom();
          return;
        }
      }
      el.textContent = `${el.textContent || ''}${textToInsert}`;
      commitInputFromDom();
    },
    [commitInputFromDom],
  );

  const handleSheetKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        handleRedo();
      } else {
        handleUndo();
      }
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      handleRedo();
      return;
    }
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void flushSave();
      return;
    }
  };

  const handleSheetPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const plain = e.clipboardData.getData('text/plain');
    if (plain) {
      insertPlainTextAtSelection(plain.replace(/\r\n/g, '\n'));
    }
  };

  const handleAttemptBack = () => {
    if (savePhase === 'dirty' || savePhase === 'saving') {
      setConfirmLeaveOpen(true);
      return;
    }
    onBackToNotes();
  };

  const dimensions = useMemo(() => measureCanvasSheetSize(content), [content]);
  const scaledBox = useMemo(
    () => computeScaledBoxSize(dimensions.widthPx, dimensions.heightPx, zoom),
    [dimensions.widthPx, dimensions.heightPx, zoom],
  );

  const statusText =
    savePhase === 'saving'
      ? t.editor.statusSaving
      : savePhase === 'dirty'
        ? t.editor.statusUnsaved
        : isOnline && activeNote?.syncStatus === 'synced'
          ? t.editor.statusSaved
          : t.editor.statusOfflineSaved;

  return (
    <div className="flex flex-col h-[calc(100vh-52px)] md:h-[calc(100vh-64px)] w-full overflow-hidden bg-slate-100 dark:bg-[#050C1B]">
      {/* Mobile-Keyboard-Safe Sticky Editor Toolbar */}
      <div className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#09142A] px-3 sm:px-5 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 basis-full sm:basis-auto sm:flex-1">
            <button
              type="button"
              onClick={handleAttemptBack}
              aria-label={t.editor.backToNotes}
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                titleDirtyRef.current = true;
              }}
              aria-label={t.editor.titlePlaceholder}
              placeholder={t.editor.titlePlaceholder}
              className="min-w-0 flex-1 max-w-md h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0B162C] text-sm font-semibold text-[#0F1E3D] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              data-testid="editor-save-status"
              className="text-xs font-medium text-slate-600 dark:text-slate-300 px-2 whitespace-nowrap"
            >
              {statusText}
            </span>

            <button
              type="button"
              onClick={() => setListOpen(true)}
              aria-label={t.editor.openList}
              title={t.editor.openList}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.editor.openList}</span>
            </button>

            <button
              type="button"
              onClick={onCreateNote}
              aria-label={t.editor.newNote}
              title={t.editor.newNote}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.editor.newNote}</span>
            </button>

            <button
              type="button"
              onClick={() => void flushSave()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
            >
              {savePhase === 'saved' ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{t.editor.saveNow}</span>
            </button>
          </div>
        </div>

        {/* Second slim control row: Undo / Redo / Zoom / Sheet Metrics / Delete */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!historyMeta.canUndo}
              aria-label={t.editor.undo}
              title={t.editor.undo}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!historyMeta.canRedo}
              aria-label={t.editor.redo}
              title={t.editor.redo}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <Redo2 className="w-4 h-4" aria-hidden="true" />
            </button>

            <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setZoom((z) => zoomOutStep(z))}
              aria-label={t.editor.zoomOut}
              title={t.editor.zoomOut}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" aria-hidden="true" />
            </button>
            <span
              data-testid="editor-zoom-level"
              className="text-xs font-mono tabular-nums px-1.5 text-[#0F1E3D] dark:text-slate-200"
            >
              {Math.round(clampZoom(zoom) * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => zoomInStep(z))}
              aria-label={t.editor.zoomIn}
              title={t.editor.zoomIn}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label={t.editor.resetZoom}
              title={t.editor.resetZoom}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              {t.editor.lineCount}: {dimensions.lineCount}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {t.editor.charCount}: {dimensions.charCount}
            </span>
            {activeNote ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label={t.editor.deleteNote}
                title={t.editor.deleteNote}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {savePhase === 'saving' ? <GreyMovingLineLoader /> : null}
      </div>

      {/* Isolated Horizontal & Vertical Scrollable Sheet Workspace */}
      <div
        data-testid="self-notes-viewport"
        className="flex-1 w-full overflow-auto p-4 sm:p-8"
      >
        <div
          style={{
            width: `${scaledBox.scaledWidth}px`,
            height: `${scaledBox.scaledHeight}px`,
          }}
          className="mx-auto relative"
        >
          <div
            data-testid="self-notes-sheet"
            onClick={() => sheetEditableRef.current?.focus()}
            style={{
              width: `${dimensions.widthPx}px`,
              height: `${dimensions.heightPx}px`,
              transform: `scale(${clampZoom(zoom)})`,
              transformOrigin: 'top left',
            }}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B162C] shadow-sm transition-[box-shadow] focus-within:border-[#1D4ED8] focus-within:ring-2 focus-within:ring-[#1D4ED8]/20"
          >
            {/* Subtle Document Sheet Header Bar */}
            <div className="px-14 pt-8 pb-3 border-b border-slate-100 dark:border-slate-800/90 flex items-center justify-between text-xs text-slate-400 dark:text-slate-500 select-none">
              <span className="font-medium text-slate-500 dark:text-slate-400 truncate max-w-[420px]">
                {title || t.editor.untitled}
              </span>
              <span className="font-mono tabular-nums">
                {dimensions.widthPx} × {dimensions.heightPx}px
              </span>
            </div>

            {/* Custom Document Editable Canvas (NO auto-wrap; Enter adds line; expands both directions) */}
            <div className="relative px-14 py-6">
              {!content ? (
                <p
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute left-14 top-6 text-slate-400 dark:text-slate-500 text-[15px] leading-[28px] whitespace-nowrap"
                >
                  {t.editor.canvasPlaceholder}
                </p>
              ) : null}

              <div
                ref={sheetEditableRef}
                role="textbox"
                aria-multiline="true"
                aria-label={t.nav.selfNotes}
                data-testid="self-notes-canvas-input"
                contentEditable="plaintext-only"
                suppressContentEditableWarning
                spellCheck
                onInput={commitInputFromDom}
                onKeyDown={handleSheetKeyDown}
                onPaste={handleSheetPaste}
                style={{
                  whiteSpace: 'pre',
                  overflowWrap: 'normal',
                  wordBreak: 'normal',
                  lineHeight: '28px',
                  fontSize: '15px',
                  minHeight: `${dimensions.heightPx - 120}px`,
                }}
                className="w-full outline-none font-sans text-[#0F1E3D] dark:text-slate-100 caret-[#1D4ED8] dark:caret-[#60A5FA]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Saved Self Notes Switcher Drawer */}
      {listOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end"
          onClick={() => setListOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.notes.mySelfNotesTitle}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm h-full bg-white dark:bg-[#0B162C] border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
                {t.notes.mySelfNotesTitle}
              </h2>
              <button
                type="button"
                onClick={() => setListOpen(false)}
                aria-label="Close"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2">
              {notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onSelectNote(n.id);
                    setListOpen(false);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    n.id === activeNote?.id
                      ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 dark:bg-[#1D4ED8]/15'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <p className="font-display text-sm font-bold text-[#0F1E3D] dark:text-white truncate">
                    {n.title || t.editor.untitled}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatDisplayDate(n.updatedAt)} ·{' '}
                    {n.syncStatus === 'synced'
                      ? t.editor.statusSaved
                      : t.editor.statusOfflineSaved}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Edits Navigation Guard */}
      {confirmLeaveOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.editor.statusUnsaved}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4 shadow-xl"
          >
            <p className="text-sm text-[#0F1E3D] dark:text-slate-100">
              {t.editor.unsavedPrompt}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  setConfirmLeaveOpen(false);
                  await flushSave();
                }}
                className="h-10 px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
              >
                {t.editor.stayHere}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLeaveOpen(false);
                  onBackToNotes();
                }}
                className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
              >
                {t.editor.leaveAnyway}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Note Confirmation */}
      {confirmDeleteOpen && activeNote && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.notes.confirmDeleteTitle}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-[#0F1E3D] dark:text-white">
              {t.notes.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.notes.confirmDeleteBody}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
              >
                {t.notes.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  void onDeleteNote(activeNote.id);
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

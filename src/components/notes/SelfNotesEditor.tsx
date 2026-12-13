import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {
  ArrowLeft,
  Bold,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Eraser,
  FileText,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Maximize2,
  Minimize2,
  Minus,
  MoveRight,
  Plus,
  Redo2,
  Save,
  ScanText,
  Shapes,
  Square,
  Triangle,
  Underline,
  Undo2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { TranslationBundle } from '../../i18n/translations';
import {
  autoFormatLiveDateToken,
  BASE_SHEET_WIDTH_PX,
  clampEditorZoom,
  createBlankPage,
  createEmptyAccountingBlock,
  cyclePageWidthMode,
  EDITOR_MAX_ZOOM,
  EDITOR_MIN_ZOOM,
  editorZoomInStep,
  editorZoomOutStep,
  extractNotePreviewAndSearchText,
  getBaseWidthPxForMode,
  HIGHLIGHT_COLORS,
  INK_COLORS,
  loadLocalDraftSnapshot,
  makeNoteId,
  MAX_NOTE_PAGES,
  normalizeNoteDocumentPages,
  PAGE_MIN_HEIGHT_PX,
  PAPER_COLORS,
  saveLocalDraftSnapshot,
  type AccountingFormatBlockData,
  type AccountingFormatType,
  type CursorSnapshot,
  type EditorDocumentSnapshot,
  type NotePageData,
  type NoteShapeItem,
  type PageStyle,
  type PageWidthMode,
  type PaperColor,
  type ProseBlockData,
  type SelfNoteDocument,
  type ShapeType,
} from '../../utils/selfNotesLogic';
import { AccountingFormatBlock } from './AccountingFormatBlock';
import { ShapesLayer } from './ShapesLayer';

interface SelfNotesEditorProps {
  notes: SelfNoteDocument[];
  activeNoteId: string;
  isOnline: boolean;
  t: TranslationBundle;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onSelectNote: (noteId: string) => void;
  onCreateNote: () => void;
  onSaveNote: (note: SelfNoteDocument) => Promise<SelfNoteDocument>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onReadNote?: (noteId: string) => void;
  onBackToNotes: () => void;
}

interface UnifiedHistoryState {
  past: EditorDocumentSnapshot[];
  present: EditorDocumentSnapshot;
  future: EditorDocumentSnapshot[];
}

function snapshotsEqual(
  a: EditorDocumentSnapshot,
  b: EditorDocumentSnapshot,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function buildSnapshotFromNote(note: SelfNoteDocument): EditorDocumentSnapshot {
  const pages = normalizeNoteDocumentPages(note);
  return {
    title: note.title || 'Untitled Copy',
    subject: note.subject ?? 'General',
    classLevel: note.classLevel ?? 'Class 12',
    chapter: note.chapter ?? '',
    notebook: note.notebook ?? 'General',
    paperColor: note.paperColor ?? '#FFFFFF',
    pageWidthMode: note.pageWidthMode ?? '100%',
    pages,
  };
}

function getLineHeightForStyle(style: PageStyle): number {
  if (style === 'hindi') return 36;
  if (style === 'english') return 32;
  return 28;
}

function getDefaultEmptyProseHtml(lineHeight: number, lines = 16): string {
  return Array.from(
    { length: lines },
    () => `<div style="min-height:${lineHeight}px;"><br></div>`,
  ).join('');
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function plainTextToLineDivs(text: string, lineHeight: number): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return lines
    .map((line) =>
      line.length === 0
        ? `<div style="min-height:${lineHeight}px;"><br></div>`
        : `<div style="min-height:${lineHeight}px;">${escapeHtmlText(line)}</div>`,
    )
    .join('');
}

function scrubContainerBackgroundColors(rootEl: HTMLElement): void {
  const divs = rootEl.querySelectorAll('div, p, font, span');
  divs.forEach((el) => {
    const htmlEl = el as HTMLElement;
    if (
      htmlEl.style &&
      htmlEl.style.backgroundColor &&
      !HIGHLIGHT_COLORS.some(
        (h) => h.value.toLowerCase() === htmlEl.style.backgroundColor.toLowerCase(),
      )
    ) {
      // Preserve explicit highlight swatches on inline spans only
      if (htmlEl.tagName === 'DIV' || htmlEl.tagName === 'P') {
        htmlEl.style.backgroundColor = '';
      }
    }
  });
}

function extractRangeSplitHtml(
  editableEl: HTMLElement,
  range: Range,
): { beforeHtml: string; afterHtml: string } {
  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(editableEl);
  beforeRange.setEnd(range.startContainer, range.startOffset);
  const beforeFrag = beforeRange.cloneContents();
  const beforeTmp = document.createElement('div');
  beforeTmp.appendChild(beforeFrag);

  const afterRange = document.createRange();
  afterRange.selectNodeContents(editableEl);
  afterRange.setStart(range.endContainer, range.endOffset);
  const afterFrag = afterRange.cloneContents();
  const afterTmp = document.createElement('div');
  afterTmp.appendChild(afterFrag);

  return {
    beforeHtml: beforeTmp.innerHTML,
    afterHtml: afterTmp.innerHTML,
  };
}

function getCaretCharacterOffsetWithin(element: HTMLElement): number {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return 0;
  const range = sel.getRangeAt(0);
  if (!element.contains(range.startContainer)) return 0;
  const preRange = range.cloneRange();
  preRange.selectNodeContents(element);
  preRange.setEnd(range.endContainer, range.endOffset);
  return preRange.toString().length;
}

function setCaretAtCharacterOffset(element: HTMLElement, targetOffset: number): void {
  const sel = window.getSelection();
  if (!sel) return;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null);
  let remaining = Math.max(0, targetOffset);
  let current: Node | null = walker.nextNode();
  while (current) {
    const len = current.textContent?.length ?? 0;
    if (remaining <= len) {
      const range = document.createRange();
      range.setStart(current, remaining);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    remaining -= len;
    current = walker.nextNode();
  }
  const fallbackRange = document.createRange();
  fallbackRange.selectNodeContents(element);
  fallbackRange.collapse(false);
  sel.removeAllRanges();
  sel.addRange(fallbackRange);
}

interface ProseEditableBlockProps {
  block: ProseBlockData;
  pageIndex: number;
  pageStyle: PageStyle;
  syncEpoch: number;
  zoom: number;
  activeInkColor: string;
  registerProseRef: (blockId: string, el: HTMLDivElement | null) => void;
  onFocusProse: (pageIndex: number, blockId: string) => void;
  onSelectionChangeInProse: (pageIndex: number, blockId: string) => void;
  onHtmlCommit: (
    pageIndex: number,
    blockId: string,
    nextHtml: string,
    pushUndo: boolean,
  ) => void;
  onScrollCaretVisible: () => void;
}

function ProseEditableBlock({
  block,
  pageIndex,
  pageStyle,
  syncEpoch,
  zoom,
  activeInkColor,
  registerProseRef,
  onFocusProse,
  onSelectionChangeInProse,
  onHtmlCommit,
  onScrollCaretVisible,
}: ProseEditableBlockProps) {
  const divRef = useRef<HTMLDivElement | null>(null);
  const lastRenderedHtmlRef = useRef<string>(block.html);
  const lastTextBeforeCaretRef = useRef<string>('');
  const undoDebounceRef = useRef<number | null>(null);

  const lineHeight = getLineHeightForStyle(pageStyle);
  const fontSize = pageStyle === 'hindi' ? 17 : 16;

  // Initial mount & external sync (Undo/Redo, OCR insert, page load, ruling change)
  useEffect(() => {
    const el = divRef.current;
    if (!el) return;
    if (el.innerHTML !== block.html) {
      el.innerHTML = block.html;
    }
    lastRenderedHtmlRef.current = el.innerHTML;
  }, [block.id, syncEpoch]);

  // Also keep synced if block.html diverges outside active typing (e.g., undo/redo)
  useEffect(() => {
    const el = divRef.current;
    if (!el) return;
    if (document.activeElement !== el && el.innerHTML !== block.html) {
      el.innerHTML = block.html;
      lastRenderedHtmlRef.current = el.innerHTML;
    }
  }, [block.html]);

  // Direct Click-to-Line Cursor Placement
  const handleContainerMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    onFocusProse(pageIndex, block.id);
    const el = divRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const relYUnscaled = (e.clientY - rect.top) / Math.max(0.2, zoom);
    const clickedLineIndex = Math.max(0, Math.floor(relYUnscaled / lineHeight));

    // Only auto-pad when clicking below existing content lines
    const lastChild = el.lastElementChild as HTMLElement | null;
    const lastBottomUnscaled = lastChild
      ? (lastChild.getBoundingClientRect().bottom - rect.top) / Math.max(0.2, zoom)
      : 0;

    if (relYUnscaled > lastBottomUnscaled + 4) {
      e.preventDefault();
      el.focus();
      const currentLinesCount = Math.max(
        el.childElementCount,
        Math.ceil(lastBottomUnscaled / lineHeight),
      );
      const needed = Math.max(1, clickedLineIndex - currentLinesCount + 1);
      for (let i = 0; i < needed; i++) {
        const lineDiv = document.createElement('div');
        lineDiv.style.minHeight = `${lineHeight}px`;
        lineDiv.innerHTML = '<br>';
        el.appendChild(lineDiv);
      }

      const targetIndex = Math.min(el.childElementCount - 1, clickedLineIndex);
      const targetNode = el.children[targetIndex] as HTMLElement | undefined;
      if (targetNode) {
        const range = document.createRange();
        range.selectNodeContents(targetNode);
        range.collapse(true);
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
      const nextHtml = el.innerHTML;
      lastRenderedHtmlRef.current = nextHtml;
      onHtmlCommit(pageIndex, block.id, nextHtml, false);
      onSelectionChangeInProse(pageIndex, block.id);
      onScrollCaretVisible();
    }
  };

  const applyLiveDateAutoFormatIfMatched = () => {
    const el = divRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    if (range.startContainer.nodeType !== Node.TEXT_NODE) return;
    if (!el.contains(range.startContainer)) return;

    const textNode = range.startContainer as Text;
    const offset = range.startOffset;
    const textBefore = (textNode.nodeValue || '').slice(0, offset);
    const prevBefore = lastTextBeforeCaretRef.current;
    lastTextBeforeCaretRef.current = textBefore;

    const patch = autoFormatLiveDateToken(textBefore, prevBefore, false);
    if (!patch) return;

    const full = textNode.nodeValue || '';
    const updatedText =
      textBefore.slice(0, patch.startOffset) +
      patch.replacement +
      full.slice(offset);
    textNode.nodeValue = updatedText;
    const nextOffset = patch.startOffset + patch.replacement.length;
    lastTextBeforeCaretRef.current = updatedText.slice(0, nextOffset);

    const nextRange = document.createRange();
    nextRange.setStart(textNode, nextOffset);
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);
  };

  const handleInput = () => {
    const el = divRef.current;
    if (!el) return;

    applyLiveDateAutoFormatIfMatched();
    scrubContainerBackgroundColors(el);

    const nextHtml = el.innerHTML;
    lastRenderedHtmlRef.current = nextHtml;

    // Immediate draft save without pushing heavy undo snapshot on every character
    onHtmlCommit(pageIndex, block.id, nextHtml, false);
    onSelectionChangeInProse(pageIndex, block.id);
    onScrollCaretVisible();

    if (undoDebounceRef.current) {
      window.clearTimeout(undoDebounceRef.current);
    }
    undoDebounceRef.current = window.setTimeout(() => {
      onHtmlCommit(pageIndex, block.id, el.innerHTML, true);
    }, 450);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      document.execCommand('insertText', false, '    ');
    }
    if (e.key === 'Enter') {
      // Allow natural line break and ensure caret stays scrolled into view
      requestAnimationFrame(() => onScrollCaretVisible());
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const text = e.clipboardData.getData('text/plain');
    if (text) {
      e.preventDefault();
      const linesHtml = plainTextToLineDivs(text, lineHeight);
      document.execCommand('insertHTML', false, linesHtml);
      requestAnimationFrame(() => {
        if (divRef.current) {
          onHtmlCommit(pageIndex, block.id, divRef.current.innerHTML, true);
          onScrollCaretVisible();
        }
      });
    }
  };

  return (
    <div
      ref={(el) => {
        divRef.current = el;
        registerProseRef(block.id, el);
      }}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      data-prose-block={block.id}
      data-page-index={pageIndex}
      onMouseDown={handleContainerMouseDown}
      onFocus={() => {
        onFocusProse(pageIndex, block.id);
        onSelectionChangeInProse(pageIndex, block.id);
      }}
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onKeyUp={() => {
        const el = divRef.current;
        if (el) {
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).startContainer.nodeType === Node.TEXT_NODE) {
            lastTextBeforeCaretRef.current = (
              sel.getRangeAt(0).startContainer.textContent || ''
            ).slice(0, sel.getRangeAt(0).startOffset);
          }
        }
        onSelectionChangeInProse(pageIndex, block.id);
        onScrollCaretVisible();
      }}
      onMouseUp={() => onSelectionChangeInProse(pageIndex, block.id)}
      onBlur={() => {
        if (undoDebounceRef.current) {
          window.clearTimeout(undoDebounceRef.current);
          undoDebounceRef.current = null;
        }
        if (divRef.current) {
          onHtmlCommit(pageIndex, block.id, divRef.current.innerHTML, true);
        }
      }}
      onPaste={handlePaste}
      className="outline-none focus:outline-none text-left selection:bg-blue-500/20"
      style={{
        whiteSpace: 'pre',
        width: 'max-content',
        minWidth: '100%',
        minHeight: `${lineHeight * 3}px`,
        lineHeight: `${lineHeight}px`,
        fontSize: `${fontSize}px`,
        color: activeInkColor || '#1F2937',
        wordBreak: 'normal',
        overflowWrap: 'normal',
      }}
    />
  );
}

export function SelfNotesEditor({
  notes,
  activeNoteId,
  t,
  soundEnabled = true,
  onToggleSound,
  onCreateNote,
  onSaveNote,
  onReadNote,
  onBackToNotes,
}: SelfNotesEditorProps) {
  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || notes[0] || null,
    [notes, activeNoteId],
  );

  // If no note exists at all, trigger creating one cleanly
  useEffect(() => {
    if (!activeNote && notes.length === 0) {
      onCreateNote();
    }
  }, [activeNote, notes.length, onCreateNote]);

  const [snapshot, setSnapshot] = useState<EditorDocumentSnapshot>(() =>
    activeNote
      ? buildSnapshotFromNote(activeNote)
      : buildSnapshotFromNote({
          id: 'temp',
          title: t.editor.untitled,
          content: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          syncStatus: 'pending',
        }),
  );

  const historyRef = useRef<UnifiedHistoryState>({
    past: [],
    present: snapshot,
    future: [],
  });
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
  const [syncEpoch, setSyncEpoch] = useState(0);

  const [activePageIndex, setActivePageIndex] = useState(0);
  const [activeProseBlockId, setActiveProseBlockId] = useState<string>('');
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileToolsExpanded, setMobileToolsExpanded] = useState(false);

  // Save state
  const [savePhase, setSavePhase] = useState<'saved' | 'saving' | 'error'>('saved');
  const [saveErrorText, setSaveErrorText] = useState('');

  // Dropdown menus
  const [openMenu, setOpenMenu] = useState<
    'ocr' | 'format' | 'shapes' | 'ink' | 'highlight' | 'paper' | null
  >(null);

  // Formatting active visual state
  const [formatState, setFormatState] = useState({
    bold: false,
    italic: false,
    underline: false,
  });
  const [activeInkColor, setActiveInkColor] = useState<string>('#1F2937');
  const [activeHighlightColor, setActiveHighlightColor] = useState<string>('#FEF08A');

  // OCR State
  const [ocrScript, setOcrScript] = useState<'english' | 'hindi' | 'both'>('both');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrProgressLabel, setOcrProgressLabel] = useState('');
  const [ocrError, setOcrError] = useState('');
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // DOM & Cursor refs
  const editorRootRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sheetMeasureRef = useRef<HTMLDivElement>(null);
  const proseRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const savedSelectionRef = useRef<{
    pageIndex: number;
    blockId: string;
    range: Range | null;
    offset: number;
  }>({ pageIndex: 0, blockId: '', range: null, offset: 0 });
  const loadedNoteIdRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestSnapshotRef = useRef<EditorDocumentSnapshot>(snapshot);
  latestSnapshotRef.current = snapshot;

  // Pinch-to-zoom state
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);

  const registerProseRef = useCallback(
    (blockId: string, el: HTMLDivElement | null) => {
      if (el) {
        proseRefs.current.set(blockId, el);
      } else {
        proseRefs.current.delete(blockId);
      }
    },
    [],
  );

  const syncHistoryFlags = useCallback(() => {
    setHistoryMeta({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    });
  }, []);

  // Persist synchronous localStorage snapshot & debounce IndexedDB save (~320ms)
  const persistSnapshotNow = useCallback(
    async (snapToSave: EditorDocumentSnapshot, noteMeta: SelfNoteDocument) => {
      const dummyDoc: SelfNoteDocument = {
        ...noteMeta,
        title: snapToSave.title.trim() || t.editor.untitled,
        subject: snapToSave.subject,
        classLevel: snapToSave.classLevel,
        chapter: snapToSave.chapter,
        notebook: snapToSave.notebook,
        paperColor: snapToSave.paperColor,
        pageWidthMode: snapToSave.pageWidthMode,
        pageStyle: snapToSave.pages[0]?.pageStyle === 'hindi' ? 'hindi' : 'plain',
        pages: snapToSave.pages,
        content: '',
      };
      dummyDoc.content = extractNotePreviewAndSearchText(dummyDoc);
      setSavePhase('saving');
      setSaveErrorText('');
      try {
        await onSaveNote(dummyDoc);
        setSavePhase('saved');
      } catch (err) {
        setSavePhase('error');
        setSaveErrorText(err instanceof Error ? err.message : 'Save failed');
      }
    },
    [onSaveNote, t.editor.untitled],
  );

  const schedulePersistence = useCallback(
    (nextSnap: EditorDocumentSnapshot, cursor?: CursorSnapshot) => {
      if (!activeNote) return;
      saveLocalDraftSnapshot({
        noteId: activeNote.id,
        savedAt: new Date().toISOString(),
        snapshot: nextSnap,
        cursor,
      });

      setSavePhase('saving');
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void persistSnapshotNow(latestSnapshotRef.current, activeNote);
      }, 320);
    },
    [activeNote, persistSnapshotNow],
  );

  const commitSnapshot = useCallback(
    (
      nextSnap: EditorDocumentSnapshot,
      options: { pushUndo?: boolean; bumpSyncEpoch?: boolean } = {},
    ) => {
      const { pushUndo = true, bumpSyncEpoch = false } = options;
      latestSnapshotRef.current = nextSnap;
      setSnapshot(nextSnap);

      if (pushUndo && !snapshotsEqual(historyRef.current.present, nextSnap)) {
        const nextPast = [
          ...historyRef.current.past,
          historyRef.current.present,
        ].slice(-100);
        historyRef.current = {
          past: nextPast,
          present: nextSnap,
          future: [],
        };
        syncHistoryFlags();
      } else if (!pushUndo) {
        historyRef.current = {
          ...historyRef.current,
          present: nextSnap,
        };
      }

      if (bumpSyncEpoch) {
        setSyncEpoch((e) => e + 1);
      }

      schedulePersistence(nextSnap, {
        pageIndex: activePageIndex,
        blockId: activeProseBlockId,
        offset: savedSelectionRef.current.offset,
      });
    },
    [activePageIndex, activeProseBlockId, schedulePersistence, syncHistoryFlags],
  );

  // Load note + check offline localStorage draft recovery whenever activeNote changes
  useEffect(() => {
    if (!activeNote) return;
    if (loadedNoteIdRef.current === activeNote.id) return;
    loadedNoteIdRef.current = activeNote.id;

    let initialSnap = buildSnapshotFromNote(activeNote);
    const localDraft = loadLocalDraftSnapshot(activeNote.id);
    if (
      localDraft &&
      localDraft.snapshot &&
      localDraft.savedAt >= (activeNote.updatedAt || '')
    ) {
      initialSnap = localDraft.snapshot;
    }

    // Seed clean empty pages with clickable ruled rows if newly created
    initialSnap = {
      ...initialSnap,
      pages: initialSnap.pages.map((p) => {
        if (
          p.blocks.length === 1 &&
          p.blocks[0].type === 'prose' &&
          p.blocks[0].html.trim() === ''
        ) {
          const lh = getLineHeightForStyle(p.pageStyle);
          return {
            ...p,
            blocks: [
              {
                ...p.blocks[0],
                html: getDefaultEmptyProseHtml(lh, 16),
              },
            ],
          };
        }
        return p;
      }),
    };

    latestSnapshotRef.current = initialSnap;
    setSnapshot(initialSnap);
    historyRef.current = {
      past: [],
      present: initialSnap,
      future: [],
    };
    syncHistoryFlags();
    setSyncEpoch((e) => e + 1);
    setSelectedShapeId(null);
    setSavePhase('saved');

    const restoredPage = Math.min(
      initialSnap.pages.length - 1,
      Math.max(0, localDraft?.cursor?.pageIndex ?? 0),
    );
    setActivePageIndex(restoredPage);

    const firstProse =
      initialSnap.pages[restoredPage]?.blocks.find((b) => b.type === 'prose')
        ?.id || '';
    setActiveProseBlockId(localDraft?.cursor?.blockId || firstProse);
  }, [activeNote, syncHistoryFlags]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // Track Fullscreen API state cleanly
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen((prev) => (prev ? false : prev));
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && editorRootRef.current?.requestFullscreen) {
        await editorRootRef.current.requestFullscreen();
        setIsFullscreen(true);
        return;
      }
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
        return;
      }
    } catch {
      // Fallback to CSS fixed fullscreen mode inside iframe environments
    }
    setIsFullscreen((prev) => !prev);
  };

  // Keep active selection saved whenever cursor moves inside any prose block
  const handleSelectionChangeInProse = useCallback(
    (pageIndex: number, blockId: string) => {
      const el = proseRefs.current.get(blockId);
      const sel = window.getSelection();
      if (el && sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0).cloneRange();
        const offset = getCaretCharacterOffsetWithin(el);
        savedSelectionRef.current = {
          pageIndex,
          blockId,
          range,
          offset,
        };
      }
      setFormatState({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
      });
    },
    [],
  );

  // Scroll caret cleanly into view horizontally & vertically
  const scrollCaretVisible = useCallback(() => {
    const container = scrollContainerRef.current;
    const sel = window.getSelection();
    if (!container || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const rects = range.getClientRects();
    const caretRect = rects[0] || range.getBoundingClientRect();
    if (!caretRect || (caretRect.left === 0 && caretRect.top === 0)) return;

    const cRect = container.getBoundingClientRect();
    const padX = 56;
    const padY = 48;

    if (caretRect.right > cRect.right - padX) {
      container.scrollLeft += caretRect.right - (cRect.right - padX);
    } else if (caretRect.left < cRect.left + padX) {
      container.scrollLeft -= cRect.left + padX - caretRect.left;
    }

    if (caretRect.bottom > cRect.bottom - padY) {
      container.scrollTop += caretRect.bottom - (cRect.bottom - padY);
    } else if (caretRect.top < cRect.top + padY) {
      container.scrollTop -= cRect.top + padY - caretRect.top;
    }
  }, []);

  // Restore caret into saved prose block if focus drifted to toolbar button
  const restoreSavedProseSelection = useCallback(() => {
    const saved = savedSelectionRef.current;
    const targetBlockId = saved.blockId || activeProseBlockId;
    const el = proseRefs.current.get(targetBlockId);
    if (!el) return null;
    el.focus();
    const sel = window.getSelection();
    if (sel && saved.range && el.contains(saved.range.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(saved.range);
      return saved.range;
    }
    setCaretAtCharacterOffset(el, saved.offset || 0);
    if (sel && sel.rangeCount > 0) {
      return sel.getRangeAt(0);
    }
    return null;
  }, [activeProseBlockId]);

  // Unified Undo / Redo handlers
  const handleUndo = useCallback(() => {
    if (historyRef.current.past.length === 0) return;
    const previous =
      historyRef.current.past[historyRef.current.past.length - 1];
    historyRef.current = {
      past: historyRef.current.past.slice(0, -1),
      present: previous,
      future: [historyRef.current.present, ...historyRef.current.future],
    };
    latestSnapshotRef.current = previous;
    setSnapshot(previous);
    setSyncEpoch((e) => e + 1);
    syncHistoryFlags();
    schedulePersistence(previous);
  }, [schedulePersistence, syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    if (historyRef.current.future.length === 0) return;
    const next = historyRef.current.future[0];
    historyRef.current = {
      past: [...historyRef.current.past, historyRef.current.present],
      present: next,
      future: historyRef.current.future.slice(1),
    };
    latestSnapshotRef.current = next;
    setSnapshot(next);
    setSyncEpoch((e) => e + 1);
    syncHistoryFlags();
    schedulePersistence(next);
  }, [schedulePersistence, syncHistoryFlags]);

  const handleManualSave = useCallback(async () => {
    if (!activeNote) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    await persistSnapshotNow(latestSnapshotRef.current, activeNote);
  }, [activeNote, persistSnapshotNow]);

  const handleFitZoom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) {
      setZoom(1);
      return;
    }
    const baseWidth = getBaseWidthPxForMode(latestSnapshotRef.current.pageWidthMode);
    const availableWidth = Math.max(240, container.clientWidth - 36);
    const targetZoom = clampEditorZoom(availableWidth / baseWidth);
    setZoom(targetZoom);
  }, []);

  // Global keyboard shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z, Ctrl+S, Ctrl+0, Ctrl+/-/B/I/U)
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        void handleManualSave();
        return;
      }
      if (key === 'z' && !e.shiftKey) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if (key === 'y' || (key === 'z' && e.shiftKey)) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          e.preventDefault();
          handleRedo();
        }
        return;
      }
      if (key === '0') {
        e.preventDefault();
        handleFitZoom();
        return;
      }
      if (key === '=' || key === '+') {
        e.preventDefault();
        setZoom((z) => editorZoomInStep(z));
        return;
      }
      if (key === '-') {
        e.preventDefault();
        setZoom((z) => editorZoomOutStep(z));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFitZoom, handleManualSave, handleRedo, handleUndo]);

  // Close menus on outside click
  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenu]);

  // Formatting commands (B / I / U / Ink / Highlight) applying ONLY to text
  const applyTextFormatCommand = (
    cmd: 'bold' | 'italic' | 'underline' | 'foreColor' | 'hiliteColor' | 'removeHighlight',
    value?: string,
  ) => {
    const activePage = snapshot.pages[activePageIndex];
    const targetBlockId =
      activeProseBlockId ||
      activePage?.blocks.find((b) => b.type === 'prose')?.id ||
      '';
    const el = proseRefs.current.get(targetBlockId);
    if (!el) return;

    restoreSavedProseSelection();

    try {
      document.execCommand('styleWithCSS', false, 'false');
    } catch {
      // ignore unsupported browsers
    }

    if (cmd === 'foreColor' && value) {
      setActiveInkColor(value);
      document.execCommand('foreColor', false, value);
    } else if (cmd === 'hiliteColor' && value) {
      setActiveHighlightColor(value);
      try {
        document.execCommand('hiliteColor', false, value);
      } catch {
        document.execCommand('backColor', false, value);
      }
    } else if (cmd === 'removeHighlight') {
      try {
        document.execCommand('hiliteColor', false, 'transparent');
      } catch {
        document.execCommand('backColor', false, 'transparent');
      }
    } else {
      document.execCommand(cmd, false);
    }

    scrubContainerBackgroundColors(el);

    const nextHtml = el.innerHTML;
    const nextPages = snapshot.pages.map((p, idx) =>
      idx === activePageIndex
        ? {
            ...p,
            blocks: p.blocks.map((b) =>
              b.id === targetBlockId && b.type === 'prose'
                ? { ...b, html: nextHtml }
                : b,
            ),
          }
        : p,
    );
    commitSnapshot({ ...snapshot, pages: nextPages }, { pushUndo: true });
    handleSelectionChangeInProse(activePageIndex, targetBlockId);
    setOpenMenu(null);
  };

  // Switch active page style ("Plain" vs "Hindi" vs "English") ONLY on activePageIndex
  const setActivePageStyle = (nextStyle: PageStyle) => {
    const nextPages = snapshot.pages.map((p, idx) =>
      idx === activePageIndex ? { ...p, pageStyle: nextStyle } : p,
    );
    commitSnapshot(
      { ...snapshot, pages: nextPages },
      { pushUndo: true, bumpSyncEpoch: true },
    );
    setOpenMenu(null);
  };

  // Insert Accounting Format at EXACT saved cursor position inside prose (splits prose block!)
  const insertAccountingFormatAtCursor = (formatType: AccountingFormatType) => {
    const newBlock = createEmptyAccountingBlock(formatType);
    const targetPageIdx = Math.min(activePageIndex, snapshot.pages.length - 1);
    const page = snapshot.pages[targetPageIdx];
    const targetBlockId =
      activeProseBlockId ||
      page.blocks.find((b) => b.type === 'prose')?.id ||
      '';
    const proseEl = targetBlockId ? proseRefs.current.get(targetBlockId) : null;
    const range = proseEl ? restoreSavedProseSelection() : null;

    let nextBlocks = [...page.blocks];
    const idx = nextBlocks.findIndex((b) => b.id === targetBlockId);
    const lh = getLineHeightForStyle(page.pageStyle);

    if (idx !== -1 && proseEl && range && proseEl.contains(range.startContainer)) {
      const { beforeHtml, afterHtml } = extractRangeSplitHtml(proseEl, range);
      const beforeBlock: ProseBlockData = {
        id: nextBlocks[idx].id,
        type: 'prose',
        html: beforeHtml || `<div style="min-height:${lh}px;"><br></div>`,
      };
      const afterBlock: ProseBlockData = {
        id: makeNoteId('pr'),
        type: 'prose',
        html: afterHtml || `<div style="min-height:${lh}px;"><br></div>`,
      };
      nextBlocks.splice(idx, 1, beforeBlock, newBlock, afterBlock);
      setActiveProseBlockId(afterBlock.id);
    } else {
      const trailingProse: ProseBlockData = {
        id: makeNoteId('pr'),
        type: 'prose',
        html: `<div style="min-height:${lh}px;"><br></div>`,
      };
      nextBlocks = [...nextBlocks, newBlock, trailingProse];
      setActiveProseBlockId(trailingProse.id);
    }

    const nextPages = snapshot.pages.map((p, pIdx) =>
      pIdx === targetPageIdx ? { ...p, blocks: nextBlocks } : p,
    );
    commitSnapshot(
      { ...snapshot, pages: nextPages },
      { pushUndo: true, bumpSyncEpoch: true },
    );
    setOpenMenu(null);
  };

  // Insert Shape at visible scroll viewport center on active page
  const insertShapeAtViewportCenter = (shapeType: ShapeType) => {
    const container = scrollContainerRef.current;
    const pageEl = document.querySelector(
      `[data-note-page-index="${activePageIndex}"]`,
    ) as HTMLElement | null;

    let x = 140;
    let y = 140;
    if (container && pageEl) {
      const cRect = container.getBoundingClientRect();
      const pRect = pageEl.getBoundingClientRect();
      const centerViewportX = (cRect.left + cRect.right) / 2;
      const centerViewportY = (cRect.top + cRect.bottom) / 2;
      x = Math.max(
        40,
        Math.round((centerViewportX - pRect.left) / Math.max(0.2, zoom) - 70),
      );
      y = Math.max(
        30,
        Math.round((centerViewportY - pRect.top) / Math.max(0.2, zoom) - 45),
      );
    }

    const newShape: NoteShapeItem = {
      id: makeNoteId('shp'),
      shapeType,
      x,
      y,
      width: shapeType === 'line' || shapeType === 'arrow' ? 160 : 120,
      height: shapeType === 'line' ? 32 : shapeType === 'arrow' ? 44 : 90,
      rotation: 0,
      color: activeInkColor || '#1D4ED8',
      strokeWidth: 2,
    };

    const nextPages = snapshot.pages.map((p, idx) =>
      idx === activePageIndex
        ? { ...p, shapes: [...p.shapes, newShape] }
        : p,
    );
    commitSnapshot({ ...snapshot, pages: nextPages }, { pushUndo: true });
    setSelectedShapeId(newShape.id);
    setOpenMenu(null);
  };

  // Add Pages (+1 or +28 capped at 50)
  const addPages = (countToAdd: number) => {
    if (snapshot.pages.length >= MAX_NOTE_PAGES) return;
    const room = MAX_NOTE_PAGES - snapshot.pages.length;
    const actualAdd = Math.min(countToAdd, room);
    if (actualAdd <= 0) return;

    const currentStyle =
      snapshot.pages[activePageIndex]?.pageStyle || 'plain';
    const lh = getLineHeightForStyle(currentStyle);
    const added: NotePageData[] = Array.from({ length: actualAdd }, () =>
      createBlankPage(currentStyle, getDefaultEmptyProseHtml(lh, 16)),
    );
    const nextPages = [...snapshot.pages, ...added];
    const nextActiveIndex = snapshot.pages.length;
    commitSnapshot(
      { ...snapshot, pages: nextPages },
      { pushUndo: true, bumpSyncEpoch: true },
    );
    setActivePageIndex(nextActiveIndex);
    setActiveProseBlockId(added[0].blocks[0].id);
  };

  // Cycle Starting Page Width ("∞": 100% -> 135% -> 165%)
  const handleCycleWidth = () => {
    const nextMode: PageWidthMode = cyclePageWidthMode(snapshot.pageWidthMode);
    commitSnapshot({ ...snapshot, pageWidthMode: nextMode }, { pushUndo: true });
  };

  // Insert OCR extracted text at saved cursor position
  const insertTextAtCursor = useCallback(
    (rawText: string) => {
      const targetPageIdx = Math.min(activePageIndex, snapshot.pages.length - 1);
      const page = snapshot.pages[targetPageIdx];
      const targetBlockId =
        activeProseBlockId ||
        page.blocks.find((b) => b.type === 'prose')?.id ||
        '';
      const el = proseRefs.current.get(targetBlockId);
      const lh = getLineHeightForStyle(page.pageStyle);
      const htmlToInsert = plainTextToLineDivs(rawText, lh);

      if (el) {
        restoreSavedProseSelection();
        document.execCommand('insertHTML', false, htmlToInsert);
        const nextHtml = el.innerHTML;
        const nextPages = snapshot.pages.map((p, idx) =>
          idx === targetPageIdx
            ? {
                ...p,
                blocks: p.blocks.map((b) =>
                  b.id === targetBlockId && b.type === 'prose'
                    ? { ...b, html: nextHtml }
                    : b,
                ),
              }
            : p,
        );
        commitSnapshot({ ...snapshot, pages: nextPages }, { pushUndo: true });
        requestAnimationFrame(() => scrollCaretVisible());
      } else {
        const nextPages = snapshot.pages.map((p, idx) => {
          if (idx !== targetPageIdx) return p;
          const proseIdx = p.blocks.findIndex((b) => b.type === 'prose');
          if (proseIdx === -1) return p;
          const b = p.blocks[proseIdx] as ProseBlockData;
          const nextBlocks = [...p.blocks];
          nextBlocks[proseIdx] = { ...b, html: b.html + htmlToInsert };
          return { ...p, blocks: nextBlocks };
        });
        commitSnapshot(
          { ...snapshot, pages: nextPages },
          { pushUndo: true, bumpSyncEpoch: true },
        );
      }
    },
    [
      activePageIndex,
      activeProseBlockId,
      commitSnapshot,
      restoreSavedProseSelection,
      scrollCaretVisible,
      snapshot,
    ],
  );

  // OCR file scan handler
  const handleOcrFileSelected = async (
    file: File | undefined,
    sourceLabel: string,
  ) => {
    if (!file) return;
    setOpenMenu(null);
    setOcrError('');
    setOcrBusy(true);
    setOcrProgressLabel(`Scanning ${sourceLabel}...`);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      const response = await fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mimeType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
          dataBase64: dataUrl,
          script: ocrScript,
        }),
      });

      const payload = (await response.json()) as { text?: string; error?: string };
      if (!response.ok || !payload.text) {
        throw new Error(payload.error || 'Could not extract text from file.');
      }

      insertTextAtCursor(payload.text);
      setOcrProgressLabel('');
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'OCR scanning failed.');
      setOcrProgressLabel('');
    } finally {
      setOcrBusy(false);
    }
  };

  // Pinch-to-zoom handlers for touch devices
  const handleTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = {
        distance: Math.hypot(dx, dy),
        zoom,
      };
    }
  };

  const handleTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      if (pinchStartRef.current.distance > 10) {
        const ratio = currentDist / pinchStartRef.current.distance;
        setZoom(clampEditorZoom(pinchStartRef.current.zoom * ratio));
      }
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
  };

  const activePage = snapshot.pages[activePageIndex] || snapshot.pages[0];
  const baseWidthPx = getBaseWidthPxForMode(snapshot.pageWidthMode);

  if (!activeNote) {
    return (
      <div className="min-h-screen bg-[#09142A] text-white flex items-center justify-center p-6">
        <p className="text-sm text-slate-300">Opening blank notebook...</p>
      </div>
    );
  }

  return (
    <div
      ref={editorRootRef}
      className={`flex flex-col bg-[#0B1528] text-white ${
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen'
          : 'min-h-[calc(100vh-56px)]'
      }`}
    >
      {/* Hidden OCR File Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleOcrFileSelected(e.target.files?.[0], 'Camera');
          e.target.value = '';
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleOcrFileSelected(e.target.files?.[0], 'Image');
          e.target.value = '';
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          void handleOcrFileSelected(e.target.files?.[0], 'PDF');
          e.target.value = '';
        }}
      />

      {/* 1. COMPACT SINGLE-ROW EDITOR TOP BAR */}
      <div className="border-b border-white/10 bg-[#09142A] px-2.5 sm:px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={async () => {
              await handleManualSave();
              onBackToNotes();
            }}
            title="Back to Library"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Library</span>
          </button>

          <input
            type="text"
            value={snapshot.title}
            onChange={(e) =>
              commitSnapshot(
                { ...snapshot, title: e.target.value },
                { pushUndo: true },
              )
            }
            aria-label="Note title"
            placeholder="Note Title..."
            className="h-8 min-w-[120px] sm:min-w-[200px] max-w-[320px] flex-1 px-2.5 rounded-lg bg-[#122245] border border-white/10 text-sm font-bold text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
          />

          <button
            type="button"
            onClick={() => setDetailsOpen((o) => !o)}
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              detailsOpen
                ? 'bg-blue-600/20 border-blue-400 text-blue-300'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            <span>Details</span>
            {detailsOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Save Status Indicator */}
          <span
            className={`hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
              savePhase === 'error'
                ? 'bg-red-500/20 text-red-300'
                : savePhase === 'saving'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'bg-emerald-500/15 text-emerald-300'
            }`}
            title={saveErrorText || undefined}
          >
            {savePhase === 'saving'
              ? 'Saving...'
              : savePhase === 'error'
                ? 'Sync Err'
                : 'Saved'}
          </span>

          {/* Undo / Redo */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={!historyMeta.canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-35 text-white cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!historyMeta.canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-35 text-white cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          {/* Sound Toggle */}
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Sound On' : 'Sound Muted'}
              aria-label="Toggle sound"
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border border-white/10 cursor-pointer ${
                soundEnabled
                  ? 'bg-white/5 text-blue-300 hover:bg-white/10'
                  : 'bg-white/5 text-slate-400 hover:bg-white/10'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
          )}

          {/* Manual Save */}
          <button
            type="button"
            onClick={() => void handleManualSave()}
            title="Save Copy (Ctrl+S)"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save</span>
          </button>

          {/* Read View */}
          {onReadNote && (
            <button
              type="button"
              onClick={async () => {
                await handleManualSave();
                onReadNote(activeNote.id);
              }}
              title="Open Reader View"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-teal-400" />
              <span className="hidden sm:inline">Read</span>
            </button>
          )}

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label="Toggle Fullscreen"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Details Strip: Subject, Class, Chapter, Notebook */}
      {detailsOpen && (
        <div className="border-b border-white/10 bg-[#0F1C36] px-3 sm:px-4 py-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="flex flex-col gap-0.5 text-[11px] text-slate-300">
            <span>Subject</span>
            <input
              type="text"
              value={snapshot.subject}
              onChange={(e) =>
                commitSnapshot(
                  { ...snapshot, subject: e.target.value },
                  { pushUndo: true },
                )
              }
              placeholder="e.g. Accountancy"
              className="h-8 px-2.5 rounded-lg bg-[#09142A] border border-white/10 text-xs text-white focus:outline-none focus:border-blue-400"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-slate-300">
            <span>Class</span>
            <input
              type="text"
              value={snapshot.classLevel}
              onChange={(e) =>
                commitSnapshot(
                  { ...snapshot, classLevel: e.target.value },
                  { pushUndo: true },
                )
              }
              placeholder="e.g. Class 12"
              className="h-8 px-2.5 rounded-lg bg-[#09142A] border border-white/10 text-xs text-white focus:outline-none focus:border-blue-400"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-slate-300">
            <span>Chapter</span>
            <input
              type="text"
              value={snapshot.chapter}
              onChange={(e) =>
                commitSnapshot(
                  { ...snapshot, chapter: e.target.value },
                  { pushUndo: true },
                )
              }
              placeholder="e.g. Journal & Ledger"
              className="h-8 px-2.5 rounded-lg bg-[#09142A] border border-white/10 text-xs text-white focus:outline-none focus:border-blue-400"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-slate-300">
            <span>Notebook</span>
            <input
              type="text"
              value={snapshot.notebook}
              onChange={(e) =>
                commitSnapshot(
                  { ...snapshot, notebook: e.target.value },
                  { pushUndo: true },
                )
              }
              placeholder="e.g. Fair Copy"
              className="h-8 px-2.5 rounded-lg bg-[#09142A] border border-white/10 text-xs text-white focus:outline-none focus:border-blue-400"
            />
          </label>
        </div>
      )}

      {/* 2. STUDIO TOOLBAR (Plain/Hindi -> Format -> Shapes -> +OCR -> Aa Styles -> Zoom/Fit/Pages/Paper/Width) */}
      <div
        className="border-b border-white/10 bg-[#101E3A] px-2.5 sm:px-4 py-1.5 flex flex-wrap items-center gap-1.5 relative z-30"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Plain / Hindi Active Page Toggle */}
        <div className="inline-flex items-center rounded-lg bg-[#09142A] p-0.5 border border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setActivePageStyle('plain')}
            className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activePage.pageStyle === 'plain'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Plain
          </button>
          <button
            type="button"
            onClick={() => setActivePageStyle('hindi')}
            className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activePage.pageStyle === 'hindi'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Hindi
          </button>
        </div>

        {/* Format Dropdown (8 Items) */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu((m) => (m === 'format' ? null : 'format'));
            }}
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
              openMenu === 'format'
                ? 'bg-blue-600 border-blue-400 text-white'
                : 'bg-[#09142A] border-white/15 text-slate-200 hover:border-blue-400'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Format</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          {openMenu === 'format' && (
            <div className="absolute left-0 top-full mt-1 w-60 rounded-xl bg-[#0F1E3C] border border-white/15 shadow-2xl py-1 z-50">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-300">
                Page Ruling (Active Page)
              </div>
              <button
                type="button"
                onClick={() => setActivePageStyle('plain')}
                className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-blue-600/25 cursor-pointer ${
                  activePage.pageStyle === 'plain' ? 'text-blue-300 font-bold' : 'text-slate-200'
                }`}
              >
                <span>1. Blank Page</span>
                {activePage.pageStyle === 'plain' && <Check className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setActivePageStyle('hindi')}
                className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-blue-600/25 cursor-pointer ${
                  activePage.pageStyle === 'hindi' ? 'text-blue-300 font-bold' : 'text-slate-200'
                }`}
              >
                <span>2. Hindi Ruled</span>
                {activePage.pageStyle === 'hindi' && <Check className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setActivePageStyle('english')}
                className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-blue-600/25 cursor-pointer ${
                  activePage.pageStyle === 'english' ? 'text-blue-300 font-bold' : 'text-slate-200'
                }`}
              >
                <span>3. English Ruled</span>
                {activePage.pageStyle === 'english' && <Check className="w-3.5 h-3.5" />}
              </button>

              <div className="my-1 border-t border-white/10" />
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Accounting Formats (At Cursor)
              </div>
              {(
                [
                  ['4. Journal Entry (at cursor)', 'journal'],
                  ['5. Ledger Account (T-Format)', 'ledger'],
                  ['6. Cash Book (at cursor)', 'cash_book'],
                  ['7. Trial Balance (at cursor)', 'trial_balance'],
                  ['8. Balance Sheet (at cursor)', 'balance_sheet'],
                ] as const
              ).map(([label, fmt]) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => insertAccountingFormatAtCursor(fmt)}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-100 hover:bg-blue-600/30 cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Shapes Dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu((m) => (m === 'shapes' ? null : 'shapes'));
            }}
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
              openMenu === 'shapes'
                ? 'bg-blue-600 border-blue-400 text-white'
                : 'bg-[#09142A] border-white/15 text-slate-200 hover:border-blue-400'
            }`}
          >
            <Shapes className="w-3.5 h-3.5" />
            <span>Shapes</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          {openMenu === 'shapes' && (
            <div className="absolute left-0 top-full mt-1 w-48 rounded-xl bg-[#0F1E3C] border border-white/15 shadow-2xl py-1 z-50">
              {(
                [
                  ['Rectangle', 'rectangle', Square],
                  ['Circle / Ellipse', 'circle', Circle],
                  ['Triangle', 'triangle', Triangle],
                  ['Arrow Pointer', 'arrow', MoveRight],
                  ['Straight Line', 'line', Minus],
                ] as const
              ).map(([label, type, Icon]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => insertShapeAtViewportCenter(type)}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-100 hover:bg-blue-600/30 flex items-center gap-2 cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 text-blue-300" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* + OCR Scan Menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu((m) => (m === 'ocr' ? null : 'ocr'));
            }}
            disabled={ocrBusy}
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
              openMenu === 'ocr' || ocrBusy
                ? 'bg-teal-600 border-teal-400 text-white'
                : 'bg-[#09142A] border-white/15 text-teal-300 hover:border-teal-400'
            }`}
          >
            <ScanText className="w-3.5 h-3.5" />
            <span>{ocrBusy ? 'Scanning...' : '+ OCR'}</span>
          </button>
          {openMenu === 'ocr' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 top-full mt-1 w-64 rounded-xl bg-[#0F1E3C] border border-white/15 shadow-2xl p-3 space-y-2.5 z-50"
            >
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  OCR Script
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['english', 'English'],
                      ['hindi', 'हिन्दी'],
                      ['both', 'Both'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setOcrScript(val)}
                      className={`h-7 rounded-lg text-xs font-semibold cursor-pointer border ${
                        ocrScript === val
                          ? 'bg-teal-600 border-teal-400 text-white'
                          : 'bg-[#09142A] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-white/10">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Import Source
                </p>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-full h-8 px-2.5 rounded-lg bg-[#09142A] hover:bg-blue-600/30 border border-white/10 flex items-center gap-2 text-xs text-white cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-teal-300" />
                  <span>Camera Capture</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="w-full h-8 px-2.5 rounded-lg bg-[#09142A] hover:bg-blue-600/30 border border-white/10 flex items-center gap-2 text-xs text-white cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-blue-300" />
                  <span>Gallery Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="w-full h-8 px-2.5 rounded-lg bg-[#09142A] hover:bg-blue-600/30 border border-white/10 flex items-center gap-2 text-xs text-white cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-amber-300" />
                  <span>PDF Document</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile "Aa" Toggle */}
        <button
          type="button"
          onClick={() => setMobileToolsExpanded((v) => !v)}
          className={`sm:hidden inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
            mobileToolsExpanded
              ? 'bg-blue-600 border-blue-400 text-white'
              : 'bg-[#09142A] border-white/15 text-slate-200'
          }`}
        >
          <span>Aa</span>
        </button>

        {/* Text Formatting Group (Always inline on sm+, collapsible under "Aa" on mobile) */}
        <div
          className={`${
            mobileToolsExpanded ? 'flex' : 'hidden sm:flex'
          } items-center gap-1 flex-wrap`}
        >
          {/* Bold / Italic / Underline */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applyTextFormatCommand('bold');
            }}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border cursor-pointer ${
              formatState.bold
                ? 'bg-blue-600 border-blue-400 text-white'
                : 'bg-[#09142A] border-white/15 text-slate-200 hover:border-blue-400'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applyTextFormatCommand('italic');
            }}
            title="Italic (Ctrl+I)"
            aria-label="Italic"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border cursor-pointer ${
              formatState.italic
                ? 'bg-blue-600 border-blue-400 text-white'
                : 'bg-[#09142A] border-white/15 text-slate-200 hover:border-blue-400'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applyTextFormatCommand('underline');
            }}
            title="Underline (Ctrl+U)"
            aria-label="Underline"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border cursor-pointer ${
              formatState.underline
                ? 'bg-blue-600 border-blue-400 text-white'
                : 'bg-[#09142A] border-white/15 text-slate-200 hover:border-blue-400'
            }`}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>

          {/* 5 Ink Colors */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((m) => (m === 'ink' ? null : 'ink'));
              }}
              title="Text Ink Color"
              className={`inline-flex items-center gap-1.5 h-8 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                openMenu === 'ink'
                  ? 'bg-blue-600 border-blue-400 text-white'
                  : 'bg-[#09142A] border-white/15 text-slate-200'
              }`}
            >
              <span className="font-bold">A</span>
              <span
                className="w-3 h-3 rounded-full border border-white/50"
                style={{ backgroundColor: activeInkColor }}
              />
            </button>
            {openMenu === 'ink' && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 top-full mt-1 p-2 rounded-xl bg-[#0F1E3C] border border-white/15 shadow-2xl flex items-center gap-1.5 z-50"
              >
                {INK_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyTextFormatCommand('foreColor', c.value);
                    }}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${
                      activeInkColor === c.value
                        ? 'border-white ring-2 ring-blue-400'
                        : 'border-white/30'
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* 4 Highlight Swatches + Eraser */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((m) => (m === 'highlight' ? null : 'highlight'));
              }}
              title="Highlight Text"
              className={`inline-flex items-center gap-1.5 h-8 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                openMenu === 'highlight'
                  ? 'bg-blue-600 border-blue-400 text-white'
                  : 'bg-[#09142A] border-white/15 text-slate-200'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span
                className="w-3 h-3 rounded-xs border border-slate-500"
                style={{ backgroundColor: activeHighlightColor }}
              />
            </button>
            {openMenu === 'highlight' && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 top-full mt-1 p-2 rounded-xl bg-[#0F1E3C] border border-white/15 shadow-2xl flex items-center gap-1.5 z-50"
              >
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={`Highlight ${c.label}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyTextFormatCommand('hiliteColor', c.value);
                    }}
                    className={`w-6 h-6 rounded-md border cursor-pointer transition-transform hover:scale-110 ${
                      activeHighlightColor === c.value
                        ? 'border-white ring-2 ring-blue-400'
                        : 'border-slate-500'
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
                <button
                  type="button"
                  title="Clear Highlight"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyTextFormatCommand('removeHighlight');
                  }}
                  className="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/20 inline-flex items-center justify-center text-slate-200 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Spacer */}
        <div className="flex-1 min-w-[4px]" />

        {/* View, Zoom, Page Counter, Paper & Width Controls */}
        <div className="flex items-center flex-wrap gap-1.5">
          {/* Fit Button */}
          <button
            type="button"
            onClick={handleFitZoom}
            title="Fit wide page to screen (Ctrl+0)"
            className="h-8 px-2 rounded-lg border border-white/15 bg-[#09142A] hover:border-blue-400 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
          >
            Fit
          </button>

          {/* Zoom Controls (20% - 150%) */}
          <div className="inline-flex items-center rounded-lg bg-[#09142A] border border-white/15 h-8">
            <button
              type="button"
              onClick={() => setZoom((z) => editorZoomOutStep(z))}
              disabled={zoom <= EDITOR_MIN_ZOOM}
              title="Zoom Out (Ctrl+-)"
              aria-label="Zoom Out"
              className="w-7 h-full inline-flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-bold tabular-nums text-white min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => editorZoomInStep(z))}
              disabled={zoom >= EDITOR_MAX_ZOOM}
              title="Zoom In (Ctrl++)"
              aria-label="Zoom In"
              className="w-7 h-full inline-flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Page Counter + "+Pg" + "28" quick add */}
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#09142A] border border-white/15 px-2 h-8 text-[11px] font-semibold tabular-nums text-slate-200">
            <span>
              Page {activePageIndex + 1} / {snapshot.pages.length}
            </span>
            <button
              type="button"
              onClick={() => addPages(1)}
              disabled={snapshot.pages.length >= MAX_NOTE_PAGES}
              title="Add 1 Page (Max 50)"
              className="ml-1 px-1.5 h-6 rounded bg-blue-600/25 hover:bg-blue-600 text-blue-200 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              +Pg
            </button>
            <button
              type="button"
              onClick={() => addPages(28)}
              disabled={snapshot.pages.length >= MAX_NOTE_PAGES}
              title="Quick Add 28 Pages (Max 50)"
              className="px-1.5 h-6 rounded bg-white/10 hover:bg-blue-600 text-slate-200 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              28
            </button>
          </div>

          {/* Paper Background Swatches */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((m) => (m === 'paper' ? null : 'paper'));
              }}
              title="Paper Background"
              className="inline-flex items-center gap-1.5 h-8 px-2 rounded-lg border border-white/15 bg-[#09142A] hover:border-blue-400 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <span
                className="w-3.5 h-3.5 rounded-xs border border-slate-500"
                style={{ backgroundColor: snapshot.paperColor }}
              />
              <span className="hidden lg:inline">Paper</span>
            </button>
            {openMenu === 'paper' && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-full mt-1 p-2 rounded-xl bg-[#0F1E3C] border border-white/15 shadow-2xl flex items-center gap-1.5 z-50"
              >
                {PAPER_COLORS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    title={p.label}
                    onClick={() => {
                      commitSnapshot(
                        { ...snapshot, paperColor: p.value as PaperColor },
                        { pushUndo: true },
                      );
                      setOpenMenu(null);
                    }}
                    className={`w-6 h-6 rounded-md border-2 cursor-pointer transition-transform hover:scale-110 ${
                      snapshot.paperColor === p.value
                        ? 'border-blue-400 ring-2 ring-white'
                        : 'border-slate-500'
                    }`}
                    style={{ backgroundColor: p.value }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Starting Width Cycle Button ("∞": 100% -> 135% -> 165%) */}
          <button
            type="button"
            onClick={handleCycleWidth}
            title={`Starting Width: ${snapshot.pageWidthMode} (Click to cycle 100% → 135% → 165%)`}
            className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border border-white/15 bg-[#09142A] hover:border-blue-400 text-xs font-semibold tabular-nums text-slate-200 whitespace-nowrap cursor-pointer"
          >
            <span>∞</span>
            <span>{snapshot.pageWidthMode}</span>
          </button>
        </div>
      </div>

      {/* OCR Status / Progress Banner */}
      {(ocrBusy || ocrError) && (
        <div
          className={`px-4 py-1.5 text-xs font-medium flex items-center justify-between border-b border-white/10 ${
            ocrError
              ? 'bg-red-950/60 text-red-200'
              : 'bg-teal-950/60 text-teal-200'
          }`}
        >
          <span>{ocrError || ocrProgressLabel}</span>
          {ocrError && (
            <button
              type="button"
              onClick={() => setOcrError('')}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* 3. MULTI-PAGE INFINITE-EXPANDABLE SCROLL CANVAS */}
      <div
        ref={scrollContainerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={() => {
          setOpenMenu(null);
          setSelectedShapeId(null);
        }}
        className="flex-1 overflow-auto bg-[#172136] p-3 sm:p-6"
      >
        {/* Scaled Sheet Wrapper */}
        <div
          ref={sheetMeasureRef}
          className="mx-auto space-y-6 origin-top-left"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            width: 'max-content',
            minWidth: `${baseWidthPx}px`,
          }}
        >
          {snapshot.pages.map((page, pageIndex) => {
            const isActivePage = pageIndex === activePageIndex;
            const lh = getLineHeightForStyle(page.pageStyle);

            // Resolve authentic notebook paper styling
            const effectiveBg =
              page.pageStyle === 'hindi' && snapshot.paperColor === '#FFFFFF'
                ? '#FFFDF7'
                : snapshot.paperColor;

            const rulingBackgroundImage =
              page.pageStyle === 'hindi'
                ? `repeating-linear-gradient(to bottom, transparent 0px, transparent ${lh - 1}px, #93C5FD ${lh - 1}px, #93C5FD ${lh}px)`
                : page.pageStyle === 'english'
                  ? `repeating-linear-gradient(to bottom, transparent 0px, transparent ${lh - 1}px, #BFDBFE ${lh - 1}px, #BFDBFE ${lh}px)`
                  : 'none';

            return (
              <div key={page.id} className="space-y-1.5">
                {/* Page Divider Line */}
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 px-1 select-none">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded ${
                        isActivePage
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      Page {pageIndex + 1} of {snapshot.pages.length}
                    </span>
                    <span className="text-slate-400">
                      {page.pageStyle === 'hindi'
                        ? 'Hindi Copy (36px)'
                        : page.pageStyle === 'english'
                          ? 'English Ruled (32px)'
                          : 'Plain Page (28px)'}
                    </span>
                  </div>
                </div>

                {/* Single Physical Copy Page (Infinite horizontal expansion, minHeight 720px) */}
                <div
                  data-note-page-index={pageIndex}
                  onMouseDown={() => setActivePageIndex(pageIndex)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActivePageIndex(pageIndex);
                    setSelectedShapeId(null);
                  }}
                  className={`relative rounded-xl shadow-2xl transition-shadow ${
                    isActivePage
                      ? 'ring-2 ring-blue-500/70'
                      : 'ring-1 ring-slate-700/60'
                  }`}
                  style={{
                    backgroundColor: effectiveBg,
                    backgroundImage: rulingBackgroundImage,
                    backgroundPosition: '0 28px',
                    backgroundSize: `100% ${lh}px`,
                    minHeight: `${PAGE_MIN_HEIGHT_PX}px`,
                    minWidth: `${baseWidthPx}px`,
                    width: 'max-content',
                    paddingTop: '28px',
                    paddingBottom: '48px',
                    paddingRight: '48px',
                    paddingLeft:
                      page.pageStyle === 'hindi' || page.pageStyle === 'english'
                        ? '64px'
                        : '32px',
                  }}
                >
                  {/* Vertical Left Red Margin Line for Hindi / English Ruled Pages */}
                  {(page.pageStyle === 'hindi' || page.pageStyle === 'english') && (
                    <div
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 pointer-events-none"
                      style={{
                        left: '48px',
                        width: '1.5px',
                        backgroundColor: '#EF4444',
                      }}
                    />
                  )}

                  {/* Interactive Vector Shapes Overlay Layer */}
                  <ShapesLayer
                    shapes={page.shapes}
                    zoom={zoom}
                    selectedShapeId={isActivePage ? selectedShapeId : null}
                    onSelectShape={(shpId) => {
                      setActivePageIndex(pageIndex);
                      setSelectedShapeId(shpId);
                    }}
                    onUpdateShapes={(nextShapes, commitHistory) => {
                      const nextPages = snapshot.pages.map((p, idx) =>
                        idx === pageIndex ? { ...p, shapes: nextShapes } : p,
                      );
                      commitSnapshot(
                        { ...snapshot, pages: nextPages },
                        { pushUndo: commitHistory },
                      );
                    }}
                  />

                  {/* Interleaved Prose + Inline Accounting Format Blocks */}
                  <div className="relative z-10 space-y-1">
                    {page.blocks.map((block) =>
                      block.type === 'prose' ? (
                        <ProseEditableBlock
                          key={block.id}
                          block={block}
                          pageIndex={pageIndex}
                          pageStyle={page.pageStyle}
                          syncEpoch={syncEpoch}
                          zoom={zoom}
                          activeInkColor={activeInkColor}
                          registerProseRef={registerProseRef}
                          onFocusProse={(pIdx, bId) => {
                            setActivePageIndex(pIdx);
                            setActiveProseBlockId(bId);
                          }}
                          onSelectionChangeInProse={handleSelectionChangeInProse}
                          onHtmlCommit={(pIdx, bId, nextHtml, pushUndo) => {
                            const latest = latestSnapshotRef.current;
                            const nextPages = latest.pages.map((p, idx) =>
                              idx === pIdx
                                ? {
                                    ...p,
                                    blocks: p.blocks.map((b) =>
                                      b.id === bId && b.type === 'prose'
                                        ? { ...b, html: nextHtml }
                                        : b,
                                    ),
                                  }
                                : p,
                            );
                            commitSnapshot(
                              { ...latest, pages: nextPages },
                              { pushUndo },
                            );
                          }}
                          onScrollCaretVisible={scrollCaretVisible}
                        />
                      ) : (
                        <AccountingFormatBlock
                          key={block.id}
                          block={block}
                          pageStyle={page.pageStyle}
                          onChangeBlock={(updatedBlock: AccountingFormatBlockData) => {
                            const latest = latestSnapshotRef.current;
                            const nextPages = latest.pages.map((p, idx) =>
                              idx === pageIndex
                                ? {
                                    ...p,
                                    blocks: p.blocks.map((b) =>
                                      b.id === block.id ? updatedBlock : b,
                                    ),
                                  }
                                : p,
                            );
                            commitSnapshot(
                              { ...latest, pages: nextPages },
                              { pushUndo: true },
                            );
                          }}
                          onDeleteBlock={() => {
                            const latest = latestSnapshotRef.current;
                            const nextPages = latest.pages.map((p, idx) => {
                              if (idx !== pageIndex) return p;
                              const filtered = p.blocks.filter(
                                (b) => b.id !== block.id,
                              );
                              return {
                                ...p,
                                blocks:
                                  filtered.length > 0
                                    ? filtered
                                    : [
                                        {
                                          id: makeNoteId('pr'),
                                          type: 'prose' as const,
                                          html: getDefaultEmptyProseHtml(lh, 10),
                                        },
                                      ],
                              };
                            });
                            commitSnapshot(
                              { ...latest, pages: nextPages },
                              { pushUndo: true, bumpSyncEpoch: true },
                            );
                          }}
                        />
                      ),
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

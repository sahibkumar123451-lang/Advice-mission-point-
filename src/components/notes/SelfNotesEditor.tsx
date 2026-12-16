import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  ArrowLeft,
  Bold,
  Eraser,
  Eye,
  Highlighter,
  Italic,
  Maximize2,
  Minimize2,
  Palette,
  Redo2,
  Save,
  ScanText,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { NoteOcrModal } from './NoteOcrModal';
import type { TranslationBundle } from '../../i18n/translations';
import {
  autoFormatLiveDateToken,
  BASE_SHEET_MIN_HEIGHT_PX,
  BASE_SHEET_WIDTH_PX,
  clampEditorZoom,
  createBlankPage,
  EDITOR_MAX_ZOOM,
  EDITOR_MIN_ZOOM,
  editorZoomInStep,
  editorZoomOutStep,
  extractNotePreviewAndSearchText,
  HIGHLIGHT_COLORS,
  INK_COLORS,
  loadLocalDraftSnapshot,
  makeNoteId,
  normalizeNoteDocumentPages,
  PAPER_COLORS,
  saveLocalDraftSnapshot,
  type CursorSnapshot,
  type EditorDocumentSnapshot,
  type NotePageData,
  type PageStyle,
  type PaperColor,
  type ProseBlockData,
  type SelfNoteDocument,
} from '../../utils/selfNotesLogic';

interface SelfNotesEditorProps {
  notes: SelfNoteDocument[];
  activeNoteId: string;
  isOnline?: boolean;
  t: TranslationBundle;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onSelectNote?: (noteId: string) => void;
  onCreateNote: () => void;
  onSaveNote: (note: SelfNoteDocument) => Promise<SelfNoteDocument>;
  onDeleteNote?: (noteId: string) => Promise<void>;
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

function getLineHeightForStyle(style: PageStyle): number {
  return style === 'hindi' ? 36 : 28;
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

function retargetProseHtmlLineHeights(
  rawHtml: string,
  targetLineHeight: number,
): string {
  if (!rawHtml || !rawHtml.trim()) {
    return getDefaultEmptyProseHtml(targetLineHeight, 16);
  }
  return rawHtml.replace(
    /min-height\s*:\s*\d+px\s*;?/gi,
    `min-height:${targetLineHeight}px;`,
  );
}

/**
 * Merges any legacy multi-page or format-block content cleanly into a single continuous A4 page
 * so no student notes written earlier are ever lost.
 */
function normalizeSingleA4Pages(pages: NotePageData[]): NotePageData[] {
  const firstStyle: PageStyle = pages[0]?.pageStyle === 'hindi' ? 'hindi' : 'plain';
  const lh = getLineHeightForStyle(firstStyle);
  const firstProseId =
    pages[0]?.blocks.find((b) => b.type === 'prose')?.id || makeNoteId('pr');

  const htmlChunks: string[] = [];
  for (const page of pages) {
    for (const block of page.blocks) {
      if (block.type === 'prose') {
        if (block.html && block.html.trim()) {
          htmlChunks.push(retargetProseHtmlLineHeights(block.html, lh));
        }
      } else {
        // Gracefully preserve text from any legacy accounting table block as plain lines
        const tableLines: string[] = [];
        if (block.title) tableLines.push(block.title);
        for (const row of block.rows || []) {
          const line = Object.values(row)
            .map((v) => v.trim())
            .filter(Boolean)
            .join(' | ');
          if (line) tableLines.push(line);
        }
        for (const row of block.rightRows || []) {
          const line = Object.values(row)
            .map((v) => v.trim())
            .filter(Boolean)
            .join(' | ');
          if (line) tableLines.push(line);
        }
        if (tableLines.length > 0) {
          htmlChunks.push(plainTextToLineDivs(tableLines.join('\n'), lh));
        }
      }
    }
  }

  const mergedHtml =
    htmlChunks.length > 0 ? htmlChunks.join('') : getDefaultEmptyProseHtml(lh, 16);

  return [
    {
      id: pages[0]?.id || makeNoteId('pg'),
      pageStyle: firstStyle,
      blocks: [
        {
          id: firstProseId,
          type: 'prose',
          html: mergedHtml,
        },
      ],
      shapes: [],
    },
  ];
}

function buildSnapshotFromNote(note: SelfNoteDocument): EditorDocumentSnapshot {
  const normalized = normalizeSingleA4Pages(normalizeNoteDocumentPages(note));
  return {
    title: note.title || 'Untitled Copy',
    subject: note.subject ?? 'General',
    classLevel: note.classLevel ?? 'Class 12',
    chapter: note.chapter ?? '',
    notebook: note.notebook ?? 'General',
    paperColor: note.paperColor ?? '#FFFFFF',
    pageWidthMode: '100%',
    pages: normalized,
  };
}

function scrubContainerBackgroundColors(rootEl: HTMLElement): void {
  const nodes = rootEl.querySelectorAll('div, p, font, span');
  nodes.forEach((el) => {
    const htmlEl = el as HTMLElement;
    if (
      htmlEl.style &&
      htmlEl.style.backgroundColor &&
      !HIGHLIGHT_COLORS.some(
        (h) => h.value.toLowerCase() === htmlEl.style.backgroundColor.toLowerCase(),
      )
    ) {
      if (htmlEl.tagName === 'DIV' || htmlEl.tagName === 'P') {
        htmlEl.style.backgroundColor = '';
      }
    }
  });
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
  pageStyle: PageStyle;
  syncEpoch: number;
  zoom: number;
  activeInkColor: string;
  registerProseRef: (blockId: string, el: HTMLDivElement | null) => void;
  onFocusProse: (blockId: string) => void;
  onSelectionChangeInProse: (blockId: string) => void;
  onHtmlCommit: (blockId: string, nextHtml: string, pushUndo: boolean) => void;
  onScrollCaretVisible: () => void;
}

function ProseEditableBlock({
  block,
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
  const lastTextBeforeCaretRef = useRef<string>('');
  const undoDebounceRef = useRef<number | null>(null);

  const lineHeight = getLineHeightForStyle(pageStyle);
  const fontSize = pageStyle === 'hindi' ? 17 : 16;

  useEffect(() => {
    const el = divRef.current;
    if (!el) return;
    if (el.innerHTML !== block.html) {
      el.innerHTML = block.html;
    }
  }, [block.id, syncEpoch]);

  useEffect(() => {
    const el = divRef.current;
    if (!el) return;
    if (document.activeElement !== el && el.innerHTML !== block.html) {
      el.innerHTML = block.html;
    }
  }, [block.html]);

  // Direct Click-to-Line Cursor Placement anywhere on the A4 sheet
  const placeCursorAtY = useCallback(
    (clientY: number, preventDefaultFn?: () => void) => {
      const el = divRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const relYUnscaled = (clientY - rect.top) / Math.max(0.2, zoom);
      const clickedLineIndex = Math.max(0, Math.floor(relYUnscaled / lineHeight));

      const lastChild = el.lastElementChild as HTMLElement | null;
      const lastBottomUnscaled = lastChild
        ? (lastChild.getBoundingClientRect().bottom - rect.top) / Math.max(0.2, zoom)
        : 0;

      if (relYUnscaled > lastBottomUnscaled + 4) {
        preventDefaultFn?.();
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
        onHtmlCommit(block.id, nextHtml, false);
        onSelectionChangeInProse(block.id);
        onScrollCaretVisible();
      }
    },
    [block.id, lineHeight, onHtmlCommit, onScrollCaretVisible, onSelectionChangeInProse, zoom],
  );

  const handleContainerMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    onFocusProse(block.id);
    placeCursorAtY(e.clientY, () => e.preventDefault());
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
    onHtmlCommit(block.id, nextHtml, false);
    onSelectionChangeInProse(block.id);
    onScrollCaretVisible();

    if (undoDebounceRef.current) {
      window.clearTimeout(undoDebounceRef.current);
    }
    undoDebounceRef.current = window.setTimeout(() => {
      onHtmlCommit(block.id, el.innerHTML, true);
    }, 450);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      document.execCommand('insertText', false, '    ');
    }
    if (e.key === 'Enter') {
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
          onHtmlCommit(block.id, divRef.current.innerHTML, true);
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
      onMouseDown={handleContainerMouseDown}
      onFocus={() => {
        onFocusProse(block.id);
        onSelectionChangeInProse(block.id);
      }}
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onKeyUp={() => {
        const el = divRef.current;
        if (el) {
          const sel = window.getSelection();
          if (
            sel &&
            sel.rangeCount > 0 &&
            sel.getRangeAt(0).startContainer.nodeType === Node.TEXT_NODE
          ) {
            lastTextBeforeCaretRef.current = (
              sel.getRangeAt(0).startContainer.textContent || ''
            ).slice(0, sel.getRangeAt(0).startOffset);
          }
        }
        onSelectionChangeInProse(block.id);
        onScrollCaretVisible();
      }}
      onMouseUp={() => onSelectionChangeInProse(block.id)}
      onBlur={() => {
        if (undoDebounceRef.current) {
          window.clearTimeout(undoDebounceRef.current);
          undoDebounceRef.current = null;
        }
        if (divRef.current) {
          onHtmlCommit(block.id, divRef.current.innerHTML, true);
        }
      }}
      onPaste={handlePaste}
      className="outline-none focus:outline-none text-left selection:bg-blue-500/20"
      style={{
        whiteSpace: 'pre',
        width: 'max-content',
        minWidth: '100%',
        minHeight: '100%',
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
  onCreateNote,
  onSaveNote,
  onReadNote,
  onBackToNotes,
}: SelfNotesEditorProps) {
  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || notes[0] || null,
    [notes, activeNoteId],
  );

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

  const [activeProseBlockId, setActiveProseBlockId] = useState<string>(
    snapshot.pages[0]?.blocks[0]?.id || '',
  );
  const activeProseBlockIdRef = useRef<string>(activeProseBlockId);
  activeProseBlockIdRef.current = activeProseBlockId;

  // Starts at true A4 size (100% / 1.0) so page is never shrunk automatically
  const [zoom, setZoom] = useState(1);
  const [isOcrOpen, setIsOcrOpen] = useState(false);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [sheetPixelSize, setSheetPixelSize] = useState({
    width: BASE_SHEET_WIDTH_PX,
    height: BASE_SHEET_MIN_HEIGHT_PX,
  });
  const [containerSize, setContainerSize] = useState({
    width: 0,
    height: 0,
  });

  // Compact button click visual feedback
  const [activeFlashBtn, setActiveFlashBtn] = useState<string | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const triggerBtnFlash = useCallback((id: string) => {
    if (flashTimerRef.current) {
      window.clearTimeout(flashTimerRef.current);
    }
    setActiveFlashBtn(id);
    flashTimerRef.current = window.setTimeout(() => {
      setActiveFlashBtn((prev) => (prev === id ? null : prev));
      flashTimerRef.current = null;
    }, 300);
  }, []);

  const [openMenu, setOpenMenu] = useState<'color' | 'highlight' | 'paper' | null>(null);

  const [formatState, setFormatState] = useState({
    bold: false,
    italic: false,
    underline: false,
  });
  const [activeInkColor, setActiveInkColor] = useState<string>('#1F2937');
  const [activeHighlightColor, setActiveHighlightColor] = useState<string>('#FEF08A');

  const editorRootRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sheetMeasureRef = useRef<HTMLDivElement>(null);
  const proseRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const savedSelectionRef = useRef<{
    blockId: string;
    range: Range | null;
    offset: number;
  }>({ blockId: '', range: null, offset: 0 });
  const loadedNoteIdRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestSnapshotRef = useRef<EditorDocumentSnapshot>(snapshot);
  latestSnapshotRef.current = snapshot;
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

  // Measure both scroll viewport and A4 sheet dimensions cleanly
  useEffect(() => {
    const sheetEl = sheetMeasureRef.current;
    const containerEl = scrollContainerRef.current;
    if (typeof ResizeObserver === 'undefined') return;

    const sheetObs = sheetEl
      ? new ResizeObserver((entries) => {
          for (const entry of entries) {
            const w = Math.ceil(entry.contentRect.width);
            const h = Math.ceil(entry.contentRect.height);
            if (w > 0 && h > 0) {
              setSheetPixelSize((prev) =>
                Math.abs(prev.width - w) < 2 && Math.abs(prev.height - h) < 2
                  ? prev
                  : { width: w, height: h },
              );
            }
          }
        })
      : null;
    if (sheetEl && sheetObs) sheetObs.observe(sheetEl);

    const containerObs = containerEl
      ? new ResizeObserver((entries) => {
          for (const entry of entries) {
            const w = Math.floor(entry.contentRect.width);
            const h = Math.floor(entry.contentRect.height);
            if (w > 0 && h > 0) {
              setContainerSize((prev) =>
                Math.abs(prev.width - w) < 2 && Math.abs(prev.height - h) < 2
                  ? prev
                  : { width: w, height: h },
              );
            }
          }
        })
      : null;
    if (containerEl && containerObs) containerObs.observe(containerEl);

    return () => {
      sheetObs?.disconnect();
      containerObs?.disconnect();
    };
  }, []);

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
        pageWidthMode: '100%',
        pageStyle: snapToSave.pages[0]?.pageStyle === 'hindi' ? 'hindi' : 'plain',
        pages: snapToSave.pages,
        content: '',
      };
      dummyDoc.content = extractNotePreviewAndSearchText(dummyDoc);
      try {
        await onSaveNote(dummyDoc);
      } catch {
        // Silent background save retries on next edit or online sync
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

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void persistSnapshotNow(latestSnapshotRef.current, activeNote);
      }, 320);
    },
    [activeNote, persistSnapshotNow],
  );

  const flushLiveProseIntoRef = useCallback((): EditorDocumentSnapshot => {
    const current = latestSnapshotRef.current;
    let changed = false;
    const nextPages = current.pages.map((p) => ({
      ...p,
      blocks: p.blocks.map((b) => {
        if (b.type !== 'prose') return b;
        const liveEl = proseRefs.current.get(b.id);
        if (liveEl && liveEl.innerHTML !== b.html) {
          changed = true;
          return { ...b, html: liveEl.innerHTML };
        }
        return b;
      }),
    }));
    if (!changed) return current;
    const nextSnap = { ...current, pages: nextPages };
    latestSnapshotRef.current = nextSnap;
    return nextSnap;
  }, []);

  const commitSnapshot = useCallback(
    (
      nextSnap: EditorDocumentSnapshot,
      options: { pushUndo?: boolean; bumpSyncEpoch?: boolean; renderState?: boolean } = {},
    ) => {
      const { pushUndo = true, bumpSyncEpoch = false, renderState = true } = options;
      latestSnapshotRef.current = nextSnap;
      if (renderState) {
        setSnapshot(nextSnap);
      }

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
        pageIndex: 0,
        blockId: activeProseBlockIdRef.current,
        offset: savedSelectionRef.current.offset,
      });
    },
    [schedulePersistence, syncHistoryFlags],
  );

  // Load active note + recover offline local draft if newer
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
      initialSnap = {
        ...localDraft.snapshot,
        pageWidthMode: '100%',
        pages: normalizeSingleA4Pages(localDraft.snapshot.pages),
      };
    }

    latestSnapshotRef.current = initialSnap;
    setSnapshot(initialSnap);
    historyRef.current = {
      past: [],
      present: initialSnap,
      future: [],
    };
    syncHistoryFlags();
    setSyncEpoch((e) => e + 1);

    const blockId = initialSnap.pages[0]?.blocks[0]?.id || '';
    setActiveProseBlockId(blockId);
    activeProseBlockIdRef.current = blockId;
    setZoom(1);
  }, [activeNote, syncHistoryFlags]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (flashTimerRef.current) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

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
      // Fallback to fixed overlay fullscreen inside iframe
    }
    setIsFullscreen((prev) => !prev);
  };

  const handleSelectionChangeInProse = useCallback((blockId: string) => {
    const el = proseRefs.current.get(blockId);
    const sel = window.getSelection();
    if (el && sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0).cloneRange();
      const offset = getCaretCharacterOffsetWithin(el);
      savedSelectionRef.current = { blockId, range, offset };
    }
    const nextBold = document.queryCommandState('bold');
    const nextItalic = document.queryCommandState('italic');
    const nextUnderline = document.queryCommandState('underline');
    setFormatState((prev) =>
      prev.bold === nextBold &&
      prev.italic === nextItalic &&
      prev.underline === nextUnderline
        ? prev
        : { bold: nextBold, italic: nextItalic, underline: nextUnderline },
    );
  }, []);

  const scrollCaretVisible = useCallback(() => {
    const container = scrollContainerRef.current;
    const sel = window.getSelection();
    if (!container || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const rects = range.getClientRects();
    const caretRect = rects[0] || range.getBoundingClientRect();
    if (!caretRect || (caretRect.left === 0 && caretRect.top === 0)) return;

    const cRect = container.getBoundingClientRect();
    const padRight = 18;
    const padLeft = 10;
    const padY = 36;

    if (caretRect.right > cRect.right - padRight) {
      container.scrollLeft += caretRect.right - (cRect.right - padRight);
    } else if (container.scrollLeft > 0 && caretRect.left < cRect.left + padLeft) {
      container.scrollLeft = Math.max(
        0,
        container.scrollLeft - (cRect.left + padLeft - caretRect.left),
      );
    }

    if (caretRect.bottom > cRect.bottom - padY) {
      container.scrollTop += caretRect.bottom - (cRect.bottom - padY);
    } else if (container.scrollTop > 0 && caretRect.top < cRect.top + padY) {
      container.scrollTop = Math.max(
        0,
        container.scrollTop - (cRect.top + padY - caretRect.top),
      );
    }
  }, []);

  const restoreSavedProseSelection = useCallback(() => {
    const saved = savedSelectionRef.current;
    const targetBlockId =
      saved.blockId ||
      activeProseBlockIdRef.current ||
      latestSnapshotRef.current.pages[0]?.blocks[0]?.id ||
      '';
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
  }, []);

  const handleUndo = useCallback(() => {
    if (historyRef.current.past.length === 0) return;
    const previous = historyRef.current.past[historyRef.current.past.length - 1];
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
    const flushed = flushLiveProseIntoRef();
    await persistSnapshotNow(flushed, activeNote);
  }, [activeNote, flushLiveProseIntoRef, persistSnapshotNow]);

  const handleFitZoom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) {
      setZoom(1);
      return;
    }
    const availableWidth = Math.max(240, container.clientWidth - 20);
    setZoom(clampEditorZoom(availableWidth / BASE_SHEET_WIDTH_PX));
  }, []);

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

  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenu]);

  const applyTextFormatCommand = (
    cmd: 'bold' | 'italic' | 'underline' | 'foreColor' | 'hiliteColor' | 'removeHighlight',
    value?: string,
  ) => {
    const current = latestSnapshotRef.current;
    const singlePage = current.pages[0];
    const targetBlockId =
      activeProseBlockIdRef.current ||
      singlePage?.blocks.find((b) => b.type === 'prose')?.id ||
      '';
    const el = proseRefs.current.get(targetBlockId);
    if (!el) return;

    restoreSavedProseSelection();

    try {
      document.execCommand('styleWithCSS', false, 'false');
    } catch {
      // ignore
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
    const nextPages: NotePageData[] = [
      {
        ...singlePage,
        blocks: singlePage.blocks.map((b) =>
          b.id === targetBlockId && b.type === 'prose'
            ? { ...b, html: nextHtml }
            : b,
        ),
      },
    ];
    commitSnapshot({ ...current, pages: nextPages }, { pushUndo: true });
    handleSelectionChangeInProse(targetBlockId);
    setOpenMenu(null);
  };

  const setActivePageStyle = (nextStyle: 'plain' | 'hindi') => {
    const current = latestSnapshotRef.current;
    const singlePage = current.pages[0] || createBlankPage(nextStyle);
    const newLh = getLineHeightForStyle(nextStyle);

    const nextPages: NotePageData[] = [
      {
        ...singlePage,
        pageStyle: nextStyle,
        blocks: singlePage.blocks.map((b) => {
          if (b.type !== 'prose') return b;
          const liveEl = proseRefs.current.get(b.id);
          const currentHtml = liveEl ? liveEl.innerHTML : b.html;
          return {
            ...b,
            html: retargetProseHtmlLineHeights(currentHtml, newLh),
          };
        }),
      },
    ];

    commitSnapshot(
      { ...current, pages: nextPages },
      { pushUndo: true, bumpSyncEpoch: true },
    );
    triggerBtnFlash(`style-${nextStyle}`);
  };

  // Non-passive native 2-finger pinch-to-zoom locked strictly to the note canvas
  useEffect(() => {
    const el = scrollContainerRef.current;
    const rootEl = editorRootRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartRef.current = {
          distance: Math.hypot(dx, dy),
          zoom: zoomRef.current,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        if (!pinchStartRef.current) return;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const currentDist = Math.hypot(dx, dy);
        if (pinchStartRef.current.distance > 10) {
          const ratio = currentDist / pinchStartRef.current.distance;
          setZoom(clampEditorZoom(pinchStartRef.current.zoom * ratio));
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStartRef.current = null;
      }
    };

    const preventRootMultiTouch = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    rootEl?.addEventListener('touchmove', preventRootMultiTouch, { passive: false });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      rootEl?.removeEventListener('touchmove', preventRootMultiTouch);
    };
  }, [activeNote?.id]);

  if (!activeNote) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] text-slate-900 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Opening notebook page...</p>
      </div>
    );
  }

  const singlePage = snapshot.pages[0] || createBlankPage('plain');
  const proseBlock =
    (singlePage.blocks.find((b) => b.type === 'prose') as ProseBlockData) || {
      id: makeNoteId('pr'),
      type: 'prose' as const,
      html: getDefaultEmptyProseHtml(getLineHeightForStyle(singlePage.pageStyle), 16),
    };
  const lh = getLineHeightForStyle(singlePage.pageStyle);

  const effectiveBg =
    singlePage.pageStyle === 'hindi' && snapshot.paperColor === '#FFFFFF'
      ? '#FFFDF7'
      : snapshot.paperColor;

  const rulingBackgroundImage =
    singlePage.pageStyle === 'hindi'
      ? `linear-gradient(to bottom, transparent 0px, transparent ${lh - 2}px, #93C5FD ${lh - 2}px, #93C5FD ${lh}px)`
      : 'none';

  // Only show desk space/padding below the page when user has explicitly shrunk it (< 100%)
  const isPageShrunk = zoom < 0.99;
  const unshrunkMinHeight =
    containerSize.height > 0
      ? Math.max(BASE_SHEET_MIN_HEIGHT_PX, Math.ceil(containerSize.height / zoom))
      : BASE_SHEET_MIN_HEIGHT_PX;

  return (
    <div
      ref={editorRootRef}
      style={{ touchAction: 'manipulation' }}
      className={`flex flex-col bg-[#F1F5F9] text-slate-900 ${
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen'
          : 'h-[calc(100dvh-52px)] md:h-[calc(100dvh-64px)]'
      }`}
    >
      {/* 1. COMPACT SINGLE-ROW TOP BAR */}
      <div className="border-b border-slate-200 bg-white px-2 sm:px-3 py-1 flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={async () => {
              triggerBtnFlash('back');
              await handleManualSave();
              onBackToNotes();
            }}
            title="Back to Library"
            aria-label="Back to Library"
            className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border shrink-0 cursor-pointer active:scale-95 transition-all ${
              activeFlashBtn === 'back'
                ? 'border-blue-500 bg-blue-100 text-blue-700 ring-2 ring-blue-400'
                : 'border-transparent hover:bg-slate-100 text-slate-700'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerBtnFlash('undo');
              handleUndo();
            }}
            disabled={!historyMeta.canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border disabled:opacity-35 shrink-0 cursor-pointer active:scale-95 transition-all ${
              activeFlashBtn === 'undo'
                ? 'border-blue-500 bg-blue-100 text-blue-700 ring-2 ring-blue-400'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerBtnFlash('redo');
              handleRedo();
            }}
            disabled={!historyMeta.canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border disabled:opacity-35 shrink-0 cursor-pointer active:scale-95 transition-all ${
              activeFlashBtn === 'redo'
                ? 'border-blue-500 bg-blue-100 text-blue-700 ring-2 ring-blue-400'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerBtnFlash('save');
              void handleManualSave();
            }}
            title="Save Note (Ctrl+S)"
            aria-label="Save Note"
            className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border shrink-0 cursor-pointer active:scale-95 transition-all ${
              activeFlashBtn === 'save'
                ? 'border-emerald-500 bg-emerald-100 text-emerald-700 ring-2 ring-emerald-400'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
          </button>

          {onReadNote && (
            <button
              type="button"
              onClick={async () => {
                triggerBtnFlash('read');
                await handleManualSave();
                onReadNote(activeNote.id);
              }}
              title="Reader View"
              aria-label="Reader View"
              className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border shrink-0 cursor-pointer active:scale-95 transition-all ${
                activeFlashBtn === 'read'
                  ? 'border-blue-500 bg-blue-100 text-blue-700 ring-2 ring-blue-400'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 min-w-0">
          <input
            type="text"
            value={snapshot.title}
            onChange={(e) =>
              commitSnapshot(
                { ...latestSnapshotRef.current, title: e.target.value },
                { pushUndo: true },
              )
            }
            aria-label="Note title"
            placeholder="Note Title..."
            className="h-7 w-28 sm:w-44 md:w-56 px-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white"
          />

          <button
            type="button"
            onClick={() => {
              triggerBtnFlash('fullscreen');
              void toggleFullscreen();
            }}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label="Toggle Fullscreen"
            className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border shrink-0 cursor-pointer active:scale-95 transition-all ${
              isFullscreen
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 2. ESSENTIAL STUDENT TOOLBAR: [Plain | Hindi] · [B I U] · [Ink Color] · [Highlight] · [Paper] · [Zoom] */}
      <div
        className="border-b border-slate-200 bg-white px-2 sm:px-3 py-1 flex items-center flex-wrap gap-1.5 relative z-30 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Plain | Hindi Copy Switch */}
        <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setActivePageStyle('plain')}
            className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
              singlePage.pageStyle === 'plain'
                ? 'bg-white text-[#2563EB] shadow-xs font-bold ring-1 ring-blue-300'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Plain
          </button>
          <button
            type="button"
            onClick={() => setActivePageStyle('hindi')}
            className={`h-7 px-2.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
              singlePage.pageStyle === 'hindi'
                ? 'bg-white text-[#2563EB] shadow-xs font-bold ring-1 ring-blue-300'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hindi
          </button>
        </div>

        {/* Bold / Italic / Underline */}
        <div className="inline-flex items-center gap-1 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applyTextFormatCommand('bold');
            }}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center border cursor-pointer active:scale-95 transition-all ${
              formatState.bold
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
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
            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center border cursor-pointer active:scale-95 transition-all ${
              formatState.italic
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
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
            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center border cursor-pointer active:scale-95 transition-all ${
              formatState.underline
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Text Ink Color Picker */}
        <div className="relative shrink-0">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpenMenu((m) => (m === 'color' ? null : 'color'));
            }}
            title="Text Color"
            aria-label="Text Color"
            className={`h-7 px-2 inline-flex items-center gap-1 rounded-lg border text-xs font-bold cursor-pointer active:scale-95 transition-all ${
              openMenu === 'color'
                ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="leading-none">A</span>
            <span
              className="w-3 h-1 rounded-full"
              style={{ backgroundColor: activeInkColor }}
            />
          </button>
          {openMenu === 'color' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 top-full mt-1.5 p-2 rounded-xl bg-white border border-slate-200 shadow-xl flex items-center gap-1.5 z-50"
            >
              {INK_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  aria-label={`Ink ${c.label}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyTextFormatCommand('foreColor', c.value);
                  }}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${
                    activeInkColor === c.value
                      ? 'border-blue-600 ring-2 ring-blue-300'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Highlight Color Picker + Clear */}
        <div className="relative shrink-0">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpenMenu((m) => (m === 'highlight' ? null : 'highlight'));
            }}
            title="Highlight Text"
            aria-label="Highlight Text"
            className={`h-7 px-2 inline-flex items-center gap-1 rounded-lg border text-xs font-semibold cursor-pointer active:scale-95 transition-all ${
              openMenu === 'highlight'
                ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span
              className="w-2.5 h-2.5 rounded-xs border border-slate-300"
              style={{ backgroundColor: activeHighlightColor }}
            />
          </button>
          {openMenu === 'highlight' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 top-full mt-1.5 p-2 rounded-xl bg-white border border-slate-200 shadow-xl flex items-center gap-1.5 z-50"
            >
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={`Highlight ${c.label}`}
                  aria-label={`Highlight ${c.label}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyTextFormatCommand('hiliteColor', c.value);
                  }}
                  className={`w-6 h-6 rounded-md border cursor-pointer transition-transform hover:scale-110 ${
                    activeHighlightColor === c.value
                      ? 'border-blue-600 ring-2 ring-blue-300'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
              <button
                type="button"
                title="Clear Highlight"
                aria-label="Clear Highlight"
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyTextFormatCommand('removeHighlight');
                }}
                className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 inline-flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Paper Tint Palette */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu((m) => (m === 'paper' ? null : 'paper'));
            }}
            title="Paper Color"
            aria-label="Paper Color"
            className={`w-7 h-7 inline-flex items-center justify-center rounded-lg border cursor-pointer active:scale-95 transition-all ${
              openMenu === 'paper'
                ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-300'
                : 'bg-white border-slate-200 text-emerald-600 hover:bg-slate-50'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
          {openMenu === 'paper' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 sm:left-0 sm:right-auto top-full mt-1.5 p-2 rounded-xl bg-white border border-slate-200 shadow-xl flex items-center gap-1.5 z-50"
            >
              {PAPER_COLORS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  title={p.label}
                  aria-label={`Paper ${p.label}`}
                  onClick={() => {
                    commitSnapshot(
                      { ...latestSnapshotRef.current, paperColor: p.value as PaperColor },
                      { pushUndo: true },
                    );
                    setOpenMenu(null);
                  }}
                  className={`w-6 h-6 rounded-md border-2 cursor-pointer transition-transform hover:scale-110 ${
                    snapshot.paperColor === p.value
                      ? 'border-blue-600 ring-2 ring-blue-300'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: p.value }}
                />
              ))}
            </div>
          )}
        </div>

        {/* OCR Photo-to-Text Scanner */}
        <button
          type="button"
          onClick={() => {
            triggerBtnFlash('ocr');
            setIsOcrOpen(true);
          }}
          title="Scan Photo to Text (OCR)"
          aria-label="Scan Photo OCR"
          className={`h-7 px-2 inline-flex items-center gap-1 rounded-lg border text-xs font-semibold shrink-0 cursor-pointer active:scale-95 transition-all ${
            activeFlashBtn === 'ocr' || isOcrOpen
              ? 'bg-sky-50 border-sky-500 text-sky-700 ring-1 ring-sky-300'
              : 'bg-white border-slate-200 text-sky-700 hover:bg-slate-50'
          }`}
        >
          <ScanText className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">OCR</span>
        </button>

        {/* Zoom Cluster: Fit | - | % | + */}
        <div className="inline-flex items-center rounded-lg bg-white border border-slate-200 h-7 overflow-hidden shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => {
              triggerBtnFlash('fit');
              handleFitZoom();
            }}
            title="Fit page width to screen (Ctrl+0)"
            className={`h-full px-2 text-xs font-bold border-r border-slate-200 whitespace-nowrap cursor-pointer transition-colors ${
              activeFlashBtn === 'fit'
                ? 'bg-blue-600 text-white'
                : 'text-[#2563EB] hover:bg-blue-50'
            }`}
          >
            Fit
          </button>
          <button
            type="button"
            onClick={() => {
              triggerBtnFlash('zoom-out');
              setZoom((z) => editorZoomOutStep(z));
            }}
            disabled={zoom <= EDITOR_MIN_ZOOM}
            title="Shrink Page (Ctrl+-)"
            aria-label="Zoom Out"
            className={`w-6 h-full inline-flex items-center justify-center disabled:opacity-35 cursor-pointer transition-colors ${
              activeFlashBtn === 'zoom-out'
                ? 'bg-blue-100 text-blue-700'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              triggerBtnFlash('zoom-reset');
              setZoom(1);
            }}
            title="Reset to 100% A4"
            className="px-1.5 text-[11px] font-semibold tabular-nums text-slate-800 min-w-[38px] text-center border-x border-slate-200 h-full inline-flex items-center justify-center cursor-pointer hover:bg-slate-50"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => {
              triggerBtnFlash('zoom-in');
              setZoom((z) => editorZoomInStep(z));
            }}
            disabled={zoom >= EDITOR_MAX_ZOOM}
            title="Zoom In (Ctrl++)"
            aria-label="Zoom In"
            className={`w-6 h-full inline-flex items-center justify-center disabled:opacity-35 cursor-pointer transition-colors ${
              activeFlashBtn === 'zoom-in'
                ? 'bg-blue-100 text-blue-700'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ZoomIn className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 3. SINGLE EXPANDING A4 PAGE CANVAS (Zero gap below unless explicitly shrunk!) */}
      <div
        ref={scrollContainerRef}
        style={{ touchAction: 'pan-x pan-y' }}
        onClick={() => setOpenMenu(null)}
        className={`flex-1 overflow-auto bg-[#F1F5F9] ${
          isPageShrunk ? 'p-3' : 'p-0'
        }`}
      >
        <div
          className={isPageShrunk ? 'mx-auto' : ''}
          style={{
            width: `${Math.ceil(sheetPixelSize.width * zoom)}px`,
            height: `${Math.ceil(sheetPixelSize.height * zoom)}px`,
            minWidth: `${Math.ceil(BASE_SHEET_WIDTH_PX * zoom)}px`,
          }}
        >
          <div
            ref={sheetMeasureRef}
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
              width: 'max-content',
              minWidth: `${BASE_SHEET_WIDTH_PX}px`,
            }}
          >
            <div
              data-note-page
              onMouseDown={(e) => {
                // If user taps lower empty area of the A4 sheet outside the prose element,
                // forward the click Y to prose editor to jump cursor directly to that line.
                const proseEl = proseRefs.current.get(proseBlock.id);
                if (proseEl && e.target !== proseEl && !proseEl.contains(e.target as Node)) {
                  const rect = proseEl.getBoundingClientRect();
                  const relYUnscaled = (e.clientY - rect.top) / Math.max(0.2, zoom);
                  const clickedLineIndex = Math.max(0, Math.floor(relYUnscaled / lh));
                  const lastChild = proseEl.lastElementChild as HTMLElement | null;
                  const lastBottomUnscaled = lastChild
                    ? (lastChild.getBoundingClientRect().bottom - rect.top) / Math.max(0.2, zoom)
                    : 0;
                  if (relYUnscaled > lastBottomUnscaled + 4) {
                    e.preventDefault();
                    proseEl.focus();
                    const currentLinesCount = Math.max(
                      proseEl.childElementCount,
                      Math.ceil(lastBottomUnscaled / lh),
                    );
                    const needed = Math.max(1, clickedLineIndex - currentLinesCount + 1);
                    for (let i = 0; i < needed; i++) {
                      const lineDiv = document.createElement('div');
                      lineDiv.style.minHeight = `${lh}px`;
                      lineDiv.innerHTML = '<br>';
                      proseEl.appendChild(lineDiv);
                    }
                    const targetIndex = Math.min(proseEl.childElementCount - 1, clickedLineIndex);
                    const targetNode = proseEl.children[targetIndex] as HTMLElement | undefined;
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
                    const nextPages: NotePageData[] = [
                      {
                        ...singlePage,
                        blocks: [{ ...proseBlock, html: proseEl.innerHTML }],
                      },
                    ];
                    commitSnapshot(
                      { ...latestSnapshotRef.current, pages: nextPages },
                      { pushUndo: false, renderState: false },
                    );
                    handleSelectionChangeInProse(proseBlock.id);
                    scrollCaretVisible();
                  }
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className={`relative ${
                isPageShrunk
                  ? 'rounded-xl shadow-md border border-slate-200'
                  : 'rounded-none border-0 shadow-none'
              }`}
              style={{
                backgroundColor: effectiveBg,
                backgroundImage: rulingBackgroundImage,
                backgroundPosition: '0 0',
                backgroundRepeat: 'repeat',
                backgroundSize: `16px ${lh}px`,
                minHeight: `${isPageShrunk ? BASE_SHEET_MIN_HEIGHT_PX : unshrunkMinHeight}px`,
                minWidth: `${BASE_SHEET_WIDTH_PX}px`,
                width: 'max-content',
                paddingTop: `${lh}px`,
                paddingBottom: `${lh}px`,
                paddingRight: '28px',
                paddingLeft: singlePage.pageStyle === 'hindi' ? '54px' : '28px',
              }}
            >
              {/* Vertical Left Red Margin Line for Hindi Copy */}
              {singlePage.pageStyle === 'hindi' && (
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 pointer-events-none"
                  style={{
                    left: '48px',
                    width: '2px',
                    backgroundColor: '#EF4444',
                  }}
                />
              )}

              <div className="relative z-10 w-full">
                <ProseEditableBlock
                  key={proseBlock.id}
                  block={proseBlock}
                  pageStyle={singlePage.pageStyle}
                  syncEpoch={syncEpoch}
                  zoom={zoom}
                  activeInkColor={activeInkColor}
                  registerProseRef={registerProseRef}
                  onFocusProse={(bId) => {
                    setActiveProseBlockId(bId);
                    activeProseBlockIdRef.current = bId;
                  }}
                  onSelectionChangeInProse={handleSelectionChangeInProse}
                  onHtmlCommit={(bId, nextHtml, pushUndo) => {
                    const latest = latestSnapshotRef.current;
                    const page = latest.pages[0];
                    const nextPages: NotePageData[] = [
                      {
                        ...page,
                        blocks: page.blocks.map((b) =>
                          b.id === bId && b.type === 'prose'
                            ? { ...b, html: nextHtml }
                            : b,
                        ),
                      },
                    ];
                    commitSnapshot(
                      { ...latest, pages: nextPages },
                      { pushUndo, renderState: pushUndo },
                    );
                  }}
                  onScrollCaretVisible={scrollCaretVisible}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <NoteOcrModal
        isOpen={isOcrOpen}
        mode="insert"
        onClose={() => setIsOcrOpen(false)}
        onApplyText={(ocrText) => {
          const flushed = flushLiveProseIntoRef();
          const currentPage = flushed.pages[0] || createBlankPage('plain');
          const targetId =
            activeProseBlockIdRef.current ||
            currentPage.blocks.find((b) => b.type === 'prose')?.id ||
            '';
          const currentLh = getLineHeightForStyle(currentPage.pageStyle);
          const insertedHtml = plainTextToLineDivs(ocrText, currentLh);

          const nextPages: NotePageData[] = [
            {
              ...currentPage,
              blocks: currentPage.blocks.map((b) => {
                if (b.id !== targetId || b.type !== 'prose') return b;
                const existingPlain = b.html
                  .replace(/<[^>]+>/g, '')
                  .replace(/&nbsp;/g, ' ')
                  .trim();
                const mergedHtml = existingPlain
                  ? `${b.html}${insertedHtml}`
                  : `${insertedHtml}${getDefaultEmptyProseHtml(currentLh, 4)}`;
                return { ...b, html: mergedHtml };
              }),
            },
          ];

          commitSnapshot(
            { ...flushed, pages: nextPages },
            { pushUndo: true, bumpSyncEpoch: true },
          );
          setIsOcrOpen(false);
        }}
      />
    </div>
  );
}

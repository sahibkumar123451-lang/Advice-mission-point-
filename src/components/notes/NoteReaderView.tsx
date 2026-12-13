import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  PenLine,
  Search,
  Star,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatDisplayDate } from '../../utils/coachingLogic';
import {
  BASE_SHEET_MIN_HEIGHT_PX,
  BASE_SHEET_WIDTH_PX,
  clampEditorZoom,
  EDITOR_MAX_ZOOM,
  EDITOR_MIN_ZOOM,
  editorZoomInStep,
  editorZoomOutStep,
  normalizeNoteDocumentPages,
  type PageStyle,
  type SelfNoteDocument,
} from '../../utils/selfNotesLogic';

interface NoteReaderViewProps {
  note: SelfNoteDocument | null;
  untitledLabel: string;
  onBackToLibrary: () => void;
  onEditNote: (noteId: string) => void;
  onToggleFavorite: (noteId: string) => void;
}

function getLineHeightForStyle(style: PageStyle): number {
  return style === 'hindi' ? 36 : 28;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightHtmlSafely(rawHtml: string, query: string): string {
  if (!query.trim() || !rawHtml) return rawHtml;
  if (typeof DOMParser === 'undefined') return rawHtml;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    if (!root) return rawHtml;

    const regex = new RegExp(`(${escapeRegExp(query.trim())})`, 'gi');
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const textNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      textNodes.push(current as Text);
      current = walker.nextNode();
    }

    for (const node of textNodes) {
      const text = node.nodeValue || '';
      if (!regex.test(text)) continue;
      regex.lastIndex = 0;
      const frag = doc.createDocumentFragment();
      const parts = text.split(regex);
      parts.forEach((part) => {
        if (!part) return;
        if (part.toLowerCase() === query.trim().toLowerCase()) {
          const mark = doc.createElement('mark');
          mark.setAttribute('data-reader-match', 'true');
          mark.className = 'bg-amber-300 text-slate-900 px-0.5 rounded-xs';
          mark.textContent = part;
          frag.appendChild(mark);
        } else {
          frag.appendChild(doc.createTextNode(part));
        }
      });
      node.parentNode?.replaceChild(frag, node);
    }

    return root.innerHTML;
  } catch {
    return rawHtml;
  }
}

export function NoteReaderView({
  note,
  untitledLabel,
  onBackToLibrary,
  onEditNote,
  onToggleFavorite,
}: NoteReaderViewProps) {
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const [findQuery, setFindQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [totalMatches, setTotalMatches] = useState(0);
  const [sheetPixelSize, setSheetPixelSize] = useState({
    width: BASE_SHEET_WIDTH_PX,
    height: BASE_SHEET_MIN_HEIGHT_PX,
  });
  const [containerSize, setContainerSize] = useState({
    width: 0,
    height: 0,
  });

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);

  const singlePage = useMemo(() => {
    if (!note) return null;
    const rawPages = normalizeNoteDocumentPages(note);
    const pageStyle: PageStyle = rawPages[0]?.pageStyle === 'hindi' ? 'hindi' : 'plain';
    const lh = getLineHeightForStyle(pageStyle);
    const htmlParts: string[] = [];

    for (const p of rawPages) {
      for (const block of p.blocks) {
        if (block.type === 'prose') {
          if (block.html) {
            htmlParts.push(
              block.html.replace(/min-height\s*:\s*\d+px\s*;?/gi, `min-height:${lh}px;`),
            );
          }
        } else {
          const lines: string[] = [];
          if (block.title) lines.push(block.title);
          for (const row of block.rows || []) {
            const line = Object.values(row).map((v) => v.trim()).filter(Boolean).join(' | ');
            if (line) lines.push(line);
          }
          for (const row of block.rightRows || []) {
            const line = Object.values(row).map((v) => v.trim()).filter(Boolean).join(' | ');
            if (line) lines.push(line);
          }
          if (lines.length > 0) {
            htmlParts.push(
              lines
                .map((line) => `<div style="min-height:${lh}px;">${escapeHtmlText(line)}</div>`)
                .join(''),
            );
          }
        }
      }
    }

    return {
      pageStyle,
      html: htmlParts.join(''),
    };
  }, [note]);

  const paperColor = note?.paperColor || '#FFFFFF';

  useEffect(() => {
    setZoom(1);
  }, [note?.id]);

  useEffect(() => {
    const el = sheetRef.current;
    const containerEl = scrollContainerRef.current;
    if (typeof ResizeObserver === 'undefined') return;

    const sheetObs = el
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
    if (el && sheetObs) sheetObs.observe(el);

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

  const handleFitZoom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) {
      setZoom(1);
      return;
    }
    const available = Math.max(240, container.clientWidth - 20);
    setZoom(clampEditorZoom(available / BASE_SHEET_WIDTH_PX));
  }, []);

  useEffect(() => {
    const q = findQuery.trim();
    if (!q || !sheetRef.current) {
      setTotalMatches(0);
      setActiveMatchIdx(0);
      return;
    }
    const marks = sheetRef.current.querySelectorAll('[data-reader-match="true"]');
    setTotalMatches(marks.length);
    setActiveMatchIdx(marks.length > 0 ? 1 : 0);
    if (marks.length > 0) {
      marks[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [findQuery, singlePage]);

  const jumpToMatch = (direction: 1 | -1) => {
    if (!sheetRef.current || totalMatches === 0) return;
    const marks = sheetRef.current.querySelectorAll('[data-reader-match="true"]');
    if (marks.length === 0) return;
    const nextIdx =
      direction === 1
        ? (activeMatchIdx % marks.length) + 1
        : activeMatchIdx <= 1
          ? marks.length
          : activeMatchIdx - 1;
    setActiveMatchIdx(nextIdx);
    marks[nextIdx - 1]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Non-passive native 2-finger pinch-to-zoom locked strictly to the note canvas
  useEffect(() => {
    const el = scrollContainerRef.current;
    const rEl = rootRef.current;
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
        const dist = Math.hypot(dx, dy);
        if (pinchStartRef.current.distance > 10) {
          setZoom(
            clampEditorZoom(
              pinchStartRef.current.zoom * (dist / pinchStartRef.current.distance),
            ),
          );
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
    rEl?.addEventListener('touchmove', preventRootMultiTouch, { passive: false });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      rEl?.removeEventListener('touchmove', preventRootMultiTouch);
    };
  }, [note?.id]);

  if (!note || !singlePage) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] text-slate-900 flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm text-slate-600">Note not found.</p>
        <button
          type="button"
          onClick={onBackToLibrary}
          className="h-9 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold cursor-pointer"
        >
          Back to Library
        </button>
      </div>
    );
  }

  const lh = getLineHeightForStyle(singlePage.pageStyle);
  const fontSize = singlePage.pageStyle === 'hindi' ? 17 : 16;
  const effectiveBg =
    singlePage.pageStyle === 'hindi' && paperColor === '#FFFFFF'
      ? '#FFFDF7'
      : paperColor;
  const rulingBg =
    singlePage.pageStyle === 'hindi'
      ? `linear-gradient(to bottom, transparent 0px, transparent ${lh - 2}px, #93C5FD ${lh - 2}px, #93C5FD ${lh}px)`
      : 'none';

  const isPageShrunk = zoom < 0.99;
  const unshrunkMinHeight =
    containerSize.height > 0
      ? Math.max(BASE_SHEET_MIN_HEIGHT_PX, Math.ceil(containerSize.height / zoom))
      : BASE_SHEET_MIN_HEIGHT_PX;

  return (
    <div
      ref={rootRef}
      style={{ touchAction: 'manipulation' }}
      className="h-[calc(100dvh-52px)] md:h-[calc(100dvh-64px)] flex flex-col bg-[#F1F5F9] text-slate-900"
    >
      <header className="border-b border-slate-200 bg-white px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Library</span>
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
              {note.title || untitledLabel}
            </h1>
            <p className="text-[11px] text-slate-500 truncate tabular-nums">
              {formatDisplayDate(note.updatedAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl bg-slate-50 border border-slate-200 px-2 h-8 gap-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="search"
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              placeholder="Find in note..."
              className="w-28 sm:w-40 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {findQuery.trim() && (
              <div className="flex items-center gap-0.5 text-[11px] text-slate-600 tabular-nums border-l border-slate-200 pl-1.5">
                <span>
                  {activeMatchIdx}/{totalMatches}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToMatch(-1)}
                  aria-label="Previous match"
                  className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-slate-200 cursor-pointer"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToMatch(1)}
                  aria-label="Next match"
                  className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-slate-200 cursor-pointer"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          <div className="inline-flex items-center rounded-xl bg-white border border-slate-200 h-8 overflow-hidden">
            <button
              type="button"
              onClick={handleFitZoom}
              className="h-full px-2.5 text-xs font-bold text-[#2563EB] hover:bg-blue-50 border-r border-slate-200 cursor-pointer"
            >
              Fit
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => editorZoomOutStep(z))}
              disabled={zoom <= EDITOR_MIN_ZOOM}
              aria-label="Zoom out"
              className="w-7 h-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title="Reset to 100% A4"
              className="px-1.5 text-xs font-semibold tabular-nums min-w-[42px] text-center border-x border-slate-200 h-full inline-flex items-center justify-center cursor-pointer hover:bg-slate-50"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => editorZoomInStep(z))}
              disabled={zoom >= EDITOR_MAX_ZOOM}
              aria-label="Zoom in"
              className="w-7 h-full inline-flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleFavorite(note.id)}
            aria-label="Toggle favorite"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:border-amber-400 cursor-pointer"
          >
            <Star
              className={`w-4 h-4 ${
                note.isFavorite
                  ? 'fill-amber-400 text-amber-400'
                  : 'text-slate-400'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => onEditNote(note.id)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Edit Note</span>
          </button>
        </div>
      </header>

      <div
        ref={scrollContainerRef}
        style={{ touchAction: 'pan-x pan-y' }}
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
            ref={sheetRef}
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
              width: 'max-content',
              minWidth: `${BASE_SHEET_WIDTH_PX}px`,
            }}
          >
            <div
              className={`relative ${
                isPageShrunk
                  ? 'rounded-xl shadow-md border border-slate-200'
                  : 'rounded-none border-0 shadow-none'
              }`}
              style={{
                backgroundColor: effectiveBg,
                backgroundImage: rulingBg,
                backgroundPosition: '0 0',
                backgroundRepeat: 'repeat',
                backgroundSize: `16px ${lh}px`,
                minHeight: `${isPageShrunk ? BASE_SHEET_MIN_HEIGHT_PX : unshrunkMinHeight}px`,
                minWidth: `${BASE_SHEET_WIDTH_PX}px`,
                width: 'max-content',
                paddingTop: `${lh}px`,
                paddingBottom: `${lh}px`,
                paddingRight: '32px',
                paddingLeft: singlePage.pageStyle === 'hindi' ? '54px' : '28px',
              }}
            >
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

              <div
                className="relative z-10 w-full"
                style={{
                  whiteSpace: 'pre',
                  width: 'max-content',
                  minWidth: '100%',
                  lineHeight: `${lh}px`,
                  fontSize: `${fontSize}px`,
                  color: '#1F2937',
                }}
                dangerouslySetInnerHTML={{
                  __html: highlightHtmlSafely(singlePage.html, findQuery),
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

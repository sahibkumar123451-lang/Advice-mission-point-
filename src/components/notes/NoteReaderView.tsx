import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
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
  clampEditorZoom,
  EDITOR_MAX_ZOOM,
  EDITOR_MIN_ZOOM,
  editorZoomInStep,
  editorZoomOutStep,
  getBaseWidthPxForMode,
  normalizeNoteDocumentPages,
  PAGE_MIN_HEIGHT_PX,
  type PageStyle,
  type SelfNoteDocument,
} from '../../utils/selfNotesLogic';
import { AccountingFormatBlock } from './AccountingFormatBlock';
import { ShapesLayer } from './ShapesLayer';

interface NoteReaderViewProps {
  note: SelfNoteDocument | null;
  untitledLabel: string;
  onBackToLibrary: () => void;
  onEditNote: (noteId: string) => void;
  onToggleFavorite: (noteId: string) => void;
}

function getLineHeightForStyle(style: PageStyle): number {
  if (style === 'hindi') return 36;
  if (style === 'english') return 32;
  return 28;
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
  const [findQuery, setFindQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [totalMatches, setTotalMatches] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);

  const pages = useMemo(
    () => (note ? normalizeNoteDocumentPages(note) : []),
    [note],
  );
  const paperColor = note?.paperColor || '#FFFFFF';
  const baseWidthPx = getBaseWidthPxForMode(note?.pageWidthMode || '100%');

  const handleFitZoom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) {
      setZoom(1);
      return;
    }
    const available = Math.max(240, container.clientWidth - 36);
    setZoom(clampEditorZoom(available / baseWidthPx));
  }, [baseWidthPx]);

  // Count matches inside rendered marks & scroll active match into view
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
  }, [findQuery, pages]);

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

  // Pinch-to-zoom handlers
  const handleTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { distance: Math.hypot(dx, dy), zoom };
    }
  };

  const handleTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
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

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
  };

  if (!note) {
    return (
      <div className="min-h-screen bg-[#09142A] text-white flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm text-slate-300">Note not found.</p>
        <button
          type="button"
          onClick={onBackToLibrary}
          className="h-9 px-4 rounded-xl bg-blue-600 text-xs font-semibold cursor-pointer"
        >
          Back to Library
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-56px)] flex flex-col bg-[#0B1528] text-white">
      {/* Compact Reader Header & Controls */}
      <header className="border-b border-white/10 bg-[#09142A] px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Library</span>
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
              {note.title || untitledLabel}
            </h1>
            <p className="text-[11px] text-blue-300 truncate tabular-nums">
              {[note.subject || 'General', note.notebook || 'General', formatDisplayDate(note.updatedAt)].join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Find in Note */}
          <div className="inline-flex items-center rounded-lg bg-[#122245] border border-white/10 px-2 h-8 gap-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="search"
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              placeholder="Find in note..."
              className="w-28 sm:w-40 bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none"
            />
            {findQuery.trim() && (
              <div className="flex items-center gap-0.5 text-[11px] text-slate-300 tabular-nums border-l border-white/10 pl-1.5">
                <span>
                  {activeMatchIdx}/{totalMatches}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToMatch(-1)}
                  aria-label="Previous match"
                  className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-white/10 cursor-pointer"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToMatch(1)}
                  aria-label="Next match"
                  className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-white/10 cursor-pointer"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Fit & Zoom Controls (20% - 150%) */}
          <button
            type="button"
            onClick={handleFitZoom}
            className="h-8 px-2.5 rounded-lg border border-white/15 bg-[#122245] hover:border-blue-400 text-xs font-semibold cursor-pointer"
          >
            Fit
          </button>

          <div className="inline-flex items-center rounded-lg bg-[#122245] border border-white/15 h-8">
            <button
              type="button"
              onClick={() => setZoom((z) => editorZoomOutStep(z))}
              disabled={zoom <= EDITOR_MIN_ZOOM}
              aria-label="Zoom out"
              className="w-7 h-full inline-flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-bold tabular-nums min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => editorZoomInStep(z))}
              disabled={zoom >= EDITOR_MAX_ZOOM}
              aria-label="Zoom in"
              className="w-7 h-full inline-flex items-center justify-center text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Favorite Toggle */}
          <button
            type="button"
            onClick={() => onToggleFavorite(note.id)}
            aria-label="Toggle favorite"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-white/15 bg-[#122245] hover:border-amber-400 cursor-pointer"
          >
            <Star
              className={`w-4 h-4 ${
                note.isFavorite
                  ? 'fill-amber-400 text-amber-400'
                  : 'text-slate-300'
              }`}
            />
          </button>

          {/* Edit Note */}
          <button
            type="button"
            onClick={() => onEditNote(note.id)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Edit Note</span>
          </button>
        </div>
      </header>

      {/* Read-Only Multi-Page Notebook Canvas */}
      <div
        ref={scrollContainerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex-1 overflow-auto bg-[#172136] p-3 sm:p-6"
      >
        <div
          ref={sheetRef}
          className="mx-auto space-y-6 origin-top-left"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            width: 'max-content',
            minWidth: `${baseWidthPx}px`,
          }}
        >
          {pages.map((page, pageIndex) => {
            const lh = getLineHeightForStyle(page.pageStyle);
            const fontSize = page.pageStyle === 'hindi' ? 17 : 16;
            const effectiveBg =
              page.pageStyle === 'hindi' && paperColor === '#FFFFFF'
                ? '#FFFDF7'
                : paperColor;
            const rulingBg =
              page.pageStyle === 'hindi'
                ? `repeating-linear-gradient(to bottom, transparent 0px, transparent ${lh - 1}px, #93C5FD ${lh - 1}px, #93C5FD ${lh}px)`
                : page.pageStyle === 'english'
                  ? `repeating-linear-gradient(to bottom, transparent 0px, transparent ${lh - 1}px, #BFDBFE ${lh - 1}px, #BFDBFE ${lh}px)`
                  : 'none';

            return (
              <div key={page.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 px-1">
                  <span className="px-2 py-0.5 rounded bg-white/10">
                    Page {pageIndex + 1} of {pages.length}
                  </span>
                  <span className="text-slate-400">
                    {page.pageStyle === 'hindi'
                      ? 'Hindi Page'
                      : page.pageStyle === 'english'
                        ? 'English Ruled'
                        : 'Plain Page'}
                  </span>
                </div>

                <div
                  className="relative rounded-xl shadow-2xl"
                  style={{
                    backgroundColor: effectiveBg,
                    backgroundImage: rulingBg,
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

                  <ShapesLayer
                    shapes={page.shapes}
                    zoom={zoom}
                    selectedShapeId={null}
                    readOnly
                  />

                  <div className="relative z-10 space-y-1">
                    {page.blocks.map((block) =>
                      block.type === 'prose' ? (
                        <div
                          key={block.id}
                          style={{
                            whiteSpace: 'pre',
                            width: 'max-content',
                            minWidth: '100%',
                            lineHeight: `${lh}px`,
                            fontSize: `${fontSize}px`,
                            color: '#1F2937',
                          }}
                          dangerouslySetInnerHTML={{
                            __html: highlightHtmlSafely(block.html, findQuery),
                          }}
                        />
                      ) : (
                        <AccountingFormatBlock
                          key={block.id}
                          block={block}
                          pageStyle={page.pageStyle}
                          readOnly
                          searchQuery={findQuery}
                          onChangeBlock={() => {}}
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

import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Search,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import type { UnifiedPdfItem } from '../../utils/coachingLogic';
import {
  formatDisplayDate,
  isClass12EnglishResource,
  normalizeSafeMediaOrExternalUrl,
} from '../../utils/coachingLogic';
import { filterAndSortPdfs } from '../../utils/studyFilters';
import { clampZoom, zoomInStep, zoomOutStep } from '../../utils/selfNotesLogic';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

interface PdfScreenProps {
  siteData: SiteData;
  t: TranslationBundle;
  isOnline: boolean;
}

export function PdfScreen({ siteData, t, isOnline }: PdfScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [class12Only, setClass12Only] = useState(false);
  const [activePdf, setActivePdf] = useState<UnifiedPdfItem | null>(null);
  const [pdfZoom, setPdfZoom] = useState(1);
  const [frameLoaded, setFrameLoaded] = useState(false);

  const pdfItems = useMemo(
    () =>
      filterAndSortPdfs(
        siteData.gallery || [],
        siteData.learningHub || [],
        searchQuery,
        class12Only,
      ),
    [siteData.gallery, siteData.learningHub, searchQuery, class12Only],
  );

  const openInlinePdf = (item: UnifiedPdfItem) => {
    setPdfZoom(1);
    setFrameLoaded(false);
    setActivePdf(item);
  };

  const activeSafeUrl = activePdf
    ? normalizeSafeMediaOrExternalUrl(activePdf.pdfUrl)
    : '';
  const isDataPdf = activeSafeUrl.startsWith('data:application/pdf');
  const isRemotePdf = /^https?:\/\//i.test(activeSafeUrl);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white">
            {t.pdf.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            {t.pdf.subtitle}
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 self-start">
          <button
            type="button"
            onClick={() => setClass12Only(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              !class12Only
                ? 'bg-white dark:bg-[#0B162C] text-[#0F1E3D] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.pdf.allPdfs}
          </button>
          <button
            type="button"
            onClick={() => setClass12Only(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              class12Only
                ? 'bg-white dark:bg-[#0B162C] text-[#1D4ED8] dark:text-[#60A5FA] shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.pdf.class12Priority}
          </button>
        </div>
      </header>

      <div className="relative">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.pdf.searchPlaceholder}
          aria-label={t.pdf.searchPlaceholder}
          className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B162C] text-sm text-[#0F1E3D] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
        />
      </div>

      {!isOnline ? (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.pdf.offlineUnavailableNotice}</span>
        </div>
      ) : null}

      {pdfItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          {t.pdf.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pdfItems.map((item) => {
            const metaParts = [
              isClass12EnglishResource(item) ? t.home.subjectFocusValue : undefined,
              item.classLevel,
              item.subject,
              item.chapter,
              formatDisplayDate(item.updatedAt),
            ].filter(Boolean);
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {metaParts.join(' · ')}
                  </p>
                  <h2 className="mt-1.5 font-display text-base sm:text-lg font-bold text-[#0F1E3D] dark:text-white">
                    {item.title}
                  </h2>
                  {item.description ? (
                    <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-2">
                      {item.description}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                    {item.pdfName || 'PDF Document'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openInlinePdf(item)}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    <span>{t.pdf.openViewer}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Built-in Inline Scroll & Zoom PDF Reader Modal (no forced download) */}
      {activePdf && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
          onClick={() => setActivePdf(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activePdf.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#0F1E3D] dark:text-white truncate">
                  {activePdf.title}
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPdfZoom((z) => zoomOutStep(z))}
                  aria-label={t.editor.zoomOut}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setPdfZoom(1)}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
                >
                  {Math.round(clampZoom(pdfZoom) * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setPdfZoom((z) => zoomInStep(z))}
                  aria-label={t.editor.zoomIn}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" aria-hidden="true" />
                </button>

                {activeSafeUrl ? (
                  <a
                    href={activeSafeUrl}
                    download={activePdf.pdfName || `${activePdf.title}.pdf`}
                    aria-label={t.pdf.downloadPdf}
                    title={t.pdf.downloadPdf}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                  </a>
                ) : null}

                {activeSafeUrl && !isDataPdf ? (
                  <a
                    href={activeSafeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t.pdf.openExternal}
                    title={t.pdf.openExternal}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200"
                  >
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </a>
                ) : null}

                <button
                  type="button"
                  onClick={() => setActivePdf(null)}
                  aria-label={t.pdf.closeViewer}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {!frameLoaded && !(!isOnline && isRemotePdf) ? (
              <GreyMovingLineLoader />
            ) : null}

            <div className="flex-1 overflow-auto bg-slate-100 dark:bg-[#060E1F] p-2 sm:p-4">
              {!isOnline && isRemotePdf ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6">
                  <WifiOff className="w-8 h-8 text-amber-500 mb-2" aria-hidden="true" />
                  <p className="text-sm text-slate-700 dark:text-slate-300 max-w-md">
                    {t.pdf.offlineUnavailableNotice}
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    width: `${Math.round(clampZoom(pdfZoom) * 100)}%`,
                    minWidth: '100%',
                    height: `${Math.round(clampZoom(pdfZoom) * 100)}%`,
                    minHeight: '100%',
                  }}
                >
                  <iframe
                    src={`${activeSafeUrl}#toolbar=0&navpanes=0`}
                    title={activePdf.title}
                    onLoad={() => setFrameLoaded(true)}
                    className="w-full h-full min-h-[68vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

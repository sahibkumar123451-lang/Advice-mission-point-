import { useState, useMemo } from 'react';
import { Calendar, FileText, Image as ImageIcon, Video } from 'lucide-react';
import type { DailyUpdateItem, SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import { formatDisplayDate, normalizeSafeMediaOrExternalUrl } from '../../utils/coachingLogic';
import { ResilientImage } from '../ResilientImage';

interface UpdatesScreenProps {
  siteData: SiteData;
  t: TranslationBundle;
}

export function UpdatesScreen({ siteData, t }: UpdatesScreenProps) {
  const [activeMediaItem, setActiveMediaItem] = useState<DailyUpdateItem | null>(null);

  const updates = useMemo(() => {
    const list = siteData.dailyUpdates || [];
    return list
      .filter((u) => u.published !== false)
      .sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
  }, [siteData.dailyUpdates]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white">
          {t.updates.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
          {t.updates.subtitle}
        </p>
      </header>

      {updates.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-12 text-center">
          <Calendar className="w-12 h-12 mx-auto text-slate-400 mb-3" aria-hidden="true" />
          <p className="text-base font-semibold text-[#0F1E3D] dark:text-white">
            {t.updates.empty}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t.brandName} · {t.tagline}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {updates.map((update: DailyUpdateItem) => {
            const mediaUrl = update.mediaUrl ? normalizeSafeMediaOrExternalUrl(update.mediaUrl) : '';
            return (
              <article
                key={update.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] overflow-hidden shadow-xs p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                    <Calendar className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                    <span className="tabular-nums">{formatDisplayDate(update.date || update.createdAt)}</span>
                  </div>
                  {update.mediaType && update.mediaType !== 'none' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {update.mediaType === 'image' && <ImageIcon className="w-3 h-3 text-[#1D4ED8]" />}
                      {update.mediaType === 'video' && <Video className="w-3 h-3 text-red-600" />}
                      {update.mediaType === 'pdf' && <FileText className="w-3 h-3 text-teal-600" />}
                      <span className="capitalize">{update.mediaType}</span>
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] dark:text-white">
                    {update.title}
                  </h2>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                    {update.description}
                  </p>
                </div>

                {mediaUrl && update.mediaType === 'image' && (
                  <div
                    onClick={() => setActiveMediaItem(update)}
                    className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 max-h-[360px] cursor-pointer"
                  >
                    <ResilientImage
                      src={mediaUrl}
                      alt={update.title}
                      className="w-full h-full object-cover max-h-[360px]"
                    />
                  </div>
                )}

                {mediaUrl && (update.mediaType === 'video' || update.mediaType === 'pdf') && (
                  <div className="pt-2">
                    <a
                      href={mediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#1D4ED8] text-white text-xs font-semibold hover:opacity-95 transition-opacity"
                    >
                      {update.mediaType === 'video' ? <Video className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                      <span>{update.fileName || `Open Attached ${update.mediaType.toUpperCase()}`}</span>
                    </a>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Media Modal */}
      {activeMediaItem && activeMediaItem.mediaUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveMediaItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeMediaItem.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#0B162C] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white truncate">
                {activeMediaItem.title}
              </h3>
              <button
                type="button"
                onClick={() => setActiveMediaItem(null)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 flex-1 flex items-center justify-center bg-slate-950">
              <img
                src={normalizeSafeMediaOrExternalUrl(activeMediaItem.mediaUrl)}
                alt={activeMediaItem.title}
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

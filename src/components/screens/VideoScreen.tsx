import { useMemo, useState } from 'react';
import { Play, Search, WifiOff } from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { TranslationBundle } from '../../i18n/translations';
import {
  formatDisplayDate,
  getYouTubeEmbedUrl,
  isClass12EnglishResource,
  normalizeSafeMediaOrExternalUrl,
} from '../../utils/coachingLogic';
import { filterAndSortVideos } from '../../utils/studyFilters';
import { ResilientImage } from '../ResilientImage';

interface VideoScreenProps {
  siteData: SiteData;
  t: TranslationBundle;
  isOnline: boolean;
}

export function VideoScreen({ siteData, t, isOnline }: VideoScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [class12Only, setClass12Only] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  const videos = useMemo(
    () => filterAndSortVideos(siteData.gallery || [], searchQuery, class12Only),
    [siteData.gallery, searchQuery, class12Only],
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white">
            {t.video.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            {t.video.subtitle}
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
            {t.video.allVideos}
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
            {t.video.class12Priority}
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
          placeholder={t.video.searchPlaceholder}
          aria-label={t.video.searchPlaceholder}
          className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B162C] text-sm text-[#0F1E3D] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
        />
      </div>

      {videos.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          {t.video.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {videos.map((video) => {
            const embedUrl = getYouTubeEmbedUrl(video.mediaUrl);
            const safeUrl = normalizeSafeMediaOrExternalUrl(video.mediaUrl);
            const isPlaying = activeVideoId === video.id;
            const isExternal = Boolean(embedUrl || /^https?:\/\//i.test(safeUrl));
            const metaParts = [
              isClass12EnglishResource(video) ? t.home.subjectFocusValue : undefined,
              video.classLevel,
              video.subject,
              video.chapter,
              formatDisplayDate(video.createdAt),
            ].filter(Boolean);

            return (
              <article
                key={video.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-slate-900 relative overflow-hidden">
                  {isPlaying && embedUrl ? (
                    isOnline ? (
                      <iframe
                        src={embedUrl}
                        title={video.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-200">
                        <WifiOff className="w-8 h-8 mb-2 text-amber-400" aria-hidden="true" />
                        <p className="text-xs max-w-xs">{t.video.externalLinkWarning}</p>
                      </div>
                    )
                  ) : isPlaying && safeUrl ? (
                    <video
                      src={safeUrl}
                      controls
                      autoPlay
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <>
                      {video.thumbnailUrl ? (
                        <ResilientImage
                          src={video.thumbnailUrl}
                          alt={video.title}
                          className="w-full h-full object-cover opacity-85"
                          fallbackLabel={video.title}
                        />
                      ) : (
                        <div className="w-full h-full bg-[#0F1E3D]" />
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveVideoId(video.id)}
                        aria-label={`${t.video.watchVideo}: ${video.title}`}
                        className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/40 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-white text-[#0F1E3D] text-xs font-bold shadow-md">
                          <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                          <span>{t.video.watchVideo}</span>
                        </span>
                      </button>
                    </>
                  )}
                </div>

                <div className="p-5 space-y-2 flex-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {metaParts.join(' · ')}
                  </p>
                  <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
                    {video.title}
                  </h2>
                  {video.caption ? (
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {video.caption}
                    </p>
                  ) : null}
                  {!isOnline && isExternal ? (
                    <p className="text-xs text-amber-700 dark:text-amber-400 pt-1">
                      {t.video.externalLinkWarning}
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

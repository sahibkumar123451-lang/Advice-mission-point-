import { useCallback, useEffect, useState } from 'react';
import { AdminPanel, type AdminTab } from './components/AdminPanel';
import type { SiteData } from './types/coaching';
import {
  applyRealtimeCloudUpdate,
  mergeSiteDataPreserveExisting,
  normalizeExternalUrl,
  normalizeWhatsAppUrl,
} from './utils/coachingLogic';
import {
  loadPublicSiteFromFirestore,
  subscribeToPublicSiteFromFirestore,
} from './utils/firebaseClient';
import { DEFAULT_SITE_DATA } from './utils/seedData';

export default function App() {
  const [siteData, setSiteData] = useState<SiteData>(DEFAULT_SITE_DATA);
  const [adminOpen, setAdminOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return window.location.hash === '#admin' || params.get('admin') === '1';
  });
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('coaching');

  const openAdminTab = useCallback((tab: AdminTab = 'coaching') => {
    setAdminInitialTab(tab);
    setAdminOpen(true);
  }, []);

  const loadSiteData = useCallback(async () => {
    let baseData: SiteData = DEFAULT_SITE_DATA;
    try {
      const response = await fetch('/api/site');
      if (response.ok) {
        const apiData = (await response.json()) as SiteData;
        baseData = mergeSiteDataPreserveExisting(DEFAULT_SITE_DATA, apiData);
      }
    } catch {
      // Keep default seed data visible if backend fetch is unavailable
    }

    try {
      const cloudData = await loadPublicSiteFromFirestore();
      const hasCloudData = Boolean(
        cloudData.coaching ||
          cloudData.socialLinks ||
          cloudData.teacher ||
          (cloudData.gallery && cloudData.gallery.length > 0) ||
          (cloudData.learningHub && cloudData.learningHub.length > 0) ||
          (cloudData.dailyUpdates && cloudData.dailyUpdates.length > 0),
      );
      if (hasCloudData) {
        setSiteData(
          applyRealtimeCloudUpdate(baseData, {
            coaching: cloudData.coaching,
            socialLinks: cloudData.socialLinks,
            teacher: cloudData.teacher,
            gallery:
              cloudData.gallery && cloudData.gallery.length > 0
                ? cloudData.gallery
                : baseData.gallery,
            learningHub:
              cloudData.learningHub && cloudData.learningHub.length > 0
                ? cloudData.learningHub
                : baseData.learningHub,
            dailyUpdates:
              cloudData.dailyUpdates && cloudData.dailyUpdates.length > 0
                ? cloudData.dailyUpdates
                : baseData.dailyUpdates,
          }),
        );
        return;
      }
    } catch {
      // Fall back cleanly to local/API data if cloud read fails
    }

    setSiteData(baseData);
  }, []);

  useEffect(() => {
    void loadSiteData();
    const unsubscribe = subscribeToPublicSiteFromFirestore((cloudData) => {
      setSiteData((prev) => applyRealtimeCloudUpdate(prev, cloudData));
    });
    return () => unsubscribe();
  }, [loadSiteData]);

  const { coaching, socialLinks } = siteData;
  const mapsUrl = normalizeExternalUrl(coaching.googleMapsUrl);
  const whatsappUrl = normalizeWhatsAppUrl(socialLinks.whatsapp);
  const facebookUrl = normalizeExternalUrl(socialLinks.facebook);
  const instagramUrl = normalizeExternalUrl(socialLinks.instagram);
  const youtubeUrl = normalizeExternalUrl(socialLinks.youtube);

  return (
    <div className="min-h-screen flex flex-col bg-[#09090B] text-slate-100">
      <header className="border-b border-zinc-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <span className="text-base sm:text-lg font-semibold text-white tracking-tight">
            {coaching.name}
          </span>
          <button
            type="button"
            onClick={() => openAdminTab('coaching')}
            className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-200 border border-zinc-700 hover:bg-zinc-900 rounded-md transition-colors cursor-pointer"
          >
            Admin Panel
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-12 space-y-10">
        <section aria-labelledby="site-foundation-heading" className="space-y-3">
          <h1
            id="site-foundation-heading"
            className="text-2xl sm:text-3xl font-bold text-white tracking-tight"
          >
            {coaching.name}
          </h1>
          <p className="text-sm text-slate-400">
            Website cleanup complete. A fresh design will be introduced in Phase 2.
          </p>
        </section>

        <section
          aria-labelledby="preserved-contact-heading"
          className="pt-8 border-t border-zinc-800 space-y-5"
        >
          <h2 id="preserved-contact-heading" className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Contact &amp; Official Links
          </h2>

          <dl className="space-y-3 text-sm">
            {coaching.address && (
              <div className="flex flex-col sm:flex-row sm:gap-4">
                <dt className="w-32 shrink-0 text-slate-400">Address</dt>
                <dd className="text-slate-100">{coaching.address}</dd>
              </div>
            )}

            {coaching.phone && (
              <div className="flex flex-col sm:flex-row sm:gap-4">
                <dt className="w-32 shrink-0 text-slate-400">Phone</dt>
                <dd>
                  <a
                    href={`tel:${coaching.phone.replace(/[^\d+]/g, '')}`}
                    className="text-slate-100 hover:underline underline-offset-4"
                  >
                    {coaching.phone}
                  </a>
                </dd>
              </div>
            )}

            {coaching.email && (
              <div className="flex flex-col sm:flex-row sm:gap-4">
                <dt className="w-32 shrink-0 text-slate-400">Email</dt>
                <dd>
                  <a
                    href={`mailto:${coaching.email}`}
                    className="text-slate-100 hover:underline underline-offset-4 break-all"
                  >
                    {coaching.email}
                  </a>
                </dd>
              </div>
            )}

            {coaching.officeHours && (
              <div className="flex flex-col sm:flex-row sm:gap-4">
                <dt className="w-32 shrink-0 text-slate-400">Hours</dt>
                <dd className="text-slate-100">{coaching.officeHours}</dd>
              </div>
            )}

            {mapsUrl && (
              <div className="flex flex-col sm:flex-row sm:gap-4">
                <dt className="w-32 shrink-0 text-slate-400">Google Maps</dt>
                <dd>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 hover:underline underline-offset-4"
                  >
                    View Location on Google Maps
                  </a>
                </dd>
              </div>
            )}
          </dl>

          <div className="pt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline underline-offset-4"
              >
                WhatsApp
              </a>
            )}
            {facebookUrl && (
              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline underline-offset-4"
              >
                Facebook
              </a>
            )}
            {instagramUrl && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline underline-offset-4"
              >
                Instagram
              </a>
            )}
            {youtubeUrl && (
              <a
                href={youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline underline-offset-4"
              >
                YouTube
              </a>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800 py-6">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-xs text-slate-500">
          © {new Date().getFullYear()} {coaching.name}.
        </div>
      </footer>

      <AdminPanel
        isOpen={adminOpen}
        initialTab={adminInitialTab}
        onClose={() => setAdminOpen(false)}
        onSiteUpdated={loadSiteData}
      />
    </div>
  );
}

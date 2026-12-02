import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { X } from 'lucide-react';
import { modalBackdrop, modalCard } from './utils/motionPresets';
import { AdminPanel, type AdminTab } from './components/AdminPanel';
import { AboutSection } from './components/site/AboutSection';
import { ContactSection } from './components/site/ContactSection';
import { FeaturesSection } from './components/site/FeaturesSection';
import { FeedbackSection } from './components/site/FeedbackSection';
import { FooterSection } from './components/site/FooterSection';
import { HeaderBanner, type NavCardTarget } from './components/site/HeaderBanner';
import { PhotoGallerySection } from './components/site/PhotoGallerySection';
import { SocialLinksSection } from './components/site/SocialLinksSection';
import { StudyResourcesSection } from './components/site/StudyResourcesSection';
import { TeacherSection } from './components/site/TeacherSection';
import type { SiteData } from './types/coaching';
import {
  applyRealtimeCloudUpdate,
  getPublicNoteItems,
  getPublicPdfItems,
  getPublicVideoItems,
  mergeSiteDataPreserveExisting,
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
  const [emptyNotice, setEmptyNotice] = useState<{
    title: string;
    message: string;
  } | null>(null);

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
          (cloudData.dailyUpdates && cloudData.dailyUpdates.length > 0) ||
          (cloudData.publicFeedbacks && cloudData.publicFeedbacks.length > 0),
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
            publicFeedbacks:
              cloudData.publicFeedbacks && cloudData.publicFeedbacks.length > 0
                ? cloudData.publicFeedbacks
                : baseData.publicFeedbacks,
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

  const counts = useMemo(
    () => ({
      videos: getPublicVideoItems(siteData.gallery).length,
      pdfs: getPublicPdfItems(siteData.gallery, siteData.learningHub).length,
      notes: getPublicNoteItems(siteData.learningHub).length,
    }),
    [siteData.gallery, siteData.learningHub],
  );

  const handleNavigateSection = useCallback(
    (target: NavCardTarget) => {
      if (target === 'videos' && counts.videos === 0) {
        setEmptyNotice({
          title: 'Study Videos',
          message:
            'No recorded video lectures are uploaded yet. Videos uploaded in the Admin Panel will appear here automatically.',
        });
        return;
      }
      if (target === 'pdfs' && counts.pdfs === 0) {
        setEmptyNotice({
          title: 'Study PDFs',
          message:
            'No PDF worksheets are uploaded yet. Uploaded PDFs will appear here once published by Surendra Sir.',
        });
        return;
      }
      if (target === 'notes' && counts.notes === 0) {
        setEmptyNotice({
          title: 'Study Notes',
          message:
            'No chapter-wise notes are published yet. Study guides and Class 12 English notes will appear here as soon as uploaded.',
        });
        return;
      }

      const el = document.getElementById(target);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [counts],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#060E1F] text-[#F8FAFC]">
        <HeaderBanner
        coaching={siteData.coaching}
        counts={counts}
        onNavigateSection={handleNavigateSection}
        onOpenAdmin={() => openAdminTab('coaching')}
      />

      <main className="flex-1">
        {/* 2. Teacher Profile Photo and Introduction */}
        <TeacherSection
          teacher={siteData.teacher}
          address={siteData.coaching.address}
        />

        {/* 3. Classroom and Coaching Photo Gallery */}
        <PhotoGallerySection gallery={siteData.gallery} />

        {/* 4. Social Media Links */}
        <SocialLinksSection
          socialLinks={siteData.socialLinks}
          googleMapsUrl={siteData.coaching.googleMapsUrl}
        />

        {/* 5. Coaching Features */}
        <FeaturesSection features={siteData.coaching.features} />

        {/* 6. Coaching Description / About Section */}
        <AboutSection coaching={siteData.coaching} />

        {/* Dedicated Video, PDF, and Notes Sections (hidden automatically if empty) */}
        <StudyResourcesSection
          gallery={siteData.gallery}
          learningHub={siteData.learningHub}
        />

        {/* Contact Information */}
        <ContactSection
          coaching={siteData.coaching}
          socialLinks={siteData.socialLinks}
        />

        {/* 7. Rating and Feedback Section */}
        <FeedbackSection publicFeedbacks={siteData.publicFeedbacks || []} />
      </main>

      {/* 8. Footer */}
      <FooterSection
        coaching={siteData.coaching}
        socialLinks={siteData.socialLinks}
        onNavigateSection={handleNavigateSection}
      />

      {/* Clean Animated Notice Dialog when an unpopulated resource nav card is clicked */}
      <AnimatePresence>
        {emptyNotice && (
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 bg-[#030712]/80 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="empty-section-notice-title"
            onClick={() => setEmptyNotice(null)}
          >
            <motion.div
              variants={modalCard}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="w-full max-w-md rounded-2xl bg-[#0C1A35] border border-[#1E335C] p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <h3
                  id="empty-section-notice-title"
                  className="font-display text-lg font-bold text-white"
                >
                  {emptyNotice.title}
                </h3>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setEmptyNotice(null)}
                  aria-label="Close notice"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#1E335C] text-slate-300 hover:bg-[#13264B] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </motion.button>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{emptyNotice.message}</p>
              <div className="flex justify-end">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setEmptyNotice(null)}
                  className="px-4 py-2 text-xs font-bold text-[#060E1F] bg-[#D4AF37] hover:bg-[#E5C150] rounded-lg cursor-pointer"
                >
                  Got It
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AdminPanel
        isOpen={adminOpen}
        initialTab={adminInitialTab}
        onClose={() => setAdminOpen(false)}
        onSiteUpdated={loadSiteData}
      />
      </div>
    </MotionConfig>
  );
}

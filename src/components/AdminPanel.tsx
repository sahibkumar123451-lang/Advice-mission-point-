import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Film,
  Globe,
  Image,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Trash2,
  Upload,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AppSeoConfig,
  CoachingInfo,
  DailyUpdateItem,
  DailyUpdateMediaType,
  FeedbackRatingItem,
  GalleryCategory,
  GalleryItem,
  LearningResource,
  MediaType,
  SiteData,
  SocialLinks,
  TeacherProfile,
} from '../types/coaching';
import {
  type AdminDraftSnapshot,
  buildSiteDataWithDraftEdits,
  CLASS_12_ENGLISH_CHAPTERS,
  CLASS_LEVEL_OPTIONS,
  clearAdminDraftFromStorage,
  detectUploadCategoryAndType,
  filterAdminGalleryItems,
  filterAdminLearningResources,
  formatDisplayDate,
  formatFirebaseAdminError,
  formatTitleFromFilename,
  getYouTubeEmbedUrl,
  isPdfFileOrUrl,
  isVideoFileOrUrl,
  loadAdminDraftFromStorage,
  mergeSiteDataPreserveExisting,
  normalizeExternalUrl,
  normalizeSafeMediaOrExternalUrl,
  normalizeSiteBrandData,
  normalizeWhatsAppUrl,
  resolveHeroCaptionDisplay,
  saveAdminDraftToStorage,
  validateCoachingInfo,
  validateGalleryInput,
  validateLearningResourceInput,
  validateTeacherProfile,
} from '../utils/coachingLogic';
import {
  DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
  checkAdminBackendStatus,
  claimAdminPasscodeOnServer,
  formatLockoutCountdown,
  loginAdminWithPasscode,
  logoutAdminBackendSession,
} from '../utils/adminSessionClient';
import {
  ADMIN_GOOGLE_PROOF_SENTINEL,
  changeAdminPasscodeInCloud,
  deleteDailyUpdateFromCloud,
  deleteFeedbackFromCloud,
  deleteGalleryItemFromCloud,
  deleteLearningResourceFromCloud,
  deleteStudentDirectoryProfileFromCloud,
  loadAllAdminSiteDataFromFirestore,
  loadStudentDirectoryFromCloud,
  saveAppConfigToCloud,
  saveCoachingAndSocialsToCloud,
  saveDailyUpdateToCloud,
  saveGalleryItemToCloud,
  saveLearningResourceToCloud,
  saveTeacherToCloud,
  signInAdminWithGoogleForQueue,
  syncSiteDataToCloudNonDestructive,
  updateFeedbackApprovalInCloud,
} from '../utils/firebaseClient';
import { compressImageToDataUrl, readSmallPdfAsDataUrl } from '../utils/mediaHelpers';
import { loadOfflineSiteSnapshot } from '../utils/offlineCache';
import { DEFAULT_SITE_DATA } from '../utils/seedData';
import {
  loadLocalStudentDirectory,
  mergeStudentDirectories,
} from '../utils/studentProfile';
import { ResilientImage } from './ResilientImage';
import { AdminDailyUpdatesTab } from './admin/AdminDailyUpdatesTab';
import { AdminDashboardTab, type AdminMainSection } from './admin/AdminDashboardTab';
import { AdminFeedbackTab } from './admin/AdminFeedbackTab';
import { AdminPhotoDescriptionsTab } from './admin/AdminPhotoDescriptionsTab';
import { AdminSecurityTab } from './admin/AdminSecurityTab';
import { AdminSeoAppTab } from './admin/AdminSeoAppTab';
import { AdminStudentsTab } from './admin/AdminStudentsTab';

export type AdminTab =
  | 'dashboard'
  | 'students'
  | 'updates'
  | 'hub'
  | 'gallery'
  | 'photos'
  | 'coaching'
  | 'teacher'
  | 'feedback'
  | 'seo'
  | 'security';

function resolveMainSection(tab: AdminTab): AdminMainSection {
  if (tab === 'dashboard') return 'dashboard';
  if (tab === 'students') return 'students';
  if (tab === 'updates') return 'updates';
  if (tab === 'hub') return 'notes';
  if (tab === 'gallery' || tab === 'photos') return 'media';
  if (tab === 'coaching' || tab === 'teacher') return 'coaching';
  if (tab === 'feedback') return 'feedback';
  if (tab === 'seo') return 'seo';
  return 'security';
}

const SECTION_DEFAULT_TAB: Record<AdminMainSection, AdminTab> = {
  dashboard: 'dashboard',
  students: 'students',
  updates: 'updates',
  notes: 'hub',
  media: 'gallery',
  coaching: 'coaching',
  feedback: 'feedback',
  seo: 'seo',
  security: 'security',
};

interface AdminPanelProps {
  isOpen: boolean;
  initialTab?: AdminTab;
  sharedAdminProofHash?: string | null;
  onClose: () => void;
  onSiteUpdated: () => Promise<void>;
  onAdminSessionChange?: (unlocked: boolean, proofHash?: string | null) => void;
}

const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-[#09090B] border border-zinc-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500';
const LABEL_CLASS = 'block text-xs font-semibold text-slate-300 mb-1';

export function AdminPanel({
  isOpen,
  initialTab,
  sharedAdminProofHash,
  onClose,
  onSiteUpdated,
  onAdminSessionChange,
}: AdminPanelProps) {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [adminProofHash, setAdminProofHash] = useState<string | null>(() => sharedAdminProofHash || null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [canClaimServerBootstrap, setCanClaimServerBootstrap] = useState(false);
  const [needsCloudInitRecovery, setNeedsCloudInitRecovery] = useState(false);
  const [lockedUntilMs, setLockedUntilMs] = useState<number>(0);
  const [lockSecondsLeft, setLockSecondsLeft] = useState<number>(0);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number>(0);
  const lastActivityRef = useRef<number>(Date.now());
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab || 'dashboard');
  const [adminData, setAdminData] = useState<SiteData | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState<string | null>(null);
  const [hasRetryAction, setHasRetryAction] = useState(false);
  const retryCallbackRef = useRef<(() => Promise<void>) | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshingData, setRefreshingData] = useState(false);
  const [refreshingFeedbacks, setRefreshingFeedbacks] = useState(false);
  const [refreshingStudents, setRefreshingStudents] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [hasLocalPendingDraft, setHasLocalPendingDraft] = useState(false);
  const [savedDraftNotice, setSavedDraftNotice] = useState<AdminDraftSnapshot | null>(null);

  // Coaching & Social form state
  const [coachingForm, setCoachingForm] = useState<CoachingInfo | null>(null);
  const [featuresText, setFeaturesText] = useState('');
  const [socialForm, setSocialForm] = useState<SocialLinks | null>(null);

  // Teacher form state
  const [teacherForm, setTeacherForm] = useState<TeacherProfile | null>(null);
  const [skillsText, setSkillsText] = useState('');
  const [subjectsText, setSubjectsText] = useState('');

  // Gallery add-form & bulk upload state
  const [galTitle, setGalTitle] = useState('');
  const [galCaption, setGalCaption] = useState('');
  const [galCategory, setGalCategory] = useState<GalleryCategory>('coaching');
  const [galMediaType, setGalMediaType] = useState<MediaType>('image');
  const [galMediaUrl, setGalMediaUrl] = useState('');
  const [galThumbUrl, setGalThumbUrl] = useState('');
  const [galClassLevel, setGalClassLevel] = useState('');
  const [galSubject, setGalSubject] = useState('');
  const [galChapter, setGalChapter] = useState('');
  const [galTopic, setGalTopic] = useState('');
  const [galPublished, setGalPublished] = useState(true);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [bulkGalleryCategory, setBulkGalleryCategory] = useState<GalleryCategory>('coaching');
  const [bulkUploadProgress, setBulkUploadProgress] = useState<string | null>(null);
  const [isGalleryDragOver, setIsGalleryDragOver] = useState(false);
  const [galFilterType, setGalFilterType] = useState<'all' | 'image' | 'video' | 'pdf'>('all');
  const [galSearchQuery, setGalSearchQuery] = useState('');

  // Inline gallery item editor state
  const [inlineGalId, setInlineGalId] = useState<string | null>(null);
  const [inlineGalTitle, setInlineGalTitle] = useState('');
  const [inlineGalCaption, setInlineGalCaption] = useState('');
  const [inlineGalCategory, setInlineGalCategory] = useState<GalleryCategory>('coaching');
  const [inlineGalMediaType, setInlineGalMediaType] = useState<MediaType>('image');
  const [inlineGalMediaUrl, setInlineGalMediaUrl] = useState('');
  const [inlineGalThumbUrl, setInlineGalThumbUrl] = useState('');
  const [inlineGalClassLevel, setInlineGalClassLevel] = useState('');
  const [inlineGalSubject, setInlineGalSubject] = useState('');
  const [inlineGalChapter, setInlineGalChapter] = useState('');
  const [inlineGalTopic, setInlineGalTopic] = useState('');
  const [inlineGalPublished, setInlineGalPublished] = useState(true);

  // Learning Hub add-form & filter state
  const [hubTitle, setHubTitle] = useState('');
  const [hubTopic, setHubTopic] = useState('');
  const [hubKind, setHubKind] = useState<'note' | 'pdf'>('note');
  const [hubClassLevel, setHubClassLevel] = useState('');
  const [hubSubject, setHubSubject] = useState('');
  const [hubChapter, setHubChapter] = useState('');
  const [hubSpecificTopic, setHubSpecificTopic] = useState('');
  const [hubSummary, setHubSummary] = useState('');
  const [hubContent, setHubContent] = useState('');
  const [hubLang, setHubLang] = useState('Hindi + English Bilingual');
  const [hubFormulasText, setHubFormulasText] = useState('');
  const [hubPdfUrl, setHubPdfUrl] = useState('');
  const [hubPdfName, setHubPdfName] = useState('');
  const [hubPublished, setHubPublished] = useState(true);
  const [bulkPdfTopic, setBulkPdfTopic] = useState('Study Notes & PDFs');
  const [isHubDragOver, setIsHubDragOver] = useState(false);
  const [hubSearchQuery, setHubSearchQuery] = useState('');

  // Inline Learning Hub editor state
  const [inlineHubId, setInlineHubId] = useState<string | null>(null);
  const [inlineHubTitle, setInlineHubTitle] = useState('');
  const [inlineHubTopic, setInlineHubTopic] = useState('');
  const [inlineHubKind, setInlineHubKind] = useState<'note' | 'pdf'>('note');
  const [inlineHubClassLevel, setInlineHubClassLevel] = useState('');
  const [inlineHubSubject, setInlineHubSubject] = useState('');
  const [inlineHubChapter, setInlineHubChapter] = useState('');
  const [inlineHubSpecificTopic, setInlineHubSpecificTopic] = useState('');
  const [inlineHubSummary, setInlineHubSummary] = useState('');
  const [inlineHubContent, setInlineHubContent] = useState('');
  const [inlineHubLang, setInlineHubLang] = useState('Hindi + English Bilingual');
  const [inlineHubFormulasText, setInlineHubFormulasText] = useState('');
  const [inlineHubPdfUrl, setInlineHubPdfUrl] = useState('');
  const [inlineHubPdfName, setInlineHubPdfName] = useState('');
  const [inlineHubPublished, setInlineHubPublished] = useState(true);

  const mountedRef = useRef(false);
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    onAdminSessionChange?.(Boolean(adminProofHash), adminProofHash);
  }, [adminProofHash, onAdminSessionChange]);

  useEffect(() => {
    if (sharedAdminProofHash && sharedAdminProofHash !== adminProofHash) {
      applyUnlockedAdminSession(sharedAdminProofHash);
    } else if (sharedAdminProofHash === null && adminProofHash) {
      setAdminProofHash(null);
      setAdminData(null);
    }
  }, [sharedAdminProofHash]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTab) {
      setActiveTab(initialTab);
    }
    setStatusMessage(null);
    clearErrorBanner();
    if (!adminProofHash && !sharedAdminProofHash) {
      void checkAdminBackendStatus().then((st) => {
        setCanClaimServerBootstrap(st.canClaimBootstrap);
      });
    } else if (adminProofHash && !adminData) {
      applyUnlockedAdminSession(adminProofHash);
    }
  }, [isOpen, initialTab, adminProofHash, sharedAdminProofHash]);

  useEffect(() => {
    if (!isOpen || !adminProofHash || activeTab !== 'feedback') return;
    void refreshFeedbacksOnly();
  }, [isOpen, adminProofHash, activeTab]);

  useEffect(() => {
    if (!isOpen || !adminProofHash || activeTab !== 'students') return;
    void handleRefreshStudents();
  }, [isOpen, adminProofHash, activeTab]);

  useEffect(() => {
    if (!adminProofHash || !adminData || savedDraftNotice) return;
    if (!isOffline && !hasLocalPendingDraft) return;
    const timer = window.setTimeout(() => {
      persistCurrentDraft('network-error');
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    adminProofHash,
    adminData,
    isOffline,
    hasLocalPendingDraft,
    savedDraftNotice,
    coachingForm,
    socialForm,
    teacherForm,
    skillsText,
    subjectsText,
    galTitle,
    galCaption,
    galMediaUrl,
    hubTitle,
    hubSummary,
    hubContent,
    hubPdfUrl,
  ]);

  function clearErrorBanner() {
    setErrorMessage(null);
    setErrorHint(null);
    retryCallbackRef.current = null;
    setHasRetryAction(false);
  }

  function handleLockAdmin(reason?: string) {
    setAdminProofHash(null);
    setAdminData(null);
    setSessionExpiresAt(0);
    setPasscode('');
    setAuthError(reason || null);
    setStatusMessage(null);
    clearErrorBanner();
    void logoutAdminBackendSession();
  }

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('acc_admin_passcode_hash_v1');
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!lockedUntilMs || lockedUntilMs <= Date.now()) {
      setLockSecondsLeft(0);
      return;
    }
    const updateTick = () => {
      const rem = Math.max(0, Math.ceil((lockedUntilMs - Date.now()) / 1000));
      setLockSecondsLeft(rem);
      if (rem <= 0) {
        setLockedUntilMs(0);
      }
    };
    updateTick();
    const timer = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(timer);
  }, [lockedUntilMs]);

  useEffect(() => {
    if (!adminProofHash) return;
    lastActivityRef.current = Date.now();
    const bumpActivity = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', bumpActivity, { passive: true });
    window.addEventListener('keydown', bumpActivity, { passive: true });
    const interval = window.setInterval(() => {
      const now = Date.now();
      if (sessionExpiresAt > 0 && now >= sessionExpiresAt) {
        handleLockAdmin('Admin session expired. Please sign in again.');
        return;
      }
      if (now - lastActivityRef.current >= DEFAULT_ADMIN_IDLE_TIMEOUT_MS) {
        handleLockAdmin('Admin session locked due to 30 minutes of inactivity.');
        return;
      }
    }, 60_000);
    return () => {
      window.removeEventListener('pointerdown', bumpActivity);
      window.removeEventListener('keydown', bumpActivity);
      window.clearInterval(interval);
    };
  }, [adminProofHash, sessionExpiresAt]);

  function buildLiveExportSiteData(extra?: {
    pendingItem?: GalleryItem;
    pendingHub?: LearningResource;
    pendingUpdate?: DailyUpdateItem;
  }): SiteData {
    const base: SiteData = adminData || structuredClone(DEFAULT_SITE_DATA);
    const syncedCoachingForm = coachingForm
      ? {
          ...coachingForm,
          features: featuresText
            .split('\n')
            .map((f) => f.trim())
            .filter(Boolean),
        }
      : coachingForm;
    let combined = buildSiteDataWithDraftEdits(base, {
      coaching: syncedCoachingForm,
      socialLinks: socialForm,
      teacher: teacherForm,
      skillsText,
      subjectsText,
    });
    if (extra?.pendingItem) {
      combined = mergeSiteDataPreserveExisting(combined, {
        gallery: [extra.pendingItem],
      });
    }
    if (extra?.pendingHub) {
      combined = mergeSiteDataPreserveExisting(combined, {
        learningHub: [extra.pendingHub],
      });
    }
    if (extra?.pendingUpdate) {
      combined = mergeSiteDataPreserveExisting(combined, {
        dailyUpdates: [extra.pendingUpdate],
      });
    }
    return combined;
  }

  function persistCurrentDraft(
    reason: 'editing' | 'network-error',
    extra?: {
      pendingItem?: GalleryItem;
      pendingHub?: LearningResource;
      pendingUpdate?: DailyUpdateItem;
    },
  ) {
    const snapshotData = buildLiveExportSiteData(extra);
    if (extra?.pendingItem || extra?.pendingHub || extra?.pendingUpdate) {
      setAdminData(snapshotData);
    }
    saveAdminDraftToStorage({
      updatedAt: new Date().toISOString(),
      reason,
      siteData: snapshotData,
      skillsText,
      subjectsText,
      pendingGalleryDraft: galTitle.trim() || galMediaUrl.trim()
        ? {
            title: galTitle,
            caption: galCaption,
            category: galCategory,
            mediaType: galMediaType,
            mediaUrl: galMediaUrl,
            thumbnailUrl: galThumbUrl,
            published: galPublished,
          }
        : undefined,
      pendingHubDraft: hubTitle.trim() || hubContent.trim() || hubPdfUrl.trim()
        ? {
            title: hubTitle,
            topicArea: hubTopic,
            summary: hubSummary,
            content: hubContent,
            languageNote: hubLang,
            formulasText: hubFormulasText,
            pdfUrl: hubPdfUrl,
            pdfName: hubPdfName,
            published: hubPublished,
          }
        : undefined,
    });
    if (reason === 'network-error') {
      setHasLocalPendingDraft(true);
    }
  }

  function surfaceFirebaseOrNetworkError(
    error: unknown,
    retryFn?: () => Promise<void>,
    extraDraft?: {
      pendingItem?: GalleryItem;
      pendingHub?: LearningResource;
      pendingUpdate?: DailyUpdateItem;
    },
  ) {
    persistCurrentDraft('network-error', extraDraft);
    const formatted = formatFirebaseAdminError(error);
    setErrorMessage(formatted.message);
    setErrorHint(formatted.hint || null);
    if (retryFn && formatted.isRetryable) {
      retryCallbackRef.current = retryFn;
      setHasRetryAction(true);
    } else {
      retryCallbackRef.current = null;
      setHasRetryAction(false);
    }
  }

  async function handleRetryLastAction() {
    const fn = retryCallbackRef.current;
    if (!fn) return;
    clearErrorBanner();
    await fn();
  }

  function handleRestoreSavedDraft() {
    if (!savedDraftNotice) return;
    const draftSite = savedDraftNotice.siteData;
    setAdminData(draftSite);
    setCoachingForm(draftSite.coaching);
    setFeaturesText((draftSite.coaching.features || []).join('\n'));
    setSocialForm(draftSite.socialLinks);
    setTeacherForm(draftSite.teacher);
    setSkillsText(
      savedDraftNotice.skillsText ?? draftSite.teacher.skills.join('\n'),
    );
    setSubjectsText(
      savedDraftNotice.subjectsText ?? draftSite.teacher.subjectsTaught.join(', '),
    );
    if (savedDraftNotice.pendingGalleryDraft) {
      const g = savedDraftNotice.pendingGalleryDraft;
      setGalTitle(g.title);
      setGalCaption(g.caption);
      setGalCategory(g.category);
      setGalMediaType(g.mediaType);
      setGalMediaUrl(g.mediaUrl);
      setGalThumbUrl(g.thumbnailUrl);
      setGalPublished(g.published);
    }
    if (savedDraftNotice.pendingHubDraft) {
      const h = savedDraftNotice.pendingHubDraft;
      setHubTitle(h.title);
      setHubTopic(h.topicArea);
      setHubSummary(h.summary);
      setHubContent(h.content);
      setHubLang(h.languageNote);
      setHubFormulasText(h.formulasText);
      setHubPdfUrl(h.pdfUrl);
      setHubPdfName(h.pdfName);
      setHubPublished(h.published);
    }
    setSavedDraftNotice(null);
    setHasLocalPendingDraft(true);
    clearErrorBanner();
    setStatusMessage(
      'Restored your saved local draft. Click Retry / Save to publish when ready, or export a JSON backup.',
    );
  }

  function handleDiscardSavedDraft() {
    clearAdminDraftFromStorage();
    setSavedDraftNotice(null);
    setHasLocalPendingDraft(false);
  }

  function createSeededAdminSnapshot(): SiteData {
    const cached = loadOfflineSiteSnapshot();
    const base: SiteData = cached
      ? structuredClone(cached)
      : structuredClone(DEFAULT_SITE_DATA);
    base.students = mergeStudentDirectories(
      base.students || [],
      loadLocalStudentDirectory(),
    );
    return normalizeSiteBrandData(base);
  }

  async function fetchAdminData() {
    setRefreshingData(true);
    let data: SiteData = createSeededAdminSnapshot();
    setAdminData((prev) => prev || data);
    try {
      const cloudData = await loadAllAdminSiteDataFromFirestore();
      const hasCloud = Boolean(
        cloudData.coaching ||
          cloudData.socialLinks ||
          cloudData.teacher ||
          cloudData.appConfig ||
          (cloudData.gallery && cloudData.gallery.length > 0) ||
          (cloudData.learningHub && cloudData.learningHub.length > 0) ||
          (cloudData.dailyUpdates && cloudData.dailyUpdates.length > 0) ||
          (cloudData.feedbacks && cloudData.feedbacks.length > 0) ||
          (cloudData.students && cloudData.students.length > 0),
      );
      if (hasCloud) {
        data = mergeSiteDataPreserveExisting(data, cloudData);
        if (cloudData.gallery && cloudData.gallery.length > 0) {
          data.gallery = cloudData.gallery;
        }
        if (cloudData.learningHub && cloudData.learningHub.length > 0) {
          data.learningHub = cloudData.learningHub;
        }
        if (cloudData.dailyUpdates !== undefined) {
          data.dailyUpdates = cloudData.dailyUpdates;
        }
        if (cloudData.feedbacks !== undefined) {
          data.feedbacks = cloudData.feedbacks;
        }
      }
      data.students = mergeStudentDirectories(
        cloudData.students || [],
        loadLocalStudentDirectory(),
      );
    } catch {
      data.students = mergeStudentDirectories(
        data.students || [],
        loadLocalStudentDirectory(),
      );
    } finally {
      setRefreshingData(false);
    }

    data = normalizeSiteBrandData(data);
    setAdminData(data);
    setCoachingForm(data.coaching);
    setFeaturesText((data.coaching.features || []).join('\n'));
    setSocialForm(data.socialLinks);
    setTeacherForm(data.teacher);
    setSkillsText(data.teacher.skills.join('\n'));
    setSubjectsText(data.teacher.subjectsTaught.join(', '));

    const existingDraft = loadAdminDraftFromStorage();
    if (existingDraft && existingDraft.reason === 'network-error') {
      setSavedDraftNotice(existingDraft);
      setHasLocalPendingDraft(true);
    }
  }

  async function handleManualCloudSync() {
    if (!adminProofHash || !adminData) return;
    setCloudBusy(true);
    clearErrorBanner();
    setStatusMessage(null);
    try {
      const latestData = buildLiveExportSiteData();
      await syncSiteDataToCloudNonDestructive(latestData, adminProofHash);
      setAdminData(latestData);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setSavedDraftNotice(null);
      setStatusMessage('All current edits & Daily Updates safely synced to Cloud Firestore.');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, handleManualCloudSync);
    } finally {
      setCloudBusy(false);
    }
  }

  function handleDownloadBackup(fromSavedNotice = false) {
    const sourceData =
      fromSavedNotice && savedDraftNotice
        ? savedDraftNotice.siteData
        : buildLiveExportSiteData();
    if (!sourceData) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      website: sourceData.coaching.name,
      data: {
        coaching: sourceData.coaching,
        socialLinks: sourceData.socialLinks,
        teacher: sourceData.teacher,
        gallery: sourceData.gallery,
        learningHub: sourceData.learningHub,
        dailyUpdates: sourceData.dailyUpdates || [],
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `advice-coaching-classes-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage(
      'Local backup (.json) downloaded with your latest edits. You can restore it anytime.',
    );
  }

  async function handleRestoreBackupFile(file: File | undefined, confirmed = false) {
    if (!file || !adminProofHash) return;
    if (!confirmed) {
      setPendingConfirm({
        title: 'Restore & Merge Backup JSON?',
        description: `This will merge data from "${file.name}" into your live coaching library in Cloud Firestore.`,
        confirmLabel: 'Restore & Merge Backup',
        onConfirm: () => handleRestoreBackupFile(file, true),
      });
      return;
    }
    setCloudBusy(true);
    clearErrorBanner();
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: Partial<SiteData> } & Partial<SiteData>;
      const backupData = parsed.data || parsed;
      const baseData = adminData || structuredClone(DEFAULT_SITE_DATA);
      const restoredData = mergeSiteDataPreserveExisting(baseData, backupData);

      await syncSiteDataToCloudNonDestructive(restoredData, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setSavedDraftNotice(null);
      setStatusMessage('Backup merged & published live cleanly.');
    } catch (err) {
      if (err instanceof SyntaxError) {
        setErrorMessage('Invalid backup JSON file. Please select a valid Advice Coaching Classes backup.');
        setErrorHint(null);
      } else {
        surfaceFirebaseOrNetworkError(err, () => handleRestoreBackupFile(file, true));
      }
    } finally {
      setCloudBusy(false);
    }
  }

  function applyUnlockedAdminSession(proofHash: string, expiresAt?: number) {
    const seeded = createSeededAdminSnapshot();
    lastActivityRef.current = Date.now();
    setSessionExpiresAt(expiresAt || Date.now() + 2 * 60 * 60 * 1000);
    setLockedUntilMs(0);
    setAdminProofHash(proofHash);
    setAdminData(seeded);
    setCoachingForm(seeded.coaching);
    setFeaturesText((seeded.coaching.features || []).join('\n'));
    setSocialForm(seeded.socialLinks);
    setTeacherForm(seeded.teacher);
    setSkillsText(seeded.teacher.skills.join('\n'));
    setSubjectsText(seeded.teacher.subjectsTaught.join(', '));
    setPasscode('');
    setAuthError(null);
    void fetchAdminData();
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (lockSecondsLeft > 0) return;
    setAuthError(null);
    setNeedsCloudInitRecovery(false);
    const clean = passcode.normalize('NFC').trim();
    if (!clean) {
      setAuthError('Please enter the admin passcode.');
      return;
    }
    setLoggingIn(true);
    try {
      const res = await loginAdminWithPasscode(clean);
      if (res.ok && res.proofHash) {
        setCanClaimServerBootstrap(false);
        setNeedsCloudInitRecovery(false);
        applyUnlockedAdminSession(res.proofHash, res.expiresAt);
        return;
      }
      if (res.notConfigured) {
        const shouldClaim =
          canClaimServerBootstrap ||
          res.canClaimBootstrap ||
          (await checkAdminBackendStatus()).canClaimBootstrap;
        if (shouldClaim) {
          const claimed = await claimAdminPasscodeOnServer(clean);
          if (claimed.ok && claimed.proofHash) {
            setCanClaimServerBootstrap(false);
            setNeedsCloudInitRecovery(false);
            applyUnlockedAdminSession(claimed.proofHash, claimed.expiresAt);
            return;
          }
          if (claimed.error) {
            setAuthError(claimed.error);
            return;
          }
        }
        setNeedsCloudInitRecovery(true);
      }
      if (res.rateLimited && res.lockedUntil) {
        setLockedUntilMs(res.lockedUntil);
      }
      setAuthError(res.error || 'Incorrect admin passcode.');
    } catch {
      setAuthError('Unable to verify admin passcode right now.');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleOneTimeCloudPasscodeSync() {
    const clean = passcode.normalize('NFC').trim();
    if (clean.length < 6) {
      setAuthError('Please enter your Admin Password (at least 6 characters) above first.');
      return;
    }
    setLoggingIn(true);
    setAuthError(null);
    try {
      const googleRes = await signInAdminWithGoogleForQueue();
      if (!googleRes.ok) {
        setAuthError(googleRes.error || 'Google Admin verification failed.');
        return;
      }
      const synced = await changeAdminPasscodeInCloud(ADMIN_GOOGLE_PROOF_SENTINEL, clean);
      if (!synced.ok || !synced.newProofHash) {
        setAuthError(synced.error || 'Could not save passcode to Cloud Firestore.');
        return;
      }
      setNeedsCloudInitRecovery(false);
      applyUnlockedAdminSession(synced.newProofHash);
    } catch {
      setAuthError('Unable to initialize Cloud passcode right now.');
    } finally {
      setLoggingIn(false);
    }
  }

  async function uploadSelectedFile(file: File): Promise<string | null> {
    if (!adminProofHash) return null;
    setUploadingFile(true);
    setErrorMessage(null);
    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressImageToDataUrl(file);
        if (compressed) {
          return compressed;
        }
        setErrorMessage(
          'Image could not be compressed below Cloud Firestore limits. Please try a smaller photo or paste an image URL.',
        );
        return null;
      }
      const compactPdf = await readSmallPdfAsDataUrl(file);
      if (compactPdf) {
        return compactPdf;
      }

      setErrorMessage(
        'Videos or large PDFs over 380 KB should be added via YouTube or Google Drive link in the URL field.',
      );
      return null;
    } catch {
      setErrorMessage('Could not process the selected file.');
      return null;
    } finally {
      setUploadingFile(false);
    }
  }

  // Daily Updates Handlers
  async function handleCreateDailyUpdate(draft: {
    title: string;
    description: string;
    date: string;
    mediaType: DailyUpdateMediaType;
    mediaUrl?: string;
    fileName?: string;
    published: boolean;
  }): Promise<boolean> {
    if (!adminProofHash) return false;

    const now = new Date().toISOString();
    const itemToSync: DailyUpdateItem = {
      id: `upd-${crypto.randomUUID().slice(0, 8)}`,
      title: draft.title,
      description: draft.description,
      date: draft.date,
      mediaType: draft.mediaType,
      mediaUrl: draft.mediaUrl,
      fileName: draft.fileName,
      published: draft.published,
      createdAt: now,
      updatedAt: now,
    };

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveDailyUpdateToCloud(itemToSync, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(`Daily Update "${itemToSync.title}" published LIVE to PWA!`);
      return true;
    } catch (err) {
      surfaceFirebaseOrNetworkError(
        err,
        async () => {
          await handleCreateDailyUpdate(draft);
        },
        { pendingUpdate: itemToSync },
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEditDailyUpdate(
    id: string,
    next: {
      title: string;
      description: string;
      date: string;
      mediaType: DailyUpdateMediaType;
      mediaUrl?: string;
      fileName?: string;
      published: boolean;
    },
  ): Promise<boolean> {
    if (!adminProofHash) return false;

    const existingItem = (adminData?.dailyUpdates || []).find((u) => u.id === id);
    const itemToSync: DailyUpdateItem = {
      id,
      title: next.title,
      description: next.description,
      date: next.date,
      mediaType: next.mediaType,
      mediaUrl: next.mediaUrl,
      fileName: next.fileName,
      published: next.published,
      createdAt: existingItem?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveDailyUpdateToCloud(itemToSync, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(`Updated Daily Update "${itemToSync.title}" live!`);
      return true;
    } catch (err) {
      surfaceFirebaseOrNetworkError(
        err,
        async () => {
          await handleSaveEditDailyUpdate(id, next);
        },
        { pendingUpdate: itemToSync },
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePublishDailyUpdate(item: DailyUpdateItem): Promise<void> {
    if (!adminProofHash) return;

    const itemToSync: DailyUpdateItem = {
      ...item,
      published: !item.published,
      updatedAt: new Date().toISOString(),
    };
    clearErrorBanner();
    try {
      await saveDailyUpdateToCloud(itemToSync, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => handleTogglePublishDailyUpdate(item), {
        pendingUpdate: itemToSync,
      });
    }
  }

  async function handleDeleteDailyUpdate(id: string, confirmed = false): Promise<void> {
    if (!adminProofHash) return;
    if (!confirmed) {
      setPendingConfirm({
        title: 'Delete Daily Update?',
        description: 'This announcement will be permanently deleted from the website and Cloud Firestore.',
        confirmLabel: 'Delete Update',
        onConfirm: () => handleDeleteDailyUpdate(id, true),
      });
      return;
    }

    clearErrorBanner();
    try {
      await deleteDailyUpdateFromCloud(id, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      setStatusMessage('Daily update deleted.');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => handleDeleteDailyUpdate(id, true));
    }
  }

  // User Feedback & Ratings Handlers
  async function refreshFeedbacksOnly() {
    setRefreshingFeedbacks(true);
    try {
      const cloudData = await loadAllAdminSiteDataFromFirestore();
      if (Array.isArray(cloudData.feedbacks)) {
        const sorted = [...cloudData.feedbacks].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        );
        setAdminData((prev) =>
          prev
            ? {
                ...prev,
                feedbacks: sorted,
                publicFeedbacks: sorted.filter((f) => f.approvedForPublic === true),
              }
            : prev,
        );
      }
    } finally {
      setRefreshingFeedbacks(false);
    }
  }

  async function handleRefreshFeedbacks() {
    if (!adminProofHash) return;
    clearErrorBanner();
    await refreshFeedbacksOnly();
  }

  async function handleToggleFeedbackApproval(id: string, approvedForPublic: boolean) {
    if (!adminProofHash) return;

    clearErrorBanner();
    try {
      await updateFeedbackApprovalInCloud(id, approvedForPublic, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      setStatusMessage(
        approvedForPublic
          ? 'Feedback approved for public display.'
          : 'Feedback hidden from public display (Admin only).',
      );
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => handleToggleFeedbackApproval(id, approvedForPublic));
    }
  }

  async function handleDeleteFeedback(id: string) {
    if (!adminProofHash) return;

    clearErrorBanner();
    try {
      await deleteFeedbackFromCloud(id, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      setStatusMessage('Feedback entry removed.');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => handleDeleteFeedback(id));
    }
  }

  async function handleRefreshStudents() {
    setRefreshingStudents(true);
    try {
      const studentsList = await loadStudentDirectoryFromCloud();
      const merged = mergeStudentDirectories(studentsList, loadLocalStudentDirectory());
      setAdminData((prev) => {
        const base = prev || createSeededAdminSnapshot();
        return {
          ...base,
          students: merged,
        };
      });
    } finally {
      setRefreshingStudents(false);
    }
  }

  function handleRequestDeleteStudent(id: string, name: string) {
    if (!adminProofHash) return;
    setPendingConfirm({
      title: 'Remove Student Record?',
      description: `Remove "${name}" from the Students Directory?`,
      confirmLabel: 'Remove Student',
      onConfirm: async () => {
        clearErrorBanner();
        try {
          await deleteStudentDirectoryProfileFromCloud(id, adminProofHash);
          setAdminData((prev) =>
            prev
              ? {
                  ...prev,
                  students: (prev.students || []).filter((s) => s.id !== id),
                }
              : prev,
          );
          setStatusMessage(`Removed "${name}" from Students Directory.`);
        } catch (err) {
          surfaceFirebaseOrNetworkError(err);
        }
      },
    });
  }

  // Unified Photo Descriptions Tab Handlers
  async function handleSaveHeroPhotoDescription(title: string, text: string): Promise<boolean> {
    if (!adminProofHash || !coachingForm || !socialForm) return false;

    const nextCoaching: CoachingInfo = {
      ...coachingForm,
      heroCaptionTitle: title.trim(),
      heroCaptionText: text.trim(),
    };

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveCoachingAndSocialsToCloud(nextCoaching, socialForm, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(
        nextCoaching.heroCaptionTitle || nextCoaching.heroCaptionText
          ? 'Hero photo description updated live!'
          : 'Hero photo description removed live!',
      );
      return true;
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, async () => {
        await handleSaveHeroPhotoDescription(title, text);
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTeacherPhotoCaption(caption: string): Promise<boolean> {
    if (!adminProofHash || !teacherForm) return false;

    const nextTeacher: TeacherProfile = {
      ...teacherForm,
      photoCaption: caption.trim(),
    };

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveTeacherToCloud(nextTeacher, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(
        nextTeacher.photoCaption
          ? 'Teacher photo description updated live!'
          : 'Teacher photo description removed live!',
      );
      return true;
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, async () => {
        await handleSaveTeacherPhotoCaption(caption);
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveGalleryPhotoCaption(
    item: GalleryItem,
    caption: string,
  ): Promise<boolean> {
    if (!adminProofHash) return false;

    const nextItem: GalleryItem = {
      ...item,
      caption: caption.trim(),
    };

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveGalleryItemToCloud(nextItem, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(
        nextItem.caption
          ? `Updated description for "${nextItem.title}".`
          : `Removed description from "${nextItem.title}".`,
      );
      return true;
    } catch (err) {
      surfaceFirebaseOrNetworkError(
        err,
        async () => {
          await handleSaveGalleryPhotoCaption(item, caption);
        },
        { pendingItem: nextItem },
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDailyUpdatePhotoDescription(
    item: DailyUpdateItem,
    description: string,
  ): Promise<boolean> {
    return handleSaveEditDailyUpdate(item.id, {
      title: item.title,
      description: description.trim(),
      date: item.date,
      mediaType: item.mediaType,
      mediaUrl: item.mediaUrl,
      fileName: item.fileName,
      published: item.published,
    });
  }

  async function handleBulkGalleryUpload(files: FileList | null) {
    if (!adminProofHash || !files || files.length === 0) return;

    const fileArray = Array.from(files);
    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    let successCount = 0;

    try {
      for (let i = 0; i < fileArray.length; i += 1) {
        const file = fileArray[i];
        setBulkUploadProgress(`Uploading ${i + 1} of ${fileArray.length}: ${file.name}`);
        const uploadedUrl = await uploadSelectedFile(file);
        if (!uploadedUrl) continue;

        const detected = detectUploadCategoryAndType(
          file.name,
          file.type || '',
          bulkGalleryCategory,
        );
        const title = formatTitleFromFilename(file.name);
        const itemToSync: GalleryItem = {
          id: `gal-${crypto.randomUUID().slice(0, 8)}`,
          title,
          caption: '',
          category: detected.category,
          mediaType: detected.mediaType,
          mediaUrl: uploadedUrl,
          published: true,
          createdAt: new Date().toISOString(),
        };

        try {
          await saveGalleryItemToCloud(itemToSync, adminProofHash);
          successCount += 1;
        } catch (err) {
          surfaceFirebaseOrNetworkError(err, () => handleBulkGalleryUpload(files), {
            pendingItem: itemToSync,
          });
          return;
        }
      }
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(
        `${successCount} file${successCount === 1 ? '' : 's'} uploaded and synced LIVE everywhere.`,
      );
    } finally {
      setBulkUploadProgress(null);
      setSaving(false);
    }
  }

  async function replaceGalleryItemMedia(item: GalleryItem, file: File) {
    if (!adminProofHash) return;

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      const uploadedUrl = await uploadSelectedFile(file);
      if (!uploadedUrl) return;
      const detected = detectUploadCategoryAndType(file.name, file.type || '', item.category);
      const resolvedCategory: GalleryCategory =
        detected.mediaType === 'pdf'
          ? 'pdfs'
          : detected.mediaType === 'video'
            ? 'videos'
            : item.category === 'videos' || item.category === 'pdfs'
              ? 'coaching'
              : item.category;

      const updatedItem: GalleryItem = {
        ...item,
        mediaUrl: uploadedUrl,
        mediaType: detected.mediaType,
        category: resolvedCategory,
      };

      try {
        await saveGalleryItemToCloud(updatedItem, adminProofHash);
      } catch (err) {
        surfaceFirebaseOrNetworkError(err, () => replaceGalleryItemMedia(item, file), {
          pendingItem: updatedItem,
        });
        return;
      }

      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(`Replaced media for "${item.title}" — live everywhere!`);
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkPdfUpload(files: FileList | null) {
    if (!adminProofHash || !files || files.length === 0) return;

    const fileArray = Array.from(files);
    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    let successCount = 0;

    try {
      for (let i = 0; i < fileArray.length; i += 1) {
        const file = fileArray[i];
        setBulkUploadProgress(`Uploading PDF ${i + 1} of ${fileArray.length}: ${file.name}`);
        const uploadedUrl = await uploadSelectedFile(file);
        if (!uploadedUrl) continue;

        const resourceToSync: LearningResource = {
          id: `hub-${crypto.randomUUID().slice(0, 8)}`,
          title: formatTitleFromFilename(file.name),
          topicArea: bulkPdfTopic.trim() || 'Study Notes & PDFs',
          resourceKind: 'pdf',
          summary: `Downloadable PDF notes: ${file.name}`,
          content: 'Click Open or Download PDF below to read this study sheet.',
          languageNote: 'Hindi + English Bilingual',
          keyFormulas: [],
          pdfUrl: uploadedUrl,
          pdfName: file.name,
          published: true,
          updatedAt: new Date().toISOString(),
        };

        try {
          await saveLearningResourceToCloud(resourceToSync, adminProofHash);
          successCount += 1;
        } catch (err) {
          surfaceFirebaseOrNetworkError(err, () => handleBulkPdfUpload(files), {
            pendingHub: resourceToSync,
          });
          return;
        }
      }
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(
        `${successCount} PDF${successCount === 1 ? '' : 's'} uploaded and synced LIVE everywhere.`,
      );
    } finally {
      setBulkUploadProgress(null);
      setSaving(false);
    }
  }

  async function executeSaveCoachingAndSocials() {
    if (!adminProofHash || !coachingForm || !socialForm) return;

    const rawHeroUrl = (coachingForm.heroMediaUrl || '').trim();
    const nextHeroUrl = rawHeroUrl ? normalizeSafeMediaOrExternalUrl(rawHeroUrl) : '';
    const nextFeatures = featuresText
      .split('\n')
      .map((f) => f.trim())
      .filter(Boolean);
    const nextCoaching: CoachingInfo = {
      ...coachingForm,
      features: nextFeatures,
      heroMediaUrl: nextHeroUrl,
      heroMediaType:
        coachingForm.heroMediaType === 'video' || isVideoFileOrUrl(nextHeroUrl)
          ? 'video'
          : 'image',
      googleMapsUrl: normalizeExternalUrl(coachingForm.googleMapsUrl),
    };
    const nextSocial: SocialLinks = {
      whatsapp: normalizeWhatsAppUrl(socialForm.whatsapp),
      instagram: normalizeExternalUrl(socialForm.instagram),
      facebook: normalizeExternalUrl(socialForm.facebook),
      youtube: normalizeExternalUrl(socialForm.youtube),
    };

    const validation = validateCoachingInfo(nextCoaching, nextSocial);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Please fill all required fields.');
      setErrorHint(null);
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveCoachingAndSocialsToCloud(nextCoaching, nextSocial, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setSavedDraftNotice(null);
      setStatusMessage('Coaching info & links saved — live on the website everywhere!');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, executeSaveCoachingAndSocials);
    } finally {
      setSaving(false);
    }
  }

  async function saveCoachingAndSocials(e: React.FormEvent) {
    e.preventDefault();
    await executeSaveCoachingAndSocials();
  }

  async function executeSaveTeacherProfile() {
    if (!adminProofHash || !teacherForm) return;

    const payload: TeacherProfile = {
      ...teacherForm,
      photoUrl: teacherForm.photoUrl
        ? normalizeSafeMediaOrExternalUrl(teacherForm.photoUrl)
        : '',
      skills: skillsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      subjectsTaught: subjectsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const validation = validateTeacherProfile(payload);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Please fill all required teacher details.');
      setErrorHint(null);
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveTeacherToCloud(payload, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setSavedDraftNotice(null);
      setStatusMessage('Teacher profile updated — live on the website everywhere!');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, executeSaveTeacherProfile);
    } finally {
      setSaving(false);
    }
  }

  async function saveTeacherProfile(e: React.FormEvent) {
    e.preventDefault();
    await executeSaveTeacherProfile();
  }

  function resetGalleryForm() {
    setGalTitle('');
    setGalCaption('');
    setGalCategory('coaching');
    setGalMediaType('image');
    setGalMediaUrl('');
    setGalThumbUrl('');
    setGalClassLevel('');
    setGalSubject('');
    setGalChapter('');
    setGalTopic('');
    setGalPublished(true);
  }

  function openInlineGalleryEdit(item: GalleryItem) {
    if (inlineGalId === item.id) {
      setInlineGalId(null);
      return;
    }
    setInlineGalId(item.id);
    setInlineGalTitle(item.title);
    setInlineGalCaption(item.caption);
    setInlineGalCategory(item.category);
    setInlineGalMediaType(item.mediaType);
    setInlineGalMediaUrl(item.mediaUrl);
    setInlineGalThumbUrl(item.thumbnailUrl || '');
    setInlineGalClassLevel(item.classLevel || '');
    setInlineGalSubject(item.subject || '');
    setInlineGalChapter(item.chapter || '');
    setInlineGalTopic(item.topic || '');
    setInlineGalPublished(item.published);
  }

  async function executeSaveNewGalleryItem() {
    if (!adminProofHash) return;

    const resolvedType: MediaType =
      galCategory === 'pdfs' || isPdfFileOrUrl(galMediaUrl)
        ? 'pdf'
        : galCategory === 'videos' ||
            isVideoFileOrUrl(galMediaUrl) ||
            Boolean(getYouTubeEmbedUrl(galMediaUrl))
          ? 'video'
          : galMediaType;

    const draftItem: GalleryItem = {
      id: `gal-${crypto.randomUUID().slice(0, 8)}`,
      title: galTitle.trim(),
      caption: galCaption.trim(),
      category: galCategory,
      mediaType: resolvedType,
      mediaUrl: galMediaUrl.trim(),
      thumbnailUrl: galThumbUrl.trim() || undefined,
      classLevel: galClassLevel.trim() || undefined,
      subject: galSubject.trim() || undefined,
      chapter: galChapter.trim() || undefined,
      topic: galTopic.trim() || undefined,
      published: galPublished,
      createdAt: new Date().toISOString(),
    };
    const validation = validateGalleryInput(draftItem);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Please provide valid gallery item details.');
      setErrorHint(null);
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveGalleryItemToCloud(draftItem, adminProofHash);
      resetGalleryForm();
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage('New photo, video, or PDF published LIVE everywhere!');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, executeSaveNewGalleryItem, {
        pendingItem: draftItem,
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveNewGalleryItem(e: React.FormEvent) {
    e.preventDefault();
    await executeSaveNewGalleryItem();
  }

  async function saveInlineGalleryEdit(id: string) {
    if (!adminProofHash) return;

    const resolvedType: MediaType =
      inlineGalCategory === 'pdfs' || isPdfFileOrUrl(inlineGalMediaUrl)
        ? 'pdf'
        : inlineGalCategory === 'videos' ||
            isVideoFileOrUrl(inlineGalMediaUrl) ||
            Boolean(getYouTubeEmbedUrl(inlineGalMediaUrl))
          ? 'video'
          : inlineGalMediaType;

    const existingItem = adminData?.gallery.find((g) => g.id === id);
    const nextItem: GalleryItem = {
      id,
      title: inlineGalTitle.trim(),
      caption: inlineGalCaption.trim(),
      category: inlineGalCategory,
      mediaType: resolvedType,
      mediaUrl: inlineGalMediaUrl.trim(),
      thumbnailUrl: inlineGalThumbUrl.trim() || undefined,
      classLevel: inlineGalClassLevel.trim() || undefined,
      subject: inlineGalSubject.trim() || undefined,
      chapter: inlineGalChapter.trim() || undefined,
      topic: inlineGalTopic.trim() || undefined,
      published: inlineGalPublished,
      createdAt: existingItem?.createdAt || new Date().toISOString(),
    };
    const validation = validateGalleryInput(nextItem);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Please provide valid gallery item details.');
      setErrorHint(null);
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveGalleryItemToCloud(nextItem, adminProofHash);
      setInlineGalId(null);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(`Updated "${inlineGalTitle}" — live everywhere!`);
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => saveInlineGalleryEdit(id), {
        pendingItem: nextItem,
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleGalleryPublish(item: GalleryItem) {
    if (!adminProofHash) return;

    const itemToSync: GalleryItem = { ...item, published: !item.published };
    clearErrorBanner();

    try {
      await saveGalleryItemToCloud(itemToSync, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => toggleGalleryPublish(item), {
        pendingItem: itemToSync,
      });
    }
  }

  async function deleteGalleryItem(id: string, confirmed = false) {
    if (!adminProofHash) return;
    if (!confirmed) {
      const target = adminData?.gallery?.find((g) => g.id === id);
      setPendingConfirm({
        title: 'Delete Media Item?',
        description: `Permanently delete "${target?.title || 'this item'}" from Photos, Videos & PDFs?`,
        confirmLabel: 'Delete Item',
        onConfirm: () => deleteGalleryItem(id, true),
      });
      return;
    }

    clearErrorBanner();
    try {
      await deleteGalleryItemFromCloud(id, adminProofHash);
      if (inlineGalId === id) {
        setInlineGalId(null);
      }
      await fetchAdminData();
      await onSiteUpdated();
      setStatusMessage('Gallery item deleted.');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => deleteGalleryItem(id, true));
    }
  }

  function resetHubForm() {
    setHubTitle('');
    setHubTopic('');
    setHubKind('note');
    setHubClassLevel('');
    setHubSubject('');
    setHubChapter('');
    setHubSpecificTopic('');
    setHubSummary('');
    setHubContent('');
    setHubLang('Hindi + English Bilingual');
    setHubFormulasText('');
    setHubPdfUrl('');
    setHubPdfName('');
    setHubPublished(true);
  }

  function openInlineHubEdit(resource: LearningResource) {
    if (inlineHubId === resource.id) {
      setInlineHubId(null);
      return;
    }
    setInlineHubId(resource.id);
    setInlineHubTitle(resource.title);
    setInlineHubTopic(resource.topicArea);
    setInlineHubKind(resource.resourceKind === 'pdf' ? 'pdf' : 'note');
    setInlineHubClassLevel(resource.classLevel || '');
    setInlineHubSubject(resource.subject || '');
    setInlineHubChapter(resource.chapter || '');
    setInlineHubSpecificTopic(resource.topic || '');
    setInlineHubSummary(resource.summary);
    setInlineHubContent(resource.content);
    setInlineHubLang(resource.languageNote);
    setInlineHubFormulasText(resource.keyFormulas.join('\n'));
    setInlineHubPdfUrl(resource.pdfUrl || '');
    setInlineHubPdfName(resource.pdfName || '');
    setInlineHubPublished(resource.published);
  }

  async function executeSaveNewHubResource() {
    if (!adminProofHash) return;

    const cleanPdfUrl = hubPdfUrl.trim() || undefined;
    const cleanPdfName = hubPdfName.trim() || undefined;
    const resolvedTopicArea = hubTopic.trim() || hubSubject.trim() || 'General';
    const draftResource: LearningResource = {
      id: `hub-${crypto.randomUUID().slice(0, 8)}`,
      title: hubTitle.trim(),
      topicArea: resolvedTopicArea,
      resourceKind: hubKind,
      classLevel: hubClassLevel.trim() || undefined,
      subject: hubSubject.trim() || undefined,
      chapter: hubChapter.trim() || undefined,
      topic: hubSpecificTopic.trim() || undefined,
      summary: hubSummary.trim(),
      content: hubContent.trim(),
      languageNote: hubLang.trim() || 'Hindi + English Bilingual',
      keyFormulas: hubFormulasText
        .split('\n')
        .map((f) => f.trim())
        .filter(Boolean),
      pdfUrl: cleanPdfUrl,
      pdfName: cleanPdfName,
      published: hubPublished,
      updatedAt: new Date().toISOString(),
    };
    const validation = validateLearningResourceInput(draftResource);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Please fill all required Notes / PDF fields.');
      setErrorHint(null);
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveLearningResourceToCloud(draftResource, adminProofHash);
      resetHubForm();
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage('Study note / PDF published LIVE everywhere!');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, executeSaveNewHubResource, {
        pendingHub: draftResource,
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveNewHubResource(e: React.FormEvent) {
    e.preventDefault();
    await executeSaveNewHubResource();
  }

  async function saveInlineHubEdit(id: string) {
    if (!adminProofHash) return;

    const resolvedTopicArea = inlineHubTopic.trim() || inlineHubSubject.trim() || 'General';
    const nextResource: LearningResource = {
      id,
      title: inlineHubTitle.trim(),
      topicArea: resolvedTopicArea,
      resourceKind: inlineHubKind,
      classLevel: inlineHubClassLevel.trim() || undefined,
      subject: inlineHubSubject.trim() || undefined,
      chapter: inlineHubChapter.trim() || undefined,
      topic: inlineHubSpecificTopic.trim() || undefined,
      summary: inlineHubSummary.trim(),
      content: inlineHubContent.trim(),
      languageNote: inlineHubLang.trim() || 'Hindi + English Bilingual',
      keyFormulas: inlineHubFormulasText
        .split('\n')
        .map((f) => f.trim())
        .filter(Boolean),
      pdfUrl: inlineHubPdfUrl.trim() || undefined,
      pdfName: inlineHubPdfName.trim() || undefined,
      published: inlineHubPublished,
      updatedAt: new Date().toISOString(),
    };
    const validation = validateLearningResourceInput(nextResource);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Please fill all required Notes / PDF fields.');
      setErrorHint(null);
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    clearErrorBanner();
    try {
      await saveLearningResourceToCloud(nextResource, adminProofHash);
      setInlineHubId(null);
      await fetchAdminData();
      await onSiteUpdated();
      clearAdminDraftFromStorage();
      setHasLocalPendingDraft(false);
      setStatusMessage(`Updated "${inlineHubTitle}" — live everywhere!`);
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => saveInlineHubEdit(id), {
        pendingHub: nextResource,
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleHubPublish(resItem: LearningResource) {
    if (!adminProofHash) return;

    const resourceToSync: LearningResource = {
      ...resItem,
      published: !resItem.published,
      updatedAt: new Date().toISOString(),
    };
    clearErrorBanner();

    try {
      await saveLearningResourceToCloud(resourceToSync, adminProofHash);
      await fetchAdminData();
      await onSiteUpdated();
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => toggleHubPublish(resItem), {
        pendingHub: resourceToSync,
      });
    }
  }

  async function deleteHubResource(id: string, confirmed = false) {
    if (!adminProofHash) return;
    if (!confirmed) {
      const target = adminData?.learningHub?.find((h) => h.id === id);
      setPendingConfirm({
        title: 'Delete Study Guide / PDF?',
        description: `Permanently delete "${target?.title || 'this study guide'}" from the Learning Hub?`,
        confirmLabel: 'Delete Guide',
        onConfirm: () => deleteHubResource(id, true),
      });
      return;
    }

    clearErrorBanner();
    try {
      await deleteLearningResourceFromCloud(id, adminProofHash);
      if (inlineHubId === id) {
        setInlineHubId(null);
      }
      await fetchAdminData();
      await onSiteUpdated();
      setStatusMessage('Study guide deleted.');
    } catch (err) {
      surfaceFirebaseOrNetworkError(err, () => deleteHubResource(id, true));
    }
  }

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-heading"
    >
      <div className="w-full max-w-6xl max-h-[94vh] bg-[#071426] rounded-2xl border border-sky-500/25 shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Top Admin Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-sky-500/20 bg-[#040D1A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="Advice Coaching Classes Logo"
              width={36}
              height={36}
              className="w-9 h-9 rounded-full object-contain shrink-0 border border-sky-500/30"
            />
            <div className="min-w-0">
              <h2 id="admin-panel-heading" className="text-sm sm:text-base font-bold text-white truncate">
                Admin Workspace
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Advice Coaching Classes · Direct Live Cloud Control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {adminProofHash && (
              <>
                <span
                  className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                    isOffline
                      ? 'border-amber-500/35 bg-amber-950/30 text-amber-300'
                      : 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300'
                  }`}
                >
                  {isOffline ? (
                    <WifiOff className="w-3.5 h-3.5" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isOffline ? 'Offline' : 'Live Cloud Sync'}</span>
                </span>

                <button
                  type="button"
                  onClick={() => void fetchAdminData()}
                  disabled={refreshingData}
                  aria-label="Refresh Cloud Data"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-sky-300 border border-sky-500/30 bg-[#0D2038] hover:bg-[#173453] rounded-lg cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingData ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleLockAdmin()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 border border-sky-500/30 bg-[#0D2038] hover:bg-[#173453] rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                  <span className="hidden sm:inline">Lock</span>
                </button>
              </>
            )}
            <button
              type="button"
              aria-label="Close Admin Panel"
              onClick={onClose}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-sky-500/30 text-slate-300 hover:bg-[#173453] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {!adminProofHash ? (
            <div className="max-w-sm mx-auto py-10 space-y-4">
              <form onSubmit={handleLogin} autoComplete="off" className="space-y-5">
                <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-400 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="text-center space-y-1">
                  <h3 className="text-xl font-bold text-white">Admin Panel Unlock</h3>
                  <p className="text-xs sm:text-sm text-slate-400">
                    Enter your Admin Password to open the Admin Workspace.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="admin-passcode-input"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Admin Passcode
                  </label>
                  <div className="relative">
                    <input
                      id="admin-passcode-input"
                      type={showPasscode ? 'text' : 'password'}
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoFocus
                      disabled={lockSecondsLeft > 0}
                      value={passcode}
                      onChange={(e) => {
                        setPasscode(e.target.value);
                        if (authError) setAuthError(null);
                      }}
                      placeholder="Enter admin passcode"
                      className={`${INPUT_CLASS} pr-10 py-2.5 disabled:opacity-50`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((prev) => !prev)}
                      aria-label={showPasscode ? 'Hide admin passcode' : 'Show admin passcode'}
                      className="w-8 h-8 inline-flex items-center justify-center rounded text-slate-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {lockSecondsLeft > 0 && (
                  <p role="alert" className="text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                    Too many failed login attempts. Try again in {formatLockoutCountdown(lockSecondsLeft)}.
                  </p>
                )}

                {authError && lockSecondsLeft === 0 && (
                  <p role="alert" className="text-xs sm:text-sm text-rose-400 font-medium">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loggingIn || lockSecondsLeft > 0 || !passcode.trim()}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {loggingIn ? 'Unlocking Admin Panel...' : 'Unlock Admin Panel'}
                </button>

                {needsCloudInitRecovery && (
                  <button
                    type="button"
                    disabled={loggingIn || !passcode.trim()}
                    onClick={() => void handleOneTimeCloudPasscodeSync()}
                    className="w-full py-2 px-3 text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    One-Time Setup: Save This Password to Cloud
                  </button>
                )}
              </form>
            </div>
          ) : (() => {
            const currentSection = resolveMainSection(activeTab);
            const mainNavItems: Array<{
              section: AdminMainSection;
              label: string;
              icon: typeof LayoutDashboard;
              count?: number;
            }> = [
              { section: 'dashboard', label: 'Overview', icon: LayoutDashboard },
              {
                section: 'students',
                label: 'Students',
                icon: Users,
                count: adminData?.students?.length || 0,
              },
              {
                section: 'updates',
                label: 'Daily Updates',
                icon: FileText,
                count: adminData?.dailyUpdates?.length || 0,
              },
              {
                section: 'notes',
                label: 'Notes & PDFs',
                icon: BookOpen,
                count: adminData?.learningHub?.length || 0,
              },
              {
                section: 'media',
                label: 'Media Gallery',
                icon: Image,
                count: adminData?.gallery?.length || 0,
              },
              { section: 'coaching', label: 'Coaching & Teacher', icon: Globe },
              {
                section: 'feedback',
                label: 'Feedback',
                icon: MessageSquare,
                count: adminData?.feedbacks?.length || 0,
              },
              { section: 'seo', label: 'SEO & App', icon: Settings },
              { section: 'security', label: 'Security & Backup', icon: Shield },
            ];

            return (
              <div className="flex flex-col lg:flex-row gap-6">
                {/* Desktop Sidebar + Mobile Scrollable Navigation */}
                <aside className="lg:w-56 shrink-0">
                  <nav
                    aria-label="Admin sections"
                    className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0 lg:sticky lg:top-0"
                  >
                    {mainNavItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = currentSection === item.section;
                      return (
                        <button
                          key={item.section}
                          type="button"
                          onClick={() => {
                            setActiveTab(SECTION_DEFAULT_TAB[item.section]);
                            setStatusMessage(null);
                            clearErrorBanner();
                          }}
                          className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-sky-600 text-white border border-sky-400/50 shadow-sm'
                              : 'bg-[#0D2038] text-slate-300 border border-sky-500/15 hover:bg-[#173453] hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{item.label}</span>
                          </span>
                          {item.count !== undefined && (
                            <span
                              className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                                isActive ? 'bg-white/20 text-white' : 'bg-[#071426] text-slate-400'
                              }`}
                            >
                              {item.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </aside>

                {/* Active Workspace Column */}
                <div className="flex-1 min-w-0">
                  {currentSection === 'coaching' && (
                    <div className="flex flex-wrap gap-2 pb-4 mb-5 border-b border-sky-500/20">
                      {(
                        [
                          { id: 'coaching', label: 'Coaching Info, Features & Social Links' },
                          { id: 'teacher', label: 'Teacher Profile (Surendra Sir)' },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setActiveTab(sub.id)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            activeTab === sub.id
                              ? 'bg-sky-500/25 text-sky-300 border border-sky-400/60'
                              : 'bg-[#0D2038] text-slate-300 border border-sky-500/15 hover:text-white'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {currentSection === 'media' && (
                    <div className="flex flex-wrap gap-2 pb-4 mb-5 border-b border-sky-500/20">
                      {(
                        [
                          { id: 'gallery', label: 'Photos, Videos & PDFs' },
                          { id: 'photos', label: 'Photo Descriptions' },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setActiveTab(sub.id)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            activeTab === sub.id
                              ? 'bg-sky-500/25 text-sky-300 border border-sky-400/60'
                              : 'bg-[#0D2038] text-slate-300 border border-sky-500/15 hover:text-white'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {isOffline && (
                    <div
                      role="status"
                      className="mb-5 p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" aria-hidden="true" />
                        <div>
                          <p className="font-semibold text-white">
                            You appear to be offline — your edits stay safe locally.
                          </p>
                          <p className="text-xs text-amber-200/80 mt-0.5">
                            Reconnect to the internet to publish directly to Cloud Firestore, or export a JSON backup.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadBackup(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#141720] border border-amber-500/40 hover:bg-zinc-800 rounded-lg cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Save Backup JSON</span>
                      </button>
                    </div>
                  )}

                  {savedDraftNotice && (
                    <div
                      role="status"
                      className="mb-5 p-3.5 rounded-xl bg-blue-950/40 border border-blue-500/40 text-blue-100 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" aria-hidden="true" />
                        <div>
                          <p className="font-semibold text-white">
                            Saved local draft found from {formatDisplayDate(savedDraftNotice.updatedAt)}
                          </p>
                          <p className="text-xs text-blue-200/80 mt-0.5">
                            Your previous edits were preserved locally during a connection drop.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleRestoreSavedDraft}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                        >
                          Restore Draft
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadBackup(true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-[#141720] border border-zinc-700 hover:bg-zinc-800 rounded-lg cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Export JSON</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDiscardSavedDraft}
                          className="px-2.5 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-950/40 rounded-lg cursor-pointer"
                        >
                          Discard
                        </button>
                      </div>
                    </div>
                  )}

                  {statusMessage && (
                    <div
                      role="status"
                      className="mb-5 flex items-center gap-2 p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/35 text-emerald-100 text-sm font-medium"
                    >
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span>{statusMessage}</span>
                    </div>
                  )}

                  {errorMessage && (
                    <div
                      role="alert"
                      className="mb-5 p-3.5 sm:p-4 rounded-xl bg-red-950/50 border border-red-500/40 text-red-100 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="font-semibold text-white">{errorMessage}</p>
                        {errorHint && (
                          <p className="text-xs text-red-200/90 leading-relaxed">{errorHint}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {hasRetryAction && (
                          <button
                            type="button"
                            disabled={saving || cloudBusy}
                            onClick={() => void handleRetryLastAction()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 disabled:opacity-50 rounded-lg cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{saving || cloudBusy ? 'Retrying...' : 'Retry'}</span>
                          </button>
                        )}
                        {hasLocalPendingDraft && (
                          <button
                            type="button"
                            onClick={() => handleDownloadBackup(false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-[#141720] border border-red-500/40 hover:bg-zinc-800 rounded-lg cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Export Backup JSON</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

              {/* Tab 1: Coaching Info, Google Maps & Social Media */}
              {activeTab === 'coaching' && coachingForm && socialForm && (
                <form onSubmit={saveCoachingAndSocials} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="admin-coaching-name" className={LABEL_CLASS}>
                        Coaching Name
                      </label>
                      <input
                        id="admin-coaching-name"
                        type="text"
                        value={coachingForm.name}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, name: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-coaching-tagline" className={LABEL_CLASS}>
                        Tagline
                      </label>
                      <input
                        id="admin-coaching-tagline"
                        type="text"
                        value={coachingForm.tagline}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, tagline: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="admin-welcome-headline" className={LABEL_CLASS}>
                        Welcome Headline
                      </label>
                      <input
                        id="admin-welcome-headline"
                        type="text"
                        value={coachingForm.welcomeHeadline}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, welcomeHeadline: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="admin-welcome-subtitle" className={LABEL_CLASS}>
                        Welcome Subtitle
                      </label>
                      <textarea
                        id="admin-welcome-subtitle"
                        rows={2}
                        value={coachingForm.welcomeSubtitle}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, welcomeSubtitle: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="admin-about-desc" className={LABEL_CLASS}>
                        About Coaching Description
                      </label>
                      <textarea
                        id="admin-about-desc"
                        rows={3}
                        value={coachingForm.aboutDescription}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, aboutDescription: e.target.value })
                        }
                        placeholder="Describe your institute (leave blank to hide the About section)"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="admin-coaching-features" className={LABEL_CLASS}>
                        Coaching Features (one per line — leave blank to hide Features section)
                      </label>
                      <textarea
                        id="admin-coaching-features"
                        rows={4}
                        value={featuresText}
                        onChange={(e) => setFeaturesText(e.target.value)}
                        placeholder={'Small disciplined batches\nChapter-wise Class 12 English Notes\nWeekly practice tests'}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-coaching-address" className={LABEL_CLASS}>
                        Coaching Address
                      </label>
                      <input
                        id="admin-coaching-address"
                        type="text"
                        value={coachingForm.address}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, address: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-google-maps-url" className={LABEL_CLASS}>
                        Google Maps Link
                      </label>
                      <input
                        id="admin-google-maps-url"
                        type="url"
                        value={coachingForm.googleMapsUrl}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, googleMapsUrl: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-coaching-phone" className={LABEL_CLASS}>
                        Phone Number
                      </label>
                      <input
                        id="admin-coaching-phone"
                        type="text"
                        value={coachingForm.phone}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, phone: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-coaching-email" className={LABEL_CLASS}>
                        Email Address
                      </label>
                      <input
                        id="admin-coaching-email"
                        type="email"
                        value={coachingForm.email}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, email: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="admin-office-hours" className={LABEL_CLASS}>
                        Class &amp; Office Timings
                      </label>
                      <input
                        id="admin-office-hours"
                        type="text"
                        value={coachingForm.officeHours}
                        onChange={(e) =>
                          setCoachingForm({ ...coachingForm, officeHours: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-zinc-800">
                    <h3 className="text-sm font-bold text-white mb-3">
                      Social Media Links
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="admin-social-whatsapp" className={LABEL_CLASS}>
                          WhatsApp Link or Phone Number
                        </label>
                        <input
                          id="admin-social-whatsapp"
                          type="text"
                          value={socialForm.whatsapp}
                          onChange={(e) =>
                            setSocialForm({ ...socialForm, whatsapp: e.target.value })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-social-instagram" className={LABEL_CLASS}>
                          Instagram Link
                        </label>
                        <input
                          id="admin-social-instagram"
                          type="text"
                          value={socialForm.instagram}
                          onChange={(e) =>
                            setSocialForm({ ...socialForm, instagram: e.target.value })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-social-facebook" className={LABEL_CLASS}>
                          Facebook Link
                        </label>
                        <input
                          id="admin-social-facebook"
                          type="text"
                          value={socialForm.facebook}
                          onChange={(e) =>
                            setSocialForm({ ...socialForm, facebook: e.target.value })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-social-youtube" className={LABEL_CLASS}>
                          YouTube Link
                        </label>
                        <input
                          id="admin-social-youtube"
                          type="text"
                          value={socialForm.youtube}
                          onChange={(e) =>
                            setSocialForm({ ...socialForm, youtube: e.target.value })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-zinc-800">
                    <h3 className="text-sm font-bold text-white mb-3">
                      Homepage Hero Photo or Video (Replace or Remove Anytime)
                    </h3>
                    <div className="flex flex-col sm:flex-row items-start gap-4 p-4 rounded-xl bg-[#0D0F14] border border-zinc-800">
                      <div className="w-32 h-24 rounded-lg overflow-hidden border border-zinc-800 bg-[#09090B] shrink-0 flex items-center justify-center">
                        {coachingForm.heroMediaUrl ? (
                          coachingForm.heroMediaType === 'video' ||
                          isVideoFileOrUrl(coachingForm.heroMediaUrl) ? (
                            <video
                              src={coachingForm.heroMediaUrl}
                              className="w-full h-full object-cover"
                              muted
                            />
                          ) : (
                            <ResilientImage
                              src={coachingForm.heroMediaUrl}
                              alt="Hero campus media"
                              className="w-full h-full object-cover"
                            />
                          )
                        ) : (
                          <span className="text-[11px] font-medium text-slate-500 text-center px-2">
                            Media Removed
                          </span>
                        )}
                      </div>
                      <div className="flex-1 w-full space-y-2.5">
                        <label
                          htmlFor="admin-hero-media-url"
                          className={LABEL_CLASS}
                        >
                          Hero Photo or Video URL
                        </label>
                        <input
                          id="admin-hero-media-url"
                          type="text"
                          value={coachingForm.heroMediaUrl ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCoachingForm({
                              ...coachingForm,
                              heroMediaUrl: val,
                              heroMediaType: isVideoFileOrUrl(val) ? 'video' : 'image',
                            });
                          }}
                          placeholder="Leave blank to remove hero media, or upload/paste a photo or video URL"
                          className={INPUT_CLASS}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer">
                            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {uploadingFile ? 'Uploading...' : 'Upload / Replace Photo or Video'}
                            </span>
                            <input
                              type="file"
                              accept="image/*,video/*"
                              className="sr-only"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const uploadedUrl = await uploadSelectedFile(file);
                                if (uploadedUrl) {
                                  setCoachingForm({
                                    ...coachingForm,
                                    heroMediaUrl: uploadedUrl,
                                    heroMediaType: isVideoFileOrUrl(file.name, file.type)
                                      ? 'video'
                                      : 'image',
                                  });
                                }
                              }}
                            />
                          </label>
                          {coachingForm.heroMediaUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setCoachingForm({
                                  ...coachingForm,
                                  heroMediaUrl: '',
                                  heroMediaType: 'image',
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-400 bg-[#141720] border border-red-500/40 hover:bg-red-950/40 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Remove Hero Media</span>
                            </button>
                          )}
                        </div>

                        {(() => {
                          const resolvedHeroCaption = resolveHeroCaptionDisplay(coachingForm);
                          return (
                            <div className="pt-3 mt-3 border-t border-zinc-800 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-200">
                                  Hero Photo Description Overlay (Optional)
                                </span>
                                {resolvedHeroCaption.visible && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCoachingForm({
                                        ...coachingForm,
                                        heroCaptionTitle: '',
                                        heroCaptionText: '',
                                      })
                                    }
                                    className="text-xs font-semibold text-red-400 hover:text-red-300 cursor-pointer"
                                  >
                                    Remove Description
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                  <label htmlFor="admin-hero-caption-title" className={LABEL_CLASS}>
                                    Hero Photo Label / Heading
                                  </label>
                                  <input
                                    id="admin-hero-caption-title"
                                    type="text"
                                    value={resolvedHeroCaption.title}
                                    onChange={(e) =>
                                      setCoachingForm({
                                        ...coachingForm,
                                        heroCaptionTitle: e.target.value,
                                      })
                                    }
                                    placeholder="Leave blank to hide heading label"
                                    className={INPUT_CLASS}
                                  />
                                </div>
                                <div>
                                  <label htmlFor="admin-hero-caption-text" className={LABEL_CLASS}>
                                    Hero Photo Description Text
                                  </label>
                                  <input
                                    id="admin-hero-caption-text"
                                    type="text"
                                    value={resolvedHeroCaption.text}
                                    onChange={(e) =>
                                      setCoachingForm({
                                        ...coachingForm,
                                        heroCaptionText: e.target.value,
                                      })
                                    }
                                    placeholder="Leave blank to remove description from photo"
                                    className={INPUT_CLASS}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving || uploadingFile}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Coaching & Social Settings'}
                  </button>
                </form>
              )}

              {/* Tab 2: Teacher Profile */}
              {activeTab === 'teacher' && teacherForm && (
                <form onSubmit={saveTeacherProfile} className="space-y-5">
                  <div className="flex flex-col sm:flex-row items-start gap-5 p-4 rounded-xl bg-[#0D0F14] border border-zinc-800">
                    <div className="w-24 h-28 rounded-lg overflow-hidden border border-zinc-800 shrink-0 bg-[#09090B]">
                      <ResilientImage
                        src={teacherForm.photoUrl}
                        alt={teacherForm.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      <label htmlFor="admin-teacher-photo" className={LABEL_CLASS}>
                        Teacher Photo URL or Upload Photo
                      </label>
                      <input
                        id="admin-teacher-photo"
                        type="text"
                        value={teacherForm.photoUrl}
                        onChange={(e) =>
                          setTeacherForm({ ...teacherForm, photoUrl: e.target.value })
                        }
                        placeholder="Paste image URL, upload below, or remove photo"
                        className={INPUT_CLASS}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer">
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{uploadingFile ? 'Uploading...' : 'Upload / Replace Photo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const uploadedUrl = await uploadSelectedFile(file);
                              if (uploadedUrl) {
                                setTeacherForm({ ...teacherForm, photoUrl: uploadedUrl });
                              }
                            }}
                          />
                        </label>
                        {teacherForm.photoUrl && (
                          <button
                            type="button"
                            onClick={() => setTeacherForm({ ...teacherForm, photoUrl: '' })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-400 bg-[#141720] border border-red-500/40 hover:bg-red-950/40 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove Photo</span>
                          </button>
                        )}
                      </div>

                      <div className="pt-2 border-t border-zinc-800/80">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label htmlFor="admin-teacher-photo-caption" className={LABEL_CLASS}>
                            Teacher Photo Description (Optional)
                          </label>
                          {teacherForm.photoCaption?.trim() && (
                            <button
                              type="button"
                              onClick={() =>
                                setTeacherForm({ ...teacherForm, photoCaption: '' })
                              }
                              className="text-xs font-semibold text-red-400 hover:text-red-300 cursor-pointer"
                            >
                              Remove Description
                            </button>
                          )}
                        </div>
                        <input
                          id="admin-teacher-photo-caption"
                          type="text"
                          value={teacherForm.photoCaption ?? ''}
                          onChange={(e) =>
                            setTeacherForm({ ...teacherForm, photoCaption: e.target.value })
                          }
                          placeholder="Optional caption shown on the Teacher photo (leave blank to hide)"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="admin-teacher-name" className={LABEL_CLASS}>
                        Teacher Name
                      </label>
                      <input
                        id="admin-teacher-name"
                        type="text"
                        value={teacherForm.name}
                        onChange={(e) =>
                          setTeacherForm({ ...teacherForm, name: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-teacher-role" className={LABEL_CLASS}>
                        Role / Designation
                      </label>
                      <input
                        id="admin-teacher-role"
                        type="text"
                        value={teacherForm.roleTitle}
                        onChange={(e) =>
                          setTeacherForm({ ...teacherForm, roleTitle: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="admin-teacher-intro" className={LABEL_CLASS}>
                        Introduction
                      </label>
                      <textarea
                        id="admin-teacher-intro"
                        rows={3}
                        value={teacherForm.introduction}
                        onChange={(e) =>
                          setTeacherForm({ ...teacherForm, introduction: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-teacher-qualifications" className={LABEL_CLASS}>
                        Qualifications
                      </label>
                      <input
                        id="admin-teacher-qualifications"
                        type="text"
                        value={teacherForm.qualifications}
                        onChange={(e) =>
                          setTeacherForm({ ...teacherForm, qualifications: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-teacher-experience" className={LABEL_CLASS}>
                        Teaching Experience
                      </label>
                      <input
                        id="admin-teacher-experience"
                        type="text"
                        value={teacherForm.experience}
                        onChange={(e) =>
                          setTeacherForm({ ...teacherForm, experience: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-teacher-classes" className={LABEL_CLASS}>
                        Classes Taught
                      </label>
                      <input
                        id="admin-teacher-classes"
                        type="text"
                        value={teacherForm.classesTaught}
                        onChange={(e) =>
                          setTeacherForm({ ...teacherForm, classesTaught: e.target.value })
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-teacher-subjects" className={LABEL_CLASS}>
                        Subjects Taught (comma-separated)
                      </label>
                      <input
                        id="admin-teacher-subjects"
                        type="text"
                        value={subjectsText}
                        onChange={(e) => setSubjectsText(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="admin-teacher-skills" className={LABEL_CLASS}>
                        Teaching Skills (one per line)
                      </label>
                      <textarea
                        id="admin-teacher-skills"
                        rows={4}
                        value={skillsText}
                        onChange={(e) => setSkillsText(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Teacher Profile'}
                  </button>
                </form>
              )}

              {/* Unified Photo Descriptions Manager */}
              {activeTab === 'photos' && coachingForm && teacherForm && (
                <AdminPhotoDescriptionsTab
                  coaching={coachingForm}
                  teacher={teacherForm}
                  gallery={adminData?.gallery || []}
                  dailyUpdates={adminData?.dailyUpdates || []}
                  saving={saving}
                  onSaveHeroDescription={handleSaveHeroPhotoDescription}
                  onSaveTeacherPhotoCaption={handleSaveTeacherPhotoCaption}
                  onSaveGalleryPhotoCaption={handleSaveGalleryPhotoCaption}
                  onSaveDailyUpdatePhotoDescription={handleSaveDailyUpdatePhotoDescription}
                />
              )}

              {/* Tab 3: Daily Updates Management */}
              {activeTab === 'updates' && (
                <AdminDailyUpdatesTab
                  updates={adminData?.dailyUpdates || []}
                  saving={saving}
                  uploadingFile={uploadingFile}
                  onUploadFile={uploadSelectedFile}
                  onCreateUpdate={handleCreateDailyUpdate}
                  onSaveEditUpdate={handleSaveEditDailyUpdate}
                  onTogglePublishUpdate={handleTogglePublishDailyUpdate}
                  onDeleteUpdate={handleDeleteDailyUpdate}
                  onValidationError={(msg) => {
                    setErrorMessage(msg);
                    setErrorHint(null);
                  }}
                />
              )}

              {/* Tab 4: Photo, Video & PDF Gallery Manager */}
              {activeTab === 'gallery' && (
                <div className="space-y-8">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsGalleryDragOver(true);
                    }}
                    onDragLeave={() => setIsGalleryDragOver(false)}
                    onDrop={async (e) => {
                      e.preventDefault();
                      setIsGalleryDragOver(false);
                      await handleBulkGalleryUpload(e.dataTransfer.files);
                    }}
                    className={`p-5 rounded-xl border-2 border-dashed transition-colors space-y-3 ${
                      isGalleryDragOver
                        ? 'bg-blue-950/50 border-blue-500'
                        : 'bg-[#0D0F14] border-zinc-700'
                    }`}
                  >
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Unlimited Upload Zone (Photos, Videos &amp; PDFs)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Drag &amp; drop or select as many photos, videos, or PDFs as you want at once — everything saves &amp; publishes automatically.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="sm:w-56">
                        <label htmlFor="admin-bulk-gal-cat" className="sr-only">
                          Default Photo Category
                        </label>
                        <select
                          id="admin-bulk-gal-cat"
                          value={bulkGalleryCategory}
                          onChange={(e) => setBulkGalleryCategory(e.target.value as GalleryCategory)}
                          className={INPUT_CLASS}
                        >
                          <option value="coaching">Photos → Coaching Photos</option>
                          <option value="classroom">Photos → Classroom Photos</option>
                          <option value="activities">Photos → Educational Activities</option>
                          <option value="events">Photos → Events</option>
                        </select>
                      </div>

                      <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer shrink-0">
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {bulkUploadProgress
                            ? bulkUploadProgress
                            : 'Drag & Drop or Select Photos, Videos & PDFs'}
                        </span>
                        <input
                          id="admin-bulk-gal-input"
                          type="file"
                          multiple
                          accept="image/*,video/*,application/pdf,.pdf"
                          className="sr-only"
                          disabled={saving || uploadingFile}
                          onChange={async (e) => {
                            await handleBulkGalleryUpload(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <form
                    onSubmit={saveNewGalleryItem}
                    className="p-5 rounded-xl bg-[#0D0F14] border border-zinc-800 space-y-4"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Add Single Gallery Item (by URL or File)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Add a YouTube link, external URL, or single photo/video/PDF with custom title and caption.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="admin-gal-title" className={LABEL_CLASS}>
                          Title
                        </label>
                        <input
                          id="admin-gal-title"
                          type="text"
                          value={galTitle}
                          onChange={(e) => setGalTitle(e.target.value)}
                          placeholder="e.g. Science Quiz Activity or Class 10 Notes PDF"
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label htmlFor="admin-gal-category" className={LABEL_CLASS}>
                          Category
                        </label>
                        <select
                          id="admin-gal-category"
                          value={galCategory}
                          onChange={(e) => {
                            const cat = e.target.value as GalleryCategory;
                            setGalCategory(cat);
                            setGalMediaType(
                              cat === 'pdfs' ? 'pdf' : cat === 'videos' ? 'video' : 'image',
                            );
                          }}
                          className={INPUT_CLASS}
                        >
                          <option value="coaching">Coaching Photos</option>
                          <option value="classroom">Classroom Photos</option>
                          <option value="activities">Educational Activities</option>
                          <option value="events">Events</option>
                          <option value="videos">Videos</option>
                          <option value="pdfs">Study PDFs &amp; Notices</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label htmlFor="admin-gal-url" className={LABEL_CLASS}>
                          Media URL (Photo, Video, YouTube Link, or PDF File)
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            id="admin-gal-url"
                            type="text"
                            value={galMediaUrl}
                            onChange={(e) => setGalMediaUrl(e.target.value)}
                            placeholder="https://... or upload a photo, video, or PDF"
                            className={`flex-1 ${INPUT_CLASS}`}
                          />
                          <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{uploadingFile ? 'Uploading...' : 'Upload Photo / Video / PDF'}</span>
                            <input
                              type="file"
                              accept="image/*,video/*,application/pdf,.pdf"
                              className="sr-only"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const uploadedUrl = await uploadSelectedFile(file);
                                if (uploadedUrl) {
                                  setGalMediaUrl(uploadedUrl);
                                  if (!galTitle.trim()) {
                                    setGalTitle(formatTitleFromFilename(file.name));
                                  }
                                  const detected = detectUploadCategoryAndType(
                                    file.name,
                                    file.type || '',
                                    galCategory,
                                  );
                                  setGalMediaType(detected.mediaType);
                                  if (detected.mediaType === 'pdf' || detected.mediaType === 'video') {
                                    setGalCategory(detected.category);
                                  }
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <label htmlFor="admin-gal-caption" className={LABEL_CLASS}>
                          Custom Photo / Video Description (Optional — not prefilled)
                        </label>
                        <input
                          id="admin-gal-caption"
                          type="text"
                          value={galCaption}
                          onChange={(e) => setGalCaption(e.target.value)}
                          placeholder="Leave blank or write custom description"
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label htmlFor="admin-gal-class" className={LABEL_CLASS}>
                          Class (Optional)
                        </label>
                        <select
                          id="admin-gal-class"
                          value={galClassLevel}
                          onChange={(e) => setGalClassLevel(e.target.value)}
                          className={INPUT_CLASS}
                        >
                          <option value="">Any / Not specified</option>
                          {CLASS_LEVEL_OPTIONS.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="admin-gal-subject" className={LABEL_CLASS}>
                          Subject (Optional)
                        </label>
                        <input
                          id="admin-gal-subject"
                          type="text"
                          value={galSubject}
                          onChange={(e) => setGalSubject(e.target.value)}
                          placeholder="e.g. English, Mathematics, Physics"
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label htmlFor="admin-gal-chapter" className={LABEL_CLASS}>
                          Chapter (Optional — or select Class 12 English preset below)
                        </label>
                        <input
                          id="admin-gal-chapter"
                          type="text"
                          value={galChapter}
                          onChange={(e) => setGalChapter(e.target.value)}
                          placeholder="e.g. Prose Ch 1: Indian Civilization and Culture"
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label htmlFor="admin-gal-c12eng" className={LABEL_CLASS}>
                          Quick Preset: Class 12 English Chapter
                        </label>
                        <select
                          id="admin-gal-c12eng"
                          value=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            setGalClassLevel('Class 12');
                            setGalSubject('English');
                            setGalChapter(val);
                            if (!galTitle.trim()) setGalTitle(val);
                          }}
                          className={INPUT_CLASS}
                        >
                          <option value="">Choose a Class 12 English chapter to autofill...</option>
                          {CLASS_12_ENGLISH_CHAPTERS.map((ch) => (
                            <option key={ch} value={ch}>
                              {ch}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label htmlFor="admin-gal-topic" className={LABEL_CLASS}>
                          Topic (Optional)
                        </label>
                        <input
                          id="admin-gal-topic"
                          type="text"
                          value={galTopic}
                          onChange={(e) => setGalTopic(e.target.value)}
                          placeholder="Specific topic or lecture focus"
                          className={INPUT_CLASS}
                        />
                      </div>

                      {galCategory === 'videos' && (
                        <div className="md:col-span-2">
                          <label htmlFor="admin-gal-thumb" className={LABEL_CLASS}>
                            Video Thumbnail Image URL (Optional)
                          </label>
                          <input
                            id="admin-gal-thumb"
                            type="text"
                            value={galThumbUrl}
                            onChange={(e) => setGalThumbUrl(e.target.value)}
                            placeholder="Optional thumbnail URL for video cards"
                            className={INPUT_CLASS}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                      <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={galPublished}
                          onChange={(e) => setGalPublished(e.target.checked)}
                          className="w-4 h-4 rounded border-zinc-700 bg-[#09090B]"
                        />
                        <span>Publish immediately on public gallery</span>
                      </label>

                      <button
                        type="submit"
                        disabled={saving || uploadingFile}
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Add to Gallery</span>
                      </button>
                    </div>
                  </form>

                  {/* Search, Type Filter & Inline-Editable Gallery List */}
                  {(() => {
                    const allGallery = adminData?.gallery || [];
                    const filteredGallery = filterAdminGalleryItems(
                      allGallery,
                      galFilterType,
                      galSearchQuery,
                    );
                    const photoCount = filterAdminGalleryItems(allGallery, 'image', '').length;
                    const videoCount = filterAdminGalleryItems(allGallery, 'video', '').length;
                    const pdfCount = filterAdminGalleryItems(allGallery, 'pdf', '').length;

                    return (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <h3 className="text-sm font-bold text-white">
                            All Gallery Items ({filteredGallery.length} of {allGallery.length})
                          </h3>
                          <div className="relative sm:w-64">
                            <Search
                              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                              aria-hidden="true"
                            />
                            <input
                              id="admin-gal-search"
                              type="text"
                              value={galSearchQuery}
                              onChange={(e) => setGalSearchQuery(e.target.value)}
                              placeholder="Search photos, videos, PDFs..."
                              aria-label="Search gallery items"
                              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-[#09090B] border border-zinc-700 rounded-lg text-slate-100 placeholder:text-slate-500"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              { id: 'all', label: `All (${allGallery.length})` },
                              { id: 'image', label: `Photos (${photoCount})` },
                              { id: 'video', label: `Videos (${videoCount})` },
                              { id: 'pdf', label: `PDFs (${pdfCount})` },
                            ] as const
                          ).map((tabBtn) => (
                            <button
                              key={tabBtn.id}
                              type="button"
                              onClick={() => setGalFilterType(tabBtn.id)}
                              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                galFilterType === tabBtn.id
                                  ? 'bg-blue-600 text-white border-blue-500'
                                  : 'bg-[#0D0F14] text-slate-300 border-zinc-800 hover:border-zinc-700'
                              }`}
                            >
                              {tabBtn.label}
                            </button>
                          ))}
                        </div>

                        {filteredGallery.length === 0 ? (
                          <div className="p-6 rounded-xl border border-zinc-800 bg-[#0D0F14] text-center text-sm text-slate-400">
                            No gallery items match this filter or search query.
                          </div>
                        ) : (
                          <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden">
                            {filteredGallery.map((item) => {
                              const itemIsPdf =
                                item.mediaType === 'pdf' ||
                                item.category === 'pdfs' ||
                                isPdfFileOrUrl(item.mediaUrl);
                              const itemIsVideo =
                                !itemIsPdf &&
                                (item.mediaType === 'video' ||
                                  item.category === 'videos' ||
                                  isVideoFileOrUrl(item.mediaUrl));
                              const isEditingThis = inlineGalId === item.id;

                              return (
                                <div key={item.id} className="bg-[#111318]">
                                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="w-16 h-12 rounded-lg overflow-hidden border border-zinc-800 bg-[#09090B] shrink-0 flex items-center justify-center">
                                        {itemIsPdf ? (
                                          <FileText className="w-6 h-6 text-red-400" aria-hidden="true" />
                                        ) : itemIsVideo && !item.thumbnailUrl ? (
                                          <Film className="w-6 h-6 text-blue-400" aria-hidden="true" />
                                        ) : (
                                          <ResilientImage
                                            src={item.thumbnailUrl || item.mediaUrl}
                                            alt={item.title}
                                            className="w-full h-full object-cover"
                                          />
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-sm font-bold text-white truncate">
                                          {item.title}
                                        </div>
                                        <div className="text-xs text-slate-400">
                                          {item.category} · {item.published ? 'Published' : 'Draft'}
                                        </div>
                                        <div className="text-xs text-slate-400 truncate max-w-md mt-0.5">
                                          {item.caption ? item.caption : <span className="text-slate-500 italic">No description</span>}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                      <label
                                        aria-label={`Replace file for ${item.title}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-200 border border-zinc-700 rounded-lg hover:bg-zinc-800 cursor-pointer"
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Replace</span>
                                        <input
                                          type="file"
                                          accept="image/*,video/*,application/pdf,.pdf"
                                          className="sr-only"
                                          disabled={saving || uploadingFile}
                                          onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            await replaceGalleryItemMedia(item, file);
                                            e.target.value = '';
                                          }}
                                        />
                                      </label>

                                      <button
                                        type="button"
                                        onClick={() => void toggleGalleryPublish(item)}
                                        aria-label={`${item.published ? 'Unpublish' : 'Publish'} ${item.title}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-200 border border-zinc-700 rounded-lg hover:bg-zinc-800 cursor-pointer"
                                      >
                                        {item.published ? (
                                          <>
                                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>Unpublish</span>
                                          </>
                                        ) : (
                                          <>
                                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>Publish</span>
                                          </>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => openInlineGalleryEdit(item)}
                                        aria-label={`Edit ${item.title}`}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer ${
                                          isEditingThis
                                            ? 'bg-blue-600 text-white border-blue-500'
                                            : 'text-slate-200 border-zinc-700 hover:bg-zinc-800'
                                        }`}
                                      >
                                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>{isEditingThis ? 'Close Edit' : 'Edit'}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => void deleteGalleryItem(item.id)}
                                        aria-label={`Delete ${item.title}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-400 border border-red-500/40 hover:bg-red-950/40 rounded-lg cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Delete</span>
                                      </button>
                                    </div>
                                  </div>

                                  {isEditingThis && (
                                    <div className="px-4 pb-4 pt-3 border-t border-zinc-800 bg-[#0D0F14] space-y-3">
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div>
                                          <label
                                            htmlFor={`inline-gal-title-${item.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Title
                                          </label>
                                          <input
                                            id={`inline-gal-title-${item.id}`}
                                            type="text"
                                            value={inlineGalTitle}
                                            onChange={(e) => setInlineGalTitle(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>

                                        <div>
                                          <label
                                            htmlFor={`inline-gal-cat-${item.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Category
                                          </label>
                                          <select
                                            id={`inline-gal-cat-${item.id}`}
                                            value={inlineGalCategory}
                                            onChange={(e) => {
                                              const cat = e.target.value as GalleryCategory;
                                              setInlineGalCategory(cat);
                                              setInlineGalMediaType(
                                                cat === 'pdfs' ? 'pdf' : cat === 'videos' ? 'video' : 'image',
                                              );
                                            }}
                                            className={INPUT_CLASS}
                                          >
                                            <option value="coaching">Coaching Photos</option>
                                            <option value="classroom">Classroom Photos</option>
                                            <option value="activities">Educational Activities</option>
                                            <option value="events">Events</option>
                                            <option value="videos">Videos</option>
                                            <option value="pdfs">Study PDFs &amp; Notices</option>
                                          </select>
                                        </div>

                                        <div className="md:col-span-2">
                                          <label
                                            htmlFor={`inline-gal-url-${item.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Media URL / Uploaded File
                                          </label>
                                          <div className="flex flex-col sm:flex-row gap-2">
                                            <input
                                              id={`inline-gal-url-${item.id}`}
                                              type="text"
                                              value={inlineGalMediaUrl}
                                              onChange={(e) => setInlineGalMediaUrl(e.target.value)}
                                              className={`flex-1 ${INPUT_CLASS}`}
                                            />
                                            <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer shrink-0">
                                              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                              <span>{uploadingFile ? 'Uploading...' : 'Replace File'}</span>
                                              <input
                                                type="file"
                                                accept="image/*,video/*,application/pdf,.pdf"
                                                className="sr-only"
                                                onChange={async (e) => {
                                                  const file = e.target.files?.[0];
                                                  if (!file) return;
                                                  const uploadedUrl = await uploadSelectedFile(file);
                                                  if (uploadedUrl) {
                                                    setInlineGalMediaUrl(uploadedUrl);
                                                    const detected = detectUploadCategoryAndType(
                                                      file.name,
                                                      file.type || '',
                                                      inlineGalCategory,
                                                    );
                                                    setInlineGalMediaType(detected.mediaType);
                                                    if (
                                                      detected.mediaType === 'pdf' ||
                                                      detected.mediaType === 'video'
                                                    ) {
                                                      setInlineGalCategory(detected.category);
                                                    }
                                                  }
                                                }}
                                              />
                                            </label>
                                          </div>
                                        </div>

                                        <div className="md:col-span-2">
                                          <div className="flex items-center justify-between gap-2 mb-1">
                                            <label
                                              htmlFor={`inline-gal-caption-${item.id}`}
                                              className={LABEL_CLASS}
                                            >
                                              Photo Description / Caption
                                            </label>
                                            {inlineGalCaption.trim() && (
                                              <button
                                                type="button"
                                                onClick={() => setInlineGalCaption('')}
                                                className="text-xs font-semibold text-red-400 hover:text-red-300 cursor-pointer"
                                              >
                                                Clear Description
                                              </button>
                                            )}
                                          </div>
                                          <textarea
                                            id={`inline-gal-caption-${item.id}`}
                                            rows={2}
                                            value={inlineGalCaption}
                                            onChange={(e) => setInlineGalCaption(e.target.value)}
                                            placeholder="Write description or leave blank to remove"
                                            className={INPUT_CLASS}
                                          />
                                        </div>

                                        {(inlineGalCategory === 'videos' || inlineGalMediaType === 'video') && (
                                          <div className="md:col-span-2">
                                            <label
                                              htmlFor={`inline-gal-thumb-${item.id}`}
                                              className={LABEL_CLASS}
                                            >
                                              Video Thumbnail URL (Optional)
                                            </label>
                                            <input
                                              id={`inline-gal-thumb-${item.id}`}
                                              type="text"
                                              value={inlineGalThumbUrl}
                                              onChange={(e) => setInlineGalThumbUrl(e.target.value)}
                                              className={INPUT_CLASS}
                                            />
                                          </div>
                                        )}

                                        <div>
                                          <label htmlFor={`inline-gal-class-${item.id}`} className={LABEL_CLASS}>
                                            Class (Optional)
                                          </label>
                                          <select
                                            id={`inline-gal-class-${item.id}`}
                                            value={inlineGalClassLevel}
                                            onChange={(e) => setInlineGalClassLevel(e.target.value)}
                                            className={INPUT_CLASS}
                                          >
                                            <option value="">Any / Not specified</option>
                                            {CLASS_LEVEL_OPTIONS.map((cls) => (
                                              <option key={cls} value={cls}>
                                                {cls}
                                              </option>
                                            ))}
                                          </select>
                                        </div>

                                        <div>
                                          <label htmlFor={`inline-gal-subject-${item.id}`} className={LABEL_CLASS}>
                                            Subject (Optional)
                                          </label>
                                          <input
                                            id={`inline-gal-subject-${item.id}`}
                                            type="text"
                                            value={inlineGalSubject}
                                            onChange={(e) => setInlineGalSubject(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>

                                        <div>
                                          <label htmlFor={`inline-gal-chapter-${item.id}`} className={LABEL_CLASS}>
                                            Chapter (Optional)
                                          </label>
                                          <input
                                            id={`inline-gal-chapter-${item.id}`}
                                            type="text"
                                            value={inlineGalChapter}
                                            onChange={(e) => setInlineGalChapter(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>

                                        <div>
                                          <label htmlFor={`inline-gal-topic-${item.id}`} className={LABEL_CLASS}>
                                            Topic (Optional)
                                          </label>
                                          <input
                                            id={`inline-gal-topic-${item.id}`}
                                            type="text"
                                            value={inlineGalTopic}
                                            onChange={(e) => setInlineGalTopic(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={inlineGalPublished}
                                            onChange={(e) => setInlineGalPublished(e.target.checked)}
                                            className="w-4 h-4 rounded border-zinc-700 bg-[#09090B]"
                                          />
                                          <span>Published on gallery</span>
                                        </label>

                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => setInlineGalId(null)}
                                            className="px-3.5 py-1.5 text-xs font-semibold text-slate-300 bg-[#141720] border border-zinc-700 hover:bg-zinc-800 rounded-lg cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                          <button
                                            type="button"
                                            disabled={saving || uploadingFile}
                                            onClick={() => void saveInlineGalleryEdit(item.id)}
                                            className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                                          >
                                            {saving ? 'Saving...' : 'Save Changes'}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Tab 5: Learning Hub & PDFs Manager */}
              {activeTab === 'hub' && (
                <div className="space-y-8">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsHubDragOver(true);
                    }}
                    onDragLeave={() => setIsHubDragOver(false)}
                    onDrop={async (e) => {
                      e.preventDefault();
                      setIsHubDragOver(false);
                      await handleBulkPdfUpload(e.dataTransfer.files);
                    }}
                    className={`p-5 rounded-xl border-2 border-dashed transition-colors space-y-3 ${
                      isHubDragOver
                        ? 'bg-blue-950/50 border-blue-500'
                        : 'bg-[#0D0F14] border-zinc-700'
                    }`}
                  >
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Unlimited Drag &amp; Drop Study PDFs
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Drag &amp; drop or select as many PDF files as you want at once — each PDF becomes a viewable &amp; downloadable card in Learning Hub.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="sm:w-56">
                        <label htmlFor="admin-bulk-pdf-topic" className="sr-only">
                          Topic Area for Bulk PDFs
                        </label>
                        <input
                          id="admin-bulk-pdf-topic"
                          type="text"
                          value={bulkPdfTopic}
                          onChange={(e) => setBulkPdfTopic(e.target.value)}
                          placeholder="Topic Area (e.g. Mathematics)"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer shrink-0">
                        <FileText className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {bulkUploadProgress
                            ? bulkUploadProgress
                            : 'Drag & Drop or Select Multiple PDFs'}
                        </span>
                        <input
                          id="admin-bulk-pdf-input"
                          type="file"
                          multiple
                          accept="application/pdf,.pdf"
                          className="sr-only"
                          disabled={saving || uploadingFile}
                          onChange={async (e) => {
                            await handleBulkPdfUpload(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <form
                    onSubmit={saveNewHubResource}
                    className="p-5 rounded-xl bg-[#0D0F14] border border-zinc-800 space-y-4"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Add Study Guide or PDF to Learning Hub
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Create a detailed study note or attach a single PDF with custom summary &amp; formulas.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="admin-hub-title" className={LABEL_CLASS}>
                          Title
                        </label>
                        <input
                          id="admin-hub-title"
                          type="text"
                          value={hubTitle}
                          onChange={(e) => setHubTitle(e.target.value)}
                          placeholder="e.g. Indian Civilization and Culture Summary"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-hub-kind" className={LABEL_CLASS}>
                          Resource Section
                        </label>
                        <select
                          id="admin-hub-kind"
                          value={hubKind}
                          onChange={(e) => setHubKind(e.target.value as 'note' | 'pdf')}
                          className={INPUT_CLASS}
                        >
                          <option value="note">Study Note (with optional attached PDF)</option>
                          <option value="pdf">PDF Sheet Only</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="admin-hub-class" className={LABEL_CLASS}>
                          Class (Optional)
                        </label>
                        <select
                          id="admin-hub-class"
                          value={hubClassLevel}
                          onChange={(e) => setHubClassLevel(e.target.value)}
                          className={INPUT_CLASS}
                        >
                          <option value="">Any / Not specified</option>
                          {CLASS_LEVEL_OPTIONS.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="admin-hub-subject" className={LABEL_CLASS}>
                          Subject
                        </label>
                        <input
                          id="admin-hub-subject"
                          type="text"
                          value={hubSubject || hubTopic}
                          onChange={(e) => {
                            setHubSubject(e.target.value);
                            setHubTopic(e.target.value);
                          }}
                          placeholder="e.g. English, Mathematics, Science"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-hub-chapter" className={LABEL_CLASS}>
                          Chapter
                        </label>
                        <input
                          id="admin-hub-chapter"
                          type="text"
                          value={hubChapter}
                          onChange={(e) => setHubChapter(e.target.value)}
                          placeholder="e.g. Prose Ch 1: Indian Civilization and Culture"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-hub-c12eng" className={LABEL_CLASS}>
                          Quick Preset: Class 12 English — Chapter-Wise
                        </label>
                        <select
                          id="admin-hub-c12eng"
                          value=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            setHubClassLevel('Class 12');
                            setHubSubject('English');
                            setHubTopic('English');
                            setHubChapter(val);
                            if (!hubTitle.trim()) setHubTitle(val);
                          }}
                          className={INPUT_CLASS}
                        >
                          <option value="">Autofill a Class 12 English chapter...</option>
                          {CLASS_12_ENGLISH_CHAPTERS.map((ch) => (
                            <option key={ch} value={ch}>
                              {ch}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label htmlFor="admin-hub-specific-topic" className={LABEL_CLASS}>
                          Topic Focus (Optional)
                        </label>
                        <input
                          id="admin-hub-specific-topic"
                          type="text"
                          value={hubSpecificTopic}
                          onChange={(e) => setHubSpecificTopic(e.target.value)}
                          placeholder="e.g. Summary, Q&A, Objective Questions, Grammar Rules"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label htmlFor="admin-hub-pdf" className={LABEL_CLASS}>
                          Attach Study PDF (Optional)
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            id="admin-hub-pdf"
                            type="text"
                            value={hubPdfUrl}
                            onChange={(e) => setHubPdfUrl(e.target.value)}
                            placeholder="Upload a PDF or paste PDF URL"
                            className={`flex-1 ${INPUT_CLASS}`}
                          />
                          <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{uploadingFile ? 'Uploading...' : 'Upload PDF'}</span>
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              className="sr-only"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const uploadedUrl = await uploadSelectedFile(file);
                                if (uploadedUrl) {
                                  setHubPdfUrl(uploadedUrl);
                                  setHubPdfName(file.name);
                                  if (!hubTitle.trim()) {
                                    setHubTitle(formatTitleFromFilename(file.name));
                                  }
                                }
                              }}
                            />
                          </label>
                          {hubPdfUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                setHubPdfUrl('');
                                setHubPdfName('');
                              }}
                              className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-red-400 bg-[#141720] border border-red-500/40 hover:bg-red-950/40 rounded-lg cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Remove PDF</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="md:col-span-2">
                        <label htmlFor="admin-hub-summary" className={LABEL_CLASS}>
                          Short Summary
                        </label>
                        <input
                          id="admin-hub-summary"
                          type="text"
                          value={hubSummary}
                          onChange={(e) => setHubSummary(e.target.value)}
                          placeholder="1-sentence overview shown on the Learning Hub card"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label htmlFor="admin-hub-content" className={LABEL_CLASS}>
                          Full Study Notes (Hindi + English)
                        </label>
                        <textarea
                          id="admin-hub-content"
                          rows={4}
                          value={hubContent}
                          onChange={(e) => setHubContent(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-hub-lang" className={LABEL_CLASS}>
                          Language Note
                        </label>
                        <input
                          id="admin-hub-lang"
                          type="text"
                          value={hubLang}
                          onChange={(e) => setHubLang(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-hub-formulas" className={LABEL_CLASS}>
                          Key Formulas (one per line)
                        </label>
                        <textarea
                          id="admin-hub-formulas"
                          rows={2}
                          value={hubFormulasText}
                          onChange={(e) => setHubFormulasText(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hubPublished}
                          onChange={(e) => setHubPublished(e.target.checked)}
                          className="w-4 h-4 rounded border-zinc-700 bg-[#09090B]"
                        />
                        <span>Publish on Learning Hub</span>
                      </label>

                      <button
                        type="submit"
                        disabled={saving || uploadingFile}
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Add Study Guide</span>
                      </button>
                    </div>
                  </form>

                  {/* Search & Inline-Editable Learning Hub List */}
                  {(() => {
                    const allHub = adminData?.learningHub || [];
                    const filteredHub = filterAdminLearningResources(allHub, hubSearchQuery);
                    return (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <h3 className="text-sm font-bold text-white">
                            All Learning Hub Resources ({filteredHub.length} of {allHub.length})
                          </h3>
                          <div className="relative sm:w-64">
                            <Search
                              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                              aria-hidden="true"
                            />
                            <input
                              id="admin-hub-search"
                              type="text"
                              value={hubSearchQuery}
                              onChange={(e) => setHubSearchQuery(e.target.value)}
                              placeholder="Search study notes or PDFs..."
                              aria-label="Search learning hub items"
                              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-[#09090B] border border-zinc-700 rounded-lg text-slate-100 placeholder:text-slate-500"
                            />
                          </div>
                        </div>

                        {filteredHub.length === 0 ? (
                          <div className="p-6 rounded-xl border border-zinc-800 bg-[#0D0F14] text-center text-sm text-slate-400">
                            No study guides or PDFs match your search.
                          </div>
                        ) : (
                          <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden">
                            {filteredHub.map((resItem) => {
                              const isEditingThis = inlineHubId === resItem.id;
                              return (
                                <div key={resItem.id} className="bg-[#111318]">
                                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm font-bold text-white">
                                          {resItem.title}
                                        </span>
                                        {resItem.pdfUrl && (
                                          <span className="text-[11px] font-mono font-semibold text-red-400 bg-red-500/10 border border-red-500/30 px-1.5 py-0.5 rounded">
                                            PDF
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-slate-400">
                                        {resItem.topicArea} · {resItem.published ? 'Published' : 'Draft'}
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => void toggleHubPublish(resItem)}
                                        aria-label={`${resItem.published ? 'Unpublish' : 'Publish'} ${resItem.title}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-200 border border-zinc-700 rounded-lg hover:bg-zinc-800 cursor-pointer"
                                      >
                                        {resItem.published ? (
                                          <>
                                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>Unpublish</span>
                                          </>
                                        ) : (
                                          <>
                                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>Publish</span>
                                          </>
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openInlineHubEdit(resItem)}
                                        aria-label={`Edit ${resItem.title}`}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer ${
                                          isEditingThis
                                            ? 'bg-blue-600 text-white border-blue-500'
                                            : 'text-slate-200 border-zinc-700 hover:bg-zinc-800'
                                        }`}
                                      >
                                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>{isEditingThis ? 'Close Edit' : 'Edit'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void deleteHubResource(resItem.id)}
                                        aria-label={`Delete ${resItem.title}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-400 border border-red-500/40 hover:bg-red-950/40 rounded-lg cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Delete</span>
                                      </button>
                                    </div>
                                  </div>

                                  {isEditingThis && (
                                    <div className="px-4 pb-4 pt-3 border-t border-zinc-800 bg-[#0D0F14] space-y-3">
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div>
                                          <label
                                            htmlFor={`inline-hub-title-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Title
                                          </label>
                                          <input
                                            id={`inline-hub-title-${resItem.id}`}
                                            type="text"
                                            value={inlineHubTitle}
                                            onChange={(e) => setInlineHubTitle(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`inline-hub-kind-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Section
                                          </label>
                                          <select
                                            id={`inline-hub-kind-${resItem.id}`}
                                            value={inlineHubKind}
                                            onChange={(e) => setInlineHubKind(e.target.value as 'note' | 'pdf')}
                                            className={INPUT_CLASS}
                                          >
                                            <option value="note">Study Note</option>
                                            <option value="pdf">PDF Sheet Only</option>
                                          </select>
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`inline-hub-class-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Class
                                          </label>
                                          <select
                                            id={`inline-hub-class-${resItem.id}`}
                                            value={inlineHubClassLevel}
                                            onChange={(e) => setInlineHubClassLevel(e.target.value)}
                                            className={INPUT_CLASS}
                                          >
                                            <option value="">Any / Not specified</option>
                                            {CLASS_LEVEL_OPTIONS.map((cls) => (
                                              <option key={cls} value={cls}>
                                                {cls}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`inline-hub-topic-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Subject / Topic Area
                                          </label>
                                          <input
                                            id={`inline-hub-topic-${resItem.id}`}
                                            type="text"
                                            value={inlineHubSubject || inlineHubTopic}
                                            onChange={(e) => {
                                              setInlineHubSubject(e.target.value);
                                              setInlineHubTopic(e.target.value);
                                            }}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`inline-hub-chapter-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Chapter
                                          </label>
                                          <input
                                            id={`inline-hub-chapter-${resItem.id}`}
                                            type="text"
                                            value={inlineHubChapter}
                                            onChange={(e) => setInlineHubChapter(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`inline-hub-spec-topic-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Topic Focus
                                          </label>
                                          <input
                                            id={`inline-hub-spec-topic-${resItem.id}`}
                                            type="text"
                                            value={inlineHubSpecificTopic}
                                            onChange={(e) => setInlineHubSpecificTopic(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                        <div className="md:col-span-2">
                                          <label
                                            htmlFor={`inline-hub-pdf-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            PDF File / URL (Optional)
                                          </label>
                                          <div className="flex flex-col sm:flex-row gap-2">
                                            <input
                                              id={`inline-hub-pdf-${resItem.id}`}
                                              type="text"
                                              value={inlineHubPdfUrl}
                                              onChange={(e) => setInlineHubPdfUrl(e.target.value)}
                                              className={`flex-1 ${INPUT_CLASS}`}
                                            />
                                            <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer shrink-0">
                                              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                              <span>
                                                {uploadingFile
                                                  ? 'Uploading...'
                                                  : inlineHubPdfUrl
                                                    ? 'Replace PDF'
                                                    : 'Upload PDF'}
                                              </span>
                                              <input
                                                type="file"
                                                accept="application/pdf,.pdf"
                                                className="sr-only"
                                                onChange={async (e) => {
                                                  const file = e.target.files?.[0];
                                                  if (!file) return;
                                                  const uploadedUrl = await uploadSelectedFile(file);
                                                  if (uploadedUrl) {
                                                    setInlineHubPdfUrl(uploadedUrl);
                                                    setInlineHubPdfName(file.name);
                                                  }
                                                }}
                                              />
                                            </label>
                                            {inlineHubPdfUrl && (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setInlineHubPdfUrl('');
                                                  setInlineHubPdfName('');
                                                }}
                                                className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-red-400 bg-[#141720] border border-red-500/40 hover:bg-red-950/40 rounded-lg cursor-pointer shrink-0"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                                <span>Remove PDF</span>
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                        <div className="md:col-span-2">
                                          <label
                                            htmlFor={`inline-hub-summary-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Short Summary
                                          </label>
                                          <input
                                            id={`inline-hub-summary-${resItem.id}`}
                                            type="text"
                                            value={inlineHubSummary}
                                            onChange={(e) => setInlineHubSummary(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                        <div className="md:col-span-2">
                                          <label
                                            htmlFor={`inline-hub-content-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Full Study Notes (Hindi + English)
                                          </label>
                                          <textarea
                                            id={`inline-hub-content-${resItem.id}`}
                                            rows={3}
                                            value={inlineHubContent}
                                            onChange={(e) => setInlineHubContent(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`inline-hub-lang-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Language Note
                                          </label>
                                          <input
                                            id={`inline-hub-lang-${resItem.id}`}
                                            type="text"
                                            value={inlineHubLang}
                                            onChange={(e) => setInlineHubLang(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`inline-hub-formulas-${resItem.id}`}
                                            className={LABEL_CLASS}
                                          >
                                            Key Formulas (one per line)
                                          </label>
                                          <textarea
                                            id={`inline-hub-formulas-${resItem.id}`}
                                            rows={2}
                                            value={inlineHubFormulasText}
                                            onChange={(e) => setInlineHubFormulasText(e.target.value)}
                                            className={INPUT_CLASS}
                                          />
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={inlineHubPublished}
                                            onChange={(e) => setInlineHubPublished(e.target.checked)}
                                            className="w-4 h-4 rounded border-zinc-700 bg-[#09090B]"
                                          />
                                          <span>Published on Learning Hub</span>
                                        </label>

                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => setInlineHubId(null)}
                                            className="px-3.5 py-1.5 text-xs font-semibold text-slate-300 bg-[#141720] border border-zinc-700 hover:bg-zinc-800 rounded-lg cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                          <button
                                            type="button"
                                            disabled={saving || uploadingFile}
                                            onClick={() => void saveInlineHubEdit(resItem.id)}
                                            className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                                          >
                                            {saving ? 'Saving...' : 'Save Changes'}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Tab 6: User Feedback & Ratings (Admin Review + Public Approval) */}
              {activeTab === 'feedback' && (
                <AdminFeedbackTab
                  feedbacks={adminData?.feedbacks || []}
                  onToggleApproval={handleToggleFeedbackApproval}
                  onDeleteFeedback={handleDeleteFeedback}
                  onRefreshFeedbacks={handleRefreshFeedbacks}
                  refreshing={refreshingFeedbacks}
                />
              )}

              {/* Tab 8: SEO & Typing Assets / App Info */}
              {activeTab === 'seo' && adminProofHash && (
                <AdminSeoAppTab
                  initialConfig={adminData?.appConfig}
                  onConfigSaved={async (nextConfig: AppSeoConfig) => {
                    clearErrorBanner();
                    setStatusMessage(null);
                    try {
                      await saveAppConfigToCloud(nextConfig, adminProofHash);
                      setAdminData((prev) =>
                        prev ? { ...prev, appConfig: nextConfig } : prev,
                      );
                      await onSiteUpdated();
                      setStatusMessage('Saved SEO Settings, Typing Assets links, and App Version info live!');
                    } catch (err) {
                      surfaceFirebaseOrNetworkError(err);
                      throw err;
                    }
                  }}
                  onErrorMessage={(msg) => {
                    setStatusMessage(null);
                    setErrorMessage(msg);
                  }}
                />
              )}

              {/* Students Directory */}
              {activeTab === 'students' && adminProofHash && (
                <AdminStudentsTab
                  students={adminData?.students || []}
                  refreshing={refreshingStudents}
                  onRefreshStudents={handleRefreshStudents}
                  onDeleteStudent={handleRequestDeleteStudent}
                />
              )}

              {/* Dashboard Overview */}
              {activeTab === 'dashboard' && adminProofHash && (
                <AdminDashboardTab
                  siteData={adminData}
                  isOffline={isOffline}
                  refreshing={refreshingData}
                  onRefreshData={fetchAdminData}
                  onNavigateSection={(sec) => {
                    setActiveTab(SECTION_DEFAULT_TAB[sec]);
                    setStatusMessage(null);
                    clearErrorBanner();
                  }}
                />
              )}

              {/* Security & Passcode Management */}
              {activeTab === 'security' && adminProofHash && (
                <AdminSecurityTab
                  cloudBusy={cloudBusy}
                  onPasscodeChanged={(newProofHash) => {
                    setAdminProofHash(newProofHash);
                  }}
                  onSyncAllToCloud={handleManualCloudSync}
                  onDownloadBackup={() => handleDownloadBackup(false)}
                  onRestoreBackupFile={(file) => void handleRestoreBackupFile(file)}
                  onStatusMessage={(msg) => {
                    clearErrorBanner();
                    setStatusMessage(msg);
                  }}
                  onErrorMessage={(msg) => {
                    setStatusMessage(null);
                    setErrorMessage(msg);
                  }}
                  onSignOut={() => handleLockAdmin()}
                />
              )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Confirmation Dialog for Destructive Actions */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-sky-500/30 bg-[#0D2038] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-white">{pendingConfirm.title}</h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-300 bg-[#071426] border border-sky-500/20 hover:bg-[#173453] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await pendingConfirm.onConfirm();
                  } finally {
                    setConfirmBusy(false);
                    setPendingConfirm(null);
                  }
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer"
              >
                {confirmBusy ? 'Processing...' : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

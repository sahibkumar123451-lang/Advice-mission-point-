import { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AdminPanel, type AdminTab } from './components/AdminPanel';
import { AppShell, type AppScreen } from './components/layout/AppShell';
import { NoteReaderView } from './components/notes/NoteReaderView';
import { SelfNotesEditor } from './components/notes/SelfNotesEditor';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { AboutScreen } from './components/screens/AboutScreen';
import { ContactScreen } from './components/screens/ContactScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import { NotesScreen, type NotesSubView } from './components/screens/NotesScreen';
import { PdfScreen } from './components/screens/PdfScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { VideoScreen } from './components/screens/VideoScreen';
import { StudentLoginView } from './components/student/StudentLoginView';
import {
  GreyMovingLineLoader,
  OpeningLogoReveal,
} from './components/ui/MotionPrimitives';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { getTranslations } from './i18n/translations';
import type { SiteData, StudentProfile } from './types/coaching';
import {
  applyDocumentTheme,
  loadSavedAppSettings,
  persistAppSettings,
  playSubtleFeedbackTone,
  type AppSettings,
} from './utils/appSettings';
import {
  applyRealtimeCloudUpdate,
  mergeSiteDataPreserveExisting,
} from './utils/coachingLogic';
import {
  loadPublicSiteFromFirestore,
  subscribeToPublicSiteFromFirestore,
} from './utils/firebaseClient';
import {
  deleteSelfNoteLocallyAndQueue,
  flushSelfNoteSyncQueue,
  listSelfNotesFromDb,
  listSyncQueueFromDb,
  pullStudentNotesFromServer,
  saveSelfNoteLocallyAndQueue,
  setActiveNotesStudentScope,
} from './utils/notesIndexedDb';
import {
  loadOfflineSiteSnapshot,
  saveOfflineSiteSnapshot,
} from './utils/offlineCache';
import { DEFAULT_SITE_DATA } from './utils/seedData';
import {
  clearLocalDraftSnapshot,
  createEmptySelfNote,
  makeNoteId,
  type SelfNoteDocument,
} from './utils/selfNotesLogic';
import {
  clearStoredStudentSession,
  loadStoredStudentSession,
  logoutStudent,
  saveStoredStudentSession,
  verifyStudentSessionOnline,
  type StoredStudentSession,
} from './utils/studentAuth';

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined' || !content) return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function upsertLinkTag(rel: string, href: string): void {
  if (typeof document === 'undefined' || !href) return;
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [settings, setSettings] = useState<AppSettings>(() =>
    loadSavedAppSettings(),
  );
  const [siteData, setSiteData] = useState<SiteData>(
    () => loadOfflineSiteSnapshot() || DEFAULT_SITE_DATA,
  );
  const [initialLoading, setInitialLoading] = useState(true);
  const [revealDone, setRevealDone] = useState(false);

  // Student Authentication & Device-Bound Offline Session
  const [studentSession, setStudentSession] = useState<StoredStudentSession | null>(() => {
    const stored = loadStoredStudentSession();
    setActiveNotesStudentScope(stored?.student?.id);
    return stored;
  });
  const [skipLogin, setSkipLogin] = useState(false);

  const [activeScreen, setActiveScreen] = useState<AppScreen>('home');
  const [notesInitialSubView, setNotesInitialSubView] =
    useState<NotesSubView>('menu');
  const [selfNotes, setSelfNotes] = useState<SelfNoteDocument[]>([]);
  const [activeSelfNoteId, setActiveSelfNoteId] = useState('');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncingNotes, setIsSyncingNotes] = useState(false);
  const [syncError, setSyncError] = useState('');

  const [adminOpen, setAdminOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return window.location.hash === '#admin' || params.get('admin') === '1';
  });
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('coaching');
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);

  const t = useMemo(
    () => getTranslations(settings.language),
    [settings.language],
  );

  // Apply theme CSS class & meta theme-color
  useEffect(() => {
    applyDocumentTheme(settings.theme, settings.language);
    persistAppSettings(settings);
  }, [settings]);

  // Apply dynamic SEO metadata from Admin-controlled appConfig
  useEffect(() => {
    const cfg = siteData.appConfig;
    if (!cfg || typeof document === 'undefined') return;
    if (cfg.seoTitle) {
      document.title = cfg.seoTitle;
    }
    if (cfg.metaDescription) {
      upsertMetaTag('name', 'description', cfg.metaDescription);
    }
    if (cfg.keywords) {
      upsertMetaTag('name', 'keywords', cfg.keywords);
    }
    if (cfg.ogTitle) {
      upsertMetaTag('property', 'og:title', cfg.ogTitle);
    }
    if (cfg.ogDescription) {
      upsertMetaTag('property', 'og:description', cfg.ogDescription);
    }
    if (cfg.ogImageUrl) {
      upsertMetaTag('property', 'og:image', cfg.ogImageUrl);
    }
    if (cfg.canonicalUrl) {
      upsertLinkTag('canonical', cfg.canonicalUrl);
    }
    if (cfg.faviconUrl) {
      upsertLinkTag('icon', cfg.faviconUrl);
    }
  }, [siteData.appConfig]);

  // Keep per-student IndexedDB scope synchronized and load/pull scoped notes
  const loadScopedNotes = useCallback(async () => {
    const studentId = studentSession?.student?.id;
    const token = studentSession?.token;
    setActiveNotesStudentScope(studentId);
    if (!studentId || !token) {
      setSelfNotes([]);
      setPendingSyncCount(0);
      setActiveSelfNoteId('');
      return;
    }
    const [notes, queue] = await Promise.all([
      isOnline ? pullStudentNotesFromServer(token) : listSelfNotesFromDb(),
      listSyncQueueFromDb(),
    ]);
    setSelfNotes(notes);
    setPendingSyncCount(queue.length);
  }, [isOnline, studentSession?.student?.id, studentSession?.token]);

  useEffect(() => {
    void loadScopedNotes();
  }, [loadScopedNotes]);

  // Automatically reverify stored student session whenever back online
  useEffect(() => {
    if (!isOnline || !studentSession) return;
    let cancelled = false;
    void verifyStudentSessionOnline(studentSession).then((res) => {
      if (cancelled) return;
      if (!res.valid) {
        clearStoredStudentSession();
        setActiveNotesStudentScope(null);
        setStudentSession(null);
        setSelfNotes([]);
        setActiveSelfNoteId('');
      } else if (res.session) {
        setStudentSession(res.session);
      }
    });
    return () => {
      cancelled = true;
    };
    // Only trigger when connectivity switches to online or user doc ID changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, studentSession?.student?.id]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      playSubtleFeedbackTone('tap', next.soundEnabled);
      return next;
    });
  }, []);

  const openAdminTab = useCallback((tab: AdminTab = 'coaching') => {
    setAdminInitialTab(tab);
    setAdminOpen(true);
  }, []);

  const handleStudentLoginSuccess = useCallback((session: StoredStudentSession) => {
    setActiveNotesStudentScope(session.student.id);
    setStudentSession(session);
    setActiveScreen('home');
  }, []);

  const handleStudentLogout = useCallback(async () => {
    const token = studentSession?.token;
    await logoutStudent(token);
    setActiveNotesStudentScope(null);
    setStudentSession(null);
    setSelfNotes([]);
    setPendingSyncCount(0);
    setActiveSelfNoteId('');
    setActiveScreen('home');
  }, [studentSession?.token]);

  const handleStudentProfileUpdated = useCallback((updatedStudent: StudentProfile) => {
    setStudentSession((prev) => {
      if (!prev) return prev;
      const next = { ...prev, student: updatedStudent };
      saveStoredStudentSession(next);
      return next;
    });
  }, []);

  const handleSessionUpdated = useCallback((nextSession: StoredStudentSession) => {
    saveStoredStudentSession(nextSession);
    setStudentSession(nextSession);
  }, []);

  const navigateScreen = useCallback(
    (screen: AppScreen) => {
      playSubtleFeedbackTone('navigate', settings.soundEnabled);
      if (screen === 'notes') {
        setNotesInitialSubView('menu');
      }
      setActiveScreen(screen);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [settings.soundEnabled],
  );

  // Preserve full existing /api/site + Firebase Firestore live sync + offline cache snapshot
  const loadSiteData = useCallback(async () => {
    let baseData: SiteData = loadOfflineSiteSnapshot() || DEFAULT_SITE_DATA;
    if (baseData.coaching.name) {
      setInitialLoading(false);
    }
    try {
      const response = await fetch('/api/site');
      if (response.ok) {
        const apiData = (await response.json()) as SiteData;
        baseData = mergeSiteDataPreserveExisting(baseData, apiData);
        setSiteData(baseData);
        setInitialLoading(false);
      }
    } catch {
      // Keep offline cached or seed data when offline
    }

    try {
      const cloudData = await loadPublicSiteFromFirestore();
      const hasCloudData = Boolean(
        cloudData.coaching ||
          cloudData.socialLinks ||
          cloudData.teacher ||
          cloudData.appConfig ||
          (cloudData.gallery && cloudData.gallery.length > 0) ||
          (cloudData.learningHub && cloudData.learningHub.length > 0) ||
          (cloudData.dailyUpdates && cloudData.dailyUpdates.length > 0) ||
          (cloudData.publicFeedbacks && cloudData.publicFeedbacks.length > 0),
      );
      if (hasCloudData) {
        const merged = applyRealtimeCloudUpdate(baseData, {
          coaching: cloudData.coaching,
          socialLinks: cloudData.socialLinks,
          teacher: cloudData.teacher,
          appConfig: cloudData.appConfig,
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
        });
        saveOfflineSiteSnapshot(merged);
        setSiteData(merged);
        setInitialLoading(false);
        return;
      }
    } catch {
      // Fall back cleanly to local/API/offline cached data if cloud read fails
    }

    saveOfflineSiteSnapshot(baseData);
    setSiteData(baseData);
    setInitialLoading(false);
  }, []);

  useEffect(() => {
    void loadSiteData();
    const unsubscribe = subscribeToPublicSiteFromFirestore((cloudData) => {
      setSiteData((prev) => {
        const next = applyRealtimeCloudUpdate(prev, cloudData);
        saveOfflineSiteSnapshot(next);
        return next;
      });
    });
    return () => unsubscribe();
  }, [loadSiteData]);

  const syncPendingNotes = useCallback(async () => {
    if (!studentSession?.student?.id) return;
    setIsSyncingNotes(true);
    setSyncError('');
    try {
      const result = await flushSelfNoteSyncQueue();
      setSelfNotes(result.notes);
      setPendingSyncCount(result.remainingQueue.length);
      if (result.lastError) {
        setSyncError(result.lastError);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : t.status.syncFailed);
    } finally {
      setIsSyncingNotes(false);
    }
  }, [studentSession?.student?.id, t.status.syncFailed]);

  useEffect(() => {
    if (isOnline && pendingSyncCount > 0 && studentSession?.student?.id) {
      void syncPendingNotes();
    }
  }, [isOnline, pendingSyncCount, studentSession?.student?.id, syncPendingNotes]);

  const handleCreateSelfNote = useCallback(async () => {
    const fresh = createEmptySelfNote(t.editor.untitled);
    const { note, queue } = await saveSelfNoteLocallyAndQueue(fresh);
    setSelfNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
    setPendingSyncCount(queue.length);
    setActiveSelfNoteId(note.id);
    navigateScreen('self-notes');
  }, [navigateScreen, t.editor.untitled]);

  const handleOpenSelfNote = useCallback(
    async (noteId?: string) => {
      if (noteId) {
        setActiveSelfNoteId(noteId);
        navigateScreen('self-notes');
        return;
      }
      const activePool = selfNotes.filter((n) => !n.isTrashed);
      if (activePool.length > 0) {
        setActiveSelfNoteId(activePool[0].id);
        navigateScreen('self-notes');
        return;
      }
      await handleCreateSelfNote();
    },
    [handleCreateSelfNote, navigateScreen, selfNotes],
  );

  const handleReadSelfNote = useCallback(
    (noteId: string) => {
      setActiveSelfNoteId(noteId);
      navigateScreen('note-reader');
    },
    [navigateScreen],
  );

  const handleSaveSelfNote = useCallback(
    async (note: SelfNoteDocument): Promise<SelfNoteDocument> => {
      const { note: savedLocal, queue } = await saveSelfNoteLocallyAndQueue(note);
      setSelfNotes((prev) =>
        [savedLocal, ...prev.filter((n) => n.id !== savedLocal.id)].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        ),
      );
      setPendingSyncCount(queue.length);
      playSubtleFeedbackTone('save', settings.soundEnabled);

      if (isOnline) {
        const result = await flushSelfNoteSyncQueue();
        setSelfNotes(result.notes);
        setPendingSyncCount(result.remainingQueue.length);
        const synced = result.notes.find((n) => n.id === savedLocal.id);
        return synced || savedLocal;
      }
      return savedLocal;
    },
    [isOnline, settings.soundEnabled],
  );

  const handleToggleFavoriteNote = useCallback(
    async (noteId: string) => {
      const target = selfNotes.find((n) => n.id === noteId);
      if (!target) return;
      await handleSaveSelfNote({
        ...target,
        isFavorite: !target.isFavorite,
      });
    },
    [handleSaveSelfNote, selfNotes],
  );

  const handleRenameSelfNote = useCallback(
    async (noteId: string, newTitle: string) => {
      const target = selfNotes.find((n) => n.id === noteId);
      if (!target) return;
      await handleSaveSelfNote({
        ...target,
        title: newTitle.trim() || t.editor.untitled,
      });
    },
    [handleSaveSelfNote, selfNotes, t.editor.untitled],
  );

  const handleDuplicateSelfNote = useCallback(
    async (noteId: string) => {
      const target = selfNotes.find((n) => n.id === noteId);
      if (!target) return;
      const now = new Date().toISOString();
      const copy: SelfNoteDocument = {
        ...JSON.parse(JSON.stringify(target)),
        id: makeNoteId('sn'),
        title: `${target.title || t.editor.untitled} (Copy)`,
        createdAt: now,
        updatedAt: now,
        isFavorite: false,
        isTrashed: false,
        trashedAt: undefined,
        syncStatus: 'pending',
      };
      await handleSaveSelfNote(copy);
    },
    [handleSaveSelfNote, selfNotes, t.editor.untitled],
  );

  const handleTrashSelfNote = useCallback(
    async (noteId: string) => {
      const target = selfNotes.find((n) => n.id === noteId);
      if (!target) return;
      await handleSaveSelfNote({
        ...target,
        isTrashed: true,
        trashedAt: new Date().toISOString(),
      });
    },
    [handleSaveSelfNote, selfNotes],
  );

  const handleRestoreSelfNote = useCallback(
    async (noteId: string) => {
      const target = selfNotes.find((n) => n.id === noteId);
      if (!target) return;
      await handleSaveSelfNote({
        ...target,
        isTrashed: false,
        trashedAt: undefined,
      });
    },
    [handleSaveSelfNote, selfNotes],
  );

  const handleDeleteSelfNote = useCallback(
    async (noteId: string) => {
      clearLocalDraftSnapshot(noteId);
      const queue = await deleteSelfNoteLocallyAndQueue(noteId);
      setSelfNotes((prev) => {
        const remaining = prev.filter((n) => n.id !== noteId);
        if (activeScreen === 'self-notes' || activeScreen === 'note-reader') {
          if (remaining.length > 0) {
            setActiveSelfNoteId(remaining[0].id);
          } else {
            setActiveSelfNoteId('');
            setNotesInitialSubView('mynotes');
            setActiveScreen('notes');
          }
        }
        return remaining;
      });
      setPendingSyncCount(queue.length);
      if (isOnline) {
        void syncPendingNotes();
      }
    },
    [activeScreen, isOnline, syncPendingNotes],
  );

  return (
    <MotionConfig reducedMotion="user">
      {!revealDone ? (
        <OpeningLogoReveal
          brandName={t.brandName}
          tagline={t.tagline}
          onComplete={() => setRevealDone(true)}
        />
      ) : null}

      {!studentSession && !skipLogin ? (
        <StudentLoginView
          settings={settings}
          onUpdateSettings={updateSettings}
          t={t}
          isOnline={isOnline}
          coachingName={siteData.coaching.name}
          tagline={siteData.coaching.tagline}
          onLoginSuccess={(session) => {
            setSkipLogin(false);
            handleStudentLoginSuccess(session);
          }}
          onSkipNow={() => setSkipLogin(true)}
          onOpenAdmin={() => openAdminTab('students')}
        />
      ) : (
        <AppShell
          activeScreen={activeScreen}
          onNavigate={(screen) => {
            if (screen === 'self-notes') {
              void handleOpenSelfNote();
            } else {
              navigateScreen(screen);
            }
          }}
          onOpenAdmin={() => openAdminTab('coaching')}
          t={t}
          language={settings.language}
          student={studentSession?.student || null}
          isOnline={isOnline}
          isSyncing={isSyncingNotes || initialLoading}
          pendingSyncCount={pendingSyncCount}
        >
          {initialLoading && !siteData.coaching.name ? (
            <div className="max-w-3xl mx-auto px-4 py-12">
              <GreyMovingLineLoader label={t.status.loading} />
            </div>
          ) : null}

          {activeScreen === 'home' && (
            <HomeScreen
              siteData={siteData}
              t={t}
              language={settings.language}
              student={studentSession?.student || null}
              onNavigate={(target) => {
                if (target === 'self-notes') {
                  void handleOpenSelfNote();
                } else {
                  navigateScreen(target);
                }
              }}
            />
          )}

          {activeScreen === 'about' && (
            <AboutScreen siteData={siteData} t={t} />
          )}

          {activeScreen === 'video' && (
            <VideoScreen siteData={siteData} t={t} isOnline={isOnline} />
          )}

          {activeScreen === 'pdf' && (
            <PdfScreen siteData={siteData} t={t} isOnline={isOnline} />
          )}

          {activeScreen === 'notes' && (
            <NotesScreen
              siteData={siteData}
              selfNotes={selfNotes}
              t={t}
              initialSubView={notesInitialSubView}
              onOpenSelfNote={(id) => void handleOpenSelfNote(id)}
              onReadSelfNote={(id) => handleReadSelfNote(id)}
              onCreateNewSelfNote={() => void handleCreateSelfNote()}
              onToggleFavoriteNote={(id) => void handleToggleFavoriteNote(id)}
              onRenameSelfNote={(id, title) => void handleRenameSelfNote(id, title)}
              onDuplicateSelfNote={(id) => void handleDuplicateSelfNote(id)}
              onTrashSelfNote={(id) => void handleTrashSelfNote(id)}
              onRestoreSelfNote={(id) => void handleRestoreSelfNote(id)}
              onDeleteSelfNote={(id) => void handleDeleteSelfNote(id)}
              onNavigate={navigateScreen}
            />
          )}

          {activeScreen === 'self-notes' && (
            <SelfNotesEditor
              notes={selfNotes}
              activeNoteId={activeSelfNoteId}
              isOnline={isOnline}
              t={t}
              soundEnabled={settings.soundEnabled}
              onToggleSound={() =>
                updateSettings({ soundEnabled: !settings.soundEnabled })
              }
              onSelectNote={(id) => setActiveSelfNoteId(id)}
              onCreateNote={() => void handleCreateSelfNote()}
              onSaveNote={handleSaveSelfNote}
              onDeleteNote={handleDeleteSelfNote}
              onReadNote={(id) => handleReadSelfNote(id)}
              onBackToNotes={() => {
                setNotesInitialSubView('mynotes');
                setActiveScreen('notes');
              }}
            />
          )}

          {activeScreen === 'note-reader' && (
            <NoteReaderView
              note={
                selfNotes.find((n) => n.id === activeSelfNoteId) ||
                selfNotes[0] ||
                null
              }
              untitledLabel={t.editor.untitled}
              onBackToLibrary={() => {
                setNotesInitialSubView('mynotes');
                setActiveScreen('notes');
              }}
              onEditNote={(id) => void handleOpenSelfNote(id)}
              onToggleFavorite={(id) => void handleToggleFavoriteNote(id)}
            />
          )}

          {activeScreen === 'contact' && (
            <ContactScreen
              siteData={siteData}
              t={t}
              onFeedbackSound={() =>
                playSubtleFeedbackTone('save', settings.soundEnabled)
              }
            />
          )}

          {activeScreen === 'settings' && (
            <SettingsScreen
              settings={settings}
              onUpdateSettings={updateSettings}
              t={t}
              siteData={siteData}
              studentSession={studentSession}
              onStudentUpdated={handleStudentProfileUpdated}
              onSessionUpdated={handleSessionUpdated}
              onLogout={() => void handleStudentLogout()}
              isOnline={isOnline}
              isSyncing={isSyncingNotes}
              pendingSyncCount={pendingSyncCount}
              syncError={syncError}
              onSyncPendingNow={() => void syncPendingNotes()}
              isAdminUnlocked={isAdminUnlocked}
              onOpenAdmin={(tab) => openAdminTab(tab || 'coaching')}
            />
          )}
        </AppShell>
      )}

      <OfflineIndicator />

      <AdminPanel
        isOpen={adminOpen}
        initialTab={adminInitialTab}
        onClose={() => setAdminOpen(false)}
        onSiteUpdated={loadSiteData}
        onAdminSessionChange={setIsAdminUnlocked}
      />
    </MotionConfig>
  );
}

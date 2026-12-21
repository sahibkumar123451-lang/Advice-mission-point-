import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { SettingsScreen } from './components/screens/SettingsScreen';
import { StudentProfileModal } from './components/student/StudentProfileModal';
import { StudentLoginWelcomeFlow } from './components/student/StudentLoginWelcomeFlow';
import { AssistantScreen } from './components/screens/AssistantScreen';
import { FloatingAdviceAIButton } from './components/assistant/FloatingAdviceAIButton';
import { GreyMovingLineLoader } from './components/ui/MotionPrimitives';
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
import { applyRealtimeCloudUpdate } from './utils/coachingLogic';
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
  clearAdminTabSession,
  loadAdminTabSession,
} from './utils/adminSessionClient';
import { loadStudentProfile } from './utils/studentProfile';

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
  const [initialLoading, setInitialLoading] = useState(false);

  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(() => {
    const profile = loadStudentProfile();
    setActiveNotesStudentScope(profile?.id);
    return profile;
  });

  const [revealDone, setRevealDone] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (
        params.get('autostart') === '1' ||
        params.get('admin') === '1' ||
        window.location.hash === '#admin'
      ) {
        return true;
      }
    }
    return false;
  });

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [activeScreen, setActiveScreen] = useState<AppScreen>('home');
  const previousScreenRef = useRef<AppScreen>('home');
  const screenHistoryRef = useRef<AppScreen[]>([]);
  const [floatingAiDismissed, setFloatingAiDismissed] = useState(false);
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
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('dashboard');
  const [initialTabSession] = useState(() => loadAdminTabSession());
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(() => Boolean(initialTabSession));
  const [adminProofHash, setAdminProofHash] = useState<string | null>(
    () => initialTabSession?.proofHash || null,
  );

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

  // Dynamically set robots meta tag
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isPrivateView =
      adminOpen ||
      activeScreen === 'self-notes' ||
      activeScreen === 'note-reader' ||
      activeScreen === 'settings' ||
      activeScreen === 'assistant';
    upsertMetaTag(
      'name',
      'robots',
      isPrivateView
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1',
    );
  }, [adminOpen, activeScreen]);

  // Keep per-student IndexedDB scope synchronized and load + pull scoped notes
  const loadScopedNotes = useCallback(async () => {
    const studentId = studentProfile?.id;
    setActiveNotesStudentScope(studentId);
    const [notes, queue] = await Promise.all([
      listSelfNotesFromDb(),
      listSyncQueueFromDb(),
    ]);
    setSelfNotes(notes);
    setPendingSyncCount(queue.length);
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      const reconciled = await pullStudentNotesFromServer();
      setSelfNotes(reconciled);
    }
  }, [studentProfile?.id]);

  useEffect(() => {
    void loadScopedNotes();
  }, [loadScopedNotes]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      playSubtleFeedbackTone('tap', next.soundEnabled);
      return next;
    });
  }, []);

  const openAdminTab = useCallback((tab: AdminTab = 'dashboard') => {
    setAdminInitialTab(tab);
    setAdminOpen(true);
  }, []);

  const navigateScreen = useCallback(
    (screen: AppScreen) => {
      playSubtleFeedbackTone('navigate', settings.soundEnabled);
      if (screen === 'notes') {
        setNotesInitialSubView('menu');
      }
      setActiveScreen((prev) => {
        if (prev !== screen) {
          previousScreenRef.current = prev;
          screenHistoryRef.current = [...screenHistoryRef.current.slice(-12), prev];
        }
        return screen;
      });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [settings.soundEnabled],
  );

  const navigateBack = useCallback(() => {
    playSubtleFeedbackTone('tap', settings.soundEnabled);
    const history = screenHistoryRef.current;
    const prev = history.pop();
    const target: AppScreen = prev && prev !== activeScreen ? prev : 'home';
    previousScreenRef.current = target;
    setActiveScreen(target);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeScreen, settings.soundEnabled]);

  // Direct Cloud Firestore live sync + local offline cache snapshot (zero backend API dependency)
  const loadSiteData = useCallback(async () => {
    const baseData: SiteData = loadOfflineSiteSnapshot() || DEFAULT_SITE_DATA;
    if (baseData.coaching.name) {
      setInitialLoading(false);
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
      // Fall back cleanly to offline cached or seed data if cloud read fails
    }

    saveOfflineSiteSnapshot(baseData);
    setSiteData(baseData);
    setInitialLoading(false);
  }, []);

  useEffect(() => {
    if (!isOnline) {
      return undefined;
    }
    void loadSiteData();
    const unsubscribe = subscribeToPublicSiteFromFirestore((cloudData) => {
      setSiteData((prev) => {
        const next = applyRealtimeCloudUpdate(prev, cloudData);
        saveOfflineSiteSnapshot(next);
        return next;
      });
    });
    return () => unsubscribe();
  }, [isOnline, loadSiteData]);

  // Smart Loading: opening splash runs ONLY on cold start (full open/relaunch).
  // Minimizing, backgrounding, or switching via Recent Apps preserves chat and app state without replaying loading.

  const syncRetryTimerRef = useRef<number | null>(null);

  const syncPendingNotes = useCallback(async () => {
    if (syncRetryTimerRef.current) {
      window.clearTimeout(syncRetryTimerRef.current);
      syncRetryTimerRef.current = null;
    }
    setIsSyncingNotes(true);
    setSyncError('');
    try {
      const result = await flushSelfNoteSyncQueue();
      setSelfNotes(result.notes);
      setPendingSyncCount(result.remainingQueue.length);
      if (result.lastError) {
        setSyncError(result.lastError);
      }
      const nextRetry = result.remainingQueue
        .map((q) => q.nextRetryAt)
        .filter((ts): ts is number => typeof ts === 'number' && Number.isFinite(ts))
        .sort((a, b) => a - b)[0];
      if (nextRetry && typeof navigator !== 'undefined' && navigator.onLine !== false) {
        const delayMs = Math.max(1500, Math.min(60_000, nextRetry - Date.now()));
        syncRetryTimerRef.current = window.setTimeout(() => {
          void syncPendingNotes();
        }, delayMs);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : t.status.syncFailed);
    } finally {
      setIsSyncingNotes(false);
    }
  }, [t.status.syncFailed]);

  useEffect(() => {
    if (isOnline && pendingSyncCount > 0) {
      void syncPendingNotes();
    }
    return () => {
      if (syncRetryTimerRef.current) {
        window.clearTimeout(syncRetryTimerRef.current);
        syncRetryTimerRef.current = null;
      }
    };
  }, [isOnline, pendingSyncCount, syncPendingNotes]);

  const handleCreateSelfNote = useCallback(async () => {
    const fresh = createEmptySelfNote(t.editor.untitled);
    const { note, queue } = await saveSelfNoteLocallyAndQueue(fresh);
    setSelfNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
    setPendingSyncCount(queue.length);
    setActiveSelfNoteId(note.id);
    navigateScreen('self-notes');
  }, [navigateScreen, t.editor.untitled]);

  const handleCreateSelfNoteWithText = useCallback(
    async (title: string, text: string) => {
      const fresh = createEmptySelfNote(title || t.editor.untitled);
      const escapeText = (raw: string) =>
        raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const lineDivs = text
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) =>
          line.length === 0
            ? '<div style="min-height:28px;"><br></div>'
            : `<div style="min-height:28px;">${escapeText(line)}</div>`,
        )
        .join('');
      const firstPage = fresh.pages?.[0];
      const populated: SelfNoteDocument = {
        ...fresh,
        content: text,
        pages: firstPage
          ? [
              {
                ...firstPage,
                blocks: [
                  {
                    id: firstPage.blocks[0]?.id || makeNoteId('pr'),
                    type: 'prose',
                    html: lineDivs,
                  },
                ],
              },
            ]
          : fresh.pages,
      };
      const { note, queue } = await saveSelfNoteLocallyAndQueue(populated);
      setSelfNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
      setPendingSyncCount(queue.length);
      setActiveSelfNoteId(note.id);
      navigateScreen('self-notes');
    },
    [navigateScreen, t.editor.untitled],
  );

  const handleExportSelfNotes = useCallback(() => {
    if (typeof document === 'undefined') return;
    const activeNotes = selfNotes.filter((n) => !n.isTrashed);
    const payload = JSON.stringify(
      {
        brand: 'Advice Coaching Classes',
        exportedAt: new Date().toISOString(),
        notes: activeNotes,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `advice-coaching-self-notes-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [selfNotes]);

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
        <StudentLoginWelcomeFlow
          isHindi={settings.language === 'hi'}
          onComplete={(profile) => {
            if (profile) {
              setStudentProfile(profile);
              setActiveNotesStudentScope(profile.id);
              void loadScopedNotes();
            }
            setRevealDone(true);
          }}
        />
      ) : (
        <>
          <AppShell
            activeScreen={activeScreen}
            onNavigate={(screen) => {
              if (screen === 'self-notes') {
                void handleOpenSelfNote();
              } else {
                navigateScreen(screen);
              }
            }}
            t={t}
            language={settings.language}
            theme={settings.theme}
            onChangeTheme={(theme) => updateSettings({ theme })}
            student={studentProfile}
            onOpenProfileModal={() => setIsProfileModalOpen(true)}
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
                student={studentProfile}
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
              <AboutScreen siteData={siteData} t={t} onBack={navigateBack} />
            )}

            {activeScreen === 'notes' && (
              <NotesScreen
                siteData={siteData}
                selfNotes={selfNotes}
                t={t}
                initialSubView={notesInitialSubView}
                onBack={navigateBack}
                onOpenSelfNote={(id) => void handleOpenSelfNote(id)}
                onReadSelfNote={(id) => handleReadSelfNote(id)}
                onCreateNewSelfNote={() => void handleCreateSelfNote()}
                onCreateSelfNoteWithText={(title, text) =>
                  void handleCreateSelfNoteWithText(title, text)
                }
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
                onBack={navigateBack}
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
                studentProfile={studentProfile}
                onBack={navigateBack}
                onOpenProfileModal={() => setIsProfileModalOpen(true)}
                isOnline={isOnline}
                isSyncing={isSyncingNotes}
                pendingSyncCount={pendingSyncCount}
                syncError={syncError}
                onSyncPendingNow={() => void syncPendingNotes()}
                selfNotesCount={selfNotes.filter((n) => !n.isTrashed).length}
                onOpenSelfNotesLibrary={() => {
                  setNotesInitialSubView('mynotes');
                  navigateScreen('notes');
                }}
                onCreateNewSelfNote={() => void handleCreateSelfNote()}
                onExportSelfNotes={handleExportSelfNotes}
                isAdminUnlocked={isAdminUnlocked}
                adminProofHash={adminProofHash}
                onOpenAdmin={(tab) => openAdminTab(tab || 'dashboard')}
              />
            )}

            {activeScreen === 'assistant' && (
              <AssistantScreen
                siteData={siteData}
                onNavigate={(screen) => {
                  if (screen === 'self-notes') {
                    void handleOpenSelfNote();
                  } else {
                    navigateScreen(screen);
                  }
                }}
                onBack={navigateBack}
                onOpenProfileModal={() => setIsProfileModalOpen(true)}
                isAdminUnlocked={isAdminUnlocked}
                adminProofHash={adminProofHash}
                onAdminSessionChange={(unlocked, proofHash) => {
                  setIsAdminUnlocked(unlocked);
                  setAdminProofHash(unlocked ? proofHash || null : null);
                }}
              />
            )}
          </AppShell>

          <StudentProfileModal
            t={t}
            isHindi={settings.language === 'hi'}
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
            onProfileUpdated={(updated) => {
              setStudentProfile(updated);
              setActiveNotesStudentScope(updated?.id || null);
              void loadScopedNotes();
            }}
            isWelcomePrompt={false}
          />

          <OfflineIndicator />

          {!floatingAiDismissed &&
            !adminOpen &&
            activeScreen !== 'assistant' &&
            activeScreen !== 'self-notes' &&
            activeScreen !== 'note-reader' && (
              <FloatingAdviceAIButton
                onOpen={() => navigateScreen('assistant')}
                onDismiss={() => setFloatingAiDismissed(true)}
              />
            )}

          <AdminPanel
            isOpen={adminOpen}
            initialTab={adminInitialTab}
            sharedAdminProofHash={adminProofHash}
            onClose={() => setAdminOpen(false)}
            onSiteUpdated={loadSiteData}
            onAdminSessionChange={(unlocked, proofHash) => {
              setIsAdminUnlocked(unlocked);
              setAdminProofHash(unlocked ? proofHash || null : null);
              if (!unlocked) {
                clearAdminTabSession();
              }
            }}
          />

        </>
      )}
    </MotionConfig>
  );
}

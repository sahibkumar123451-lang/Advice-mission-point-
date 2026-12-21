import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FlaskConical,
  Inbox,
  Loader2,
  Lock,
  LogOut,
  Paperclip,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { SiteData } from '../../types/coaching';
import type { AssistantLang } from '../../utils/assistantVoice';
import { processAssistantQuery } from '../../utils/aiAssistantSemantic';
import type { LearnedFact } from '../../utils/assistantMemory';
import {
  KNOWLEDGE_CATEGORIES,
  buildKnowledgeItem,
  buildKnowledgeSearchIndex,
  computeLatestKnowledgeTimestamp,
  deduplicateKnowledgeItemsAsync,
  deleteCachedAiKnowledge,
  exportKnowledgeAsCsv,
  exportKnowledgeAsJson,
  extractDocxTextFromFile,
  extractPdfTextFromFile,
  findDuplicateKnowledgeIds,
  getKnowledgeIndexStats,
  mergeKnowledgeLists,
  parseBackupRestoreDataset,
  parseCsvDataset,
  parseDirectBulkTextAsync,
  parseJsonDataset,
  parseJsonlDataset,
  parseSmartTextDataset,
  saveAiKnowledgeLastSyncIso,
  saveCachedAiKnowledgeBulk,
  type CloudAiKnowledgeItem,
} from '../../utils/aiKnowledgeStore';
import {
  clearImportCheckpoint,
  createResumableImportCheckpoint,
  loadPendingImportCheckpoint,
  runResumableAiKnowledgeImport,
  type ImportProgressSnapshot,
  type ResumableImportCheckpoint,
} from '../../utils/aiKnowledgeImportJob';
import {
  checkAdminBackendStatus,
  claimAdminPasscodeOnServer,
  formatLockoutCountdown,
  loginAdminWithPasscode,
} from '../../utils/adminSessionClient';
import {
  ADMIN_GOOGLE_PROOF_SENTINEL,
  approveLearningCandidateToKnowledgeCloud,
  batchDeleteAiKnowledgeToCloud,
  batchUpdateCategoryAiKnowledgeToCloud,
  changeAdminPasscodeInCloud,
  deleteAiKnowledgeItemFromCloud,
  deleteAiLearningQueueItemFromCloud,
  loadAiKnowledgeBaseFromCloud,
  loadAiLearningQueueFromCloud,
  queryAiKnowledgeCloudByTokens,
  saveAiKnowledgeItemToCloud,
  signInAdminWithGoogleForQueue,
  updateAiLearningQueueItemInCloud,
} from '../../utils/firebaseClient';
import {
  loadLocalLearningQueue,
  mergeLearningQueueLists,
  removeLocalLearningQueueItem,
  updateLocalLearningQueueStatus,
  type AiLearningQueueItem,
  type LearningQueueStatus,
} from '../../utils/aiLearningQueue';

type ComposerMode = 'train' | 'test';
type ActiveDrawer = 'none' | 'manage' | 'queue';

interface ChatStagingBatch {
  id: string;
  sourceName: string;
  category: string;
  unique: CloudAiKnowledgeItem[];
  duplicates: number;
  status: 'pending_confirm' | 'cancelled' | 'done';
}

interface TrainingChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  staging?: ChatStagingBatch;
  progress?: ImportProgressSnapshot;
  meta?: string;
  isError?: boolean;
}

interface AiTrainingModePanelProps {
  isHindi: boolean;
  siteData: SiteData;
  adminProofHash: string | null;
  knowledgeBase: CloudAiKnowledgeItem[];
  learnedFacts: LearnedFact[];
  onKnowledgeChange: (items: CloudAiKnowledgeItem[]) => void;
  onAdminAuthenticated: (proofHash: string) => void;
  onLockTrainingMode?: () => void;
  onExit: () => void;
}

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeChatId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const SAMPLE_QA_PASTE = `What is your favourite colour = Red
What is your favourite flower = Rose
भारत के प्रधानमंत्री कौन हैं? = नरेंद्र मोदी
भारत की राजधानी क्या है? = नई दिल्ली
बिहार की राजधानी क्या है? = पटना`;

export function AiTrainingModePanel({
  isHindi,
  siteData,
  adminProofHash,
  knowledgeBase,
  learnedFacts,
  onKnowledgeChange,
  onAdminAuthenticated,
  onLockTrainingMode,
  onExit,
}: AiTrainingModePanelProps) {
  // Auth / Passcode gate state
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [canClaimServerBootstrap, setCanClaimServerBootstrap] = useState(false);
  const [needsCloudInitRecovery, setNeedsCloudInitRecovery] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [lockUntil, setLockUntil] = useState<number | null>(null);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);

  useEffect(() => {
    if (!adminProofHash) {
      void checkAdminBackendStatus().then((st) => {
        setCanClaimServerBootstrap(st.canClaimBootstrap);
      });
    }
  }, [adminProofHash]);

  // ChatGPT-style Training Chat state
  const [composerMode, setComposerMode] = useState<ComposerMode>('train');
  const [composerText, setComposerText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Coaching');
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [chatMessages, setChatMessages] = useState<TrainingChatMessage[]>(() => [
    {
      id: 'welcome_train',
      role: 'assistant',
      createdAt: new Date().toISOString(),
      text: isHindi
        ? 'AI ट्रेनिंग स्टूडियो अनलॉक हो गया है (Admin Mode)।\n\nयहाँ से आप नीचे "सवाल = जवाब" (question = answer) पेस्ट करके या + बटन से TXT, JSON, JSONL, CSV, PDF या DOCX फ़ाइल अपलोड करके AI को नई जानकारी सिखा सकते हैं। ऊपर दिए गए टैब से Queue, Records और Test AI खोलें।'
        : 'AI Training Studio is unlocked (Admin Mode).\n\nPaste "question = answer" lines below or attach TXT, JSON, JSONL, CSV, PDF, or DOCX files via +. Use the tabs above for Queue, Records, and Test AI.',
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  // Chunked Import Job + Pause/Resume state
  const [pendingCheckpoint, setPendingCheckpoint] = useState<ResumableImportCheckpoint | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const pauseRequestedRef = useRef(false);
  const activeProgressMsgIdRef = useRef<string | null>(null);

  // Drawers inside Training Mode
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [drawerNotice, setDrawerNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Manage Records Drawer state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState<string>('Coaching');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [editingRecord, setEditingRecord] = useState<{
    id: string;
    questionText: string;
    answerText: string;
    category: string;
    keywordsText: string;
  } | null>(null);

  // Learning Queue Drawer state
  const [queueItems, setQueueItems] = useState<AiLearningQueueItem[]>(() => loadLocalLearningQueue());
  const [queueFilter, setQueueFilter] = useState<LearningQueueStatus>('pending');
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueBusyId, setQueueBusyId] = useState<string | null>(null);
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null);
  const [editQText, setEditQText] = useState('');
  const [editAText, setEditAText] = useState('');
  const [editQCat, setEditQCat] = useState('General');

  const indexStats = useMemo(() => getKnowledgeIndexStats(knowledgeBase), [knowledgeBase]);

  const pendingQueueCount = useMemo(
    () => queueItems.filter((x) => x.status === 'pending').length,
    [queueItems],
  );

  const filteredQueueItems = useMemo(
    () => queueItems.filter((x) => x.status === queueFilter),
    [queueFilter, queueItems],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return knowledgeBase.filter((item) => {
      if (filterCategory !== 'ALL' && item.category !== filterCategory) return false;
      if (!q) return true;
      return (
        item.questionText.toLowerCase().includes(q) ||
        item.answerText.toLowerCase().includes(q) ||
        item.keywordsText.toLowerCase().includes(q) ||
        item.sourceName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [filterCategory, knowledgeBase, searchQuery]);

  // Check interrupted import checkpoints & queue when unlocked
  const refreshQueue = useCallback(async () => {
    setQueueLoading(true);
    try {
      const local = loadLocalLearningQueue();
      const cloudRes = await loadAiLearningQueueFromCloud(150);
      setQueueItems(mergeLearningQueueLists(cloudRes.items, local));
    } finally {
      setQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!adminProofHash) return;
    void refreshQueue();
    void loadPendingImportCheckpoint().then((cp) => {
      if (cp) setPendingCheckpoint(cp);
    });
  }, [adminProofHash, refreshQueue]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chatMessages]);

  useEffect(() => {
    if (!lockUntil) {
      setLockSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((lockUntil - Date.now()) / 1000));
      setLockSecondsLeft(rem);
      if (rem === 0) setLockUntil(null);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lockUntil]);

  // Auth Handler (Password-only unlock — no Google account required)
  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = passcode.normalize('NFC').trim();
    if (!clean || authLoading || lockSecondsLeft > 0) return;
    setAuthLoading(true);
    setAuthError('');
    setNeedsCloudInitRecovery(false);
    try {
      const res = await loginAdminWithPasscode(clean);
      if (res.ok && res.proofHash) {
        setCanClaimServerBootstrap(false);
        setNeedsCloudInitRecovery(false);
        setPasscode('');
        setLockUntil(null);
        onAdminAuthenticated(res.proofHash);
      } else {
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
              setPasscode('');
              setLockUntil(null);
              onAdminAuthenticated(claimed.proofHash);
              return;
            }
          }
          setNeedsCloudInitRecovery(true);
        }
        if (res.rateLimited && (res.lockedUntil || res.retryAfterSeconds)) {
          setLockUntil(res.lockedUntil || Date.now() + (res.retryAfterSeconds || 900) * 1000);
        }
        const remSuffix =
          typeof res.attemptsRemaining === 'number' && res.attemptsRemaining > 0
            ? isHindi
              ? ` (${res.attemptsRemaining} प्रयास शेष)`
              : ` (${res.attemptsRemaining} attempts left)`
            : '';
        setAuthError(
          (res.error || (isHindi ? 'गलत एडमिन कोड। कृपया फिर से प्रयास करें।' : 'Incorrect admin code.')) +
            remSuffix,
        );
      }
    } catch {
      setAuthError(isHindi ? 'अभी कोड सत्यापित नहीं हो सका।' : 'Could not verify code right now.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleOneTimeCloudPasscodeSync = async () => {
    const clean = passcode.normalize('NFC').trim();
    if (clean.length < 6 || authLoading) {
      setAuthError(
        isHindi
          ? 'कृपया ऊपर कम से कम 6 अक्षरों का एडमिन पासवर्ड लिखें।'
          : 'Please enter your Admin Password (at least 6 characters) above first.',
      );
      return;
    }
    setAuthLoading(true);
    setAuthError('');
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
      setPasscode('');
      setLockUntil(null);
      onAdminAuthenticated(synced.newProofHash);
    } catch {
      setAuthError(isHindi ? 'क्लाउड पासवर्ड सेट नहीं हो सका।' : 'Unable to save Cloud passcode right now.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Run or resume chunked batch save to Firebase + Read-Back Verify + Index Rebuild
  const executeCheckpointSave = useCallback(
    async (checkpoint: ResumableImportCheckpoint) => {
      if (!adminProofHash || isImporting) return;
      pauseRequestedRef.current = false;
      setIsImporting(true);
      setPendingCheckpoint(null);

      const progMsgId = makeChatId('prog');
      activeProgressMsgIdRef.current = progMsgId;

      const initialSnap: ImportProgressSnapshot = {
        jobId: checkpoint.jobId,
        sourceName: checkpoint.sourceName,
        status: 'running',
        totalUnique: checkpoint.totalUnique,
        skippedDuplicates: checkpoint.skippedDuplicates,
        committedCount: checkpoint.committedCount,
        failedCount: checkpoint.failedCount,
        percent:
          checkpoint.totalUnique > 0
            ? Math.round((checkpoint.committedCount / checkpoint.totalUnique) * 100)
            : 0,
        currentBatch: Math.floor(checkpoint.nextOffset / checkpoint.chunkSize) + 1,
        totalBatches: Math.max(1, Math.ceil(checkpoint.pendingItems.length / checkpoint.chunkSize)),
        verifiedCount: checkpoint.verifiedCount,
        checkedCount: checkpoint.checkedCount,
      };

      setChatMessages((prev) => [
        ...prev,
        {
          id: progMsgId,
          role: 'assistant',
          createdAt: new Date().toISOString(),
          text: isHindi
            ? `${checkpoint.sourceName} को Firebase डेटाबेस में सेव किया जा रहा है...`
            : `Saving ${checkpoint.sourceName} to Cloud Firestore...`,
          progress: initialSnap,
        },
      ]);

      try {
        const result = await runResumableAiKnowledgeImport({
          checkpoint,
          adminProofHash,
          existingKnowledgeBase: knowledgeBase,
          shouldPause: () => pauseRequestedRef.current,
          onProgress: (snap) => {
            setChatMessages((prev) =>
              prev.map((m) => (m.id === progMsgId ? { ...m, progress: snap } : m)),
            );
          },
        });

        onKnowledgeChange(result.updatedKnowledgeBase);
        const latestIso = computeLatestKnowledgeTimestamp(result.updatedKnowledgeBase);
        if (latestIso) saveAiKnowledgeLastSyncIso(latestIso);

        const finalSnap = result.snapshot;
        let summaryText = '';
        if (finalSnap.status === 'completed') {
          summaryText = isHindi
            ? `${finalSnap.committedCount} रिकॉर्ड सफलतापूर्वक Firebase में सेव हो गए (${finalSnap.skippedDuplicates} डुप्लिकेट छोड़े गए)। रीड-बैक सत्यापन: ${finalSnap.verifiedCount}/${finalSnap.checkedCount} सैंपल कन्फ़र्म • सर्च इंडेक्स तैयार (${finalSnap.indexStats?.docCount || result.updatedKnowledgeBase.length} रिकॉर्ड, ${finalSnap.indexStats?.vocabSize || 0} शब्द)।`
            : `Saved ${finalSnap.committedCount} records to Cloud Firestore (${finalSnap.skippedDuplicates} duplicates skipped). Server verification: ${finalSnap.verifiedCount}/${finalSnap.checkedCount} sampled • Search index rebuilt (${finalSnap.indexStats?.docCount || result.updatedKnowledgeBase.length} docs, ${finalSnap.indexStats?.vocabSize || 0} tokens).`;
        } else if (finalSnap.status === 'paused') {
          setPendingCheckpoint(result.checkpoint);
          summaryText = isHindi
            ? `इम्पोर्ट अभी रोका गया: ${finalSnap.committedCount}/${finalSnap.totalUnique} सेव हो चुके हैं। आप ऊपर या नीचे से कभी भी Resume कर सकते हैं।`
            : `Import paused at ${finalSnap.committedCount}/${finalSnap.totalUnique}. You can resume anytime.`;
        } else {
          setPendingCheckpoint(result.checkpoint);
          summaryText = isHindi
            ? `अधूरा सेव (${finalSnap.committedCount}/${finalSnap.totalUnique}): ${finalSnap.error || 'त्रुटि'}। डेटा सुरक्षित चेकपॉइंट पर है—Resume दबाकर बाकी हिस्से सेव करें।`
            : `Interrupted at ${finalSnap.committedCount}/${finalSnap.totalUnique}: ${finalSnap.error || 'Error'}. Progress checkpoint saved — click Resume to finish remaining chunks.`;
        }

        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === progMsgId
              ? {
                  ...m,
                  text: summaryText,
                  progress: finalSnap,
                  isError: finalSnap.status === 'failed',
                }
              : m,
          ),
        );
      } finally {
        setIsImporting(false);
        activeProgressMsgIdRef.current = null;
      }
    },
    [adminProofHash, isHindi, isImporting, knowledgeBase, onKnowledgeChange],
  );

  // Confirm a staged batch card inside chat
  const handleConfirmStagingBatch = useCallback(
    (msgId: string, staging: ChatStagingBatch) => {
      if (!adminProofHash || isImporting) return;
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.staging
            ? { ...m, staging: { ...m.staging, status: 'done' } }
            : m,
        ),
      );
      const tagged = staging.unique.map((item) => ({
        ...item,
        category: staging.category || item.category,
      }));
      const cp = createResumableImportCheckpoint({
        incomingItems: tagged,
        existingKnowledgeBase: knowledgeBase,
        sourceName: staging.sourceName,
        category: staging.category,
      });
      if (cp.pendingItems.length === 0) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: makeChatId('a'),
            role: 'assistant',
            createdAt: new Date().toISOString(),
            text: isHindi
              ? 'ये सभी रिकॉर्ड पहले से ही डेटाबेस में मौजूद हैं (डुप्लिकेट छोड़े गए)।'
              : 'All parsed items already exist in the database (skipped duplicates).',
          },
        ]);
        return;
      }
      void executeCheckpointSave(cp);
    },
    [adminProofHash, executeCheckpointSave, isHindi, isImporting, knowledgeBase],
  );

  const handleUpdateStagingCategory = (msgId: string, nextCat: string) => {
    setChatMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.staging
          ? { ...m, staging: { ...m.staging, category: nextCat } }
          : m,
      ),
    );
  };

  const handleCancelStagingBatch = (msgId: string) => {
    setChatMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.staging
          ? { ...m, staging: { ...m.staging, status: 'cancelled' } }
          : m,
      ),
    );
  };

  // Handle sending text in ChatGPT-style composer (Train paste vs Test AI query)
  const handleSendComposer = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const raw = composerText.trim();
    if (!raw || isImporting) return;

    setComposerText('');
    const userMsg: TrainingChatMessage = {
      id: makeChatId('u'),
      role: 'user',
      createdAt: new Date().toISOString(),
      text:
        raw.length > 900
          ? `${raw.slice(0, 650)}\n\n... (${raw.split('\n').length} पंक्तियाँ / ${raw.length} अक्षर पेस्ट किए गए)`
          : raw,
    };

    const looksLikeTestCommand = composerMode === 'test' || raw.toLowerCase().startsWith('/test ');
    const looksLikeQaBulk =
      /(?:प्रश्न|सवाल|q\d*|question)\s*[:：\-–.]/i.test(raw) ||
      /(?:उत्तर|जवाब|a\d*|ans|answer)\s*[:：\-–.]/i.test(raw) ||
      /^[^=\n]{2,}\s*=\s*[^=\n]{2,}/m.test(raw) ||
      /(?:=>|->)/.test(raw) ||
      raw.includes('\n');

    if (looksLikeTestCommand && !looksLikeQaBulk) {
      const testQuery = raw.replace(/^\/test\s+/i, '').trim();
      setChatMessages((prev) => [...prev, userMsg]);
      const recentTurns = chatMessages
        .filter((m) => !m.staging && !m.progress)
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await processAssistantQuery(testQuery, {
        siteData,
        knowledgeBase,
        cloudTokenSearchFn: queryAiKnowledgeCloudByTokens,
        isAdmin: true,
        context: {
          responseLanguage: isHindi ? 'hi' : 'en',
          learnedFacts,
          recentTurns,
        },
        enableSemanticModel: false,
      });

      setChatMessages((prev) => [
        ...prev,
        {
          id: makeChatId('a'),
          role: 'assistant',
          createdAt: new Date().toISOString(),
          text: res.text,
          meta: `${res.matchedSource || res.topicId || res.kind}${
            typeof res.matchedScore === 'number' ? ` • Score ${res.matchedScore}` : ''
          }${
            res.matchedRecordsCount && res.matchedRecordsCount > 1
              ? ` • ${res.matchedRecordsCount} रिकॉर्ड संयोजित`
              : ''
          }`,
        },
      ]);
      return;
    }

    // Parse direct paste as structured Q&As or chunked knowledge (non-blocking for lakhs-scale input)
    const parsed = await parseDirectBulkTextAsync(raw, 'Chat Training Paste', selectedCategory, 'qa');
    if (parsed.length === 0) {
      setChatMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: makeChatId('a'),
          role: 'assistant',
          createdAt: new Date().toISOString(),
          isError: true,
          text: isHindi
            ? 'इस टेक्स्ट से कोई वैध प्रश्न/उत्तर नहीं बन सका। कृपया "प्रश्न: ...\nउत्तर: ..." या "सवाल = जवाब" फॉर्मेट में लिखें, या सवाल पूछने के लिए "AI जाँचें" मोड चुनें।'
            : 'No valid Q&A entries found. Use "प्रश्न: ...\nउत्तर: ...", "Question = Answer", or switch to "Test AI" mode.',
        },
      ]);
      return;
    }

    const { unique, duplicates } = await deduplicateKnowledgeItemsAsync(parsed, knowledgeBase);
    if (unique.length === 0) {
      setChatMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: makeChatId('a'),
          role: 'assistant',
          createdAt: new Date().toISOString(),
          text: isHindi
            ? `सभी ${duplicates} प्रश्न/उत्तर पहले से ही डेटाबेस में सेव हैं (डुप्लिकेट छोड़े गए)।`
            : `All ${duplicates} entries already exist in Cloud Database (skipped duplicates).`,
        },
      ]);
      return;
    }

    const staging: ChatStagingBatch = {
      id: makeChatId('stg'),
      sourceName: isHindi ? 'चैट पेस्ट डेटासेट' : 'Chat Paste Dataset',
      category: selectedCategory,
      unique,
      duplicates,
      status: 'pending_confirm',
    };

    setChatMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: makeChatId('a'),
        role: 'assistant',
        createdAt: new Date().toISOString(),
        text: isHindi
          ? `कुल ${unique.length} नए प्रश्न/उत्तर तैयार हैं${duplicates > 0 ? ` (${duplicates} डुप्लिकेट पहले ही अलग किए गए)` : ''}। नीचे सैंपल देखकर Firebase में सेव करें:`
          : `Parsed ${unique.length} new unique records${duplicates > 0 ? ` (${duplicates} duplicates skipped)` : ''}. Review sample below and confirm save:`,
        staging,
      },
    ]);
  };

  // Handle uploading JSON, JSONL, CSV, TXT, MD, PDF, DOCX in chat composer
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isImporting) return;

    const userMsg: TrainingChatMessage = {
      id: makeChatId('u'),
      role: 'user',
      createdAt: new Date().toISOString(),
      text: isHindi
        ? `फ़ाइल अपलोड: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`
        : `Uploaded file: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`,
    };
    const parsingMsgId = makeChatId('parse');
    setChatMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: parsingMsgId,
        role: 'assistant',
        createdAt: new Date().toISOString(),
        text: isHindi ? `${file.name} पढ़ी जा रही है...` : `Parsing ${file.name}...`,
      },
    ]);

    try {
      const lower = file.name.toLowerCase();
      let parsed: CloudAiKnowledgeItem[] = [];

      if (lower.endsWith('.pdf')) {
        const text = await extractPdfTextFromFile(file);
        if (!text || text.trim().length < 8) {
          setChatMessages((prev) =>
            prev.map((m) =>
              m.id === parsingMsgId
                ? {
                    ...m,
                    isError: true,
                    text: isHindi
                      ? 'इस PDF में पढ़ा जाने वाला टेक्स्ट नहीं मिला (शायद यह स्कैन की हुई इमेज PDF है)।'
                      : 'No readable text extracted from this PDF.',
                  }
                : m,
            ),
          );
          return;
        }
        parsed = parseSmartTextDataset(text, file.name, selectedCategory, 'pdf');
      } else if (lower.endsWith('.docx')) {
        const text = await extractDocxTextFromFile(file);
        if (!text || text.trim().length < 8) {
          setChatMessages((prev) =>
            prev.map((m) =>
              m.id === parsingMsgId
                ? {
                    ...m,
                    isError: true,
                    text: isHindi
                      ? 'इस DOCX फ़ाइल में वैध टेक्स्ट नहीं मिला।'
                      : 'No readable text found inside this DOCX file.',
                  }
                : m,
            ),
          );
          return;
        }
        parsed = parseSmartTextDataset(text, file.name, selectedCategory, 'knowledge');
      } else if (lower.endsWith('.json')) {
        parsed = parseJsonDataset(await file.text(), file.name, selectedCategory);
      } else if (lower.endsWith('.jsonl') || lower.endsWith('.ndjson')) {
        parsed = parseJsonlDataset(await file.text(), file.name, selectedCategory);
      } else if (lower.endsWith('.csv')) {
        parsed = parseCsvDataset(await file.text(), file.name, selectedCategory);
      } else if (lower.endsWith('.txt') || lower.endsWith('.md')) {
        parsed = parseSmartTextDataset(await file.text(), file.name, selectedCategory, 'knowledge');
      } else {
        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === parsingMsgId
              ? {
                  ...m,
                  isError: true,
                  text: isHindi
                    ? 'समर्थित फ़ॉर्मेट: JSON, JSONL, CSV, TXT, MD, PDF या DOCX।'
                    : 'Unsupported format. Please select JSON, JSONL, CSV, TXT, MD, PDF, or DOCX.',
                }
              : m,
          ),
        );
        return;
      }

      if (parsed.length === 0) {
        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === parsingMsgId
              ? {
                  ...m,
                  isError: true,
                  text: isHindi ? 'फ़ाइल में कोई वैध प्रश्न/ज्ञान नहीं मिला।' : 'No valid entries found in file.',
                }
              : m,
          ),
        );
        return;
      }

      const { unique, duplicates } = await deduplicateKnowledgeItemsAsync(parsed, knowledgeBase);
      if (unique.length === 0) {
        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === parsingMsgId
              ? {
                  ...m,
                  text: isHindi
                    ? `${file.name} के सभी ${duplicates} रिकॉर्ड पहले से ही डेटाबेस में मौजूद हैं।`
                    : `All ${duplicates} entries in ${file.name} already exist in the database.`,
                }
              : m,
          ),
        );
        return;
      }

      const staging: ChatStagingBatch = {
        id: makeChatId('stg'),
        sourceName: file.name,
        category: selectedCategory,
        unique,
        duplicates,
        status: 'pending_confirm',
      };

      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === parsingMsgId
            ? {
                ...m,
                text: isHindi
                  ? `${file.name} से ${unique.length} नए रिकॉर्ड मिले${duplicates > 0 ? ` (${duplicates} डुप्लिकेट छोड़े गए)` : ''}। सेव शुरू करने के लिए पुष्टि करें:`
                  : `Extracted ${unique.length} new records from ${file.name}${duplicates > 0 ? ` (${duplicates} duplicates skipped)` : ''}. Confirm below to save:`,
                staging,
              }
            : m,
        ),
      );
    } catch {
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === parsingMsgId
            ? {
                ...m,
                isError: true,
                text: isHindi
                  ? 'फ़ाइल पढ़ने में त्रुटि आई। कृपया फ़ाइल फ़ॉर्मेट जाँचें।'
                  : 'Error reading file. Please verify its structure.',
              }
            : m,
        ),
      );
    }
  };

  // Manage Drawer actions
  const handleRefreshCloud = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setDrawerNotice(null);
    try {
      const rows = await loadAiKnowledgeBaseFromCloud(15000);
      if (rows.length > 0) {
        const merged = mergeKnowledgeLists(rows, []);
        buildKnowledgeSearchIndex(merged);
        await saveCachedAiKnowledgeBulk(merged);
        onKnowledgeChange(merged);
        const latest = computeLatestKnowledgeTimestamp(merged);
        if (latest) saveAiKnowledgeLastSyncIso(latest);
        setSelectedIds([]);
        setDrawerNotice({
          type: 'ok',
          text: isHindi ? `${merged.length} रिकॉर्ड क्लाउड से सिंक हो गए।` : `Synced ${merged.length} records from Firestore.`,
        });
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveEditedRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminProofHash || !editingRecord || busyId) return;
    const ans = editingRecord.answerText.trim();
    if (ans.length < 2) return;
    setBusyId(editingRecord.id);
    setDrawerNotice(null);
    try {
      const rebuilt = buildKnowledgeItem({
        id: editingRecord.id,
        questionText: editingRecord.questionText || ans.split(/\s+/).slice(0, 8).join(' '),
        answerText: ans,
        category: editingRecord.category,
        keywordsText: editingRecord.keywordsText,
        sourceName: 'Edited (Admin)',
        contentType: 'qa',
      });
      const res = await saveAiKnowledgeItemToCloud(rebuilt, adminProofHash, true);
      if (!res.ok || !res.item) {
        setDrawerNotice({
          type: 'err',
          text: res.error || (isHindi ? 'अपडेट विफल रहा।' : 'Update failed.'),
        });
        return;
      }
      await saveCachedAiKnowledgeBulk([res.item]);
      const updated = [res.item, ...knowledgeBase.filter((x) => x.id !== res.item!.id)];
      buildKnowledgeSearchIndex(updated);
      onKnowledgeChange(updated);
      setEditingRecord(null);
      setDrawerNotice({
        type: 'ok',
        text: isHindi ? 'रिकॉर्ड सफलतापूर्वक अपडेट हो गया।' : 'Record updated successfully.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!adminProofHash || busyId) return;
    setBusyId(id);
    setDrawerNotice(null);
    try {
      const res = await deleteAiKnowledgeItemFromCloud(id, adminProofHash);
      if (!res.ok) {
        setDrawerNotice({ type: 'err', text: res.error || 'Delete failed.' });
        return;
      }
      await deleteCachedAiKnowledge(id);
      const next = knowledgeBase.filter((x) => x.id !== id);
      buildKnowledgeSearchIndex(next);
      onKnowledgeChange(next);
      setDrawerNotice({
        type: 'ok',
        text: isHindi ? 'रिकॉर्ड डेटाबेस से हटाया गया।' : 'Record deleted permanently.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkCategoryApply = async () => {
    if (!adminProofHash || selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    setDrawerNotice(null);
    try {
      const res = await batchUpdateCategoryAiKnowledgeToCloud(selectedIds, bulkCategory, adminProofHash);
      if (res.updated === 0) {
        setDrawerNotice({ type: 'err', text: res.error || 'Update failed.' });
        return;
      }
      const idSet = new Set(selectedIds);
      const nowIso = new Date().toISOString();
      const updatedItems = knowledgeBase.map((item) =>
        idSet.has(item.id) ? { ...item, category: bulkCategory, updatedAt: nowIso } : item,
      );
      await saveCachedAiKnowledgeBulk(updatedItems.filter((item) => idSet.has(item.id)));
      buildKnowledgeSearchIndex(updatedItems);
      onKnowledgeChange(updatedItems);
      setSelectedIds([]);
      setDrawerNotice({
        type: 'ok',
        text: isHindi
          ? `${res.updated} रिकॉर्ड की श्रेणी बदली गई।`
          : `Updated category for ${res.updated} records.`,
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!adminProofHash || selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    setDrawerNotice(null);
    try {
      const res = await batchDeleteAiKnowledgeToCloud(selectedIds, adminProofHash);
      if (res.deleted === 0) {
        setDrawerNotice({ type: 'err', text: res.error || 'Bulk delete failed.' });
        return;
      }
      const idSet = new Set(selectedIds);
      for (const id of selectedIds) await deleteCachedAiKnowledge(id);
      const next = knowledgeBase.filter((item) => !idSet.has(item.id));
      buildKnowledgeSearchIndex(next);
      onKnowledgeChange(next);
      setSelectedIds([]);
      setDrawerNotice({
        type: 'ok',
        text: isHindi ? `${res.deleted} रिकॉर्ड हटा दिए गए।` : `Deleted ${res.deleted} records.`,
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCleanupDuplicates = async () => {
    if (!adminProofHash || bulkBusy) return;
    const dupIds = findDuplicateKnowledgeIds(knowledgeBase);
    if (dupIds.length === 0) {
      setDrawerNotice({
        type: 'ok',
        text: isHindi ? 'डेटाबेस में कोई डुप्लिकेट नहीं मिला।' : 'No duplicate records found.',
      });
      return;
    }
    setBulkBusy(true);
    setDrawerNotice(null);
    try {
      const res = await batchDeleteAiKnowledgeToCloud(dupIds, adminProofHash);
      if (res.deleted === 0) {
        setDrawerNotice({ type: 'err', text: res.error || 'Cleanup failed.' });
        return;
      }
      const dupSet = new Set(dupIds);
      for (const id of dupIds) await deleteCachedAiKnowledge(id);
      const next = knowledgeBase.filter((item) => !dupSet.has(item.id));
      buildKnowledgeSearchIndex(next);
      onKnowledgeChange(next);
      setSelectedIds((prev) => prev.filter((id) => !dupSet.has(id)));
      setDrawerNotice({
        type: 'ok',
        text: isHindi ? `${res.deleted} डुप्लिकेट साफ़ किए गए।` : `Cleaned ${res.deleted} duplicates.`,
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBackupRestoreSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = parseBackupRestoreDataset(await file.text(), file.name, selectedCategory);
      if (parsed.length === 0) {
        setDrawerNotice({
          type: 'err',
          text: isHindi ? 'बैकअप फ़ाइल में कोई वैध डेटा नहीं मिला।' : 'No valid backup records found.',
        });
        return;
      }
      const { unique, duplicates } = await deduplicateKnowledgeItemsAsync(parsed, knowledgeBase);
      if (unique.length === 0) {
        setDrawerNotice({
          type: 'ok',
          text: isHindi ? 'बैकअप के सभी रिकॉर्ड पहले से मौजूद हैं।' : 'All backup entries already exist.',
        });
        return;
      }
      setActiveDrawer('none');
      setChatMessages((prev) => [
        ...prev,
        {
          id: makeChatId('a'),
          role: 'assistant',
          createdAt: new Date().toISOString(),
          text: isHindi
            ? `बैकअप फ़ाइल "${file.name}" से ${unique.length} नए रिकॉर्ड तैयार हैं (${duplicates} मौजूदा रिकॉर्ड सुरक्षित रहेंगे):`
            : `Ready to restore ${unique.length} missing records from "${file.name}" (${duplicates} existing kept untouched):`,
          staging: {
            id: makeChatId('stg'),
            sourceName: `${file.name} (Restore)`,
            category: selectedCategory,
            unique,
            duplicates,
            status: 'pending_confirm',
          },
        },
      ]);
    } catch {
      setDrawerNotice({
        type: 'err',
        text: isHindi ? 'बैकअप फ़ाइल पढ़ी नहीं जा सकी।' : 'Could not parse backup file.',
      });
    }
  };

  // Learning Queue actions
  const startEditQueueItem = (item: AiLearningQueueItem) => {
    setEditingQueueId(item.id);
    setEditQText(item.candidateQuestion);
    setEditAText(item.candidateAnswer);
    setEditQCat(item.category || 'General');
    setDrawerNotice(null);
  };

  const handleApproveQueueItem = async (item: AiLearningQueueItem) => {
    if (!adminProofHash || queueBusyId) return;
    const isEditing = editingQueueId === item.id;
    const finalQ = (isEditing ? editQText : item.candidateQuestion).trim();
    const finalA = (isEditing ? editAText : item.candidateAnswer).trim();
    const finalCat = (isEditing ? editQCat : item.category).trim() || 'General';

    if (finalA.length < 2) {
      setDrawerNotice({
        type: 'err',
        text: isHindi
          ? 'स्वीकृत करने से पहले Edit दबाकर कम से कम 2 अक्षरों का सटीक उत्तर लिखें।'
          : 'Click Edit and enter an answer (at least 2 chars) before approving.',
      });
      startEditQueueItem(item);
      return;
    }

    setQueueBusyId(item.id);
    setDrawerNotice(null);
    try {
      const knowledgeCandidate = buildKnowledgeItem({
        questionText: finalQ || finalA.split(/\s+/).slice(0, 8).join(' '),
        answerText: finalA,
        category: finalCat,
        sourceName: 'Learning Queue (Approved)',
        contentType: 'qa',
      });
      const res = await approveLearningCandidateToKnowledgeCloud(
        item,
        knowledgeCandidate,
        adminProofHash,
      );
      if (!res.ok || !res.item) {
        setDrawerNotice({ type: 'err', text: res.error || 'Publish failed.' });
        return;
      }
      await saveCachedAiKnowledgeBulk([res.item]);
      const nextKb = [res.item, ...knowledgeBase.filter((x) => x.id !== res.item!.id)];
      buildKnowledgeSearchIndex(nextKb);
      onKnowledgeChange(nextKb);

      const nextLocal = updateLocalLearningQueueStatus(item.id, 'approved', {
        candidateQuestion: finalQ,
        candidateAnswer: finalA,
        category: finalCat,
      });
      setQueueItems((prev) =>
        mergeLearningQueueLists(
          prev.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  candidateQuestion: finalQ,
                  candidateAnswer: finalA,
                  category: finalCat,
                  status: 'approved' as const,
                  updatedAt: new Date().toISOString(),
                }
              : x,
          ),
          nextLocal,
        ),
      );
      setEditingQueueId(null);
      setDrawerNotice({
        type: 'ok',
        text: isHindi ? 'स्थायी डेटाबेस में जोड़ा गया।' : 'Published to Knowledge Base.',
      });
    } finally {
      setQueueBusyId(null);
    }
  };

  const handleRejectQueueItem = async (item: AiLearningQueueItem) => {
    if (!adminProofHash || queueBusyId) return;
    setQueueBusyId(item.id);
    try {
      await updateAiLearningQueueItemInCloud(item.id, 'rejected', adminProofHash);
      const nextLocal = updateLocalLearningQueueStatus(item.id, 'rejected');
      setQueueItems((prev) =>
        mergeLearningQueueLists(
          prev.map((x) =>
            x.id === item.id ? { ...x, status: 'rejected' as const, updatedAt: new Date().toISOString() } : x,
          ),
          nextLocal,
        ),
      );
      if (editingQueueId === item.id) setEditingQueueId(null);
    } finally {
      setQueueBusyId(null);
    }
  };

  const handleDeleteQueueItem = async (item: AiLearningQueueItem) => {
    if (!adminProofHash || queueBusyId) return;
    setQueueBusyId(item.id);
    try {
      await deleteAiLearningQueueItemFromCloud(item.id, adminProofHash);
      const nextLocal = removeLocalLearningQueueItem(item.id);
      setQueueItems((prev) =>
        mergeLearningQueueLists(
          prev.filter((x) => x.id !== item.id),
          nextLocal,
        ),
      );
      if (editingQueueId === item.id) setEditingQueueId(null);
    } finally {
      setQueueBusyId(null);
    }
  };

  // ==================== PASSWORD GATE (FIRESTORE PASSCODE VERIFICATION) ====================
  if (!adminProofHash) {
    return (
      <div className="fixed inset-0 z-50 bg-[var(--acc-bg)] flex flex-col">
        <header className="h-14 px-4 border-b border-[var(--acc-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-sky-400" />
            <span className="font-display text-sm font-semibold text-[var(--acc-text)]">
              Train AI Model
            </span>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>{isHindi ? 'बंद करें' : 'Close'}</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <form
            onSubmit={handleUnlock}
            className="w-full max-w-sm rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-6 space-y-5 shadow-xl"
          >
            <div className="text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h2 className="font-display text-lg font-semibold text-[var(--acc-text)]">
                Train AI Model
              </h2>
              <p className="text-xs text-[var(--acc-muted)] leading-relaxed">
                {isHindi
                  ? 'सिर्फ अपना एडमिन पासवर्ड डालें और AI ट्रेनिंग खोलें।'
                  : 'Enter your Admin Password to unlock AI training & testing.'}
              </p>
            </div>

            <div className="space-y-2">
              <div className="relative">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode}
                  disabled={lockSecondsLeft > 0}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder={isHindi ? 'एडमिन पासवर्ड डालें' : 'Enter Admin Password'}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  className="w-full h-11 pl-3.5 pr-10 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? 'Hide password' : 'Show password'}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--acc-muted)] hover:text-[var(--acc-text)] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {lockSecondsLeft > 0 && (
                <p className="text-xs text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isHindi
                      ? `सुरक्षा लॉक सक्रिय — कृपया ${formatLockoutCountdown(lockSecondsLeft)} बाद प्रयास करें।`
                      : `Lockout active — retry in ${formatLockoutCountdown(lockSecondsLeft)}.`}
                  </span>
                </p>
              )}
              {authError && (
                <p className="text-xs text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{authError}</span>
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onExit}
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--acc-border)] text-xs font-medium text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
                >
                  {isHindi ? 'वापस चैट पर जाएँ' : 'Back to Chat'}
                </button>
                <button
                  type="submit"
                  disabled={!passcode.trim() || authLoading || lockSecondsLeft > 0}
                  className="flex-1 min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{isHindi ? 'खोलें' : 'Unlock'}</span>
                </button>
              </div>
              {needsCloudInitRecovery && (
                <button
                  type="button"
                  disabled={authLoading || !passcode.trim()}
                  onClick={() => void handleOneTimeCloudPasscodeSync()}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 disabled:opacity-45 text-emerald-300 text-xs font-semibold cursor-pointer"
                >
                  {isHindi
                    ? 'एक बार का सेटअप: यह पासवर्ड क्लाउड में सेव करें'
                    : 'One-Time Setup: Save This Password to Cloud'}
                </button>
              )}
            </div>
          </form>
        </main>
      </div>
    );
  }

  // ==================== AUTHENTICATED ADMIN AI TRAINING STUDIO ====================
  return (
    <div className="fixed inset-0 z-50 bg-[var(--acc-bg)] text-[var(--acc-text)] flex flex-col overflow-hidden">
      {/* Clear Unlocked Studio Top Bar */}
      <header className="shrink-0 px-3 sm:px-5 pt-2.5 pb-2 border-b border-emerald-400/25 bg-gradient-to-r from-[#0A1F38] via-[#0D1E36] to-[#11203B] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/18 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="font-display text-sm font-semibold truncate">
                  {isHindi ? 'AI ट्रेनिंग स्टूडियो' : 'AI Training Studio'}
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
                  {isHindi ? 'अनलॉक' : 'Unlocked'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--acc-muted)] truncate tabular-nums">
                {indexStats.docCount} {isHindi ? 'रिकॉर्ड' : 'records'} • {indexStats.vocabSize}{' '}
                {isHindi ? 'इंडेक्स शब्द' : 'indexed terms'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onLockTrainingMode && (
              <button
                type="button"
                onClick={onLockTrainingMode}
                title={isHindi ? 'ट्रेनिंग मोड लॉक करें' : 'Lock Training Mode'}
                aria-label={isHindi ? 'ट्रेनिंग मोड लॉक करें' : 'Lock Training Mode'}
                className="min-h-[38px] px-2.5 rounded-xl border border-amber-400/35 text-amber-200 hover:bg-amber-500/15 text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isHindi ? 'लॉक' : 'Lock'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExit}
              className="min-h-[38px] px-2.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)]/70 hover:bg-[var(--acc-secondary)]/80 text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isHindi ? 'चैट' : 'Chat'}</span>
            </button>
          </div>
        </div>

        {/* Always-Visible Mobile-Friendly Admin Studio Tabs */}
        <div className="grid grid-cols-4 gap-1.5 text-[11px] sm:text-xs">
          <button
            type="button"
            onClick={() => {
              setActiveDrawer('none');
              setComposerMode('train');
            }}
            className={`min-h-[36px] px-2 rounded-xl border font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeDrawer === 'none' && composerMode === 'train'
                ? 'bg-sky-500/25 border-sky-400/50 text-sky-100'
                : 'border-[var(--acc-border)] bg-[var(--acc-card)]/60 text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
            }`}
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isHindi ? 'डेटा सिखाएँ' : 'Train'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveDrawer('none');
              setComposerMode('test');
            }}
            className={`min-h-[36px] px-2 rounded-xl border font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeDrawer === 'none' && composerMode === 'test'
                ? 'bg-indigo-500/25 border-indigo-400/50 text-indigo-100'
                : 'border-[var(--acc-border)] bg-[var(--acc-card)]/60 text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isHindi ? 'जाँचें' : 'Test AI'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerNotice(null);
              setActiveDrawer((d) => (d === 'queue' ? 'none' : 'queue'));
            }}
            aria-label={isHindi ? 'लर्निंग क्यू देखें' : 'Learning Queue'}
            className={`min-h-[36px] px-2 rounded-xl border font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeDrawer === 'queue'
                ? 'bg-amber-500/20 border-amber-400/45 text-amber-100'
                : 'border-[var(--acc-border)] bg-[var(--acc-card)]/60 text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
            }`}
          >
            <Inbox className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isHindi ? 'क्यू' : 'Queue'}</span>
            {pendingQueueCount > 0 && (
              <span className="text-[10px] font-bold text-amber-300 tabular-nums">
                ({pendingQueueCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerNotice(null);
              setActiveDrawer((d) => (d === 'manage' ? 'none' : 'manage'));
            }}
            aria-label={isHindi ? 'डेटाबेस रिकॉर्ड प्रबंधित करें' : 'Manage Database Records'}
            className={`min-h-[36px] px-2 rounded-xl border font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeDrawer === 'manage'
                ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-100'
                : 'border-[var(--acc-border)] bg-[var(--acc-card)]/60 text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isHindi ? 'रिकॉर्ड्स' : 'Records'}</span>
          </button>
        </div>
      </header>

      {/* Interrupted Bulk Import Resume Strip (if checkpoint saved on device) */}
      {pendingCheckpoint && !isImporting && (
        <div className="shrink-0 bg-amber-500/12 border-b border-amber-400/30 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200 min-w-0">
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {isHindi
                ? `अधूरा इम्पोर्ट मिला (${pendingCheckpoint.sourceName}): ${pendingCheckpoint.committedCount}/${pendingCheckpoint.totalUnique} सेव हुए`
                : `Incomplete import (${pendingCheckpoint.sourceName}): ${pendingCheckpoint.committedCount}/${pendingCheckpoint.totalUnique} saved`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void executeCheckpointSave(pendingCheckpoint)}
              className="min-h-[36px] px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isHindi ? 'यहीं से Resume करें' : 'Resume Save'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void clearImportCheckpoint();
                setPendingCheckpoint(null);
              }}
              className="min-h-[36px] px-2.5 rounded-lg border border-amber-400/30 text-amber-200 hover:bg-amber-500/15 cursor-pointer"
            >
              {isHindi ? 'छोड़ें' : 'Discard'}
            </button>
          </div>
        </div>
      )}

      {/* Main Conversational Chat Stream */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4">
        <div className="max-w-4xl mx-auto space-y-5">
          {chatMessages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-sm bg-sky-500/18 border border-sky-400/30 px-4 py-3 text-sm text-[var(--acc-text)] whitespace-pre-wrap break-words leading-relaxed">
                    {msg.text}
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex items-start gap-3">
                <span className="w-8 h-8 mt-0.5 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-sky-300 shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>

                <div className="flex-1 min-w-0 space-y-3">
                  <p
                    className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      msg.isError ? 'text-rose-300' : 'text-[var(--acc-text)]'
                    }`}
                  >
                    {msg.text}
                  </p>

                  {msg.meta && (
                    <p className="text-[11px] text-sky-300/85 font-medium">{msg.meta}</p>
                  )}

                  {/* Quick Sample Fill + How-to-Train Guide on Welcome Card */}
                  {msg.id === 'welcome_train' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setComposerMode('train');
                            setComposerText(SAMPLE_QA_PASTE);
                          }}
                          className="min-h-[40px] px-3 rounded-xl border border-sky-400/35 bg-sky-500/12 hover:bg-sky-500/20 text-xs font-medium text-sky-200 cursor-pointer"
                        >
                          {isHindi ? 'उदाहरण भरें (question = answer)' : 'Insert Sample (question = answer)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-[40px] px-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] text-xs font-medium text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isHindi ? 'फ़ाइल अपलोड करें (TXT/CSV/JSON/PDF/DOCX)' : 'Upload Bulk File'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowGuide((g) => !g)}
                          className="min-h-[40px] px-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] hover:bg-[var(--acc-secondary)] text-xs font-medium text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
                        >
                          {showGuide
                            ? isHindi
                              ? 'गाइड छुपाएँ'
                              : 'Hide Guide'
                            : isHindi
                              ? 'कैसे सिखाएँ? (Guide)'
                              : 'How to Train?'}
                        </button>
                      </div>

                      {showGuide && (
                        <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)]/90 p-3.5 text-xs space-y-2 leading-relaxed">
                          <p className="font-semibold text-sky-200">
                            {isHindi
                              ? 'AI को एक बार में बहुत सारा डेटा सिखाने का सबसे आसान तरीका:'
                              : 'How to train thousands of Q&A pairs at once:'}
                          </p>
                          <ol className="list-decimal list-inside space-y-1 text-[var(--acc-muted)]">
                            <li>
                              {isHindi ? (
                                <>
                                  हर लाइन में <span className="text-[var(--acc-text)] font-semibold">सवाल = जवाब</span>{' '}
                                  (या <span className="text-[var(--acc-text)] font-semibold">question = answer</span>) लिखकर नीचे बॉक्स में पेस्ट करें।
                                </>
                              ) : (
                                <>
                                  Write one pair per line as <span className="text-[var(--acc-text)] font-semibold">question = answer</span> and paste below.
                                </>
                              )}
                            </li>
                            <li>
                              {isHindi
                                ? 'हज़ारों–लाखों लाइन एक साथ पेस्ट करने के बाद Send दबाएँ → प्रिव्यू में "Firebase में सेव करें" चुनें।'
                                : 'Press Send to preview new entries, then click Save to Firebase to store permanently.'}
                            </li>
                            <li>
                              {isHindi
                                ? 'बड़ी फ़ाइल (TXT, CSV, JSON, PDF, DOCX) सीधे + आइकन से अपलोड करें; डुप्लिकेट अपने आप हट जाएंगे।'
                                : 'For huge files, attach TXT, CSV, JSON, PDF, or DOCX using +; duplicates are skipped automatically.'}
                            </li>
                          </ol>
                          <pre className="rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] px-3 py-2 text-[11px] text-emerald-200 overflow-x-auto whitespace-pre-wrap">
{`What is your favourite colour = Red
भारत के प्रधानमंत्री कौन हैं? = नरेंद्र मोदी
कोचिंग कहाँ स्थित है? = रामौली, दरभंगा, बिहार`}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline Staging Preview & Confirm Save Card */}
                  {msg.staging && (
                    <div className="rounded-2xl border border-indigo-400/35 bg-[var(--acc-card)] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-sky-200">{msg.staging.sourceName}</p>
                          <p className="text-[11px] text-[var(--acc-muted)] tabular-nums">
                            {msg.staging.unique.length} {isHindi ? 'नए रिकॉर्ड' : 'new unique'} •{' '}
                            {msg.staging.duplicates} {isHindi ? 'डुप्लिकेट छोड़े गए' : 'duplicates skipped'}
                          </p>
                        </div>

                        {msg.staging.status === 'pending_confirm' && (
                          <select
                            value={msg.staging.category}
                            onChange={(e) => handleUpdateStagingCategory(msg.id, e.target.value)}
                            aria-label={isHindi ? 'श्रेणी चुनें' : 'Select category'}
                            className="h-9 px-2.5 rounded-lg bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)]"
                          >
                            {KNOWLEDGE_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {msg.staging.status === 'pending_confirm' && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isImporting}
                            onClick={() => handleConfirmStagingBatch(msg.id, msg.staging!)}
                            className="min-h-[44px] flex-1 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {isHindi
                                ? `${msg.staging.unique.length} रिकॉर्ड Firebase में सेव करें`
                                : `Save ${msg.staging.unique.length} Records to Firebase`}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelStagingBatch(msg.id)}
                            className="min-h-[44px] px-4 rounded-xl border border-[var(--acc-border)] text-xs text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
                          >
                            {isHindi ? 'रद्द करें' : 'Cancel'}
                          </button>
                        </div>
                      )}

                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {msg.staging.unique.slice(0, 5).map((item, idx) => (
                          <div
                            key={item.id}
                            className="rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] p-2.5 text-xs space-y-1"
                          >
                            <p className="font-semibold text-sky-200">
                              {idx + 1}. {item.questionText}
                            </p>
                            <p className="text-[var(--acc-muted)] line-clamp-2">{item.answerText}</p>
                          </div>
                        ))}
                        {msg.staging.unique.length > 5 && (
                          <p className="text-[11px] text-[var(--acc-muted)] text-center">
                            +{msg.staging.unique.length - 5}{' '}
                            {isHindi ? 'और रिकॉर्ड सेव के लिए तैयार हैं' : 'more records ready'}
                          </p>
                        )}
                      </div>

                      {msg.staging.status !== 'pending_confirm' && (
                        <p className="text-[11px] text-emerald-300 font-medium">
                          {msg.staging.status === 'done'
                            ? isHindi
                              ? 'पुष्टि की गई — प्रोसेस शुरू हो गया।'
                              : 'Confirmed — batch processing started.'
                            : isHindi
                              ? 'रद्द किया गया।'
                              : 'Cancelled.'}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Inline Live Chunk Progress + Real Firestore Verification Card */}
                  {msg.progress && (
                    <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--acc-text)]">
                          {msg.progress.status === 'running'
                            ? isHindi
                              ? `बैच ${msg.progress.currentBatch}/${msg.progress.totalBatches} अपलोड हो रहा है...`
                              : `Uploading batch ${msg.progress.currentBatch}/${msg.progress.totalBatches}...`
                            : msg.progress.status === 'completed'
                              ? isHindi
                                ? 'स्थायी रूप से सेव और सत्यापित'
                                : 'Saved & Verified in Firestore'
                              : msg.progress.status === 'paused'
                                ? isHindi
                                  ? 'रोका गया (चेकपॉइंट सुरक्षित)'
                                  : 'Paused (Checkpoint Saved)'
                                : isHindi
                                  ? 'त्रुटि पर रुका (Resume उपलब्ध)'
                                  : 'Stopped on Error (Resume Ready)'}
                        </span>
                        <span className="text-sky-300 font-semibold tabular-nums">
                          {msg.progress.committedCount}/{msg.progress.totalUnique} ({msg.progress.percent}%)
                        </span>
                      </div>

                      <div className="w-full h-2 rounded-full bg-[var(--acc-bg)] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            msg.progress.status === 'completed'
                              ? 'bg-emerald-400'
                              : msg.progress.status === 'failed'
                                ? 'bg-rose-400'
                                : 'bg-sky-400'
                          }`}
                          style={{ width: `${msg.progress.percent}%` }}
                        />
                      </div>

                      {msg.progress.status === 'running' && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              pauseRequestedRef.current = true;
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-amber-400/40 text-amber-200 hover:bg-amber-500/15 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pause className="w-3.5 h-3.5" />
                            <span>{isHindi ? 'इम्पोर्ट रोकें (Pause)' : 'Pause Import'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={chatEndRef} className="h-2" />
        </div>
      </main>

      {/* Bottom ChatGPT-Style Composer */}
      <footer className="shrink-0 border-t border-[var(--acc-border)] bg-[var(--acc-bg)]/95 backdrop-blur-md px-3 sm:px-6 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto space-y-2">
          {/* Compact Control Row: Mode Switch + Default Category */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1 bg-[var(--acc-card)] border border-[var(--acc-border)] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setComposerMode('train')}
                className={`min-h-[36px] px-3 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer ${
                  composerMode === 'train'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isHindi ? 'डेटा सिखाएँ (Bulk Q&A)' : 'Train Data'}</span>
              </button>
              <button
                type="button"
                onClick={() => setComposerMode('test')}
                className={`min-h-[36px] px-3 rounded-lg font-medium flex items-center gap-1.5 cursor-pointer ${
                  composerMode === 'test'
                    ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>{isHindi ? 'AI जाँचें (Test)' : 'Test AI'}</span>
              </button>
            </div>

            {composerMode === 'train' && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--acc-muted)] hidden sm:inline">
                  {isHindi ? 'श्रेणी:' : 'Category:'}
                </span>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  aria-label={isHindi ? 'डिफ़ॉल्ट श्रेणी' : 'Default Category'}
                  className="h-9 px-2.5 rounded-xl bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)]"
                >
                  {KNOWLEDGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.json,.jsonl,.ndjson,.csv,.txt,.md,.docx"
            onChange={handleFileUpload}
            className="hidden"
          />

          <form
            onSubmit={handleSendComposer}
            className="flex items-end gap-2 rounded-2xl bg-[var(--acc-card)] border border-[var(--acc-border)] focus-within:border-sky-400/60 px-2.5 py-2 shadow-lg"
          >
            <button
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              aria-label={isHindi ? 'फ़ाइल अपलोड करें (JSON, CSV, TXT, PDF, DOCX)' : 'Upload File'}
              title={isHindi ? 'JSON, JSONL, CSV, TXT, PDF, DOCX फ़ाइल चुनें' : 'Attach JSON, JSONL, CSV, TXT, PDF, DOCX'}
              className="min-w-[44px] min-h-[44px] rounded-xl text-[var(--acc-muted)] hover:text-sky-300 hover:bg-[var(--acc-secondary)]/80 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <textarea
              rows={composerMode === 'train' ? 2 : 1}
              value={composerText}
              disabled={isImporting}
              onChange={(e) => setComposerText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && composerMode === 'test') {
                  e.preventDefault();
                  void handleSendComposer();
                }
              }}
              placeholder={
                composerMode === 'test'
                  ? isHindi
                    ? 'कोई भी सवाल पूछकर AI का उत्तर जाँचें (जैसे: भारत के PM कौन हैं?)...'
                    : 'Ask any paraphrased, Hindi, or English test question...'
                  : isHindi
                    ? 'हज़ारों "सवाल = जवाब" (question = answer) एक साथ यहाँ पेस्ट करें, या + दबाकर फ़ाइल चुनें...'
                    : 'Paste thousands of "question = answer" lines here, or tap + to attach a file...'
              }
              className="flex-1 bg-transparent text-sm leading-6 text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] max-h-40 resize-y py-1.5 focus:outline-none disabled:opacity-50"
            />

            <button
              type="submit"
              disabled={!composerText.trim() || isImporting}
              aria-label={isHindi ? 'भेजें' : 'Send'}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-35 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          </form>
        </div>
      </footer>

      {/* ==================== SLIDE-OVER DRAWER: MANAGE RECORDS / BACKUP ==================== */}
      {activeDrawer === 'manage' && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-end"
          onClick={() => setActiveDrawer('none')}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl h-full bg-[var(--acc-card)] border-l border-[var(--acc-border)] flex flex-col shadow-2xl"
          >
            <div className="h-14 px-4 border-b border-[var(--acc-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Database className="w-4 h-4 text-sky-300 shrink-0" />
                <h2 className="font-display text-sm font-semibold truncate">
                  {isHindi
                    ? `डेटाबेस रिकॉर्ड (${knowledgeBase.length})`
                    : `Database Records (${knowledgeBase.length})`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                aria-label="Close drawer"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {drawerNotice && (
                <div
                  role="status"
                  className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
                    drawerNotice.type === 'ok'
                      ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                      : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                  }`}
                >
                  {drawerNotice.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{drawerNotice.text}</span>
                </div>
              )}

              {/* Search + Filter + Cloud Sync */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-6 relative">
                  <Search className="w-4 h-4 text-[var(--acc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isHindi ? 'रिकॉर्ड खोजें...' : 'Search records...'}
                    className="w-full h-11 pl-9 pr-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs"
                  />
                </div>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="sm:col-span-3 h-11 px-2.5 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs"
                >
                  <option value="ALL">{isHindi ? 'सभी श्रेणियाँ' : 'All Categories'}</option>
                  {KNOWLEDGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void handleRefreshCloud()}
                  className="sm:col-span-3 h-11 px-3 rounded-xl border border-[var(--acc-border)] hover:bg-[var(--acc-secondary)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{isHindi ? 'क्लाउड सिंक' : 'Cloud Sync'}</span>
                </button>
              </div>

              {/* Backup, Restore & Duplicate Cleanup */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json,.csv,.jsonl,.ndjson"
                  onChange={handleBackupRestoreSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `advice-ai-backup-${new Date().toISOString().slice(0, 10)}.json`,
                      exportKnowledgeAsJson(knowledgeBase),
                      'application/json',
                    )
                  }
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--acc-border)] text-xs flex items-center gap-1.5 cursor-pointer hover:bg-[var(--acc-secondary)]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON Backup</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `advice-ai-backup-${new Date().toISOString().slice(0, 10)}.csv`,
                      exportKnowledgeAsCsv(knowledgeBase),
                      'text/csv;charset=utf-8',
                    )
                  }
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--acc-border)] text-xs flex items-center gap-1.5 cursor-pointer hover:bg-[var(--acc-secondary)]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV Backup</span>
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="min-h-[40px] px-3 rounded-xl border border-indigo-400/35 bg-indigo-500/12 text-xs text-indigo-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isHindi ? 'बैकअप रीस्टोर' : 'Restore Backup'}</span>
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleCleanupDuplicates()}
                  className="min-h-[40px] px-3 rounded-xl border border-amber-400/35 bg-amber-500/12 text-xs text-amber-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isHindi ? 'डुप्लिकेट साफ़ करें' : 'Clean Duplicates'}</span>
                </button>
              </div>

              {/* Bulk Selection Toolbar */}
              {selectedIds.length > 0 && (
                <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-sky-200">
                    {selectedIds.length} {isHindi ? 'चयनित' : 'selected'}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={bulkCategory}
                      onChange={(e) => setBulkCategory(e.target.value)}
                      className="h-9 px-2 rounded-lg bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs"
                    >
                      {KNOWLEDGE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkCategoryApply()}
                      className="h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium cursor-pointer"
                    >
                      {isHindi ? 'श्रेणी बदलें' : 'Apply Category'}
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkDelete()}
                      className="h-9 px-3 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
                    >
                      {isHindi ? 'चयनित हटाएँ' : 'Delete Selected'}
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Record Editor Modal inside Drawer */}
              {editingRecord && (
                <form
                  onSubmit={handleSaveEditedRecord}
                  className="rounded-2xl border border-sky-400/40 bg-[var(--acc-bg)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-sky-200">
                      {isHindi ? 'रिकॉर्ड संपादित करें' : 'Edit Knowledge Record'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingRecord(null)}
                      className="text-xs text-[var(--acc-muted)] cursor-pointer"
                    >
                      {isHindi ? 'बंद करें' : 'Cancel'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editingRecord.questionText}
                    onChange={(e) =>
                      setEditingRecord((prev) => (prev ? { ...prev, questionText: e.target.value } : null))
                    }
                    placeholder={isHindi ? 'प्रश्न' : 'Question'}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs"
                  />
                  <textarea
                    rows={3}
                    value={editingRecord.answerText}
                    onChange={(e) =>
                      setEditingRecord((prev) => (prev ? { ...prev, answerText: e.target.value } : null))
                    }
                    placeholder={isHindi ? 'सटीक उत्तर' : 'Answer'}
                    className="w-full p-3 rounded-xl bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={editingRecord.category}
                      onChange={(e) =>
                        setEditingRecord((prev) => (prev ? { ...prev, category: e.target.value } : null))
                      }
                      className="h-10 px-3 rounded-xl bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs"
                    >
                      {KNOWLEDGE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={busyId === editingRecord.id}
                      className="flex-1 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold cursor-pointer"
                    >
                      {isHindi ? 'अपडेट सेव करें' : 'Save Update'}
                    </button>
                  </div>
                </form>
              )}

              {/* Records List (Capped to 150 rendered rows for silky 60fps scroll on massive DBs) */}
              <div className="space-y-2">
                {filteredItems.slice(0, 150).map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--acc-border)] bg-[var(--acc-bg)] p-3 flex items-start gap-2.5"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id],
                          )
                        }
                        aria-label={`Select ${item.questionText}`}
                        className="mt-1 w-4 h-4 accent-sky-500 cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-sky-200 break-words">
                          {item.questionText}
                        </p>
                        <p className="text-xs text-[var(--acc-muted)] line-clamp-3 whitespace-pre-wrap break-words">
                          {item.answerText}
                        </p>
                        <p className="text-[11px] text-[var(--acc-muted)]/80">
                          {item.category} • {item.sourceName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingRecord({
                              id: item.id,
                              questionText: item.questionText,
                              answerText: item.answerText,
                              category: item.category,
                              keywordsText: item.keywordsText,
                            })
                          }
                          aria-label={isHindi ? 'संपादित करें' : 'Edit'}
                          className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[var(--acc-secondary)] flex items-center justify-center text-[var(--acc-muted)] hover:text-sky-300 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleDelete(item.id)}
                          aria-label={isHindi ? 'हटाएँ' : 'Delete'}
                          className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-rose-500/15 flex items-center justify-center text-[var(--acc-muted)] hover:text-rose-400 cursor-pointer"
                        >
                          {busyId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {filteredItems.length > 150 && (
                  <p className="text-center text-xs text-[var(--acc-muted)] py-2">
                    {isHindi
                      ? `${filteredItems.length} में से पहले 150 परिणाम दिख रहे हैं। सटीक खोज के लिए ऊपर सर्च बॉक्स का उपयोग करें।`
                      : `Showing first 150 of ${filteredItems.length} matching records. Use search to narrow down.`}
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== SLIDE-OVER DRAWER: LEARNING QUEUE ==================== */}
      {activeDrawer === 'queue' && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-end"
          onClick={() => setActiveDrawer('none')}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl h-full bg-[var(--acc-card)] border-l border-[var(--acc-border)] flex flex-col shadow-2xl"
          >
            <div className="h-14 px-4 border-b border-[var(--acc-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Inbox className="w-4 h-4 text-sky-300 shrink-0" />
                <h2 className="font-display text-sm font-semibold truncate">
                  {isHindi
                    ? `लर्निंग क्यू (${pendingQueueCount} लंबित)`
                    : `Learning Queue (${pendingQueueCount} pending)`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                aria-label="Close drawer"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {drawerNotice && (
                <div
                  role="status"
                  className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
                    drawerNotice.type === 'ok'
                      ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                      : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                  }`}
                >
                  {drawerNotice.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{drawerNotice.text}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-[var(--acc-muted)]">
                <span>
                  {isHindi
                    ? 'Admin Password से अनलॉक — केवल स्वीकृत Admin प्रविष्टियाँ'
                    : 'Unlocked with Admin Password'}
                </span>
                <button
                  type="button"
                  disabled={queueLoading}
                  onClick={() => void refreshQueue()}
                  className="px-2.5 py-1 rounded-lg border border-[var(--acc-border)] text-[var(--acc-text)] cursor-pointer"
                >
                  {queueLoading ? 'Syncing...' : isHindi ? 'रिफ्रेश' : 'Refresh'}
                </button>
              </div>

              <div className="flex gap-1.5">
                {(['pending', 'approved', 'rejected'] as LearningQueueStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setQueueFilter(st)}
                    className={`h-9 px-3 rounded-xl text-xs font-medium cursor-pointer ${
                      queueFilter === st
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                        : 'border border-[var(--acc-border)] text-[var(--acc-muted)]'
                    }`}
                  >
                    {st === 'pending'
                      ? isHindi
                        ? 'लंबित'
                        : 'Pending'
                      : st === 'approved'
                        ? isHindi
                          ? 'स्वीकृत'
                          : 'Approved'
                        : isHindi
                          ? 'अस्वीकृत'
                          : 'Rejected'}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {filteredQueueItems.length === 0 ? (
                  <p className="text-center text-xs text-[var(--acc-muted)] py-8">
                    {isHindi ? 'इस श्रेणी में कोई सुझाव नहीं है।' : 'No items in this view.'}
                  </p>
                ) : (
                  filteredQueueItems.map((item) => {
                    const isEditing = editingQueueId === item.id;
                    const busy = queueBusyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[var(--acc-border)] bg-[var(--acc-bg)] p-3 space-y-2.5"
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={editQText}
                              onChange={(e) => setEditQText(e.target.value)}
                              className="w-full h-9 px-3 rounded-lg bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs"
                            />
                            <textarea
                              rows={2}
                              value={editAText}
                              onChange={(e) => setEditAText(e.target.value)}
                              placeholder={isHindi ? 'सटीक उत्तर लिखें...' : 'Enter verified answer...'}
                              className="w-full p-2.5 rounded-lg bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs"
                            />
                            <select
                              value={editQCat}
                              onChange={(e) => setEditQCat(e.target.value)}
                              className="h-9 px-2.5 rounded-lg bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs"
                            >
                              {KNOWLEDGE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <>
                            <p className="text-xs font-semibold text-sky-200">{item.candidateQuestion}</p>
                            {item.candidateAnswer && (
                              <p className="text-xs text-[var(--acc-muted)]">{item.candidateAnswer}</p>
                            )}
                            <p className="text-[11px] text-[var(--acc-muted)]/80">
                              {item.category} • {item.language.toUpperCase()}
                            </p>
                          </>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApproveQueueItem(item)}
                            className="h-8 px-3 rounded-lg bg-emerald-500/85 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isHindi ? 'सेव व स्वीकृत' : 'Approve & Publish'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              isEditing ? setEditingQueueId(null) : startEditQueueItem(item)
                            }
                            className="h-8 px-3 rounded-lg border border-[var(--acc-border)] text-xs cursor-pointer"
                          >
                            {isEditing ? (isHindi ? 'बंद' : 'Cancel') : isHindi ? 'संपादित' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRejectQueueItem(item)}
                            className="h-8 px-3 rounded-lg border border-amber-400/35 text-amber-200 text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{isHindi ? 'अस्वीकार' : 'Reject'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteQueueItem(item)}
                            className="h-8 px-2.5 rounded-lg border border-rose-400/35 text-rose-300 text-xs cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

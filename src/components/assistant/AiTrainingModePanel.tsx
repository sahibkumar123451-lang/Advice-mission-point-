import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  FileText,
  FlaskConical,
  Inbox,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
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
  chunkKnowledgeText,
  deduplicateKnowledgeItems,
  deleteCachedAiKnowledge,
  exportKnowledgeAsCsv,
  exportKnowledgeAsJson,
  extractPdfTextFromFile,
  findDuplicateKnowledgeIds,
  parseBackupRestoreDataset,
  parseCsvDataset,
  parseDirectBulkText,
  parseJsonDataset,
  parseJsonlDataset,
  saveCachedAiKnowledgeBulk,
  type AiKnowledgeContentType,
  type CloudAiKnowledgeItem,
} from '../../utils/aiKnowledgeStore';
import {
  formatLockoutCountdown,
  loginAdminWithGoogle,
  loginAdminWithPasscode,
} from '../../utils/adminSessionClient';
import {
  approveLearningCandidateToKnowledgeCloud,
  batchDeleteAiKnowledgeToCloud,
  batchSaveAiKnowledgeToCloud,
  batchUpdateCategoryAiKnowledgeToCloud,
  deleteAiKnowledgeItemFromCloud,
  deleteAiLearningQueueItemFromCloud,
  getSignedInAdminQueueEmail,
  loadAiKnowledgeBaseFromCloud,
  loadAiLearningQueueFromCloud,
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

type TrainerTab = 'add' | 'queue' | 'import' | 'manage' | 'test';

interface AiTrainingModePanelProps {
  isHindi: boolean;
  siteData: SiteData;
  adminProofHash: string | null;
  knowledgeBase: CloudAiKnowledgeItem[];
  learnedFacts: LearnedFact[];
  onKnowledgeChange: (items: CloudAiKnowledgeItem[]) => void;
  onAdminAuthenticated: (proofHash: string) => void;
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

export function AiTrainingModePanel({
  isHindi,
  siteData,
  adminProofHash,
  knowledgeBase,
  learnedFacts,
  onKnowledgeChange,
  onAdminAuthenticated,
  onExit,
}: AiTrainingModePanelProps) {
  const [passcode, setPasscode] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [lockUntil, setLockUntil] = useState<number | null>(null);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);

  const [tab, setTab] = useState<TrainerTab>('add');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add / Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<AiKnowledgeContentType>('qa');
  const [questionText, setQuestionText] = useState('');
  const [answerText, setAnswerText] = useState('');
  const [category, setCategory] = useState<string>('Coaching');
  const [keywordsText, setKeywordsText] = useState('');
  const [savingOne, setSavingOne] = useState(false);

  // Import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [importCategory, setImportCategory] = useState<string>('Document');
  const [bulkDirectText, setBulkDirectText] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importProgress, setImportProgress] = useState<string>('');
  const [importPreview, setImportPreview] = useState<{
    fileName: string;
    unique: CloudAiKnowledgeItem[];
    duplicates: number;
  } | null>(null);

  // Manage / Search / Bulk state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState<string>('Coaching');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Test AI state
  const [testQuestion, setTestQuestion] = useState('');
  const [testLang, setTestLang] = useState<AssistantLang>('hi');
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{ text: string; source: string } | null>(null);

  // Learning Queue review state
  const [queueItems, setQueueItems] = useState<AiLearningQueueItem[]>(() =>
    loadLocalLearningQueue(),
  );
  const [queueFilter, setQueueFilter] = useState<LearningQueueStatus>('pending');
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueNeedsGoogle, setQueueNeedsGoogle] = useState(
    () => !getSignedInAdminQueueEmail(),
  );
  const [queueAdminEmail, setQueueAdminEmail] = useState<string | null>(() =>
    getSignedInAdminQueueEmail(),
  );
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [queueBusyId, setQueueBusyId] = useState<string | null>(null);
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null);
  const [editQText, setEditQText] = useState('');
  const [editAText, setEditAText] = useState('');
  const [editQCat, setEditQCat] = useState('General');

  const pendingQueueCount = useMemo(
    () => queueItems.filter((x) => x.status === 'pending').length,
    [queueItems],
  );

  const filteredQueueItems = useMemo(
    () => queueItems.filter((x) => x.status === queueFilter),
    [queueFilter, queueItems],
  );

  const refreshQueue = useCallback(async () => {
    setQueueLoading(true);
    try {
      const local = loadLocalLearningQueue();
      const cloudRes = await loadAiLearningQueueFromCloud(150);
      setQueueNeedsGoogle(cloudRes.requiresGoogleAuth);
      setQueueAdminEmail(getSignedInAdminQueueEmail());
      setQueueItems(mergeLearningQueueLists(cloudRes.items, local));
    } finally {
      setQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminProofHash) {
      void refreshQueue();
    }
  }, [adminProofHash, refreshQueue]);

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

  useEffect(() => {
    if (!lockUntil) {
      setLockSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((lockUntil - Date.now()) / 1000));
      setLockSecondsLeft(rem);
      if (rem === 0) {
        setLockUntil(null);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lockUntil]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = passcode.trim();
    if (!clean || authLoading || lockSecondsLeft > 0) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await loginAdminWithPasscode(clean);
      if (res.ok && res.proofHash) {
        setPasscode('');
        setLockUntil(null);
        onAdminAuthenticated(res.proofHash);
      } else {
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

  const handleGoogleAdminUnlock = async () => {
    if (authLoading || googleSigningIn) return;
    setGoogleSigningIn(true);
    setAuthError('');
    try {
      const res = await loginAdminWithGoogle();
      if (res.ok && res.proofHash) {
        setQueueAdminEmail(res.email || getSignedInAdminQueueEmail());
        setQueueNeedsGoogle(false);
        onAdminAuthenticated(res.proofHash);
      } else {
        if (res.rateLimited && (res.lockedUntil || res.retryAfterSeconds)) {
          setLockUntil(res.lockedUntil || Date.now() + (res.retryAfterSeconds || 900) * 1000);
        }
        setAuthError(
          res.error || (isHindi ? 'Google एडमिन साइन-इन असफल रहा।' : 'Google Admin verification failed.'),
        );
      }
    } finally {
      setGoogleSigningIn(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setQuestionText('');
    setAnswerText('');
    setKeywordsText('');
    setEntryType('qa');
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminProofHash || savingOne) return;
    setStatusMsg(null);

    const ans = answerText.trim();
    const q = questionText.trim();
    if (ans.length < 2) {
      setStatusMsg({
        type: 'err',
        text: isHindi ? 'कृपया उत्तर या जानकारी कम से कम 2 अक्षर लिखें।' : 'Please enter at least 2 characters for the answer/knowledge.',
      });
      return;
    }

    const candidate = buildKnowledgeItem({
      id: editingId || undefined,
      questionText: q || ans.split(/\s+/).slice(0, 8).join(' '),
      answerText: ans,
      category,
      keywordsText,
      sourceName: editingId ? 'Edited (Admin)' : 'Manual',
      contentType: entryType,
    });

    // Duplicate detection on new records only
    if (!editingId) {
      const { duplicates } = deduplicateKnowledgeItems([candidate], knowledgeBase);
      if (duplicates > 0) {
        setStatusMsg({
          type: 'err',
          text: isHindi
            ? 'यह जानकारी पहले से ही डेटाबेस में मौजूद है (डुप्लिकेट)।'
            : 'This entry already exists in the database (duplicate detected).',
        });
        return;
      }
    }

    setSavingOne(true);
    try {
      const res = await saveAiKnowledgeItemToCloud(candidate, adminProofHash, Boolean(editingId));
      if (!res.ok || !res.item) {
        setStatusMsg({
          type: 'err',
          text: res.error || (isHindi ? 'डेटाबेस में सेव नहीं हो सका।' : 'Could not save to database.'),
        });
        return;
      }

      // Confirmed saved in Firestore -> update IndexedDB cache & React state!
      const savedItem = res.item;
      await saveCachedAiKnowledgeBulk([savedItem]);
      const nextList = [savedItem, ...knowledgeBase.filter((x) => x.id !== savedItem.id)];
      onKnowledgeChange(nextList);

      setStatusMsg({
        type: 'ok',
        text: editingId
          ? isHindi
            ? 'डेटाबेस में बदलाव सुरक्षित रूप से अपडेट हो गया।'
            : 'Record updated in the Cloud Database.'
          : isHindi
            ? 'जानकारी सफलतापूर्वक डेटाबेस में स्थायी रूप से सेव हो गई।'
            : 'Knowledge saved permanently to the Cloud Database.',
      });
      resetForm();
    } finally {
      setSavingOne(false);
    }
  };

  const handleStartEdit = (item: CloudAiKnowledgeItem) => {
    setEditingId(item.id);
    setEntryType(item.contentType);
    setQuestionText(item.questionText);
    setAnswerText(item.answerText);
    setCategory(item.category || 'Coaching');
    setKeywordsText(item.keywordsText || '');
    setStatusMsg(null);
    setTab('add');
  };

  const handleDelete = async (id: string) => {
    if (!adminProofHash || busyId) return;
    setBusyId(id);
    setStatusMsg(null);
    try {
      const res = await deleteAiKnowledgeItemFromCloud(id, adminProofHash);
      if (!res.ok) {
        setStatusMsg({
          type: 'err',
          text: res.error || (isHindi ? 'डेटाबेस से हटाया नहीं जा सका।' : 'Could not delete from database.'),
        });
        return;
      }
      await deleteCachedAiKnowledge(id);
      onKnowledgeChange(knowledgeBase.filter((x) => x.id !== id));
      setStatusMsg({
        type: 'ok',
        text: isHindi ? 'जानकारी डेटाबेस से स्थायी रूप से हटा दी गई।' : 'Record permanently deleted from the database.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRefreshCloud = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const rows = await loadAiKnowledgeBaseFromCloud(5000);
      if (rows.length > 0) {
        await saveCachedAiKnowledgeBulk(rows);
        onKnowledgeChange(rows);
        setSelectedIds([]);
        setStatusMsg({
          type: 'ok',
          text: isHindi ? `${rows.length} रिकॉर्ड डेटाबेस से लोड हो गए।` : `Synced ${rows.length} records from Cloud Database.`,
        });
      }
    } finally {
      setRefreshing(false);
    }
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBulkCategoryApply = async () => {
    if (!adminProofHash || selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    setStatusMsg(null);
    try {
      const res = await batchUpdateCategoryAiKnowledgeToCloud(selectedIds, bulkCategory, adminProofHash);
      if (res.updated === 0) {
        setStatusMsg({
          type: 'err',
          text: res.error || (isHindi ? 'श्रेणी अपडेट नहीं हो सकी।' : 'Could not update category.'),
        });
        return;
      }
      const idSet = new Set(selectedIds);
      const nowIso = new Date().toISOString();
      const updatedItems = knowledgeBase.map((item) =>
        idSet.has(item.id) ? { ...item, category: bulkCategory, updatedAt: nowIso } : item,
      );
      await saveCachedAiKnowledgeBulk(updatedItems.filter((item) => idSet.has(item.id)));
      onKnowledgeChange(updatedItems);
      setSelectedIds([]);
      setStatusMsg({
        type: 'ok',
        text: isHindi
          ? `${res.updated} रिकॉर्ड की श्रेणी "${bulkCategory}" कर दी गई।`
          : `Updated category to "${bulkCategory}" for ${res.updated} records.`,
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!adminProofHash || selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    setStatusMsg(null);
    try {
      const res = await batchDeleteAiKnowledgeToCloud(selectedIds, adminProofHash);
      if (res.deleted === 0) {
        setStatusMsg({
          type: 'err',
          text: res.error || (isHindi ? 'चयनित रिकॉर्ड हटाए नहीं जा सके।' : 'Could not delete selected records.'),
        });
        return;
      }
      const idSet = new Set(selectedIds);
      for (const id of selectedIds) {
        await deleteCachedAiKnowledge(id);
      }
      onKnowledgeChange(knowledgeBase.filter((item) => !idSet.has(item.id)));
      setSelectedIds([]);
      setStatusMsg({
        type: 'ok',
        text: isHindi
          ? `${res.deleted} रिकॉर्ड डेटाबेस से हटा दिए गए।`
          : `Deleted ${res.deleted} records permanently from database.`,
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCleanupDuplicates = async () => {
    if (!adminProofHash || bulkBusy) return;
    const dupIds = findDuplicateKnowledgeIds(knowledgeBase);
    if (dupIds.length === 0) {
      setStatusMsg({
        type: 'ok',
        text: isHindi ? 'कोई डुप्लिकेट रिकॉर्ड नहीं मिला।' : 'No duplicate records found.',
      });
      return;
    }
    setBulkBusy(true);
    setStatusMsg(null);
    try {
      const res = await batchDeleteAiKnowledgeToCloud(dupIds, adminProofHash);
      if (res.deleted === 0) {
        setStatusMsg({
          type: 'err',
          text: res.error || (isHindi ? 'डुप्लिकेट हटाए नहीं जा सके।' : 'Could not delete duplicate records.'),
        });
        return;
      }
      const dupSet = new Set(dupIds);
      for (const id of dupIds) {
        await deleteCachedAiKnowledge(id);
      }
      onKnowledgeChange(knowledgeBase.filter((item) => !dupSet.has(item.id)));
      setSelectedIds((prev) => prev.filter((id) => !dupSet.has(id)));
      setStatusMsg({
        type: 'ok',
        text: isHindi
          ? `${res.deleted} डुप्लिकेट रिकॉर्ड सफलतापूर्वक साफ़ कर दिए गए।`
          : `Cleaned up ${res.deleted} duplicate records.`,
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDirectBulkParse = () => {
    if (!bulkDirectText.trim() || importBusy) return;
    setStatusMsg(null);
    const parsed = parseDirectBulkText(bulkDirectText, 'Direct Bulk Text', importCategory);
    if (parsed.length === 0) {
      setStatusMsg({
        type: 'err',
        text: isHindi
          ? 'टेक्स्ट से कोई वैध प्रश्न/उत्तर या ज्ञान नहीं मिला।'
          : 'No valid entries found in the pasted text.',
      });
      return;
    }
    const { unique, duplicates } = deduplicateKnowledgeItems(parsed, knowledgeBase);
    setImportPreview({
      fileName: isHindi ? 'सीधा बल्क टेक्स्ट' : 'Direct Bulk Text',
      unique,
      duplicates,
    });
  };

  const handleBackupRestoreSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMsg(null);
    setImportPreview(null);
    setImportBusy(true);
    try {
      const text = await file.text();
      const parsed = parseBackupRestoreDataset(text, file.name, importCategory);
      if (parsed.length === 0) {
        setStatusMsg({
          type: 'err',
          text: isHindi ? 'बैकअप फ़ाइल में कोई वैध डेटा नहीं मिला।' : 'No valid backup records found in this file.',
        });
        return;
      }
      const { unique, duplicates } = deduplicateKnowledgeItems(parsed, knowledgeBase);
      setImportPreview({
        fileName: `${file.name} (Restore)`,
        unique,
        duplicates,
      });
    } catch {
      setStatusMsg({
        type: 'err',
        text: isHindi ? 'बैकअप फ़ाइल पढ़ने में त्रुटि हुई।' : 'Could not parse backup file.',
      });
    } finally {
      setImportBusy(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMsg(null);
    setImportPreview(null);
    setImportBusy(true);
    setImportProgress(isHindi ? 'फ़ाइल पढ़ी जा रही है...' : 'Parsing file...');

    try {
      const lower = file.name.toLowerCase();
      let parsed: CloudAiKnowledgeItem[] = [];

      if (lower.endsWith('.pdf')) {
        const text = await extractPdfTextFromFile(file);
        if (!text || text.trim().length < 10) {
          setStatusMsg({
            type: 'err',
            text: isHindi
              ? 'इस PDF में पढ़ा जाने वाला टेक्स्ट नहीं मिला (शायद यह स्कैन की हुई इमेज PDF है)।'
              : 'No readable text found in this PDF (it may be a scanned image PDF).',
          });
          return;
        }
        parsed = chunkKnowledgeText(text, file.name, importCategory, 'pdf', 1000);
      } else if (lower.endsWith('.json')) {
        const text = await file.text();
        parsed = parseJsonDataset(text, file.name, importCategory);
      } else if (lower.endsWith('.jsonl') || lower.endsWith('.ndjson')) {
        const text = await file.text();
        parsed = parseJsonlDataset(text, file.name, importCategory);
      } else if (lower.endsWith('.csv')) {
        const text = await file.text();
        parsed = parseCsvDataset(text, file.name, importCategory);
      } else if (lower.endsWith('.txt') || lower.endsWith('.md')) {
        const text = await file.text();
        parsed = chunkKnowledgeText(text, file.name, importCategory, 'knowledge', 1000);
      } else {
        setStatusMsg({
          type: 'err',
          text: isHindi
            ? 'कृपया केवल PDF, JSON, JSONL, CSV, TXT या MD फ़ाइल चुनें।'
            : 'Please upload a PDF, JSON, JSONL, CSV, TXT, or MD file.',
        });
        return;
      }

      if (parsed.length === 0) {
        setStatusMsg({
          type: 'err',
          text: isHindi ? 'फ़ाइल में कोई वैध जानकारी नहीं मिली।' : 'No valid entries found in this file.',
        });
        return;
      }

      const { unique, duplicates } = deduplicateKnowledgeItems(parsed, knowledgeBase);
      setImportPreview({ fileName: file.name, unique, duplicates });
    } catch {
      setStatusMsg({
        type: 'err',
        text: isHindi ? 'फ़ाइल पढ़ने में दिक्कत आई। कृपया फ़ॉर्मेट जाँच लें।' : 'Could not parse file. Please verify its format.',
      });
    } finally {
      setImportBusy(false);
      setImportProgress('');
    }
  };

  const handleConfirmImport = async () => {
    if (!adminProofHash || !importPreview || importPreview.unique.length === 0 || importBusy) return;
    setImportBusy(true);
    setStatusMsg(null);
    const total = importPreview.unique.length;

    try {
      const res = await batchSaveAiKnowledgeToCloud(
        importPreview.unique,
        adminProofHash,
        (savedCount, tot) => {
          setImportProgress(
            isHindi ? `सेव हो रहा है: ${savedCount}/${tot}...` : `Saving to database: ${savedCount}/${tot}...`,
          );
        },
      );

      if (res.saved === 0) {
        setStatusMsg({
          type: 'err',
          text: res.error || (isHindi ? 'डेटाबेस में सेव नहीं हो सका।' : 'Could not save imported items to database.'),
        });
        return;
      }

      const savedSlice = importPreview.unique.slice(0, res.saved);
      await saveCachedAiKnowledgeBulk(savedSlice);
      onKnowledgeChange([...savedSlice, ...knowledgeBase]);
      setImportPreview(null);
      setBulkDirectText('');
      setStatusMsg({
        type: 'ok',
        text: isHindi
          ? `${res.saved} नई जानकारियाँ डेटाबेस में स्थायी रूप से सेव हो गईं${res.failed > 0 ? ` (${res.failed} विफल)` : ''}।`
          : `Saved ${res.saved} records permanently to Cloud Database${res.failed > 0 ? ` (${res.failed} failed)` : ''}.`,
      });
    } finally {
      setImportBusy(false);
      setImportProgress('');
    }
  };

  const handleTestAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = testQuestion.trim();
    if (!q || testLoading) return;
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await processAssistantQuery(q, {
        siteData,
        preferredLanguage: testLang,
        knowledgeBase,
        context: {
          responseLanguage: testLang,
          learnedFacts,
        },
      });
      setTestResult({
        text: res.text,
        source: res.matchedSource || res.topicId || res.kind,
      });
    } finally {
      setTestLoading(false);
    }
  };

  const handleGoogleSignInForQueue = async () => {
    if (googleSigningIn) return;
    setGoogleSigningIn(true);
    setStatusMsg(null);
    try {
      const res = await signInAdminWithGoogleForQueue();
      if (!res.ok) {
        setStatusMsg({
          type: 'err',
          text: res.error || (isHindi ? 'Google साइन-इन नहीं हो सका।' : 'Google sign-in failed.'),
        });
        return;
      }
      setQueueAdminEmail(res.email || null);
      setQueueNeedsGoogle(false);
      await refreshQueue();
      setStatusMsg({
        type: 'ok',
        text: isHindi
          ? 'क्लाउड लर्निंग क्यू सिंक हो गया।'
          : 'Signed in and synced Cloud Learning Queue.',
      });
    } finally {
      setGoogleSigningIn(false);
    }
  };

  const startEditQueueItem = (item: AiLearningQueueItem) => {
    setEditingQueueId(item.id);
    setEditQText(item.candidateQuestion);
    setEditAText(item.candidateAnswer);
    setEditQCat(item.category || 'General');
    setStatusMsg(null);
  };

  const handleApproveQueueItem = async (item: AiLearningQueueItem) => {
    if (!adminProofHash || queueBusyId) return;
    const isEditing = editingQueueId === item.id;
    const finalQ = (isEditing ? editQText : item.candidateQuestion).trim();
    const finalA = (isEditing ? editAText : item.candidateAnswer).trim();
    const finalCat = (isEditing ? editQCat : item.category).trim() || 'General';

    if (finalA.length < 2) {
      setStatusMsg({
        type: 'err',
        text: isHindi
          ? 'स्वीकृत करने से पहले कृपया कम से कम 2 अक्षरों का सटीक उत्तर लिखें (Edit दबाकर)।'
          : 'Please click Edit and enter a verified answer (at least 2 characters) before approving.',
      });
      startEditQueueItem(item);
      return;
    }

    setQueueBusyId(item.id);
    setStatusMsg(null);
    try {
      const knowledgeCandidate = buildKnowledgeItem({
        questionText: finalQ || finalA.split(/\s+/).slice(0, 8).join(' '),
        answerText: finalA,
        category: finalCat,
        keywordsText: '',
        sourceName: 'Learning Queue (Approved)',
        contentType: 'qa',
      });

      const res = await approveLearningCandidateToKnowledgeCloud(
        item,
        knowledgeCandidate,
        adminProofHash,
      );
      if (!res.ok || !res.item) {
        setStatusMsg({
          type: 'err',
          text: res.error || (isHindi ? 'स्वीकृति डेटाबेस में सेव नहीं हो सकी।' : 'Failed to publish approved item.'),
        });
        return;
      }

      await saveCachedAiKnowledgeBulk([res.item]);
      onKnowledgeChange([res.item, ...knowledgeBase.filter((x) => x.id !== res.item!.id)]);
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
      setStatusMsg({
        type: 'ok',
        text: isHindi
          ? 'सत्यापित जानकारी स्थायी Knowledge Base में प्रकाशित हो गई!'
          : 'Verified candidate published to the permanent Knowledge Base!',
      });
    } finally {
      setQueueBusyId(null);
    }
  };

  const handleRejectQueueItem = async (item: AiLearningQueueItem) => {
    if (!adminProofHash || queueBusyId) return;
    setQueueBusyId(item.id);
    setStatusMsg(null);
    try {
      await updateAiLearningQueueItemInCloud(item.id, 'rejected', adminProofHash);
      const nextLocal = updateLocalLearningQueueStatus(item.id, 'rejected');
      setQueueItems((prev) =>
        mergeLearningQueueLists(
          prev.map((x) =>
            x.id === item.id
              ? { ...x, status: 'rejected' as const, updatedAt: new Date().toISOString() }
              : x,
          ),
          nextLocal,
        ),
      );
      if (editingQueueId === item.id) setEditingQueueId(null);
      setStatusMsg({
        type: 'ok',
        text: isHindi ? 'सुझाव अस्वीकृत किया गया।' : 'Candidate rejected.',
      });
    } finally {
      setQueueBusyId(null);
    }
  };

  const handleDeleteQueueItem = async (item: AiLearningQueueItem) => {
    if (!adminProofHash || queueBusyId) return;
    setQueueBusyId(item.id);
    setStatusMsg(null);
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
      setStatusMsg({
        type: 'ok',
        text: isHindi ? 'लर्निंग क्यू से हटाया गया।' : 'Removed from Learning Queue.',
      });
    } finally {
      setQueueBusyId(null);
    }
  };

  // ==================== PASSWORD GATE (BACKEND-ENFORCED) ====================
  if (!adminProofHash) {
    return (
      <div className="fixed inset-0 z-50 bg-[var(--acc-bg)] flex flex-col">
        <header className="h-14 px-4 border-b border-[var(--acc-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-sky-400" />
            <span className="font-display text-sm font-semibold text-[var(--acc-text)]">
              {isHindi ? 'AI प्रशिक्षण मोड' : 'AI Training Mode'}
            </span>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="h-9 px-3 rounded-lg text-xs font-medium text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/70 flex items-center gap-1.5 cursor-pointer"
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
                {isHindi ? 'एडमिन सत्यापन आवश्यक' : 'Admin Verification Required'}
              </h2>
              <p className="text-xs text-[var(--acc-muted)] leading-relaxed">
                {isHindi
                  ? 'यह क्षेत्र केवल एडमिन के लिए सुरक्षित है। कृपया अपना मौजूदा एडमिन कोड दर्ज करें।'
                  : 'This mode is protected by Cloud Database rules. Enter your existing Admin Code to continue.'}
              </p>
            </div>

            <div className="space-y-2">
              <input
                type="password"
                value={passcode}
                disabled={lockSecondsLeft > 0}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={isHindi ? 'एडमिन कोड दर्ज करें' : 'Enter Admin Code'}
                autoComplete="current-password"
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400 disabled:opacity-50"
              />
              {lockSecondsLeft > 0 && (
                <p className="text-xs text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isHindi
                      ? `सुरक्षा लॉक सक्रिय — कृपया ${formatLockoutCountdown(lockSecondsLeft)} बाद प्रयास करें।`
                      : `Rate limit lockout active — retry in ${formatLockoutCountdown(lockSecondsLeft)}.`}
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

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onExit}
                  className="flex-1 h-11 rounded-xl border border-[var(--acc-border)] text-xs font-medium text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
                >
                  {isHindi ? 'वापस चैट पर जाएँ' : 'Back to Chat'}
                </button>
                <button
                  type="submit"
                  disabled={!passcode.trim() || authLoading || lockSecondsLeft > 0}
                  className="flex-1 h-11 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{isHindi ? 'खोलें' : 'Unlock'}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={googleSigningIn}
                onClick={() => void handleGoogleAdminUnlock()}
                className="w-full h-10 rounded-xl border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-45 text-emerald-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {googleSigningIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                <span>{isHindi ? 'Google Admin खाते से खोलें' : 'Sign in with Authorized Google Admin'}</span>
              </button>
            </div>
          </form>
        </main>
      </div>
    );
  }

  // ==================== AUTHENTICATED TRAINING MODE ====================
  return (
    <div className="fixed inset-0 z-50 bg-[var(--acc-bg)] text-[var(--acc-text)] flex flex-col overflow-hidden">
      {/* Header */}
      <header className="shrink-0 h-14 px-3 sm:px-5 border-b border-[var(--acc-border)] bg-[var(--acc-card)]/90 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
            <Database className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-sm font-semibold truncate">
              {isHindi ? 'AI प्रशिक्षण मोड' : 'AI Training Mode'}
            </h1>
            <p className="text-[11px] text-[var(--acc-muted)] truncate">
              {knowledgeBase.length} {isHindi ? 'स्थायी रिकॉर्ड डेटाबेस में' : 'permanent records'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="h-9 px-3 rounded-xl border border-[var(--acc-border)] hover:bg-[var(--acc-secondary)]/70 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{isHindi ? 'चैट पर लौटें' : 'Exit Training'}</span>
        </button>
      </header>

      {/* Tabs */}
      <nav className="shrink-0 px-3 sm:px-5 pt-2.5 border-b border-[var(--acc-border)] bg-[var(--acc-bg)] overflow-x-auto">
        <div className="max-w-4xl mx-auto flex gap-1.5 min-w-max pb-2.5">
          {[
            { id: 'add' as const, icon: Plus, label: isHindi ? (editingId ? 'बदलाव करें' : 'सवाल / ज्ञान जोड़ें') : editingId ? 'Edit Record' : 'Add Q&A / Knowledge' },
            { id: 'queue' as const, icon: Inbox, label: isHindi ? `लर्निंग क्यू (${pendingQueueCount})` : `Learning Queue (${pendingQueueCount})` },
            { id: 'import' as const, icon: Upload, label: isHindi ? 'PDF / डेटासेट अपलोड' : 'Upload PDF / Dataset' },
            { id: 'manage' as const, icon: Search, label: isHindi ? `खोजें / प्रबंधित (${knowledgeBase.length})` : `Manage (${knowledgeBase.length})` },
            { id: 'test' as const, icon: FlaskConical, label: isHindi ? 'AI उत्तर जाँचें' : 'Test AI Answer' },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setStatusMsg(null);
                }}
                className={`h-9 px-3.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)] hover:bg-[var(--acc-secondary)]/60 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Content */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-5 py-4">
        <div className="max-w-4xl mx-auto space-y-4">
          {statusMsg && (
            <div
              role="status"
              className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                  : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
              }`}
            >
              {statusMsg.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* TAB 1: ADD / EDIT Q&A OR KNOWLEDGE */}
          {tab === 'add' && (
            <form
              onSubmit={handleSaveEntry}
              className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  {editingId
                    ? isHindi
                      ? 'सहेजी गई जानकारी अपडेट करें'
                      : 'Update Saved Knowledge'
                    : isHindi
                      ? 'नई जानकारी डेटाबेस में जोड़ें'
                      : 'Add New Knowledge to Database'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
                  >
                    {isHindi ? 'रद्द करें' : 'Cancel Edit'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--acc-muted)]">
                    {isHindi ? 'प्रकार' : 'Type'}
                  </label>
                  <select
                    value={entryType}
                    onChange={(e) => setEntryType(e.target.value as AiKnowledgeContentType)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)] focus:outline-none focus:border-sky-400"
                  >
                    <option value="qa">{isHindi ? 'प्रश्न और उत्तर (Q&A)' : 'Question & Answer (Q&A)'}</option>
                    <option value="knowledge">{isHindi ? 'सामान्य ज्ञान / नोट्स टेक्स्ट' : 'Knowledge Article / Text'}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--acc-muted)]">
                    {isHindi ? 'श्रेणी (Category)' : 'Category'}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)] focus:outline-none focus:border-sky-400"
                  >
                    {KNOWLEDGE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-[var(--acc-muted)]">
                  {entryType === 'qa'
                    ? isHindi
                      ? 'सवाल (Question)'
                      : 'Question'
                    : isHindi
                      ? 'शीर्षक (Title)'
                      : 'Title'}
                </label>
                <input
                  type="text"
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  maxLength={500}
                  placeholder={
                    isHindi
                      ? 'उदा. कक्षा 10 का नया बैच कब शुरू होता है?'
                      : 'e.g. When does the Class 10 batch start?'
                  }
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-[var(--acc-muted)]">
                  {entryType === 'qa'
                    ? isHindi
                      ? 'सटीक उत्तर (Answer) *'
                      : 'Verified Answer *'
                    : isHindi
                      ? 'पूरी जानकारी / ज्ञान (Knowledge Text) *'
                      : 'Knowledge Text *'}
                </label>
                <textarea
                  rows={5}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  maxLength={8000}
                  placeholder={
                    isHindi
                      ? 'यहाँ पूरा और सटीक उत्तर लिखें...'
                      : 'Write the clear, accurate answer or knowledge content...'
                  }
                  className="w-full p-3.5 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400 resize-y"
                />
                <p className="text-[11px] text-[var(--acc-muted)] text-right">
                  {answerText.length} / 8000
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-[var(--acc-muted)]">
                  {isHindi ? 'कीवर्ड्स (वैकल्पिक, कॉमा से अलग)' : 'Keywords (optional, comma-separated)'}
                </label>
                <input
                  type="text"
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  maxLength={400}
                  placeholder={isHindi ? 'उदा. batch, timing, class 10, सुबह' : 'e.g. batch, timing, class 10'}
                  className="w-full h-10 px-3.5 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400"
                />
              </div>

              <button
                type="submit"
                disabled={savingOne || answerText.trim().length < 2}
                className="w-full sm:w-auto h-11 px-6 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingOne ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>
                  {editingId
                    ? isHindi
                      ? 'बदलाव डेटाबेस में सेव करें'
                      : 'Update in Database'
                    : isHindi
                      ? 'डेटाबेस में स्थायी सेव करें'
                      : 'Save Permanently to Database'}
                </span>
              </button>
            </form>
          )}

          {/* TAB 1.5: LEARNING QUEUE REVIEW */}
          {tab === 'queue' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">
                      {isHindi ? 'ऑटोमैटिक लर्निंग क्यू (Admin Review)' : 'Learning Queue (Admin Review)'}
                    </h2>
                    <p className="text-xs text-[var(--acc-muted)] leading-relaxed">
                      {isHindi
                        ? 'सहमति से मिले अनाम सुझाव पहले यहाँ आते हैं। जब आप जाँचकर Approve करेंगे, तभी वे सभी के Knowledge Base में जाएँगे।'
                        : 'Opt-in anonymized candidates arrive here first. Nothing enters the shared Knowledge Base until you verify and approve.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={queueLoading}
                    onClick={() => void refreshQueue()}
                    className="h-9 px-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-bg)] hover:bg-[var(--acc-secondary)]/70 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${queueLoading ? 'animate-spin' : ''}`} />
                    <span>{isHindi ? 'रीफ्रेश' : 'Refresh'}</span>
                  </button>
                </div>

                {queueNeedsGoogle ? (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-amber-100 leading-relaxed flex-1 min-w-[180px]">
                      {isHindi
                        ? 'अन्य फ़ोन से आए क्लाउड सुझाव देखने के लिए Admin Google खाते से लॉगिन करें (स्थानीय सुझाव नीचे दिख रहे हैं)।'
                        : 'Sign in with your Admin Google account to sync cross-device Cloud Queue items (local items remain available below).'}
                    </p>
                    <button
                      type="button"
                      disabled={googleSigningIn}
                      onClick={() => void handleGoogleSignInForQueue()}
                      className="h-9 px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {googleSigningIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                      <span>{isHindi ? 'Google Admin साइन-इन' : 'Sync Cloud Queue'}</span>
                    </button>
                  </div>
                ) : queueAdminEmail ? (
                  <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isHindi ? `क्लाउड क्यू जुड़ा है: ${queueAdminEmail}` : `Cloud Queue synced: ${queueAdminEmail}`}
                    </span>
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'pending' as const, hi: 'लंबित', en: 'Pending' },
                      { id: 'approved' as const, hi: 'स्वीकृत', en: 'Approved' },
                      { id: 'rejected' as const, hi: 'अस्वीकृत', en: 'Rejected' },
                    ] as const
                  ).map((f) => {
                    const count = queueItems.filter((x) => x.status === f.id).length;
                    const active = queueFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setQueueFilter(f.id)}
                        className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                            : 'bg-[var(--acc-bg)] text-[var(--acc-muted)] border border-[var(--acc-border)] hover:text-[var(--acc-text)]'
                        }`}
                      >
                        {isHindi ? `${f.hi} (${count})` : `${f.en} (${count})`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredQueueItems.length === 0 ? (
                <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-8 text-center text-xs text-[var(--acc-muted)]">
                  {isHindi
                    ? 'इस श्रेणी में कोई सुझाव नहीं है।'
                    : 'No candidates in this filter.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredQueueItems.map((item) => {
                    const isEditing = editingQueueId === item.id;
                    const isBusy = queueBusyId === item.id;
                    return (
                      <article
                        key={item.id}
                        className="rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/25">
                              {item.category}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-200 border border-indigo-400/25">
                              {item.learningType === 'general_fact'
                                ? isHindi
                                  ? 'सामान्य तथ्य'
                                  : 'General Fact'
                                : item.learningType === 'unanswered_question'
                                  ? isHindi
                                    ? 'अनुत्तरित प्रश्न'
                                    : 'Unanswered'
                                  : isHindi
                                    ? 'भाषा पैटर्न'
                                    : 'Pattern'}
                            </span>
                            <span className="text-[10px] text-[var(--acc-muted)]">
                              {item.language.toUpperCase()} · {item.confidenceScore}% · x{item.hitCount}
                            </span>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={editQText}
                              onChange={(e) => setEditQText(e.target.value)}
                              placeholder={isHindi ? 'सवाल / विषय' : 'Question / topic'}
                              className="w-full h-10 px-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)] focus:outline-none focus:border-sky-400"
                            />
                            <textarea
                              rows={3}
                              value={editAText}
                              onChange={(e) => setEditAText(e.target.value)}
                              placeholder={isHindi ? 'सत्यापित उत्तर लिखें...' : 'Enter verified answer...'}
                              className="w-full p-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)] focus:outline-none focus:border-sky-400 resize-y"
                            />
                            <select
                              value={editQCat}
                              onChange={(e) => setEditQCat(e.target.value)}
                              className="h-9 px-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)]"
                            >
                              {KNOWLEDGE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-[var(--acc-text)] break-words">
                              {item.candidateQuestion}
                            </p>
                            {item.candidateAnswer ? (
                              <p className="text-xs text-[var(--acc-muted)] whitespace-pre-wrap break-words">
                                {item.candidateAnswer}
                              </p>
                            ) : (
                              <p className="text-[11px] italic text-amber-300/80">
                                {isHindi
                                  ? 'उत्तर अभी खाली है — "Edit" दबाकर सही उत्तर जोड़ें फिर Approve करें।'
                                  : 'No answer yet — click Edit to write the verified answer before approving.'}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {item.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApproveQueueItem(item)}
                              className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>{isHindi ? 'Approve & सेव' : 'Approve & Publish'}</span>
                            </button>
                          )}

                          {item.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                isEditing ? setEditingQueueId(null) : startEditQueueItem(item)
                              }
                              className="h-8 px-3 rounded-lg border border-[var(--acc-border)] hover:bg-[var(--acc-secondary)]/70 text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{isEditing ? (isHindi ? 'रद्द' : 'Cancel') : isHindi ? 'संपादित' : 'Edit'}</span>
                            </button>
                          )}

                          {item.status === 'pending' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRejectQueueItem(item)}
                              className="h-8 px-3 rounded-lg border border-amber-400/30 text-amber-200 hover:bg-amber-500/15 text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{isHindi ? 'अस्वीकार' : 'Reject'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteQueueItem(item)}
                            aria-label="Delete"
                            className="h-8 px-2.5 rounded-lg text-[var(--acc-muted)] hover:text-rose-400 hover:bg-rose-500/10 text-xs flex items-center gap-1 cursor-pointer ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isHindi ? 'हटाएँ' : 'Delete'}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: IMPORT PDF / JSON / JSONL / CSV / TXT / DIRECT BULK / RESTORE */}
          {tab === 'import' && (
            <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-4 sm:p-5 space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">
                  {isHindi ? 'PDF, बड़ा डेटासेट, सीधा टेक्स्ट या बैकअप अपलोड करें' : 'Bulk Upload, Direct Text & Backup Restore'}
                </h2>
                <p className="text-xs text-[var(--acc-muted)] leading-relaxed">
                  {isHindi
                    ? 'समर्थित फ़ाइलें: PDF (250 पेज तक), JSON, JSONL, CSV, TXT, MD — डुप्लिकेट अपने आप हट जाते हैं और हर रिकॉर्ड सुरक्षित रूप से जुड़ता है।'
                    : 'Supports PDF (up to 250 pages), JSON, JSONL, CSV, TXT, MD, direct text paste, and non-destructive JSON/CSV backup restore.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={importCategory}
                  onChange={(e) => setImportCategory(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)]"
                >
                  {KNOWLEDGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.json,.jsonl,.ndjson,.csv,.txt,.md"
                  onChange={(e) => void handleFileSelected(e)}
                  className="hidden"
                />

                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json,.csv,application/json,text/csv"
                  onChange={(e) => void handleBackupRestoreSelected(e)}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={importBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 px-4 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-100 text-xs font-medium flex items-center gap-2 cursor-pointer"
                >
                  {importBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                  <span>{isHindi ? 'फ़ाइल चुनें (PDF/JSON/CSV/TXT)' : 'Choose File (PDF/JSON/CSV/TXT)'}</span>
                </button>

                <button
                  type="button"
                  disabled={importBusy}
                  onClick={() => restoreInputRef.current?.click()}
                  className="h-10 px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-100 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isHindi ? 'बैकअप रिस्टोर (Merge)' : 'Restore Backup'}</span>
                </button>
              </div>

              {/* Direct Bulk Text Input */}
              <div className="rounded-xl border border-[var(--acc-border)] bg-[var(--acc-bg)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--acc-text)]">
                    {isHindi ? 'सीधा बल्क टेक्स्ट पेस्ट करें (Direct Bulk Input)' : 'Paste Direct Bulk Text'}
                  </label>
                  <span className="text-[11px] text-[var(--acc-muted)]">
                    {isHindi ? 'Q = A, प्रश्न:/उत्तर: या पैराग्राफ' : 'Supports Q = A, Q:/A:, or paragraphs'}
                  </span>
                </div>
                <textarea
                  rows={5}
                  value={bulkDirectText}
                  onChange={(e) => setBulkDirectText(e.target.value)}
                  placeholder={
                    isHindi
                      ? 'उदाहरण:\nफीस क्या है? = कक्षा अनुसार अलग-अलग है।\nQ: नया बैच कब शुरू होगा?\nA: सुबह 6 बजे से नया बैच शुरू होता है।'
                      : 'Example:\nWhat is the timing? = Morning 5:30 AM to 9:00 PM\nQ: Which board?\nA: Bihar Board & CBSE Classes 6 to 12.'
                  }
                  className="w-full p-3 rounded-xl bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400 resize-y"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={importBusy || bulkDirectText.trim().length < 4}
                    onClick={handleDirectBulkParse}
                    className="h-9 px-4 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-45 border border-sky-400/35 text-sky-100 text-xs font-semibold cursor-pointer"
                  >
                    {isHindi ? 'प्रोसेस और प्रीव्यू करें' : 'Parse & Preview'}
                  </button>
                </div>
              </div>

              {importProgress && (
                <p className="text-xs text-sky-300 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{importProgress}</span>
                </p>
              )}

              {importPreview && (
                <div className="rounded-xl border border-sky-400/30 bg-[var(--acc-bg)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--acc-text)]">{importPreview.fileName}</p>
                      <p className="text-[11px] text-[var(--acc-muted)]">
                        {isHindi
                          ? `${importPreview.unique.length} नए रिकॉर्ड तैयार · ${importPreview.duplicates} डुप्लिकेट छोड़े गए`
                          : `${importPreview.unique.length} new records ready · ${importPreview.duplicates} duplicates skipped`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={importBusy}
                        onClick={() => setImportPreview(null)}
                        className="h-9 px-3 rounded-xl border border-[var(--acc-border)] text-xs text-[var(--acc-muted)] hover:text-[var(--acc-text)] cursor-pointer"
                      >
                        {isHindi ? 'रद्द' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        disabled={importBusy || importPreview.unique.length === 0}
                        onClick={() => void handleConfirmImport()}
                        className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
                      >
                        {isHindi
                          ? `डेटाबेस में सेव करें (${importPreview.unique.length})`
                          : `Confirm & Save (${importPreview.unique.length})`}
                      </button>
                    </div>
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                    {importPreview.unique.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg bg-[var(--acc-card)] border border-[var(--acc-border)] p-2.5 text-xs space-y-1"
                      >
                        <p className="font-medium text-sky-200 truncate">{item.questionText}</p>
                        <p className="text-[var(--acc-muted)] line-clamp-2">{item.answerText}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] p-3.5 text-[11px] text-[var(--acc-muted)] space-y-1.5">
                <p className="font-medium text-[var(--acc-text)]">
                  {isHindi ? 'डेटासेट उदाहरण:' : 'Sample Dataset Formats:'}
                </p>
                <p className="font-mono break-all">{`JSON: [{"question":"फीस क्या है?","answer":"कक्षा अनुसार अलग है।","category":"Fees & Batch"}]`}</p>
                <p className="font-mono break-all">{`CSV: question,answer,category,keywords`}</p>
              </div>
            </div>
          )}

          {/* TAB 3: SEARCH, BULK MANAGE, DEDUPLICATE, EDIT, DELETE, EXPORT */}
          {tab === 'manage' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[200px] relative">
                  <Search className="w-4 h-4 text-[var(--acc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isHindi ? 'सवाल, उत्तर या कीवर्ड खोजें...' : 'Search question, answer, or keyword...'}
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400"
                  />
                </div>

                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-[var(--acc-card)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)]"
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
                  onClick={() => void handleRefreshCloud()}
                  className="h-10 px-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-xs hover:bg-[var(--acc-secondary)]/70 cursor-pointer"
                >
                  {refreshing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isHindi ? 'सिंक' : 'Sync'}
                </button>

                <button
                  type="button"
                  disabled={knowledgeBase.length === 0}
                  onClick={() =>
                    downloadTextFile(
                      `advice-ai-knowledge-${new Date().toISOString().slice(0, 10)}.json`,
                      exportKnowledgeAsJson(knowledgeBase),
                      'application/json',
                    )
                  }
                  className="h-10 px-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-xs flex items-center gap-1.5 hover:bg-[var(--acc-secondary)]/70 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>

                <button
                  type="button"
                  disabled={knowledgeBase.length === 0}
                  onClick={() =>
                    downloadTextFile(
                      `advice-ai-knowledge-${new Date().toISOString().slice(0, 10)}.csv`,
                      exportKnowledgeAsCsv(knowledgeBase),
                      'text/csv;charset=utf-8',
                    )
                  }
                  className="h-10 px-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-xs flex items-center gap-1.5 hover:bg-[var(--acc-secondary)]/70 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </div>

              {/* Bulk Operations Bar */}
              {knowledgeBase.length > 0 && (
                <div className="rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-2.5 flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    disabled={bulkBusy || filteredItems.length === 0}
                    onClick={() => {
                      const visibleIds = filteredItems.slice(0, 150).map((item) => item.id);
                      const allSelected = visibleIds.every((id) => selectedIds.includes(id));
                      setSelectedIds(allSelected ? [] : visibleIds);
                    }}
                    className="h-8 px-2.5 rounded-lg border border-[var(--acc-border)] hover:bg-[var(--acc-secondary)]/70 cursor-pointer"
                  >
                    {selectedIds.length > 0
                      ? isHindi
                        ? `चयनित: ${selectedIds.length} (हटाएँ)`
                        : `Selected: ${selectedIds.length} (Clear)`
                      : isHindi
                        ? 'दिख रहे चुनें'
                        : 'Select Visible'}
                  </button>

                  {selectedIds.length > 0 && (
                    <>
                      <select
                        value={bulkCategory}
                        onChange={(e) => setBulkCategory(e.target.value)}
                        className="h-8 px-2.5 rounded-lg bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs"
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
                        className="h-8 px-2.5 rounded-lg bg-sky-500/20 border border-sky-400/35 text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                      >
                        {isHindi ? 'श्रेणी बदलें' : 'Set Category'}
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => void handleBulkDelete()}
                        className="h-8 px-2.5 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                      >
                        {isHindi ? 'चयनित हटाएँ' : 'Delete Selected'}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleCleanupDuplicates()}
                    className="h-8 px-2.5 rounded-lg border border-amber-400/35 text-amber-200 hover:bg-amber-500/15 cursor-pointer ml-auto"
                  >
                    {bulkBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin inline mr-1" />
                    ) : null}
                    {isHindi ? 'डुप्लिकेट साफ़ करें' : 'Scan & Clean Duplicates'}
                  </button>
                </div>
              )}

              {filteredItems.length === 0 ? (
                <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-8 text-center text-xs text-[var(--acc-muted)]">
                  {isHindi ? 'कोई रिकॉर्ड नहीं मिला।' : 'No matching knowledge records found.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredItems.slice(0, 150).map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <article
                        key={item.id}
                        className={`rounded-xl border bg-[var(--acc-card)] p-3.5 flex items-start justify-between gap-3 ${
                          isSelected ? 'border-sky-400/60' : 'border-[var(--acc-border)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectId(item.id)}
                          aria-label={`Select ${item.questionText}`}
                          className="mt-1 h-4 w-4 accent-sky-500 cursor-pointer shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/25">
                              {item.category}
                            </span>
                            <span className="text-[10px] text-[var(--acc-muted)]">
                              {item.sourceName}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[var(--acc-text)] break-words">
                            {item.questionText}
                          </p>
                          <p className="text-xs text-[var(--acc-muted)] whitespace-pre-wrap break-words line-clamp-3">
                            {item.answerText}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            aria-label="Edit"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--acc-muted)] hover:text-sky-300 hover:bg-[var(--acc-secondary)]/70 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleDelete(item.id)}
                            aria-label="Delete"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--acc-muted)] hover:text-rose-400 hover:bg-[var(--acc-secondary)]/70 cursor-pointer"
                          >
                            {busyId === item.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                  {filteredItems.length > 150 && (
                    <p className="text-center text-[11px] text-[var(--acc-muted)] pt-2">
                      {isHindi
                        ? `पहले 150 रिकॉर्ड दिखाए गए हैं (कुल ${filteredItems.length})। बाकी देखने के लिए खोजें।`
                        : `Showing first 150 of ${filteredItems.length} records. Use search to narrow down.`}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: TEST AI ANSWER */}
          {tab === 'test' && (
            <div className="rounded-2xl border border-[var(--acc-border)] bg-[var(--acc-card)] p-4 sm:p-5 space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">
                  {isHindi ? 'AI का उत्तर जाँचें' : 'Test AI Answer'}
                </h2>
                <p className="text-xs text-[var(--acc-muted)]">
                  {isHindi
                    ? 'गलत स्पेलिंग, हिंदी, इंग्लिश या हिंग्लिश में सवाल पूछकर देखें कि डेटाबेस से क्या जवाब आ रहा है।'
                    : 'Try typos, extra letters, Hindi, English, or Hinglish to verify how the AI responds from your saved knowledge.'}
                </p>
              </div>

              <form onSubmit={handleTestAi} className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={testQuestion}
                    onChange={(e) => setTestQuestion(e.target.value)}
                    placeholder={isHindi ? 'परीक्षण के लिए कोई भी सवाल लिखें...' : 'Enter a test question...'}
                    className="flex-1 min-w-[200px] h-11 px-3.5 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] focus:outline-none focus:border-sky-400"
                  />
                  <select
                    value={testLang}
                    onChange={(e) => setTestLang(e.target.value as AssistantLang)}
                    className="h-11 px-3 rounded-xl bg-[var(--acc-bg)] border border-[var(--acc-border)] text-xs text-[var(--acc-text)]"
                  >
                    <option value="hi">हिंदी</option>
                    <option value="en">English</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!testQuestion.trim() || testLoading}
                    className="h-11 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {testLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
                    <span>{isHindi ? 'जाँचें' : 'Test'}</span>
                  </button>
                </div>
              </form>

              {testResult && (
                <div className="rounded-xl border border-indigo-400/30 bg-[var(--acc-bg)] p-4 space-y-2">
                  <p className="text-[11px] font-medium text-sky-300">
                    {isHindi ? 'स्रोत:' : 'Matched Source:'} {testResult.source}
                  </p>
                  <p className="text-sm leading-relaxed text-[var(--acc-text)] whitespace-pre-wrap">
                    {testResult.text}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

import {
  buildKnowledgeSearchIndex,
  deduplicateKnowledgeItems,
  getKnowledgeIndexStats,
  mergeKnowledgeLists,
  saveCachedAiKnowledgeBulk,
  type CloudAiKnowledgeItem,
} from './aiKnowledgeStore';
import {
  saveAiKnowledgeChunkToCloud,
  verifyAiKnowledgeDocsInCloud,
} from './firebaseClient';

const IMPORT_JOB_IDB_NAME = 'acc_ai_import_jobs_v1';
const IMPORT_JOB_STORE = 'jobs';
const ACTIVE_JOB_KEY = 'active_job';

export type ImportJobStatus = 'idle' | 'running' | 'paused' | 'failed' | 'completed';

export interface ResumableImportCheckpoint {
  jobId: string;
  sourceName: string;
  category: string;
  status: ImportJobStatus;
  totalUnique: number;
  skippedDuplicates: number;
  committedCount: number;
  failedCount: number;
  chunkSize: number;
  nextOffset: number;
  committedSampleIds: string[];
  committedItems: CloudAiKnowledgeItem[];
  pendingItems: CloudAiKnowledgeItem[];
  lastError?: string;
  verifiedCount: number;
  checkedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ImportProgressSnapshot {
  jobId: string;
  sourceName: string;
  status: ImportJobStatus;
  totalUnique: number;
  skippedDuplicates: number;
  committedCount: number;
  failedCount: number;
  percent: number;
  currentBatch: number;
  totalBatches: number;
  verifiedCount: number;
  checkedCount: number;
  indexStats?: {
    docCount: number;
    vocabSize: number;
    totalTokens: number;
    rebuildMs: number;
  };
  error?: string;
}

function openJobDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IMPORT_JOB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IMPORT_JOB_STORE)) {
          db.createObjectStore(IMPORT_JOB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveImportCheckpoint(
  checkpoint: ResumableImportCheckpoint,
): Promise<void> {
  const db = await openJobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IMPORT_JOB_STORE, 'readwrite');
      tx.objectStore(IMPORT_JOB_STORE).put(checkpoint, ACTIVE_JOB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadPendingImportCheckpoint(): Promise<ResumableImportCheckpoint | null> {
  const db = await openJobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IMPORT_JOB_STORE, 'readonly');
      const req = tx.objectStore(IMPORT_JOB_STORE).get(ACTIVE_JOB_KEY);
      req.onsuccess = () => {
        const row = req.result as ResumableImportCheckpoint | undefined;
        if (!row || !Array.isArray(row.pendingItems)) {
          resolve(null);
          return;
        }
        if (row.status === 'completed' || row.nextOffset >= row.pendingItems.length) {
          resolve(null);
          return;
        }
        resolve(row);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearImportCheckpoint(): Promise<void> {
  const db = await openJobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IMPORT_JOB_STORE, 'readwrite');
      tx.objectStore(IMPORT_JOB_STORE).delete(ACTIVE_JOB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function createResumableImportCheckpoint(params: {
  incomingItems: CloudAiKnowledgeItem[];
  existingKnowledgeBase: CloudAiKnowledgeItem[];
  sourceName: string;
  category: string;
  chunkSize?: number;
}): ResumableImportCheckpoint {
  const jobId = `imp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const { unique, duplicates } = deduplicateKnowledgeItems(
    params.incomingItems,
    params.existingKnowledgeBase,
  );
  const stampedUnique = unique.map((item) => ({
    ...item,
    importBatchId: item.importBatchId || jobId,
  }));
  const now = new Date().toISOString();
  const chunkSize = Math.max(20, Math.min(220, params.chunkSize ?? 200));

  return {
    jobId,
    sourceName: params.sourceName,
    category: params.category,
    status: 'paused',
    totalUnique: stampedUnique.length,
    skippedDuplicates: duplicates,
    committedCount: 0,
    failedCount: 0,
    chunkSize,
    nextOffset: 0,
    committedSampleIds: [],
    committedItems: [],
    pendingItems: stampedUnique,
    verifiedCount: 0,
    checkedCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export interface RunImportOptions {
  checkpoint: ResumableImportCheckpoint;
  adminProofHash: string;
  existingKnowledgeBase: CloudAiKnowledgeItem[];
  shouldPause?: () => boolean;
  onProgress?: (snap: ImportProgressSnapshot) => void;
  commitChunkFn?: typeof saveAiKnowledgeChunkToCloud;
  verifyDocsFn?: typeof verifyAiKnowledgeDocsInCloud;
  persistCheckpointFn?: (cp: ResumableImportCheckpoint) => Promise<void>;
  clearCheckpointFn?: () => Promise<void>;
  persistLocalCacheFn?: (items: CloudAiKnowledgeItem[]) => Promise<void>;
}

/**
 * Execute or resume a large-scale chunked import safely:
 * - Saves progress checkpoint after every batch
 * - Supports pause / error recovery / resume from exact nextOffset
 * - Never overwrites or removes existing database records
 * - Verifies representative committed IDs directly from Firestore server
 * - Rebuilds and warms the pure-JS search index immediately upon finish
 */
export async function runResumableAiKnowledgeImport(
  options: RunImportOptions,
): Promise<{
  checkpoint: ResumableImportCheckpoint;
  snapshot: ImportProgressSnapshot;
  updatedKnowledgeBase: CloudAiKnowledgeItem[];
}> {
  const cp: ResumableImportCheckpoint = {
    ...options.checkpoint,
    committedSampleIds: [...options.checkpoint.committedSampleIds],
    committedItems: [...options.checkpoint.committedItems],
    status: 'running',
    lastError: undefined,
    updatedAt: new Date().toISOString(),
  };

  const commitChunk = options.commitChunkFn ?? saveAiKnowledgeChunkToCloud;
  const verifyDocs = options.verifyDocsFn ?? verifyAiKnowledgeDocsInCloud;
  const persistCp = options.persistCheckpointFn ?? saveImportCheckpoint;
  const clearCp = options.clearCheckpointFn ?? clearImportCheckpoint;
  const persistLocal = options.persistLocalCacheFn ?? saveCachedAiKnowledgeBulk;

  const totalBatches = Math.max(1, Math.ceil(cp.pendingItems.length / cp.chunkSize));

  const emitSnapshot = (
    extra?: Partial<ImportProgressSnapshot>,
  ): ImportProgressSnapshot => {
    const snap: ImportProgressSnapshot = {
      jobId: cp.jobId,
      sourceName: cp.sourceName,
      status: cp.status,
      totalUnique: cp.totalUnique,
      skippedDuplicates: cp.skippedDuplicates,
      committedCount: cp.committedCount,
      failedCount: cp.failedCount,
      percent:
        cp.totalUnique > 0
          ? Math.min(100, Math.round((cp.committedCount / cp.totalUnique) * 100))
          : 100,
      currentBatch: Math.min(totalBatches, Math.floor(cp.nextOffset / cp.chunkSize) + 1),
      totalBatches,
      verifiedCount: cp.verifiedCount,
      checkedCount: cp.checkedCount,
      error: cp.lastError,
      ...extra,
    };
    options.onProgress?.(snap);
    return snap;
  };

  await persistCp(cp);
  emitSnapshot();

  while (cp.nextOffset < cp.pendingItems.length) {
    if (options.shouldPause?.()) {
      cp.status = 'paused';
      cp.updatedAt = new Date().toISOString();
      await persistCp(cp);
      const mergedPaused = mergeKnowledgeLists(cp.committedItems, options.existingKnowledgeBase);
      buildKnowledgeSearchIndex(mergedPaused);
      return {
        checkpoint: cp,
        snapshot: emitSnapshot(),
        updatedKnowledgeBase: mergedPaused,
      };
    }

    const slice = cp.pendingItems.slice(cp.nextOffset, cp.nextOffset + cp.chunkSize);
    const res = await commitChunk(slice, options.adminProofHash, cp.jobId);

    if (!res.ok) {
      cp.status = 'failed';
      cp.failedCount += res.failedCount;
      cp.lastError = res.error || 'Chunk save failed.';
      cp.updatedAt = new Date().toISOString();
      await persistCp(cp);
      const mergedFailed = mergeKnowledgeLists(cp.committedItems, options.existingKnowledgeBase);
      if (cp.committedItems.length > 0) {
        await persistLocal(cp.committedItems);
      }
      buildKnowledgeSearchIndex(mergedFailed);
      return {
        checkpoint: cp,
        snapshot: emitSnapshot(),
        updatedKnowledgeBase: mergedFailed,
      };
    }

    const savedSet = new Set(res.savedIds);
    const savedSlice = slice.filter((x) => savedSet.has(x.id));
    cp.committedCount += res.savedIds.length;
    cp.failedCount += res.failedCount;
    cp.committedItems.push(...savedSlice);
    if (res.savedIds.length > 0) {
      cp.committedSampleIds.push(res.savedIds[0], res.savedIds[res.savedIds.length - 1]);
    }
    cp.nextOffset += slice.length;
    cp.updatedAt = new Date().toISOString();

    if (savedSlice.length > 0) {
      await persistLocal(savedSlice);
    }
    await persistCp(cp);
    emitSnapshot();
  }

  // Real Firestore server read-back verification across committed batches
  if (cp.committedSampleIds.length > 0) {
    const samplePick = [
      cp.committedSampleIds[0],
      cp.committedSampleIds[Math.floor(cp.committedSampleIds.length / 2)],
      cp.committedSampleIds[cp.committedSampleIds.length - 1],
    ];
    const verifyRes = await verifyDocs(samplePick);
    cp.verifiedCount = verifyRes.verifiedCount;
    cp.checkedCount = verifyRes.checkedCount;
  }

  cp.status = 'completed';
  cp.updatedAt = new Date().toISOString();
  await clearCp();

  // Merge non-destructively with all older records & rebuild search index immediately
  const updatedKnowledgeBase = mergeKnowledgeLists(
    cp.committedItems,
    options.existingKnowledgeBase,
  );
  const indexStats = getKnowledgeIndexStats(updatedKnowledgeBase);
  const finalSnap = emitSnapshot({ indexStats, percent: 100 });

  return {
    checkpoint: cp,
    snapshot: finalSnap,
    updatedKnowledgeBase,
  };
}

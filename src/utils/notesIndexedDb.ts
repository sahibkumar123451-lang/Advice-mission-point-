import {
  enqueueSyncOperation,
  reconcileRemoteWithLocalNotes,
  scheduleSyncRetryFailure,
  setActiveNotesDraftScope,
  type SelfNoteDocument,
  type SyncQueueEntry,
} from './selfNotesLogic';
import {
  deleteStudentNoteFromCloud,
  pullStudentNotesFromCloud,
  syncStudentNoteToCloud,
} from './firebaseClient';

const DB_VERSION = 1;
const STORE_NOTES = 'notes';
const STORE_SYNC_QUEUE = 'syncQueue';

let activeStudentScope = 'guest';

export function setActiveNotesStudentScope(studentDocId?: string | null): void {
  const clean = String(studentDocId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  activeStudentScope = clean || 'guest';
  setActiveNotesDraftScope(activeStudentScope);
}

export function getActiveNotesStudentScope(): string {
  return activeStudentScope;
}

function getScopedStorageKeys(scope = activeStudentScope) {
  return {
    dbName: `acc_self_notes_db_v2_${scope}`,
    fallbackNotesKey: `acc_self_notes_fallback_v2_${scope}`,
    fallbackQueueKey: `acc_self_notes_queue_fallback_v2_${scope}`,
    remoteCacheKey: `acc_self_notes_cloud_mirror_v2_${scope}`,
  };
}

function openNotesDatabase(scope = activeStudentScope): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  const { dbName } = getScopedStorageKeys(scope);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(dbName, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NOTES)) {
          db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
          db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackList<T>(key: string): T[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackList<T>(key: string, items: T[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

async function idbGetAll<T>(storeName: string, fallbackKey: string): Promise<T[]> {
  const db = await openNotesDatabase();
  if (!db) {
    return readFallbackList<T>(fallbackKey);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
      };
      req.onerror = () => {
        db.close();
        resolve(readFallbackList<T>(fallbackKey));
      };
    } catch {
      db.close();
      resolve(readFallbackList<T>(fallbackKey));
    }
  });
}

async function idbPut<T extends { id: string }>(
  storeName: string,
  item: T,
  fallbackKey: string,
): Promise<void> {
  const db = await openNotesDatabase();
  if (!db) {
    const existing = readFallbackList<T>(fallbackKey);
    const next = [item, ...existing.filter((x) => x.id !== item.id)];
    writeFallbackList(fallbackKey, next);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        const existing = readFallbackList<T>(fallbackKey);
        writeFallbackList(fallbackKey, [item, ...existing.filter((x) => x.id !== item.id)]);
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function idbDelete(
  storeName: string,
  id: string,
  fallbackKey: string,
): Promise<void> {
  const db = await openNotesDatabase();
  if (!db) {
    const existing = readFallbackList<{ id: string }>(fallbackKey);
    writeFallbackList(
      fallbackKey,
      existing.filter((x) => x.id !== id),
    );
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function idbReplaceAll<T extends { id: string }>(
  storeName: string,
  items: T[],
  fallbackKey: string,
): Promise<void> {
  const db = await openNotesDatabase();
  if (!db) {
    writeFallbackList(fallbackKey, items);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        writeFallbackList(fallbackKey, items);
        resolve();
      };
    } catch {
      db.close();
      writeFallbackList(fallbackKey, items);
      resolve();
    }
  });
}

export async function listSelfNotesFromDb(): Promise<SelfNoteDocument[]> {
  const { fallbackNotesKey, remoteCacheKey } = getScopedStorageKeys();
  const localNotes = await idbGetAll<SelfNoteDocument>(STORE_NOTES, fallbackNotesKey);
  const queue = await listSyncQueueFromDb();
  const cachedRemote = readFallbackList<SelfNoteDocument>(remoteCacheKey);
  return reconcileRemoteWithLocalNotes(localNotes, cachedRemote, queue);
}

export async function listSyncQueueFromDb(): Promise<SyncQueueEntry[]> {
  const { fallbackQueueKey } = getScopedStorageKeys();
  return idbGetAll<SyncQueueEntry>(STORE_SYNC_QUEUE, fallbackQueueKey);
}

export async function saveSelfNoteLocallyAndQueue(
  note: SelfNoteDocument,
): Promise<{ note: SelfNoteDocument; queue: SyncQueueEntry[] }> {
  const { fallbackNotesKey, fallbackQueueKey } = getScopedStorageKeys();
  const updatedNote: SelfNoteDocument = {
    ...note,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };
  await idbPut(STORE_NOTES, updatedNote, fallbackNotesKey);
  const currentQueue = await listSyncQueueFromDb();
  const nextQueue = enqueueSyncOperation(currentQueue, updatedNote.id, 'upsert');
  await idbReplaceAll(STORE_SYNC_QUEUE, nextQueue, fallbackQueueKey);
  return { note: updatedNote, queue: nextQueue };
}

export async function deleteSelfNoteLocallyAndQueue(
  noteId: string,
): Promise<SyncQueueEntry[]> {
  const { fallbackNotesKey, fallbackQueueKey } = getScopedStorageKeys();
  await idbDelete(STORE_NOTES, noteId, fallbackNotesKey);
  const currentQueue = await listSyncQueueFromDb();
  const nextQueue = enqueueSyncOperation(currentQueue, noteId, 'delete');
  await idbReplaceAll(STORE_SYNC_QUEUE, nextQueue, fallbackQueueKey);
  return nextQueue;
}

export interface PullNotesAdapter {
  pullNotes?: () => Promise<{ ok: boolean; notes: SelfNoteDocument[] }>;
  isOnline?: () => boolean;
}

export async function pullStudentNotesFromServer(
  _studentToken?: string,
  adapter?: PullNotesAdapter,
): Promise<SelfNoteDocument[]> {
  const { fallbackNotesKey, remoteCacheKey } = getScopedStorageKeys();
  const localNotes = await idbGetAll<SelfNoteDocument>(STORE_NOTES, fallbackNotesKey);
  const queue = await listSyncQueueFromDb();

  const online = adapter?.isOnline
    ? adapter.isOnline()
    : typeof navigator === 'undefined' || navigator.onLine !== false;

  if (online) {
    try {
      const pullFn = adapter?.pullNotes || pullStudentNotesFromCloud;
      const cloudRes = await pullFn();
      if (cloudRes.ok && Array.isArray(cloudRes.notes)) {
        writeFallbackList(remoteCacheKey, cloudRes.notes);
      }
    } catch {
      // Preserve existing cached mirror and local notes cleanly on error
    }
  }

  return reconcileRemoteWithLocalNotes(
    localNotes,
    readFallbackList<SelfNoteDocument>(remoteCacheKey),
    queue,
  );
}

export interface SyncNotesResult {
  syncedCount: number;
  failedCount: number;
  remainingQueue: SyncQueueEntry[];
  notes: SelfNoteDocument[];
  lastError?: string;
}

export interface FlushSyncAdapter {
  syncNote?: (
    note: SelfNoteDocument,
  ) => Promise<{ ok: boolean; offlineOrSkipped?: boolean; error?: string }>;
  deleteNote?: (
    noteId: string,
  ) => Promise<{ ok: boolean; offlineOrSkipped?: boolean; error?: string }>;
  isOnline?: () => boolean;
}

export async function flushSelfNoteSyncQueue(
  nowMs = Date.now(),
  adapter?: FlushSyncAdapter,
): Promise<SyncNotesResult> {
  const { fallbackNotesKey, fallbackQueueKey, remoteCacheKey } = getScopedStorageKeys();
  const queue = await listSyncQueueFromDb();
  const notes = await idbGetAll<SelfNoteDocument>(STORE_NOTES, fallbackNotesKey);

  if (queue.length === 0) {
    return {
      syncedCount: 0,
      failedCount: 0,
      remainingQueue: [],
      notes: notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    };
  }

  const online = adapter?.isOnline
    ? adapter.isOnline()
    : typeof navigator === 'undefined' || navigator.onLine !== false;

  // Never falsely mark queued edits as "synced" while offline
  if (!online) {
    return {
      syncedCount: 0,
      failedCount: 0,
      remainingQueue: queue,
      notes: notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    };
  }

  const syncFn = adapter?.syncNote || syncStudentNoteToCloud;
  const deleteFn = adapter?.deleteNote || deleteStudentNoteFromCloud;

  let mirror = readFallbackList<SelfNoteDocument>(remoteCacheKey);
  let syncedCount = 0;
  let failedCount = 0;
  let lastError: string | undefined;
  const remainingQueue: SyncQueueEntry[] = [];
  const nextNotesMap = new Map(notes.map((n) => [n.id, n]));
  const nowIso = new Date(nowMs).toISOString();

  for (const item of queue) {
    if (item.nextRetryAt && item.nextRetryAt > nowMs) {
      remainingQueue.push(item);
      continue;
    }

    if (item.operation === 'delete') {
      const res = await deleteFn(item.noteId);
      if (res.ok) {
        mirror = mirror.filter((m) => m.id !== item.noteId);
        nextNotesMap.delete(item.noteId);
        syncedCount += 1;
      } else if (res.offlineOrSkipped) {
        remainingQueue.push(item);
        lastError = res.error || lastError;
      } else {
        failedCount += 1;
        lastError = res.error || 'Could not delete note from cloud.';
        remainingQueue.push(scheduleSyncRetryFailure(item, lastError, nowMs));
      }
      continue;
    }

    const localNote = nextNotesMap.get(item.noteId);
    if (!localNote) {
      // Orphan upsert where local note no longer exists
      continue;
    }

    const res = await syncFn(localNote);
    if (res.ok) {
      const syncedNote: SelfNoteDocument = {
        ...localNote,
        syncStatus: 'synced',
        lastSyncedAt: nowIso,
      };
      nextNotesMap.set(syncedNote.id, syncedNote);
      mirror = [syncedNote, ...mirror.filter((m) => m.id !== syncedNote.id)];
      await idbPut(STORE_NOTES, syncedNote, fallbackNotesKey);
      syncedCount += 1;
    } else if (res.offlineOrSkipped) {
      remainingQueue.push(item);
      lastError = res.error || lastError;
    } else {
      failedCount += 1;
      lastError = res.error || 'Cloud sync failed. Saved locally for automatic retry.';
      const failedLocalNote: SelfNoteDocument = {
        ...localNote,
        syncStatus: 'failed',
      };
      nextNotesMap.set(failedLocalNote.id, failedLocalNote);
      await idbPut(STORE_NOTES, failedLocalNote, fallbackNotesKey);
      remainingQueue.push(scheduleSyncRetryFailure(item, lastError, nowMs));
    }
  }

  writeFallbackList(remoteCacheKey, mirror);
  await idbReplaceAll(STORE_SYNC_QUEUE, remainingQueue, fallbackQueueKey);

  return {
    syncedCount,
    failedCount,
    remainingQueue,
    notes: Array.from(nextNotesMap.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    ),
    lastError,
  };
}

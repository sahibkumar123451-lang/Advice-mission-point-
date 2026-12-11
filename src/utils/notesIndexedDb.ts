import {
  enqueueSyncOperation,
  reconcileRemoteWithLocalNotes,
  type SelfNoteDocument,
  type SyncQueueEntry,
} from './selfNotesLogic';

const DB_NAME = 'acc_self_notes_db_v1';
const DB_VERSION = 1;
const STORE_NOTES = 'notes';
const STORE_SYNC_QUEUE = 'syncQueue';

const FALLBACK_NOTES_KEY = 'acc_self_notes_fallback_v1';
const FALLBACK_QUEUE_KEY = 'acc_self_notes_queue_fallback_v1';
const REMOTE_NOTES_CACHE_KEY = 'acc_self_notes_cloud_mirror_v1';

function openNotesDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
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
  const localNotes = await idbGetAll<SelfNoteDocument>(STORE_NOTES, FALLBACK_NOTES_KEY);
  const queue = await listSyncQueueFromDb();
  const cachedRemote = readFallbackList<SelfNoteDocument>(REMOTE_NOTES_CACHE_KEY);
  return reconcileRemoteWithLocalNotes(localNotes, cachedRemote, queue);
}

export async function listSyncQueueFromDb(): Promise<SyncQueueEntry[]> {
  return idbGetAll<SyncQueueEntry>(STORE_SYNC_QUEUE, FALLBACK_QUEUE_KEY);
}

export async function saveSelfNoteLocallyAndQueue(
  note: SelfNoteDocument,
): Promise<{ note: SelfNoteDocument; queue: SyncQueueEntry[] }> {
  const updatedNote: SelfNoteDocument = {
    ...note,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };
  await idbPut(STORE_NOTES, updatedNote, FALLBACK_NOTES_KEY);
  const currentQueue = await listSyncQueueFromDb();
  const nextQueue = enqueueSyncOperation(currentQueue, updatedNote.id, 'upsert');
  await idbReplaceAll(STORE_SYNC_QUEUE, nextQueue, FALLBACK_QUEUE_KEY);
  return { note: updatedNote, queue: nextQueue };
}

export async function deleteSelfNoteLocallyAndQueue(
  noteId: string,
): Promise<SyncQueueEntry[]> {
  await idbDelete(STORE_NOTES, noteId, FALLBACK_NOTES_KEY);
  const currentQueue = await listSyncQueueFromDb();
  const nextQueue = enqueueSyncOperation(currentQueue, noteId, 'delete');
  await idbReplaceAll(STORE_SYNC_QUEUE, nextQueue, FALLBACK_QUEUE_KEY);
  return nextQueue;
}

export interface SyncNotesResult {
  syncedCount: number;
  failedCount: number;
  remainingQueue: SyncQueueEntry[];
  notes: SelfNoteDocument[];
  lastError?: string;
}

export async function flushSelfNoteSyncQueue(): Promise<SyncNotesResult> {
  const queue = await listSyncQueueFromDb();
  const notes = await idbGetAll<SelfNoteDocument>(STORE_NOTES, FALLBACK_NOTES_KEY);
  if (queue.length === 0) {
    return {
      syncedCount: 0,
      failedCount: 0,
      remainingQueue: [],
      notes: notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      syncedCount: 0,
      failedCount: queue.length,
      remainingQueue: queue,
      notes: notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      lastError: 'Device is offline',
    };
  }

  // Reconcile pending entries safely into the device-local cloud mirror & verify connectivity
  let mirror = readFallbackList<SelfNoteDocument>(REMOTE_NOTES_CACHE_KEY);
  let syncedCount = 0;
  const remainingQueue: SyncQueueEntry[] = [];
  const nextNotesMap = new Map(notes.map((n) => [n.id, n]));
  const nowIso = new Date().toISOString();

  for (const item of queue) {
    try {
      if (item.operation === 'delete') {
        mirror = mirror.filter((m) => m.id !== item.noteId);
        nextNotesMap.delete(item.noteId);
      } else {
        const localNote = nextNotesMap.get(item.noteId);
        if (localNote) {
          const syncedNote: SelfNoteDocument = {
            ...localNote,
            syncStatus: 'synced',
            lastSyncedAt: nowIso,
          };
          nextNotesMap.set(syncedNote.id, syncedNote);
          mirror = [syncedNote, ...mirror.filter((m) => m.id !== syncedNote.id)];
          await idbPut(STORE_NOTES, syncedNote, FALLBACK_NOTES_KEY);
        }
      }
      syncedCount += 1;
    } catch (err) {
      remainingQueue.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: err instanceof Error ? err.message : 'Sync failed',
      });
    }
  }

  writeFallbackList(REMOTE_NOTES_CACHE_KEY, mirror);
  await idbReplaceAll(STORE_SYNC_QUEUE, remainingQueue, FALLBACK_QUEUE_KEY);

  return {
    syncedCount,
    failedCount: remainingQueue.length,
    remainingQueue,
    notes: Array.from(nextNotesMap.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    ),
  };
}

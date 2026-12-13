import {
  enqueueSyncOperation,
  reconcileRemoteWithLocalNotes,
  setActiveNotesDraftScope,
  type SelfNoteDocument,
  type SyncQueueEntry,
} from './selfNotesLogic';
import { getStoredStudentToken } from './studentAuth';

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

export async function pullStudentNotesFromServer(
  studentToken: string,
): Promise<SelfNoteDocument[]> {
  const { fallbackNotesKey, remoteCacheKey } = getScopedStorageKeys();
  const localNotes = await idbGetAll<SelfNoteDocument>(STORE_NOTES, fallbackNotesKey);
  const queue = await listSyncQueueFromDb();

  try {
    const res = await fetch('/api/student/notes', {
      headers: { 'x-student-token': studentToken },
    });
    if (!res.ok) {
      return reconcileRemoteWithLocalNotes(
        localNotes,
        readFallbackList<SelfNoteDocument>(remoteCacheKey),
        queue,
      );
    }
    const payload = (await res.json()) as { notes?: SelfNoteDocument[] };
    const remoteNotes = Array.isArray(payload.notes) ? payload.notes : [];
    writeFallbackList(remoteCacheKey, remoteNotes);
    const merged = reconcileRemoteWithLocalNotes(localNotes, remoteNotes, queue);
    await idbReplaceAll(STORE_NOTES, merged, fallbackNotesKey);
    return merged;
  } catch {
    return reconcileRemoteWithLocalNotes(
      localNotes,
      readFallbackList<SelfNoteDocument>(remoteCacheKey),
      queue,
    );
  }
}

export interface SyncNotesResult {
  syncedCount: number;
  failedCount: number;
  remainingQueue: SyncQueueEntry[];
  notes: SelfNoteDocument[];
  lastError?: string;
}

export async function flushSelfNoteSyncQueue(): Promise<SyncNotesResult> {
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

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      syncedCount: 0,
      failedCount: queue.length,
      remainingQueue: queue,
      notes: notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      lastError: 'Device is offline',
    };
  }

  const studentToken = getStoredStudentToken();
  let mirror = readFallbackList<SelfNoteDocument>(remoteCacheKey);
  let syncedCount = 0;
  const remainingQueue: SyncQueueEntry[] = [];
  const nextNotesMap = new Map(notes.map((n) => [n.id, n]));
  const nowIso = new Date().toISOString();
  let lastError: string | undefined;

  for (const item of queue) {
    try {
      if (item.operation === 'delete') {
        if (studentToken) {
          const res = await fetch(`/api/student/notes/${encodeURIComponent(item.noteId)}`, {
            method: 'DELETE',
            headers: { 'x-student-token': studentToken },
          });
          if (!res.ok && res.status !== 404) {
            throw new Error(`Server delete failed (${res.status})`);
          }
        }
        mirror = mirror.filter((m) => m.id !== item.noteId);
        nextNotesMap.delete(item.noteId);
      } else {
        const localNote = nextNotesMap.get(item.noteId);
        if (localNote) {
          let syncedNote: SelfNoteDocument = {
            ...localNote,
            syncStatus: 'synced',
            lastSyncedAt: nowIso,
          };
          if (studentToken) {
            const res = await fetch(`/api/student/notes/${encodeURIComponent(localNote.id)}`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'x-student-token': studentToken,
              },
              body: JSON.stringify(syncedNote),
            });
            if (!res.ok) {
              throw new Error(`Server sync failed (${res.status})`);
            }
            const payload = (await res.json()) as { note?: SelfNoteDocument };
            if (payload.note) {
              syncedNote = { ...payload.note, syncStatus: 'synced', lastSyncedAt: nowIso };
            }
          }
          nextNotesMap.set(syncedNote.id, syncedNote);
          mirror = [syncedNote, ...mirror.filter((m) => m.id !== syncedNote.id)];
          await idbPut(STORE_NOTES, syncedNote, fallbackNotesKey);
        }
      }
      syncedCount += 1;
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Sync failed';
      remainingQueue.push({
        ...item,
        attempts: item.attempts + 1,
        lastError,
      });
    }
  }

  writeFallbackList(remoteCacheKey, mirror);
  await idbReplaceAll(STORE_SYNC_QUEUE, remainingQueue, fallbackQueueKey);

  return {
    syncedCount,
    failedCount: remainingQueue.length,
    remainingQueue,
    notes: Array.from(nextNotesMap.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    ),
    ...(lastError ? { lastError } : {}),
  };
}

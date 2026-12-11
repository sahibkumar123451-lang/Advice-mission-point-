export type NoteSyncState = 'synced' | 'pending' | 'failed';

export interface SelfNoteDocument {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: NoteSyncState;
  lastSyncedAt?: string;
}

export interface SyncQueueEntry {
  id: string;
  noteId: string;
  operation: 'upsert' | 'delete';
  queuedAt: string;
  attempts: number;
  lastError?: string;
}

export const BASE_SHEET_WIDTH_PX = 794;
export const BASE_SHEET_MIN_HEIGHT_PX = 1123;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.0;
export const ZOOM_STEP = 0.1;

export function createEmptySelfNote(
  title = 'Untitled Note',
  nowIso = new Date().toISOString(),
  id = `sn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
): SelfNoteDocument {
  return {
    id,
    title: title.trim() || 'Untitled Note',
    content: '',
    createdAt: nowIso,
    updatedAt: nowIso,
    syncStatus: 'pending',
  };
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  const rounded = Math.round(zoom * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

export function zoomInStep(currentZoom: number): number {
  return clampZoom(currentZoom + ZOOM_STEP);
}

export function zoomOutStep(currentZoom: number): number {
  return clampZoom(currentZoom - ZOOM_STEP);
}

export interface SheetDimensions {
  widthPx: number;
  heightPx: number;
  lineCount: number;
  maxLineChars: number;
  charCount: number;
}

export function measureCanvasSheetSize(
  content: string,
  options?: {
    charWidthPx?: number;
    lineHeightPx?: number;
    horizontalPaddingPx?: number;
    verticalPaddingPx?: number;
  },
): SheetDimensions {
  const charWidthPx = options?.charWidthPx ?? 9.4;
  const lineHeightPx = options?.lineHeightPx ?? 28;
  const horizontalPaddingPx = options?.horizontalPaddingPx ?? 112;
  const verticalPaddingPx = options?.verticalPaddingPx ?? 140;

  const normalized = (content || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const lineCount = Math.max(1, lines.length);
  let maxLineChars = 0;

  for (const line of lines) {
    if (line.length > maxLineChars) {
      maxLineChars = line.length;
    }
  }

  const requiredWidth = Math.ceil(maxLineChars * charWidthPx + horizontalPaddingPx);
  const requiredHeight = Math.ceil(lineCount * lineHeightPx + verticalPaddingPx);

  return {
    widthPx: Math.max(BASE_SHEET_WIDTH_PX, requiredWidth),
    heightPx: Math.max(BASE_SHEET_MIN_HEIGHT_PX, requiredHeight),
    lineCount,
    maxLineChars,
    charCount: normalized.length,
  };
}

export function computeScaledBoxSize(
  widthPx: number,
  heightPx: number,
  zoom: number,
): { scaledWidth: number; scaledHeight: number } {
  const safeZoom = clampZoom(zoom);
  return {
    scaledWidth: Math.ceil(widthPx * safeZoom),
    scaledHeight: Math.ceil(heightPx * safeZoom),
  };
}

export interface NoteHistoryState {
  past: string[];
  present: string;
  future: string[];
}

export function createHistoryState(initialContent: string): NoteHistoryState {
  return {
    past: [],
    present: initialContent,
    future: [],
  };
}

export function pushHistorySnapshot(
  state: NoteHistoryState,
  nextContent: string,
  maxHistory = 100,
): NoteHistoryState {
  if (nextContent === state.present) {
    return state;
  }
  const nextPast = [...state.past, state.present];
  const trimmedPast =
    nextPast.length > maxHistory ? nextPast.slice(nextPast.length - maxHistory) : nextPast;
  return {
    past: trimmedPast,
    present: nextContent,
    future: [],
  };
}

export function stepUndo(state: NoteHistoryState): NoteHistoryState {
  if (state.past.length === 0) {
    return state;
  }
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function stepRedo(state: NoteHistoryState): NoteHistoryState {
  if (state.future.length === 0) {
    return state;
  }
  const next = state.future[0];
  return {
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
}

export function enqueueSyncOperation(
  queue: SyncQueueEntry[],
  noteId: string,
  operation: 'upsert' | 'delete',
  nowIso = new Date().toISOString(),
): SyncQueueEntry[] {
  const withoutExisting = queue.filter((item) => item.noteId !== noteId);
  const entry: SyncQueueEntry = {
    id: `sync-${noteId}`,
    noteId,
    operation,
    queuedAt: nowIso,
    attempts: 0,
  };
  return [...withoutExisting, entry];
}

export function reconcileRemoteWithLocalNotes(
  localNotes: SelfNoteDocument[],
  remoteNotes: SelfNoteDocument[],
  queue: SyncQueueEntry[],
): SelfNoteDocument[] {
  const pendingDeleteIds = new Set(
    queue.filter((q) => q.operation === 'delete').map((q) => q.noteId),
  );
  const pendingUpsertIds = new Set(
    queue.filter((q) => q.operation === 'upsert').map((q) => q.noteId),
  );

  const byId = new Map<string, SelfNoteDocument>();

  for (const local of localNotes) {
    if (!pendingDeleteIds.has(local.id)) {
      byId.set(local.id, local);
    }
  }

  for (const remote of remoteNotes) {
    if (pendingDeleteIds.has(remote.id)) {
      continue;
    }
    const existing = byId.get(remote.id);
    if (!existing) {
      byId.set(remote.id, remote);
      continue;
    }
    if (pendingUpsertIds.has(remote.id) || existing.syncStatus !== 'synced') {
      continue;
    }
    if (remote.updatedAt > existing.updatedAt) {
      byId.set(remote.id, remote);
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

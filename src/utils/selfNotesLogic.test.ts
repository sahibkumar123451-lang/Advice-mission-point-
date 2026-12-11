import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_SHEET_MIN_HEIGHT_PX,
  BASE_SHEET_WIDTH_PX,
  clampZoom,
  computeScaledBoxSize,
  createEmptySelfNote,
  createHistoryState,
  enqueueSyncOperation,
  measureCanvasSheetSize,
  pushHistorySnapshot,
  reconcileRemoteWithLocalNotes,
  stepRedo,
  stepUndo,
  zoomInStep,
  zoomOutStep,
} from './selfNotesLogic';

test('measureCanvasSheetSize starts at A4 baseline and grows horizontally without line wrap', () => {
  const empty = measureCanvasSheetSize('');
  assert.equal(empty.widthPx, BASE_SHEET_WIDTH_PX);
  assert.equal(empty.heightPx, BASE_SHEET_MIN_HEIGHT_PX);
  assert.equal(empty.lineCount, 1);

  const veryLongSingleLine = 'A'.repeat(220);
  const grownWidth = measureCanvasSheetSize(veryLongSingleLine);
  assert.ok(grownWidth.widthPx > BASE_SHEET_WIDTH_PX);
  assert.equal(grownWidth.heightPx, BASE_SHEET_MIN_HEIGHT_PX);
  assert.equal(grownWidth.lineCount, 1);
  assert.equal(grownWidth.maxLineChars, 220);

  const manyLines = Array.from({ length: 60 }, (_, idx) => `Line ${idx + 1}`).join('\n');
  const grownHeight = measureCanvasSheetSize(manyLines);
  assert.equal(grownHeight.widthPx, BASE_SHEET_WIDTH_PX);
  assert.ok(grownHeight.heightPx > BASE_SHEET_MIN_HEIGHT_PX);
  assert.equal(grownHeight.lineCount, 60);
});

test('zoom helpers clamp between 50% and 200% and compute scaled outer container box', () => {
  assert.equal(clampZoom(0.1), 0.5);
  assert.equal(clampZoom(3.5), 2.0);
  assert.equal(zoomInStep(1.0), 1.1);
  assert.equal(zoomOutStep(1.0), 0.9);

  const scaled = computeScaledBoxSize(800, 1123, 1.5);
  assert.equal(scaled.scaledWidth, 1200);
  assert.equal(scaled.scaledHeight, 1685);
});

test('undo and redo history stack steps cleanly and clears future on new edits', () => {
  let history = createHistoryState('Hello');
  history = pushHistorySnapshot(history, 'Hello World');
  history = pushHistorySnapshot(history, 'Hello World!');
  assert.equal(history.present, 'Hello World!');

  history = stepUndo(history);
  assert.equal(history.present, 'Hello World');

  history = stepUndo(history);
  assert.equal(history.present, 'Hello');

  history = stepRedo(history);
  assert.equal(history.present, 'Hello World');

  history = pushHistorySnapshot(history, 'Hello Class 12');
  assert.equal(history.future.length, 0);
  assert.equal(history.present, 'Hello Class 12');
});

test('offline sync queue deduplicates operations and protects local edits against stale remote snapshots', () => {
  let queue = enqueueSyncOperation([], 'n1', 'upsert', '2026-12-01T10:00:00Z');
  queue = enqueueSyncOperation(queue, 'n1', 'upsert', '2026-12-01T10:01:00Z');
  assert.equal(queue.length, 1);
  assert.equal(queue[0].operation, 'upsert');

  queue = enqueueSyncOperation(queue, 'n2', 'delete', '2026-12-01T10:02:00Z');
  assert.equal(queue.length, 2);

  const localPending = {
    ...createEmptySelfNote('Local Edited', '2026-12-01T09:00:00Z', 'n1'),
    content: 'Latest offline draft',
    updatedAt: '2026-12-01T10:01:00Z',
    syncStatus: 'pending' as const,
  };
  const staleRemoteN1 = {
    ...createEmptySelfNote('Old Remote', '2026-12-01T09:00:00Z', 'n1'),
    content: 'Stale remote copy',
    updatedAt: '2026-12-01T12:00:00Z',
    syncStatus: 'synced' as const,
  };
  const deletedRemoteN2 = {
    ...createEmptySelfNote('Deleted Note', '2026-12-01T09:00:00Z', 'n2'),
    syncStatus: 'synced' as const,
  };
  const freshRemoteN3 = {
    ...createEmptySelfNote('Remote Note 3', '2026-12-01T11:00:00Z', 'n3'),
    syncStatus: 'synced' as const,
  };

  const merged = reconcileRemoteWithLocalNotes(
    [localPending],
    [staleRemoteN1, deletedRemoteN2, freshRemoteN3],
    queue,
  );
  assert.equal(merged.length, 2);
  assert.equal(merged.find((n) => n.id === 'n1')?.content, 'Latest offline draft');
  assert.equal(merged.find((n) => n.id === 'n2'), undefined);
  assert.equal(merged.find((n) => n.id === 'n3')?.title, 'Remote Note 3');
});

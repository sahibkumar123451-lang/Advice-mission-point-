import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoFormatLiveDateToken,
  BASE_SHEET_MIN_HEIGHT_PX,
  BASE_SHEET_WIDTH_PX,
  clampEditorZoom,
  clampZoom,
  computeAccountingTotals,
  computeScaledBoxSize,
  createEmptyAccountingBlock,
  createEmptySelfNote,
  createHistoryState,
  cyclePageWidthMode,
  editorZoomInStep,
  editorZoomOutStep,
  enqueueSyncOperation,
  extractNotePreviewAndSearchText,
  formatIndianNumberOnBlur,
  getDominantPageStyle,
  measureCanvasSheetSize,
  parseRupeesToPaiseBigInt,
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

test('editor zoom clamps between 20% and 150% and width mode cycles 100% -> 135% -> 165%', () => {
  assert.equal(clampEditorZoom(0.05), 0.2);
  assert.equal(clampEditorZoom(2.5), 1.5);
  assert.equal(editorZoomInStep(0.9), 1.0);
  assert.equal(editorZoomOutStep(0.3), 0.2);

  assert.equal(cyclePageWidthMode('100%'), '135%');
  assert.equal(cyclePageWidthMode('135%'), '165%');
  assert.equal(cyclePageWidthMode('165%'), '100%');
});

test('BigInt accounting calculations & Indian comma blur formatting preserve exact paise', () => {
  assert.equal(parseRupeesToPaiseBigInt('1,23,456.75'), 12345675n);
  assert.equal(parseRupeesToPaiseBigInt('5000000000000.50'), 500000000000050n);
  assert.equal(formatIndianNumberOnBlur('123456'), '1,23,456.00');
  assert.equal(formatIndianNumberOnBlur('12345678.5'), '1,23,45,678.50');

  const journal = createEmptyAccountingBlock('journal');
  journal.rows = [
    { date: '02/03/2026', particulars: 'Cash A/c Dr.', lf: '1', debit: '125000', credit: '' },
    { date: '', particulars: 'To Capital A/c', lf: '2', debit: '', credit: '1,25,000.00' },
  ];
  const totals = computeAccountingTotals(journal);
  assert.equal(totals.balanced, true);
  assert.equal(totals.drPaise, 12500000n);
  assert.equal(totals.statusLabel, 'Dr. & Cr. Balanced');

  const ledger = createEmptyAccountingBlock('ledger');
  ledger.rows = [{ date: '', particulars: 'To Sales A/c', jf: '', amount: '5000' }];
  ledger.rightRows = [{ date: '', particulars: 'By Rent A/c', jf: '', amount: '3500' }];
  const ledgerTotals = computeAccountingTotals(ledger);
  assert.equal(ledgerTotals.balanced, false);
  assert.equal(ledgerTotals.diffPaise, 150000n);
  assert.equal(ledgerTotals.statusLabel, 'Diff ₹ 1,500.00 Dr. higher');
});

test('autoFormatLiveDateToken formats dates step-by-step during typing', () => {
  assert.deepEqual(autoFormatLiveDateToken('2 ', '2', true), {
    startOffset: 0,
    replacement: '02/',
  });
  assert.deepEqual(autoFormatLiveDateToken('02/3', '02/', true), {
    startOffset: 0,
    replacement: '02/03',
  });
  assert.deepEqual(autoFormatLiveDateToken('02/03 ', '02/03', true), {
    startOffset: 0,
    replacement: '02/03/',
  });
  assert.deepEqual(autoFormatLiveDateToken('02-03-2002', '02-03-200', true), {
    startOffset: 0,
    replacement: '02/03/2002',
  });
  assert.deepEqual(autoFormatLiveDateToken('02032002', '0203200', true), {
    startOffset: 0,
    replacement: '02/03/2002',
  });

  // Prose mode preserves text prefix
  assert.deepEqual(
    autoFormatLiveDateToken('Dated 02-03-2002', 'Dated 02-03-200', false),
    {
      startOffset: 6,
      replacement: '02/03/2002',
    },
  );
  // Deleting never triggers replacement
  assert.equal(autoFormatLiveDateToken('02/0', '02/03', true), null);
});

test('extractNotePreviewAndSearchText & getDominantPageStyle inspect multi-page documents', () => {
  const note = createEmptySelfNote('Accounts Ch1');
  note.pages = [
    {
      id: 'p1',
      pageStyle: 'hindi',
      blocks: [
        { id: 'b1', type: 'prose', html: '<div>Journal &amp; Ledger Notes</div>' },
        {
          ...createEmptyAccountingBlock('journal'),
          rows: [{ date: '01/04/2026', particulars: 'Cash A/c Dr.', lf: '', debit: '500', credit: '' }],
        },
      ],
      shapes: [],
    },
  ];
  assert.equal(getDominantPageStyle(note), 'Hindi Page');
  const preview = extractNotePreviewAndSearchText(note);
  assert.ok(preview.includes('Journal & Ledger Notes'));
  assert.ok(preview.includes('Cash A/c Dr.'));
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

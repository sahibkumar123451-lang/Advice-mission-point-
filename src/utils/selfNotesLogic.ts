export type NoteSyncState = 'synced' | 'pending' | 'failed';

export type PageStyle = 'plain' | 'hindi' | 'english';

export type PaperColor =
  | '#FFFFFF'
  | '#FFFDF7'
  | '#FEFCE8'
  | '#F0F9FF'
  | '#F0FDF4';

export type PageWidthMode = '100%' | '135%' | '165%';

export type AccountingFormatType =
  | 'journal'
  | 'ledger'
  | 'cash_book'
  | 'trial_balance'
  | 'balance_sheet';

export type AccountingRowRecord = Record<string, string>;

export interface AccountingFormatBlockData {
  id: string;
  type: 'format';
  formatType: AccountingFormatType;
  title?: string;
  rows: AccountingRowRecord[];
  /** Used for Ledger T-Format right-hand Credit (Cr.) panel */
  rightRows?: AccountingRowRecord[];
}

export interface ProseBlockData {
  id: string;
  type: 'prose';
  html: string;
}

export type PageBlockData = ProseBlockData | AccountingFormatBlockData;

export type ShapeType = 'rectangle' | 'circle' | 'triangle' | 'arrow' | 'line';

export interface NoteShapeItem {
  id: string;
  shapeType: ShapeType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string;
  strokeWidth: number;
}

export interface NotePageData {
  id: string;
  pageStyle: PageStyle;
  blocks: PageBlockData[];
  shapes: NoteShapeItem[];
}

export interface CursorSnapshot {
  pageIndex: number;
  blockId: string;
  offset: number;
  cellKey?: string;
}

export interface EditorDocumentSnapshot {
  title: string;
  subject: string;
  classLevel: string;
  chapter: string;
  notebook: string;
  paperColor: PaperColor;
  pageWidthMode: PageWidthMode;
  pages: NotePageData[];
}

export interface NoteDraftSnapshot {
  noteId: string;
  savedAt: string;
  snapshot: EditorDocumentSnapshot;
  cursor?: CursorSnapshot;
}

export interface SelfNoteDocument {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: NoteSyncState;
  lastSyncedAt?: string;
  // Extended Typing Assets-style metadata & structured multi-page data
  subject?: string;
  classLevel?: string;
  chapter?: string;
  notebook?: string;
  isFavorite?: boolean;
  isTrashed?: boolean;
  trashedAt?: string;
  pageStyle?: 'plain' | 'hindi';
  paperColor?: PaperColor;
  pageWidthMode?: PageWidthMode;
  pages?: NotePageData[];
}

export interface SyncQueueEntry {
  id: string;
  noteId: string;
  operation: 'upsert' | 'delete';
  queuedAt: string;
  attempts: number;
  nextRetryAt?: number;
  lastError?: string;
}

export const BASE_SHEET_WIDTH_PX = 794;
export const BASE_SHEET_MIN_HEIGHT_PX = 1123;
export const PAGE_MIN_HEIGHT_PX = 680;
export const MAX_NOTE_PAGES = 50;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.0;
export const EDITOR_MIN_ZOOM = 0.2;
export const EDITOR_MAX_ZOOM = 1.5;
export const ZOOM_STEP = 0.1;

export const PAPER_COLORS: ReadonlyArray<{
  label: string;
  value: PaperColor;
}> = [
  { label: 'Crisp White', value: '#FFFFFF' },
  { label: 'Warm Ivory', value: '#FFFDF7' },
  { label: 'Soft Cream', value: '#FEFCE8' },
  { label: 'Sky Tint', value: '#F0F9FF' },
  { label: 'Mint Tint', value: '#F0FDF4' },
];

export const INK_COLORS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: 'Charcoal', value: '#1F2937' },
  { label: 'Soft Navy', value: '#2B4C7E' },
  { label: 'Soft Forest', value: '#265947' },
  { label: 'Royal Blue', value: '#1D4ED8' },
  { label: 'Crimson', value: '#BE123C' },
];

export const HIGHLIGHT_COLORS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: 'Yellow', value: '#FEF08A' },
  { label: 'Mint', value: '#BBF7D0' },
  { label: 'Sky', value: '#BAE6FD' },
  { label: 'Rose', value: '#FECDD3' },
];

export const SHAPE_COLORS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: 'Royal Blue', value: '#1D4ED8' },
  { label: 'Charcoal', value: '#1F2937' },
  { label: 'Soft Navy', value: '#2B4C7E' },
  { label: 'Soft Forest', value: '#265947' },
  { label: 'Crimson', value: '#BE123C' },
  { label: 'Amber', value: '#D97706' },
];

export function makeNoteId(prefix = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createBlankPage(
  pageStyle: PageStyle = 'plain',
  initialHtml = '',
): NotePageData {
  return {
    id: makeNoteId('pg'),
    pageStyle,
    blocks: [
      {
        id: makeNoteId('pr'),
        type: 'prose',
        html: initialHtml,
      },
    ],
    shapes: [],
  };
}

export function createDefaultAccountingRows(
  formatType: AccountingFormatType,
): { rows: AccountingRowRecord[]; rightRows?: AccountingRowRecord[]; title?: string } {
  if (formatType === 'journal') {
    return {
      title: 'Journal Entry',
      rows: Array.from({ length: 5 }, () => ({
        date: '',
        particulars: '',
        lf: '',
        debit: '',
        credit: '',
      })),
    };
  }
  if (formatType === 'ledger') {
    return {
      title: 'Cash A/c',
      rows: Array.from({ length: 4 }, () => ({
        date: '',
        particulars: 'To ',
        jf: '',
        amount: '',
      })),
      rightRows: Array.from({ length: 4 }, () => ({
        date: '',
        particulars: 'By ',
        jf: '',
        amount: '',
      })),
    };
  }
  if (formatType === 'cash_book') {
    return {
      title: 'Cash Book',
      rows: Array.from({ length: 4 }, () => ({
        drDate: '',
        receipts: 'To ',
        drAmount: '',
        crDate: '',
        payments: 'By ',
        crAmount: '',
      })),
    };
  }
  if (formatType === 'trial_balance') {
    return {
      title: 'Trial Balance',
      rows: Array.from({ length: 4 }, (_, idx) => ({
        sno: String(idx + 1),
        accountName: '',
        lf: '',
        debit: '',
        credit: '',
      })),
    };
  }
  return {
    title: 'Balance Sheet',
    rows: Array.from({ length: 4 }, () => ({
      liabilities: '',
      liabAmount: '',
      assets: '',
      assetAmount: '',
    })),
  };
}

export function createEmptyAccountingBlock(
  formatType: AccountingFormatType,
): AccountingFormatBlockData {
  const defaults = createDefaultAccountingRows(formatType);
  return {
    id: makeNoteId('fmt'),
    type: 'format',
    formatType,
    title: defaults.title,
    rows: defaults.rows,
    ...(defaults.rightRows ? { rightRows: defaults.rightRows } : {}),
  };
}

export function createEmptySelfNote(
  title = 'Untitled Copy',
  nowIso = new Date().toISOString(),
  id = `sn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
): SelfNoteDocument {
  return {
    id,
    title: title.trim() || 'Untitled Copy',
    content: '',
    createdAt: nowIso,
    updatedAt: nowIso,
    syncStatus: 'pending',
    subject: 'General',
    classLevel: 'Class 12',
    chapter: '',
    notebook: 'General',
    isFavorite: false,
    isTrashed: false,
    pageStyle: 'plain',
    paperColor: '#FFFFFF',
    pageWidthMode: '100%',
    pages: [createBlankPage('plain', '')],
  };
}

export function normalizeNoteDocumentPages(note: SelfNoteDocument): NotePageData[] {
  if (Array.isArray(note.pages) && note.pages.length > 0) {
    return note.pages.map((p) => ({
      id: p.id || makeNoteId('pg'),
      pageStyle:
        p.pageStyle === 'hindi' || p.pageStyle === 'english' ? p.pageStyle : 'plain',
      blocks:
        Array.isArray(p.blocks) && p.blocks.length > 0
          ? p.blocks
          : [{ id: makeNoteId('pr'), type: 'prose', html: '' }],
      shapes: Array.isArray(p.shapes) ? p.shapes : [],
    }));
  }
  const fallbackStyle: PageStyle = note.pageStyle === 'hindi' ? 'hindi' : 'plain';
  return [createBlankPage(fallbackStyle, note.content || '')];
}

export function stripHtmlToPlainLines(html: string): string {
  if (!html) return '';
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|tr|h1|h2|h3|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\r\n/g, '\n');
}

export function extractNotePreviewAndSearchText(note: SelfNoteDocument): string {
  if (Array.isArray(note.pages) && note.pages.length > 0) {
    const parts: string[] = [];
    for (const page of note.pages) {
      for (const block of page.blocks) {
        if (block.type === 'prose') {
          const text = stripHtmlToPlainLines(block.html).trim();
          if (text) parts.push(text);
        } else {
          if (block.title) parts.push(block.title);
          for (const row of block.rows) {
            const vals = Object.values(row)
              .map((v) => v.trim())
              .filter(Boolean);
            if (vals.length > 0) parts.push(vals.join(' '));
          }
          if (block.rightRows) {
            for (const row of block.rightRows) {
              const vals = Object.values(row)
                .map((v) => v.trim())
                .filter(Boolean);
              if (vals.length > 0) parts.push(vals.join(' '));
            }
          }
        }
      }
    }
    return parts.join('\n').trim();
  }
  return stripHtmlToPlainLines(note.content || '').trim();
}

export function getDominantPageStyle(note: SelfNoteDocument): 'Plain Page' | 'Hindi Page' {
  if (Array.isArray(note.pages) && note.pages.length > 0) {
    return note.pages[0].pageStyle === 'hindi' ? 'Hindi Page' : 'Plain Page';
  }
  return note.pageStyle === 'hindi' ? 'Hindi Page' : 'Plain Page';
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  const rounded = Math.round(zoom * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

export function clampEditorZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  const rounded = Math.round(zoom * 100) / 100;
  return Math.min(EDITOR_MAX_ZOOM, Math.max(EDITOR_MIN_ZOOM, rounded));
}

export function editorZoomInStep(currentZoom: number): number {
  return clampEditorZoom(currentZoom + ZOOM_STEP);
}

export function editorZoomOutStep(currentZoom: number): number {
  return clampEditorZoom(currentZoom - ZOOM_STEP);
}

export function zoomInStep(currentZoom: number): number {
  return clampZoom(currentZoom + ZOOM_STEP);
}

export function zoomOutStep(currentZoom: number): number {
  return clampZoom(currentZoom - ZOOM_STEP);
}

export function getBaseWidthPxForMode(mode: PageWidthMode): number {
  if (mode === '135%') return 1160;
  if (mode === '165%') return 1420;
  return 860;
}

export function cyclePageWidthMode(current: PageWidthMode): PageWidthMode {
  if (current === '100%') return '135%';
  if (current === '135%') return '165%';
  return '100%';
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

export function computeSyncRetryDelayMs(attempts: number): number {
  const safeAttempts = Math.max(0, Math.min(8, Math.floor(attempts)));
  return Math.min(10 * 60 * 1000, 1500 * Math.pow(2, safeAttempts));
}

export function scheduleSyncRetryFailure(
  entry: SyncQueueEntry,
  errorMessage: string,
  nowMs = Date.now(),
): SyncQueueEntry {
  const nextAttempts = (entry.attempts || 0) + 1;
  return {
    ...entry,
    attempts: nextAttempts,
    nextRetryAt: nowMs + computeSyncRetryDelayMs(nextAttempts),
    lastError: errorMessage,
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

// =========================================================================
// Accounting Smart Calculations (BigInt Paise Precision & Indian Formatting)
// =========================================================================

export function parseRupeesToPaiseBigInt(raw: string): bigint {
  if (!raw || typeof raw !== 'string') return 0n;
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return 0n;
  const negative = cleaned.startsWith('-');
  const unsigned = cleaned.replace(/^[+-]/, '');
  if (!/^\d*(?:\.\d*)?$/.test(unsigned) || unsigned === '' || unsigned === '.') {
    return 0n;
  }
  const [intPartRaw, decPartRaw = ''] = unsigned.split('.');
  const intPart = intPartRaw || '0';
  const decPadded = (decPartRaw + '00').slice(0, 2);
  try {
    const val = BigInt(intPart) * 100n + BigInt(decPadded);
    return negative ? -val : val;
  } catch {
    return 0n;
  }
}

export function formatIndianIntegerString(digits: string): string {
  const clean = digits.replace(/^0+(?=\d)/, '') || '0';
  if (clean.length <= 3) return clean;
  const lastThree = clean.slice(-3);
  const rest = clean.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

export function formatPaiseBigIntToIndian(paise: bigint): string {
  const negative = paise < 0n;
  const absVal = negative ? -paise : paise;
  const whole = absVal / 100n;
  const frac = absVal % 100n;
  const intStr = formatIndianIntegerString(whole.toString());
  const fracStr = frac.toString().padStart(2, '0');
  return `${negative ? '-' : ''}${intStr}.${fracStr}`;
}

export function formatIndianNumberOnBlur(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const cleaned = trimmed.replace(/[₹,\s]/g, '');
  if (!/^[+-]?\d+(?:\.\d*)?$/.test(cleaned)) {
    return trimmed;
  }
  const paise = parseRupeesToPaiseBigInt(cleaned);
  return formatPaiseBigIntToIndian(paise);
}

export interface AccountingTotalsSummary {
  drPaise: bigint;
  crPaise: bigint;
  diffPaise: bigint;
  balanced: boolean;
  statusLabel: string;
}

export function computeAccountingTotals(
  block: AccountingFormatBlockData,
): AccountingTotalsSummary {
  let drPaise = 0n;
  let crPaise = 0n;

  if (block.formatType === 'journal' || block.formatType === 'trial_balance') {
    for (const row of block.rows) {
      drPaise += parseRupeesToPaiseBigInt(row.debit || '');
      crPaise += parseRupeesToPaiseBigInt(row.credit || '');
    }
  } else if (block.formatType === 'ledger') {
    for (const row of block.rows) {
      drPaise += parseRupeesToPaiseBigInt(row.amount || '');
    }
    for (const row of block.rightRows || []) {
      crPaise += parseRupeesToPaiseBigInt(row.amount || '');
    }
  } else if (block.formatType === 'cash_book') {
    for (const row of block.rows) {
      drPaise += parseRupeesToPaiseBigInt(row.drAmount || '');
      crPaise += parseRupeesToPaiseBigInt(row.crAmount || '');
    }
  } else if (block.formatType === 'balance_sheet') {
    // Liabilities (Cr. side conventionally left in Indian format) vs Assets (Dr. side right)
    for (const row of block.rows) {
      drPaise += parseRupeesToPaiseBigInt(row.liabAmount || '');
      crPaise += parseRupeesToPaiseBigInt(row.assetAmount || '');
    }
  }

  const diffPaise = drPaise >= crPaise ? drPaise - crPaise : crPaise - drPaise;
  const balanced = diffPaise === 0n;

  let statusLabel = '';
  if (block.formatType === 'balance_sheet') {
    if (balanced) {
      statusLabel =
        drPaise === 0n ? 'Liabilities & Assets Balanced' : 'Balanced · Tallied';
    } else if (drPaise > crPaise) {
      statusLabel = `Diff ₹ ${formatPaiseBigIntToIndian(diffPaise)} Liabilities higher`;
    } else {
      statusLabel = `Diff ₹ ${formatPaiseBigIntToIndian(diffPaise)} Assets higher`;
    }
  } else {
    if (balanced) {
      statusLabel = 'Dr. & Cr. Balanced';
    } else if (drPaise > crPaise) {
      statusLabel = `Diff ₹ ${formatPaiseBigIntToIndian(diffPaise)} Dr. higher`;
    } else {
      statusLabel = `Diff ₹ ${formatPaiseBigIntToIndian(diffPaise)} Cr. higher`;
    }
  }

  return {
    drPaise,
    crPaise,
    diffPaise,
    balanced,
    statusLabel,
  };
}

// =========================================================================
// Live Step-by-Step Date Auto-Formatter
// Examples:
// - Date cell: "2 " -> "02/", "02/3" -> "02/03", "02/03 " -> "02/03/", "02/03/2002" -> "02/03/2002"
// - Also "02-03-2002" or "02032002" -> "02/03/2002"
// =========================================================================

export function autoFormatLiveDateToken(
  textBeforeCaret: string,
  prevTextBeforeCaret: string,
  isDateCell: boolean,
): { startOffset: number; replacement: string } | null {
  // Never interfere when user is deleting text
  if (textBeforeCaret.length <= prevTextBeforeCaret.length) {
    return null;
  }

  if (isDateCell) {
    const val = textBeforeCaret;

    // 1. Compact 8-digit date: 02032002 -> 02/03/2002
    const compact8 = /^(\d{2})(\d{2})(\d{4})$/.exec(val);
    if (compact8) {
      const dd = Number(compact8[1]);
      const mm = Number(compact8[2]);
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
        return { startOffset: 0, replacement: `${compact8[1]}/${compact8[2]}/${compact8[3]}` };
      }
    }

    // 2. Compact 4-digit partial day+month: 0203 -> 02/03/
    const compact4 = /^(\d{2})(\d{2})$/.exec(val);
    if (compact4 && Number(compact4[1]) >= 1 && Number(compact4[1]) <= 31 && Number(compact4[2]) >= 1 && Number(compact4[2]) <= 12) {
      return { startOffset: 0, replacement: `${compact4[1]}/${compact4[2]}/` };
    }

    // 3. Hyphen separated full/partial: 02-03-2002 or 2-3-2002
    const fullHyphen = /^(\d{1,2})[-/\s](\d{1,2})[-/\s](\d{4})$/.exec(val);
    if (fullHyphen) {
      const dd = fullHyphen[1].padStart(2, '0');
      const mm = fullHyphen[2].padStart(2, '0');
      return { startOffset: 0, replacement: `${dd}/${mm}/${fullHyphen[3]}` };
    }

    // 4. Step 1: single/double day followed by space/hyphen/slash ("2 " -> "02/")
    const stepDay = /^(\d{1,2})[\s\-/]$/.exec(val);
    if (stepDay) {
      const ddNum = Number(stepDay[1]);
      if (ddNum >= 1 && ddNum <= 31) {
        return { startOffset: 0, replacement: `${stepDay[1].padStart(2, '0')}/` };
      }
    }

    // 5. Step 2: DD/ + single digit month 2..9 ("02/3" -> "02/03")
    const stepMonthAutoPad = /^(\d{2})\/([2-9])$/.exec(val);
    if (stepMonthAutoPad) {
      return { startOffset: 0, replacement: `${stepMonthAutoPad[1]}/0${stepMonthAutoPad[2]}` };
    }

    // 6. Step 3: DD/M(M) followed by separator ("02/3 " or "02/03 " or "02/1 " -> "02/03/")
    const stepMonthDone = /^(\d{2})\/(\d{1,2})[\s\-/]$/.exec(val);
    if (stepMonthDone) {
      const mmNum = Number(stepMonthDone[2]);
      if (mmNum >= 1 && mmNum <= 12) {
        return {
          startOffset: 0,
          replacement: `${stepMonthDone[1]}/${stepMonthDone[2].padStart(2, '0')}/`,
        };
      }
    }

    // 7. Direct space-separated "2 3" if pasted/typed fast
    const stepSpacePair = /^(\d{1,2})\s+([2-9])$/.exec(val);
    if (stepSpacePair) {
      return {
        startOffset: 0,
        replacement: `${stepSpacePair[1].padStart(2, '0')}/0${stepSpacePair[2]}`,
      };
    }

    return null;
  }

  // Normal Prose Mode: operate only on token at the tail before caret
  // Pattern 1: compact 8 digits at word boundary: "02032002" -> "02/03/2002"
  const proseCompact8 = /(^|[\s(])(\d{2})(\d{2})(19\d{2}|20\d{2})$/.exec(textBeforeCaret);
  if (proseCompact8) {
    const dd = Number(proseCompact8[2]);
    const mm = Number(proseCompact8[3]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      const startOffset = textBeforeCaret.length - proseCompact8[0].length + proseCompact8[1].length;
      return {
        startOffset,
        replacement: `${proseCompact8[2]}/${proseCompact8[3]}/${proseCompact8[4]}`,
      };
    }
  }

  // Pattern 2: hyphenated date: "02-03-2002" or "2-3-2002" -> "02/03/2002"
  const proseHyphenFull = /(^|[\s(])(\d{1,2})-(\d{1,2})-(19\d{2}|20\d{2})$/.exec(textBeforeCaret);
  if (proseHyphenFull) {
    const dd = Number(proseHyphenFull[2]);
    const mm = Number(proseHyphenFull[3]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      const startOffset = textBeforeCaret.length - proseHyphenFull[0].length + proseHyphenFull[1].length;
      return {
        startOffset,
        replacement: `${proseHyphenFull[2].padStart(2, '0')}/${proseHyphenFull[3].padStart(2, '0')}/${proseHyphenFull[4]}`,
      };
    }
  }

  // Pattern 3: "2 3" -> "02/03" (2..9) or "02/3" -> "02/03" or "2 12 " -> "02/12/"
  const proseSpacePair = /(^|[\s(])(\d{1,2})\s([2-9])$/.exec(textBeforeCaret);
  if (proseSpacePair) {
    const dd = Number(proseSpacePair[2]);
    if (dd >= 1 && dd <= 31) {
      const startOffset = textBeforeCaret.length - proseSpacePair[0].length + proseSpacePair[1].length;
      return {
        startOffset,
        replacement: `${proseSpacePair[2].padStart(2, '0')}/0${proseSpacePair[3]}`,
      };
    }
  }

  // Pattern 4: "2 12 " or "2 1 " -> "02/12/" or "02/01/"
  const proseSpaceThird = /(^|[\s(])(\d{1,2})[\s-](\d{1,2})[\s-]$/.exec(textBeforeCaret);
  if (proseSpaceThird) {
    const dd = Number(proseSpaceThird[2]);
    const mm = Number(proseSpaceThird[3]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      const startOffset = textBeforeCaret.length - proseSpaceThird[0].length + proseSpaceThird[1].length;
      return {
        startOffset,
        replacement: `${proseSpaceThird[2].padStart(2, '0')}/${proseSpaceThird[3].padStart(2, '0')}/`,
      };
    }
  }

  // Pattern 5: After already converted "02/03" + space or '-' -> "02/03/"
  const proseSlashSep = /(^|[\s(])(\d{2})\/(\d{1,2})[\s-]$/.exec(textBeforeCaret);
  if (proseSlashSep) {
    const dd = Number(proseSlashSep[2]);
    const mm = Number(proseSlashSep[3]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      const startOffset = textBeforeCaret.length - proseSlashSep[0].length + proseSlashSep[1].length;
      return {
        startOffset,
        replacement: `${proseSlashSep[2]}/${proseSlashSep[3].padStart(2, '0')}/`,
      };
    }
  }

  return null;
}

// =========================================================================
// Synchronous LocalStorage Draft Snapshots (Zero-Loss Auto-Recovery)
// =========================================================================

let activeDraftScopeId = 'guest';

export function setActiveNotesDraftScope(scopeId?: string | null): void {
  const clean = String(scopeId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  activeDraftScopeId = clean || 'guest';
}

function getScopedDraftKey(noteId: string): string {
  return `acc_self_note_draft_v3_${activeDraftScopeId}_${noteId}`;
}

export function saveLocalDraftSnapshot(draft: NoteDraftSnapshot): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getScopedDraftKey(draft.noteId), JSON.stringify(draft));
  } catch {
    // Ignore quota errors
  }
}

export function loadLocalDraftSnapshot(noteId: string): NoteDraftSnapshot | null {
  try {
    if (typeof localStorage === 'undefined' || !noteId) return null;
    const raw = localStorage.getItem(getScopedDraftKey(noteId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NoteDraftSnapshot;
    if (parsed && parsed.noteId === noteId && parsed.snapshot) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLocalDraftSnapshot(noteId: string): void {
  try {
    if (typeof localStorage === 'undefined' || !noteId) return;
    localStorage.removeItem(getScopedDraftKey(noteId));
  } catch {
    // Ignore errors
  }
}

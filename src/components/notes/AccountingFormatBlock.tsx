import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { CheckCircle2, Plus, Scale, Trash2, X } from 'lucide-react';
import {
  autoFormatLiveDateToken,
  computeAccountingTotals,
  formatIndianNumberOnBlur,
  formatPaiseBigIntToIndian,
  type AccountingFormatBlockData,
  type AccountingFormatType,
  type AccountingRowRecord,
  type PageStyle,
} from '../../utils/selfNotesLogic';

interface ColumnSpec {
  key: string;
  label: string;
  widthPct: string;
  kind: 'date' | 'text' | 'amount' | 'sno';
  placeholder?: string;
}

const JOURNAL_COLUMNS: ColumnSpec[] = [
  { key: 'date', label: 'Date', widthPct: '14%', kind: 'date', placeholder: 'DD/MM/YY' },
  {
    key: 'particulars',
    label: 'Particulars',
    widthPct: '44%',
    kind: 'text',
    placeholder: 'Account Dr. / To Account Cr.',
  },
  { key: 'lf', label: 'L.F.', widthPct: '8%', kind: 'text', placeholder: '' },
  { key: 'debit', label: 'Debit ₹', widthPct: '17%', kind: 'amount', placeholder: '0.00' },
  { key: 'credit', label: 'Credit ₹', widthPct: '17%', kind: 'amount', placeholder: '0.00' },
];

const LEDGER_SIDE_COLUMNS: ColumnSpec[] = [
  { key: 'date', label: 'Date', widthPct: '18%', kind: 'date', placeholder: 'DD/MM/YY' },
  {
    key: 'particulars',
    label: 'Particulars',
    widthPct: '42%',
    kind: 'text',
    placeholder: 'To / By...',
  },
  { key: 'jf', label: 'J.F.', widthPct: '10%', kind: 'text', placeholder: '' },
  { key: 'amount', label: 'Amount ₹', widthPct: '30%', kind: 'amount', placeholder: '0.00' },
];

const CASH_BOOK_COLUMNS: ColumnSpec[] = [
  { key: 'drDate', label: 'Date', widthPct: '11%', kind: 'date', placeholder: 'DD/MM' },
  { key: 'receipts', label: 'Receipts Dr.', widthPct: '24%', kind: 'text', placeholder: 'To ...' },
  { key: 'drAmount', label: 'Cash Dr. ₹', widthPct: '15%', kind: 'amount', placeholder: '0.00' },
  { key: 'crDate', label: 'Date', widthPct: '11%', kind: 'date', placeholder: 'DD/MM' },
  { key: 'payments', label: 'Payments Cr.', widthPct: '24%', kind: 'text', placeholder: 'By ...' },
  { key: 'crAmount', label: 'Cash Cr. ₹', widthPct: '15%', kind: 'amount', placeholder: '0.00' },
];

const TRIAL_BALANCE_COLUMNS: ColumnSpec[] = [
  { key: 'sno', label: 'S.No.', widthPct: '8%', kind: 'sno', placeholder: '1' },
  {
    key: 'accountName',
    label: 'Name of Accounts',
    widthPct: '50%',
    kind: 'text',
    placeholder: 'Account Head',
  },
  { key: 'lf', label: 'L.F.', widthPct: '8%', kind: 'text', placeholder: '' },
  {
    key: 'debit',
    label: 'Debit Balance ₹',
    widthPct: '17%',
    kind: 'amount',
    placeholder: '0.00',
  },
  {
    key: 'credit',
    label: 'Credit Balance ₹',
    widthPct: '17%',
    kind: 'amount',
    placeholder: '0.00',
  },
];

const BALANCE_SHEET_COLUMNS: ColumnSpec[] = [
  {
    key: 'liabilities',
    label: 'Liabilities',
    widthPct: '32%',
    kind: 'text',
    placeholder: 'Capital / Liabilities',
  },
  {
    key: 'liabAmount',
    label: 'Amount ₹',
    widthPct: '18%',
    kind: 'amount',
    placeholder: '0.00',
  },
  {
    key: 'assets',
    label: 'Assets',
    widthPct: '32%',
    kind: 'text',
    placeholder: 'Fixed / Current Assets',
  },
  {
    key: 'assetAmount',
    label: 'Amount ₹',
    widthPct: '18%',
    kind: 'amount',
    placeholder: '0.00',
  },
];

function getColumnsForFormat(formatType: AccountingFormatType): ColumnSpec[] {
  switch (formatType) {
    case 'journal':
      return JOURNAL_COLUMNS;
    case 'cash_book':
      return CASH_BOOK_COLUMNS;
    case 'trial_balance':
      return TRIAL_BALANCE_COLUMNS;
    case 'balance_sheet':
      return BALANCE_SHEET_COLUMNS;
    default:
      return LEDGER_SIDE_COLUMNS;
  }
}

function getEmptyRow(
  formatType: AccountingFormatType,
  side: 'left' | 'right',
  nextIndex: number,
): AccountingRowRecord {
  if (formatType === 'journal') {
    return { date: '', particulars: '', lf: '', debit: '', credit: '' };
  }
  if (formatType === 'ledger') {
    return side === 'left'
      ? { date: '', particulars: 'To ', jf: '', amount: '' }
      : { date: '', particulars: 'By ', jf: '', amount: '' };
  }
  if (formatType === 'cash_book') {
    return {
      drDate: '',
      receipts: 'To ',
      drAmount: '',
      crDate: '',
      payments: 'By ',
      crAmount: '',
    };
  }
  if (formatType === 'trial_balance') {
    return {
      sno: String(nextIndex + 1),
      accountName: '',
      lf: '',
      debit: '',
      credit: '',
    };
  }
  return { liabilities: '', liabAmount: '', assets: '', assetAmount: '' };
}

function getLineStepForPageStyle(pageStyle: PageStyle): number {
  if (pageStyle === 'hindi') return 36;
  if (pageStyle === 'english') return 32;
  return 30;
}

interface AccountingCellInputProps {
  value: string;
  placeholder?: string;
  kind: ColumnSpec['kind'];
  lineStep: number;
  readOnly?: boolean;
  borderColor: string;
  cellKey: string;
  registerRef: (cellKey: string, el: HTMLTextAreaElement | null) => void;
  onChangeValue: (nextVal: string) => void;
  onBlurFormat: () => void;
  onNavigateCell: (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    cellKey: string,
  ) => void;
  onFocusCell?: (cellKey: string) => void;
  searchQuery?: string;
}

function highlightReadOnlyText(text: string, query?: string): React.ReactNode {
  if (!query || !query.trim() || !text) return text;
  const q = query.trim();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={idx}
        data-reader-match="true"
        className="bg-amber-300 text-slate-900 px-0.5 rounded-xs"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    ),
  );
}

function AccountingCellInput({
  value,
  placeholder,
  kind,
  lineStep,
  readOnly,
  cellKey,
  registerRef,
  onChangeValue,
  onBlurFormat,
  onNavigateCell,
  onFocusCell,
  searchQuery,
}: AccountingCellInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const prevValueRef = useRef<string>(value);

  const syncHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const rawHeight = Math.max(lineStep, el.scrollHeight);
    const snapped = Math.max(1, Math.ceil(rawHeight / lineStep)) * lineStep;
    el.style.height = `${snapped}px`;
  }, [lineStep]);

  useEffect(() => {
    prevValueRef.current = value;
    syncHeight();
  }, [value, syncHeight]);

  if (readOnly) {
    return (
      <div
        className={`w-full px-1.5 whitespace-pre-wrap break-words text-[14px] text-slate-900 ${
          kind === 'amount'
            ? 'text-right tabular-nums font-medium'
            : kind === 'sno'
              ? 'text-center tabular-nums'
              : 'text-left'
        }`}
        style={{
          minHeight: `${lineStep}px`,
          lineHeight: `${lineStep}px`,
        }}
      >
        {highlightReadOnlyText(value || '', searchQuery)}
      </div>
    );
  }

  return (
    <textarea
      ref={(el) => {
        textareaRef.current = el;
        registerRef(cellKey, el);
      }}
      rows={1}
      value={value}
      placeholder={placeholder}
      data-cell-key={cellKey}
      onFocus={() => onFocusCell?.(cellKey)}
      onChange={(e) => {
        const el = e.target;
        const rawNext = el.value;
        const prev = prevValueRef.current;
        let finalValue = rawNext;
        let nextCaret = el.selectionStart ?? rawNext.length;

        if (kind === 'date') {
          const caret = el.selectionStart ?? rawNext.length;
          const textBeforeCaret = rawNext.slice(0, caret);
          const prevBeforeCaret = prev.slice(0, Math.max(0, caret - 1));
          const patch = autoFormatLiveDateToken(
            textBeforeCaret,
            prevBeforeCaret,
            true,
          );
          if (patch) {
            const afterCaret = rawNext.slice(caret);
            finalValue =
              textBeforeCaret.slice(0, patch.startOffset) +
              patch.replacement +
              afterCaret;
            nextCaret = patch.startOffset + patch.replacement.length;
          }
        }

        prevValueRef.current = finalValue;
        onChangeValue(finalValue);
        requestAnimationFrame(() => {
          syncHeight();
          if (finalValue !== rawNext && textareaRef.current) {
            try {
              textareaRef.current.setSelectionRange(nextCaret, nextCaret);
            } catch {
              // ignore selection range errors
            }
          }
        });
      }}
      onBlur={() => {
        if (kind === 'amount') {
          onBlurFormat();
        }
      }}
      onKeyDown={(e) => onNavigateCell(e, cellKey)}
      className={`w-full bg-transparent resize-none overflow-hidden px-1.5 py-0 text-[14px] text-slate-900 placeholder:text-slate-400/70 focus:outline-none focus:bg-blue-500/10 transition-colors ${
        kind === 'amount'
          ? 'text-right tabular-nums font-medium'
          : kind === 'sno'
            ? 'text-center tabular-nums'
            : 'text-left'
      }`}
      style={{
        minHeight: `${lineStep}px`,
        lineHeight: `${lineStep}px`,
      }}
    />
  );
}

interface AccountingFormatBlockProps {
  block: AccountingFormatBlockData;
  pageStyle: PageStyle;
  readOnly?: boolean;
  searchQuery?: string;
  onChangeBlock: (updated: AccountingFormatBlockData) => void;
  onDeleteBlock?: () => void;
}

export function AccountingFormatBlock({
  block,
  pageStyle,
  readOnly = false,
  searchQuery,
  onChangeBlock,
  onDeleteBlock,
}: AccountingFormatBlockProps) {
  const lineStep = getLineStepForPageStyle(pageStyle);
  const cellRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());

  const registerRef = useCallback((key: string, el: HTMLTextAreaElement | null) => {
    if (el) {
      cellRefs.current.set(key, el);
    } else {
      cellRefs.current.delete(key);
    }
  }, []);

  const totals = useMemo(() => computeAccountingTotals(block), [block]);

  const ruleBorderColor =
    pageStyle === 'hindi'
      ? 'rgba(59, 130, 246, 0.42)'
      : pageStyle === 'english'
        ? 'rgba(99, 102, 241, 0.35)'
        : 'rgba(100, 116, 139, 0.38)';

  const outerBorderColor =
    pageStyle === 'hindi'
      ? 'rgba(37, 99, 235, 0.55)'
      : pageStyle === 'english'
        ? 'rgba(79, 70, 229, 0.48)'
        : 'rgba(71, 85, 105, 0.48)';

  // Build ordered navigation list for keyboard movement
  const orderedCellKeys = useMemo(() => {
    if (block.formatType === 'ledger') {
      const leftCols = LEDGER_SIDE_COLUMNS;
      const rightCols = LEDGER_SIDE_COLUMNS;
      const maxLen = Math.max(block.rows.length, (block.rightRows || []).length);
      const keys: string[] = [];
      for (let r = 0; r < maxLen; r++) {
        if (r < block.rows.length) {
          for (const col of leftCols) keys.push(`L:${r}:${col.key}`);
        }
        if (r < (block.rightRows || []).length) {
          for (const col of rightCols) keys.push(`R:${r}:${col.key}`);
        }
      }
      return keys;
    }
    const cols = getColumnsForFormat(block.formatType);
    const keys: string[] = [];
    for (let r = 0; r < block.rows.length; r++) {
      for (const col of cols) keys.push(`M:${r}:${col.key}`);
    }
    return keys;
  }, [block.formatType, block.rows.length, block.rightRows]);

  const focusCell = useCallback((cellKey: string) => {
    const el = cellRefs.current.get(cellKey);
    if (el) {
      el.focus();
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // ignore
      }
    }
  }, []);

  const updateRowCell = (
    side: 'main' | 'left' | 'right',
    rowIndex: number,
    colKey: string,
    nextVal: string,
  ) => {
    if (side === 'right') {
      const nextRight = (block.rightRows || []).map((row, idx) =>
        idx === rowIndex ? { ...row, [colKey]: nextVal } : row,
      );
      onChangeBlock({ ...block, rightRows: nextRight });
      return;
    }
    const nextRows = block.rows.map((row, idx) =>
      idx === rowIndex ? { ...row, [colKey]: nextVal } : row,
    );
    onChangeBlock({ ...block, rows: nextRows });
  };

  const handleBlurFormat = (
    side: 'main' | 'left' | 'right',
    rowIndex: number,
    colKey: string,
  ) => {
    const targetList = side === 'right' ? block.rightRows || [] : block.rows;
    const raw = targetList[rowIndex]?.[colKey] || '';
    const formatted = formatIndianNumberOnBlur(raw);
    if (formatted !== raw) {
      updateRowCell(side, rowIndex, colKey, formatted);
    }
  };

  const handleAddRow = (side: 'main' | 'left' | 'right' = 'main'): string => {
    if (block.formatType === 'ledger') {
      if (side === 'right') {
        const nextIdx = (block.rightRows || []).length;
        const nextRight = [
          ...(block.rightRows || []),
          getEmptyRow('ledger', 'right', nextIdx),
        ];
        onChangeBlock({ ...block, rightRows: nextRight });
        return `R:${nextIdx}:date`;
      }
      if (side === 'left') {
        const nextIdx = block.rows.length;
        const nextRows = [...block.rows, getEmptyRow('ledger', 'left', nextIdx)];
        onChangeBlock({ ...block, rows: nextRows });
        return `L:${nextIdx}:date`;
      }
      // Both sides
      const nextL = block.rows.length;
      const nextR = (block.rightRows || []).length;
      onChangeBlock({
        ...block,
        rows: [...block.rows, getEmptyRow('ledger', 'left', nextL)],
        rightRows: [
          ...(block.rightRows || []),
          getEmptyRow('ledger', 'right', nextR),
        ],
      });
      return `L:${nextL}:date`;
    }

    const nextIdx = block.rows.length;
    const nextRows = [...block.rows, getEmptyRow(block.formatType, 'left', nextIdx)];
    onChangeBlock({ ...block, rows: nextRows });
    const firstCol = getColumnsForFormat(block.formatType)[0]?.key || 'date';
    return `M:${nextIdx}:${firstCol}`;
  };

  const handleDeleteRow = (side: 'main' | 'left' | 'right', rowIndex: number) => {
    if (side === 'right') {
      const current = block.rightRows || [];
      if (current.length <= 1) return;
      onChangeBlock({
        ...block,
        rightRows: current.filter((_, idx) => idx !== rowIndex),
      });
      return;
    }
    if (block.rows.length <= 1) return;
    onChangeBlock({
      ...block,
      rows: block.rows.filter((_, idx) => idx !== rowIndex),
    });
  };

  const handleNavigateCell = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    cellKey: string,
  ) => {
    const el = e.currentTarget;
    const [sideTag, rowStr, colKey] = cellKey.split(':');
    const rowIndex = Number(rowStr);

    // Ctrl+Enter -> Add new row immediately and focus it
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const targetSide =
        sideTag === 'R' ? 'right' : sideTag === 'L' ? 'left' : 'main';
      const newKey = handleAddRow(targetSide);
      requestAnimationFrame(() => focusCell(newKey));
      return;
    }

    // Tab / Shift+Tab -> move across ordered cells
    if (e.key === 'Tab') {
      const idx = orderedCellKeys.indexOf(cellKey);
      if (idx !== -1) {
        const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
        if (nextIdx >= 0 && nextIdx < orderedCellKeys.length) {
          e.preventDefault();
          focusCell(orderedCellKeys[nextIdx]);
          return;
        }
        if (!e.shiftKey && idx === orderedCellKeys.length - 1) {
          e.preventDefault();
          const newKey = handleAddRow(sideTag === 'R' ? 'right' : 'main');
          requestAnimationFrame(() => focusCell(newKey));
          return;
        }
      }
      return;
    }

    // ArrowLeft / ArrowRight when caret is at boundary
    if (e.key === 'ArrowLeft' && el.selectionStart === 0 && el.selectionEnd === 0) {
      const idx = orderedCellKeys.indexOf(cellKey);
      if (idx > 0) {
        e.preventDefault();
        focusCell(orderedCellKeys[idx - 1]);
      }
      return;
    }

    if (
      e.key === 'ArrowRight' &&
      el.selectionStart === el.value.length &&
      el.selectionEnd === el.value.length
    ) {
      const idx = orderedCellKeys.indexOf(cellKey);
      if (idx !== -1 && idx < orderedCellKeys.length - 1) {
        e.preventDefault();
        focusCell(orderedCellKeys[idx + 1]);
      }
      return;
    }

    // ArrowUp / ArrowDown
    if (e.key === 'ArrowUp') {
      const beforeCaret = el.value.slice(0, el.selectionStart ?? 0);
      if (!beforeCaret.includes('\n')) {
        const targetKey = `${sideTag}:${rowIndex - 1}:${colKey}`;
        if (cellRefs.current.has(targetKey)) {
          e.preventDefault();
          focusCell(targetKey);
        }
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      const afterCaret = el.value.slice(el.selectionEnd ?? el.value.length);
      if (!afterCaret.includes('\n')) {
        const targetKey = `${sideTag}:${rowIndex + 1}:${colKey}`;
        if (cellRefs.current.has(targetKey)) {
          e.preventDefault();
          focusCell(targetKey);
        }
      }
    }
  };

  const formatLabel =
    block.formatType === 'journal'
      ? 'Journal Entry'
      : block.formatType === 'ledger'
        ? 'Ledger Account (T-Format)'
        : block.formatType === 'cash_book'
          ? 'Cash Book'
          : block.formatType === 'trial_balance'
            ? 'Trial Balance'
            : 'Balance Sheet';

  return (
    <div
      contentEditable={false}
      data-accounting-block={block.id}
      className="my-2 select-none w-full"
      style={{ backgroundColor: 'transparent' }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Format Strip (Transparent blend with smart Dr./Cr. tally & controls) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 border-t border-x rounded-t-md"
        style={{
          borderColor: outerBorderColor,
          backgroundColor: 'rgba(15, 23, 42, 0.035)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 shrink-0">
            {formatLabel}
          </span>
          {block.formatType === 'ledger' ? (
            readOnly ? (
              <span className="text-sm font-bold text-slate-900">
                — {block.title || 'Cash A/c'}
              </span>
            ) : (
              <input
                type="text"
                value={block.title || ''}
                onChange={(e) => onChangeBlock({ ...block, title: e.target.value })}
                placeholder="Account Title (e.g. Cash A/c)"
                className="h-6 px-2 rounded border border-slate-400/50 bg-transparent text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 min-w-[140px]"
              />
            )
          ) : null}
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {/* Live BigInt Balance Badge */}
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums ${
              totals.balanced
                ? 'bg-emerald-500/15 text-emerald-800 border border-emerald-600/30'
                : 'bg-amber-500/15 text-amber-900 border border-amber-600/35'
            }`}
          >
            {totals.balanced ? (
              <CheckCircle2 className="w-3 h-3 shrink-0" />
            ) : (
              <Scale className="w-3 h-3 shrink-0" />
            )}
            <span>{totals.statusLabel}</span>
          </span>

          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => {
                  const nextKey = handleAddRow('main');
                  requestAnimationFrame(() => focusCell(nextKey));
                }}
                title="Add Row (Ctrl+Enter)"
                className="inline-flex items-center gap-1 h-6 px-2 rounded border border-slate-400/50 hover:bg-blue-600 hover:text-white hover:border-blue-600 text-[11px] font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Row</span>
              </button>

              {onDeleteBlock && (
                <button
                  type="button"
                  onClick={onDeleteBlock}
                  title="Remove format table"
                  aria-label="Remove format table"
                  className="inline-flex items-center justify-center w-6 h-6 rounded border border-red-400/50 text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Format Body: Ledger T-Format vs Unified Column Table */}
      {block.formatType === 'ledger' ? (
        <div
          className="grid grid-cols-1 md:grid-cols-2 border rounded-b-md overflow-hidden"
          style={{ borderColor: outerBorderColor }}
        >
          {/* Left Side: Debit (Dr.) */}
          <div
            className="border-b md:border-b-0 md:border-r-2"
            style={{ borderColor: outerBorderColor }}
          >
            <div
              className="flex items-center justify-between px-2 py-0.5 text-[11px] font-bold text-slate-800 border-b"
              style={{
                borderColor: ruleBorderColor,
                backgroundColor: 'rgba(30, 64, 175, 0.06)',
              }}
            >
              <span>Dr. (Debit)</span>
              <span className="tabular-nums">
                Total: ₹ {formatPaiseBigIntToIndian(totals.drPaise)}
              </span>
            </div>
            <table className="w-full table-fixed border-collapse">
              <colgroup>
                {LEDGER_SIDE_COLUMNS.map((col) => (
                  <col key={col.key} style={{ width: col.widthPct }} />
                ))}
                {!readOnly && <col style={{ width: '24px' }} />}
              </colgroup>
              <thead>
                <tr
                  className="border-b"
                  style={{
                    borderColor: outerBorderColor,
                    backgroundColor: 'rgba(15, 23, 42, 0.03)',
                  }}
                >
                  {LEDGER_SIDE_COLUMNS.map((col, idx) => (
                    <th
                      key={col.key}
                      className={`px-1.5 py-1 text-[11px] font-bold text-slate-800 ${
                        col.kind === 'amount' ? 'text-right' : 'text-left'
                      } ${idx > 0 ? 'border-l' : ''}`}
                      style={{ borderColor: ruleBorderColor }}
                    >
                      {col.label}
                    </th>
                  ))}
                  {!readOnly && <th className="w-6" />}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr
                    key={`L-${rowIndex}`}
                    className="border-b group"
                    style={{ borderColor: ruleBorderColor }}
                  >
                    {LEDGER_SIDE_COLUMNS.map((col, colIdx) => (
                      <td
                        key={col.key}
                        className={`align-top p-0 ${colIdx > 0 ? 'border-l' : ''}`}
                        style={{ borderColor: ruleBorderColor }}
                      >
                        <AccountingCellInput
                          value={row[col.key] || ''}
                          placeholder={col.placeholder}
                          kind={col.kind}
                          lineStep={lineStep}
                          readOnly={readOnly}
                          borderColor={ruleBorderColor}
                          cellKey={`L:${rowIndex}:${col.key}`}
                          registerRef={registerRef}
                          onChangeValue={(nextVal) =>
                            updateRowCell('left', rowIndex, col.key, nextVal)
                          }
                          onBlurFormat={() =>
                            handleBlurFormat('left', rowIndex, col.key)
                          }
                          onNavigateCell={handleNavigateCell}
                          searchQuery={searchQuery}
                        />
                      </td>
                    ))}
                    {!readOnly && (
                      <td className="align-middle text-center p-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow('left', rowIndex)}
                          disabled={block.rows.length <= 1}
                          aria-label="Delete Dr row"
                          className="w-5 h-5 inline-flex items-center justify-center rounded text-slate-400 hover:text-red-600 disabled:opacity-20 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!readOnly && (
              <div className="px-2 py-1 flex justify-start">
                <button
                  type="button"
                  onClick={() => {
                    const key = handleAddRow('left');
                    requestAnimationFrame(() => focusCell(key));
                  }}
                  className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  + Dr. Row
                </button>
              </div>
            )}
          </div>

          {/* Right Side: Credit (Cr.) */}
          <div>
            <div
              className="flex items-center justify-between px-2 py-0.5 text-[11px] font-bold text-slate-800 border-b"
              style={{
                borderColor: ruleBorderColor,
                backgroundColor: 'rgba(30, 64, 175, 0.06)',
              }}
            >
              <span>Cr. (Credit)</span>
              <span className="tabular-nums">
                Total: ₹ {formatPaiseBigIntToIndian(totals.crPaise)}
              </span>
            </div>
            <table className="w-full table-fixed border-collapse">
              <colgroup>
                {LEDGER_SIDE_COLUMNS.map((col) => (
                  <col key={col.key} style={{ width: col.widthPct }} />
                ))}
                {!readOnly && <col style={{ width: '24px' }} />}
              </colgroup>
              <thead>
                <tr
                  className="border-b"
                  style={{
                    borderColor: outerBorderColor,
                    backgroundColor: 'rgba(15, 23, 42, 0.03)',
                  }}
                >
                  {LEDGER_SIDE_COLUMNS.map((col, idx) => (
                    <th
                      key={col.key}
                      className={`px-1.5 py-1 text-[11px] font-bold text-slate-800 ${
                        col.kind === 'amount' ? 'text-right' : 'text-left'
                      } ${idx > 0 ? 'border-l' : ''}`}
                      style={{ borderColor: ruleBorderColor }}
                    >
                      {col.label}
                    </th>
                  ))}
                  {!readOnly && <th className="w-6" />}
                </tr>
              </thead>
              <tbody>
                {(block.rightRows || []).map((row, rowIndex) => (
                  <tr
                    key={`R-${rowIndex}`}
                    className="border-b group"
                    style={{ borderColor: ruleBorderColor }}
                  >
                    {LEDGER_SIDE_COLUMNS.map((col, colIdx) => (
                      <td
                        key={col.key}
                        className={`align-top p-0 ${colIdx > 0 ? 'border-l' : ''}`}
                        style={{ borderColor: ruleBorderColor }}
                      >
                        <AccountingCellInput
                          value={row[col.key] || ''}
                          placeholder={col.placeholder}
                          kind={col.kind}
                          lineStep={lineStep}
                          readOnly={readOnly}
                          borderColor={ruleBorderColor}
                          cellKey={`R:${rowIndex}:${col.key}`}
                          registerRef={registerRef}
                          onChangeValue={(nextVal) =>
                            updateRowCell('right', rowIndex, col.key, nextVal)
                          }
                          onBlurFormat={() =>
                            handleBlurFormat('right', rowIndex, col.key)
                          }
                          onNavigateCell={handleNavigateCell}
                          searchQuery={searchQuery}
                        />
                      </td>
                    ))}
                    {!readOnly && (
                      <td className="align-middle text-center p-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow('right', rowIndex)}
                          disabled={(block.rightRows || []).length <= 1}
                          aria-label="Delete Cr row"
                          className="w-5 h-5 inline-flex items-center justify-center rounded text-slate-400 hover:text-red-600 disabled:opacity-20 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!readOnly && (
              <div className="px-2 py-1 flex justify-start">
                <button
                  type="button"
                  onClick={() => {
                    const key = handleAddRow('right');
                    requestAnimationFrame(() => focusCell(key));
                  }}
                  className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  + Cr. Row
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          className="border rounded-b-md overflow-hidden"
          style={{ borderColor: outerBorderColor }}
        >
          <table className="w-full table-fixed border-collapse">
            <colgroup>
              {getColumnsForFormat(block.formatType).map((col) => (
                <col key={col.key} style={{ width: col.widthPct }} />
              ))}
              {!readOnly && <col style={{ width: '26px' }} />}
            </colgroup>

            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: outerBorderColor,
                  backgroundColor: 'rgba(15, 23, 42, 0.03)',
                }}
              >
                {getColumnsForFormat(block.formatType).map((col, idx) => (
                  <th
                    key={col.key}
                    className={`px-1.5 py-1.5 text-[11px] font-bold text-slate-800 ${
                      col.kind === 'amount'
                        ? 'text-right'
                        : col.kind === 'sno'
                          ? 'text-center'
                          : 'text-left'
                    } ${idx > 0 ? 'border-l' : ''}`}
                    style={{ borderColor: ruleBorderColor }}
                  >
                    {col.label}
                  </th>
                ))}
                {!readOnly && <th className="w-6" />}
              </tr>
            </thead>

            <tbody>
              {block.rows.map((row, rowIndex) => {
                const cols = getColumnsForFormat(block.formatType);
                return (
                  <tr
                    key={`M-${rowIndex}`}
                    className="border-b"
                    style={{ borderColor: ruleBorderColor }}
                  >
                    {cols.map((col, colIdx) => (
                      <td
                        key={col.key}
                        className={`align-top p-0 ${colIdx > 0 ? 'border-l' : ''}`}
                        style={{ borderColor: ruleBorderColor }}
                      >
                        <AccountingCellInput
                          value={row[col.key] || ''}
                          placeholder={col.placeholder}
                          kind={col.kind}
                          lineStep={lineStep}
                          readOnly={readOnly}
                          borderColor={ruleBorderColor}
                          cellKey={`M:${rowIndex}:${col.key}`}
                          registerRef={registerRef}
                          onChangeValue={(nextVal) =>
                            updateRowCell('main', rowIndex, col.key, nextVal)
                          }
                          onBlurFormat={() =>
                            handleBlurFormat('main', rowIndex, col.key)
                          }
                          onNavigateCell={handleNavigateCell}
                          searchQuery={searchQuery}
                        />
                      </td>
                    ))}
                    {!readOnly && (
                      <td className="align-middle text-center p-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow('main', rowIndex)}
                          disabled={block.rows.length <= 1}
                          aria-label="Delete row"
                          className="w-5 h-5 inline-flex items-center justify-center rounded text-slate-400 hover:text-red-600 disabled:opacity-20 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}

              {/* Summary Total Footer Row */}
              <tr
                className="font-bold text-slate-900"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.035)' }}
              >
                {block.formatType === 'cash_book' ? (
                  <>
                    <td
                      colSpan={2}
                      className="px-2 py-1 text-right text-xs border-r"
                      style={{ borderColor: ruleBorderColor }}
                    >
                      Dr. Total
                    </td>
                    <td
                      className="px-1.5 py-1 text-right text-xs tabular-nums border-r"
                      style={{ borderColor: ruleBorderColor }}
                    >
                      ₹ {formatPaiseBigIntToIndian(totals.drPaise)}
                    </td>
                    <td
                      colSpan={2}
                      className="px-2 py-1 text-right text-xs border-r"
                      style={{ borderColor: ruleBorderColor }}
                    >
                      Cr. Total
                    </td>
                    <td className="px-1.5 py-1 text-right text-xs tabular-nums">
                      ₹ {formatPaiseBigIntToIndian(totals.crPaise)}
                    </td>
                    {!readOnly && <td />}
                  </>
                ) : block.formatType === 'balance_sheet' ? (
                  <>
                    <td
                      className="px-2 py-1 text-right text-xs border-r"
                      style={{ borderColor: ruleBorderColor }}
                    >
                      Total Liabilities
                    </td>
                    <td
                      className="px-1.5 py-1 text-right text-xs tabular-nums border-r"
                      style={{ borderColor: ruleBorderColor }}
                    >
                      ₹ {formatPaiseBigIntToIndian(totals.drPaise)}
                    </td>
                    <td
                      className="px-2 py-1 text-right text-xs border-r"
                      style={{ borderColor: ruleBorderColor }}
                    >
                      Total Assets
                    </td>
                    <td className="px-1.5 py-1 text-right text-xs tabular-nums">
                      ₹ {formatPaiseBigIntToIndian(totals.crPaise)}
                    </td>
                    {!readOnly && <td />}
                  </>
                ) : (
                  <>
                    <td
                      colSpan={3}
                      className="px-2 py-1 text-right text-xs border-r"
                      style={{ borderColor: ruleBorderColor }}
                    >
                      Total
                    </td>
                    <td
                      className="px-1.5 py-1 text-right text-xs tabular-nums border-r"
                      style={{ borderColor: ruleBorderColor }}
                    >
                      ₹ {formatPaiseBigIntToIndian(totals.drPaise)}
                    </td>
                    <td className="px-1.5 py-1 text-right text-xs tabular-nums">
                      ₹ {formatPaiseBigIntToIndian(totals.crPaise)}
                    </td>
                    {!readOnly && <td />}
                  </>
                )}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

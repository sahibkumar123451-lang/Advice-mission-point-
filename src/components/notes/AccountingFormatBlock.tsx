import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { CheckCircle2, Minus, Plus, Scale, Trash2 } from 'lucide-react';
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
  { key: 'date', label: 'Date', widthPct: '14%', kind: 'date', placeholder: 'DD/MM/YYYY' },
  {
    key: 'particulars',
    label: 'Particulars',
    widthPct: '44%',
    kind: 'text',
    placeholder: '',
  },
  { key: 'lf', label: 'L.F.', widthPct: '8%', kind: 'text', placeholder: 'LF' },
  { key: 'debit', label: 'Debit (₹)', widthPct: '17%', kind: 'amount', placeholder: '0.00' },
  { key: 'credit', label: 'Credit (₹)', widthPct: '17%', kind: 'amount', placeholder: '0.00' },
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
  { key: 'jf', label: 'J.F.', widthPct: '10%', kind: 'text', placeholder: 'JF' },
  { key: 'amount', label: 'Amount (₹)', widthPct: '30%', kind: 'amount', placeholder: '0.00' },
];

const CASH_BOOK_COLUMNS: ColumnSpec[] = [
  { key: 'drDate', label: 'Date', widthPct: '11%', kind: 'date', placeholder: 'DD/MM' },
  { key: 'receipts', label: 'Receipts Dr.', widthPct: '24%', kind: 'text', placeholder: 'To ...' },
  { key: 'drAmount', label: 'Cash Dr. (₹)', widthPct: '15%', kind: 'amount', placeholder: '0.00' },
  { key: 'crDate', label: 'Date', widthPct: '11%', kind: 'date', placeholder: 'DD/MM' },
  { key: 'payments', label: 'Payments Cr.', widthPct: '24%', kind: 'text', placeholder: 'By ...' },
  { key: 'crAmount', label: 'Cash Cr. (₹)', widthPct: '15%', kind: 'amount', placeholder: '0.00' },
];

const TRIAL_BALANCE_COLUMNS: ColumnSpec[] = [
  { key: 'sno', label: 'S.No.', widthPct: '8%', kind: 'sno', placeholder: '1' },
  {
    key: 'accountName',
    label: 'Name of Accounts',
    widthPct: '50%',
    kind: 'text',
    placeholder: 'Account Name',
  },
  { key: 'lf', label: 'L.F.', widthPct: '8%', kind: 'text', placeholder: 'LF' },
  {
    key: 'debit',
    label: 'Debit Balance (₹)',
    widthPct: '17%',
    kind: 'amount',
    placeholder: '0.00',
  },
  {
    key: 'credit',
    label: 'Credit Balance (₹)',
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
    label: 'Amount (₹)',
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
    label: 'Amount (₹)',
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
    const currentHeight = parseInt(el.style.height || '0', 10);
    if (currentHeight > lineStep) {
      el.style.height = `${lineStep}px`;
    }
    const scrollH = el.scrollHeight;
    if (scrollH > lineStep + 2) {
      const snapped = Math.max(1, Math.ceil(scrollH / lineStep)) * lineStep;
      if (snapped !== currentHeight) {
        el.style.height = `${snapped}px`;
      }
    } else if (currentHeight !== lineStep) {
      el.style.height = `${lineStep}px`;
    }
  }, [lineStep]);

  useEffect(() => {
    prevValueRef.current = value;
    syncHeight();
  }, [value, syncHeight]);

  if (readOnly) {
    return (
      <div
        className={`w-full px-1.5 whitespace-pre-wrap break-words text-[13.5px] text-slate-900 ${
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
      cols={1}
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
      className={`block w-full min-w-0 bg-transparent resize-none overflow-hidden px-1 py-0 text-[13px] text-slate-900 placeholder:text-slate-400/65 focus:outline-none focus:bg-blue-500/8 transition-colors ${
        kind === 'amount'
          ? 'text-right tabular-nums font-medium'
          : kind === 'sno'
            ? 'text-center tabular-nums'
            : 'text-left'
      }`}
      style={{
        height: `${lineStep}px`,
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

  // Page nature drives table aesthetics:
  // - Hindi / English: open-sided red/coral column rules drawn directly onto copy blue lines
  // - Plain: crisp neutral slate register grid for blank paper
  const isRuledCopy = pageStyle === 'hindi' || pageStyle === 'english';
  const rulePrimaryColor = isRuledCopy ? '#EF4444' : '#475569';
  const ruleColColor = isRuledCopy ? '#F87171' : '#94A3B8';
  const rowHorizontalBorder =
    pageStyle === 'hindi'
      ? '1.5px solid #93C5FD'
      : pageStyle === 'english'
        ? '1.5px solid #BFDBFE'
        : '1px solid #CBD5E1';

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

  const handleRemoveLastRow = () => {
    if (block.formatType === 'ledger') {
      const nextRows = block.rows.length > 1 ? block.rows.slice(0, -1) : block.rows;
      const currentRight = block.rightRows || [];
      const nextRight =
        currentRight.length > 1 ? currentRight.slice(0, -1) : currentRight;
      onChangeBlock({ ...block, rows: nextRows, rightRows: nextRight });
      return;
    }
    if (block.rows.length <= 1) return;
    onChangeBlock({ ...block, rows: block.rows.slice(0, -1) });
  };

  const handleNavigateCell = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    cellKey: string,
  ) => {
    const el = e.currentTarget;
    const [sideTag, rowStr, colKey] = cellKey.split(':');
    const rowIndex = Number(rowStr);

    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const targetSide =
        sideTag === 'R' ? 'right' : sideTag === 'L' ? 'left' : 'main';
      const newKey = handleAddRow(targetSide);
      requestAnimationFrame(() => focusCell(newKey));
      return;
    }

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
        ? 'Ledger Account'
        : block.formatType === 'cash_book'
          ? 'Cash Book'
          : block.formatType === 'trial_balance'
            ? 'Trial Balance'
            : 'Balance Sheet';

  const canRemoveRow =
    block.formatType === 'ledger'
      ? block.rows.length > 1 || (block.rightRows || []).length > 1
      : block.rows.length > 1;

  return (
    <div
      contentEditable={false}
      data-accounting-block={block.id}
      className="select-none w-full"
      style={{
        backgroundColor: 'transparent',
        marginTop: 0,
        marginBottom: 0,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Format Title Line (Exact height = lineStep, zero box background) */}
      <div
        className="flex items-center justify-between gap-2 px-1"
        style={{
          height: `${lineStep}px`,
          lineHeight: `${lineStep}px`,
          backgroundColor: 'transparent',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[12.5px] font-bold text-slate-900 tracking-tight shrink-0">
            {formatLabel}
          </span>
          {block.formatType === 'ledger' && (
            readOnly ? (
              <span className="text-[13px] font-bold text-slate-900 truncate">
                — {block.title || 'Cash A/c'}
              </span>
            ) : (
              <input
                type="text"
                value={block.title || ''}
                onChange={(e) => onChangeBlock({ ...block, title: e.target.value })}
                placeholder="Account Name (e.g. Cash A/c)"
                className="h-6 px-2 border-b border-rose-500/80 bg-transparent text-[13px] font-bold text-slate-900 focus:outline-none focus:border-blue-600 w-44 max-w-full min-w-0"
              />
            )
          )}
        </div>

        {!readOnly && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const nextKey = handleAddRow('main');
                requestAnimationFrame(() => focusCell(nextKey));
              }}
              title="Add Row (Ctrl+Enter)"
              className="inline-flex items-center gap-0.5 h-6 px-2 rounded border border-slate-300/80 bg-white/80 text-[11px] font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-400 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Row</span>
            </button>

            {canRemoveRow && (
              <button
                type="button"
                onClick={handleRemoveLastRow}
                title="Remove Last Row"
                className="inline-flex items-center gap-0.5 h-6 px-2 rounded border border-slate-300/80 bg-white/80 text-[11px] font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 active:scale-95 transition-all cursor-pointer"
              >
                <Minus className="w-3 h-3" />
                <span>Row</span>
              </button>
            )}

            {onDeleteBlock && (
              <button
                type="button"
                onClick={onDeleteBlock}
                title="Remove format table"
                aria-label="Remove format table"
                className="inline-flex items-center justify-center w-6 h-6 rounded border border-rose-200 bg-white/80 text-rose-600 hover:bg-rose-50 hover:border-rose-400 active:scale-95 transition-all cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Format Body: Open-sided copy register (no outer left/right box borders) */}
      {block.formatType === 'ledger' ? (
        <div
          className="grid grid-cols-2 w-full"
          style={{
            borderTop: `1.5px solid ${rulePrimaryColor}`,
            borderBottom: `2px solid ${rulePrimaryColor}`,
            backgroundColor: 'transparent',
          }}
        >
          {/* Left Side: Debit (Dr.) */}
          <div
            className="min-w-0 border-r-2"
            style={{ borderColor: rulePrimaryColor }}
          >
            <div
              className="flex items-center justify-between px-1.5 text-[11.5px] font-bold text-slate-900"
              style={{
                height: `${lineStep}px`,
                lineHeight: `${lineStep}px`,
                borderBottom: `1.5px solid ${ruleColColor}`,
                backgroundColor: 'transparent',
              }}
            >
              <span>Dr.</span>
              <span className="tabular-nums text-[11px] text-slate-700">
                ₹ {formatPaiseBigIntToIndian(totals.drPaise)}
              </span>
            </div>
            <table className="w-full table-fixed border-collapse bg-transparent">
              <colgroup>
                {LEDGER_SIDE_COLUMNS.map((col) => (
                  <col key={col.key} style={{ width: col.widthPct }} />
                ))}
              </colgroup>
              <thead>
                <tr
                  style={{
                    height: `${lineStep}px`,
                    backgroundColor: 'transparent',
                  }}
                >
                  {LEDGER_SIDE_COLUMNS.map((col, idx) => (
                    <th
                      key={col.key}
                      className={`px-1 py-0 text-[11px] font-bold text-slate-900 truncate ${
                        col.kind === 'amount' ? 'text-right' : 'text-left'
                      }`}
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight:
                          idx < LEDGER_SIDE_COLUMNS.length - 1
                            ? `1.5px solid ${ruleColColor}`
                            : 'none',
                        borderBottom: `1.5px solid ${rulePrimaryColor}`,
                      }}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={`L-${rowIndex}`}>
                    {LEDGER_SIDE_COLUMNS.map((col, colIdx) => (
                      <td
                        key={col.key}
                        className="align-top p-0"
                        style={{
                          borderRight:
                            colIdx < LEDGER_SIDE_COLUMNS.length - 1
                              ? `1.5px solid ${ruleColColor}`
                              : 'none',
                          borderBottom: rowHorizontalBorder,
                        }}
                      >
                        <AccountingCellInput
                          value={row[col.key] || ''}
                          placeholder={col.placeholder}
                          kind={col.kind}
                          lineStep={lineStep}
                          readOnly={readOnly}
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
                  </tr>
                ))}
                <tr className="font-bold text-slate-900" style={{ height: `${lineStep}px` }}>
                  <td
                    style={{
                      height: `${lineStep}px`,
                      borderRight: `1.5px solid ${ruleColColor}`,
                      borderTop: `1.5px solid ${rulePrimaryColor}`,
                    }}
                  />
                  <td
                    className="px-1 py-0 text-left text-[11.5px]"
                    style={{
                      height: `${lineStep}px`,
                      lineHeight: `${lineStep}px`,
                      borderRight: `1.5px solid ${ruleColColor}`,
                      borderTop: `1.5px solid ${rulePrimaryColor}`,
                    }}
                  >
                    Total
                  </td>
                  <td
                    style={{
                      height: `${lineStep}px`,
                      borderRight: `1.5px solid ${ruleColColor}`,
                      borderTop: `1.5px solid ${rulePrimaryColor}`,
                    }}
                  />
                  <td
                    className="px-1 py-0 text-right text-[11.5px] tabular-nums"
                    style={{
                      height: `${lineStep}px`,
                      lineHeight: `${lineStep}px`,
                      borderTop: `1.5px solid ${rulePrimaryColor}`,
                    }}
                  >
                    {formatPaiseBigIntToIndian(totals.drPaise)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Right Side: Credit (Cr.) */}
          <div className="min-w-0">
            <div
              className="flex items-center justify-between px-1.5 text-[11.5px] font-bold text-slate-900"
              style={{
                height: `${lineStep}px`,
                lineHeight: `${lineStep}px`,
                borderBottom: `1.5px solid ${ruleColColor}`,
                backgroundColor: 'transparent',
              }}
            >
              <span>Cr.</span>
              <span className="tabular-nums text-[11px] text-slate-700">
                ₹ {formatPaiseBigIntToIndian(totals.crPaise)}
              </span>
            </div>
            <table className="w-full table-fixed border-collapse bg-transparent">
              <colgroup>
                {LEDGER_SIDE_COLUMNS.map((col) => (
                  <col key={col.key} style={{ width: col.widthPct }} />
                ))}
              </colgroup>
              <thead>
                <tr
                  style={{
                    height: `${lineStep}px`,
                    backgroundColor: 'transparent',
                  }}
                >
                  {LEDGER_SIDE_COLUMNS.map((col, idx) => (
                    <th
                      key={col.key}
                      className={`px-1 py-0 text-[11px] font-bold text-slate-900 truncate ${
                        col.kind === 'amount' ? 'text-right' : 'text-left'
                      }`}
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight:
                          idx < LEDGER_SIDE_COLUMNS.length - 1
                            ? `1.5px solid ${ruleColColor}`
                            : 'none',
                        borderBottom: `1.5px solid ${rulePrimaryColor}`,
                      }}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(block.rightRows || []).map((row, rowIndex) => (
                  <tr key={`R-${rowIndex}`}>
                    {LEDGER_SIDE_COLUMNS.map((col, colIdx) => (
                      <td
                        key={col.key}
                        className="align-top p-0"
                        style={{
                          borderRight:
                            colIdx < LEDGER_SIDE_COLUMNS.length - 1
                              ? `1.5px solid ${ruleColColor}`
                              : 'none',
                          borderBottom: rowHorizontalBorder,
                        }}
                      >
                        <AccountingCellInput
                          value={row[col.key] || ''}
                          placeholder={col.placeholder}
                          kind={col.kind}
                          lineStep={lineStep}
                          readOnly={readOnly}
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
                  </tr>
                ))}
                <tr className="font-bold text-slate-900" style={{ height: `${lineStep}px` }}>
                  <td
                    style={{
                      height: `${lineStep}px`,
                      borderRight: `1.5px solid ${ruleColColor}`,
                      borderTop: `1.5px solid ${rulePrimaryColor}`,
                    }}
                  />
                  <td
                    className="px-1 py-0 text-left text-[11.5px]"
                    style={{
                      height: `${lineStep}px`,
                      lineHeight: `${lineStep}px`,
                      borderRight: `1.5px solid ${ruleColColor}`,
                      borderTop: `1.5px solid ${rulePrimaryColor}`,
                    }}
                  >
                    Total
                  </td>
                  <td
                    style={{
                      height: `${lineStep}px`,
                      borderRight: `1.5px solid ${ruleColColor}`,
                      borderTop: `1.5px solid ${rulePrimaryColor}`,
                    }}
                  />
                  <td
                    className="px-1 py-0 text-right text-[11.5px] tabular-nums"
                    style={{
                      height: `${lineStep}px`,
                      lineHeight: `${lineStep}px`,
                      borderTop: `1.5px solid ${rulePrimaryColor}`,
                    }}
                  >
                    {formatPaiseBigIntToIndian(totals.crPaise)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="w-full" style={{ backgroundColor: 'transparent' }}>
          <table className="w-full table-fixed border-collapse bg-transparent">
            <colgroup>
              {getColumnsForFormat(block.formatType).map((col) => (
                <col key={col.key} style={{ width: col.widthPct }} />
              ))}
            </colgroup>

            <thead>
              <tr
                style={{
                  height: `${lineStep}px`,
                  backgroundColor: 'transparent',
                }}
              >
                {getColumnsForFormat(block.formatType).map((col, idx, cols) => {
                  const isRightOfCenterSplit =
                    (block.formatType === 'cash_book' && idx === 2) ||
                    (block.formatType === 'balance_sheet' && idx === 1);
                  return (
                    <th
                      key={col.key}
                      className={`px-1.5 py-0 text-[11.5px] font-bold text-slate-900 ${
                        col.kind === 'amount'
                          ? 'text-right'
                          : col.kind === 'sno'
                            ? 'text-center'
                            : 'text-left'
                      }`}
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `1.5px solid ${rulePrimaryColor}`,
                        borderRight:
                          idx < cols.length - 1
                            ? isRightOfCenterSplit
                              ? `2px solid ${rulePrimaryColor}`
                              : `1.5px solid ${ruleColColor}`
                            : 'none',
                      }}
                    >
                      {col.label}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {block.rows.map((row, rowIndex) => {
                const cols = getColumnsForFormat(block.formatType);
                return (
                  <tr key={`M-${rowIndex}`}>
                    {cols.map((col, colIdx) => {
                      const isRightOfCenterSplit =
                        (block.formatType === 'cash_book' && colIdx === 2) ||
                        (block.formatType === 'balance_sheet' && colIdx === 1);
                      return (
                        <td
                          key={col.key}
                          className="align-top p-0"
                          style={{
                            borderRight:
                              colIdx < cols.length - 1
                                ? isRightOfCenterSplit
                                  ? `2px solid ${rulePrimaryColor}`
                                  : `1.5px solid ${ruleColColor}`
                                : 'none',
                            borderBottom: rowHorizontalBorder,
                          }}
                        >
                          <AccountingCellInput
                            value={row[col.key] || ''}
                            placeholder={col.placeholder}
                            kind={col.kind}
                            lineStep={lineStep}
                            readOnly={readOnly}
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
                      );
                    })}
                  </tr>
                );
              })}

              {/* Summary Total Footer Row (Exact height = lineStep, transparent paper pass-through) */}
              <tr
                className="font-bold text-slate-900"
                style={{
                  height: `${lineStep}px`,
                  backgroundColor: 'transparent',
                }}
              >
                {block.formatType === 'cash_book' ? (
                  <>
                    <td
                      className="py-0"
                      style={{
                        height: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    />
                    <td
                      className="px-2 py-0 text-right text-[12px]"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      Dr. Total
                    </td>
                    <td
                      className="px-1.5 py-0 text-right text-[12px] tabular-nums"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `2px solid ${rulePrimaryColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      {formatPaiseBigIntToIndian(totals.drPaise)}
                    </td>
                    <td
                      className="py-0"
                      style={{
                        height: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    />
                    <td
                      className="px-2 py-0 text-right text-[12px]"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      Cr. Total
                    </td>
                    <td
                      className="px-1.5 py-0 text-right text-[12px] tabular-nums"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      {formatPaiseBigIntToIndian(totals.crPaise)}
                    </td>
                  </>
                ) : block.formatType === 'balance_sheet' ? (
                  <>
                    <td
                      className="px-2 py-0 text-right text-[12px]"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      Total
                    </td>
                    <td
                      className="px-1.5 py-0 text-right text-[12px] tabular-nums"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `2px solid ${rulePrimaryColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      {formatPaiseBigIntToIndian(totals.drPaise)}
                    </td>
                    <td
                      className="px-2 py-0 text-right text-[12px]"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      Total
                    </td>
                    <td
                      className="px-1.5 py-0 text-right text-[12px] tabular-nums"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      {formatPaiseBigIntToIndian(totals.crPaise)}
                    </td>
                  </>
                ) : (
                  <>
                    <td
                      className="py-0"
                      style={{
                        height: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    />
                    <td
                      className="px-2 py-0 text-left text-[12px]"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      Total
                    </td>
                    <td
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    />
                    <td
                      className="px-1.5 py-0 text-right text-[12px] tabular-nums"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderRight: `1.5px solid ${ruleColColor}`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      {formatPaiseBigIntToIndian(totals.drPaise)}
                    </td>
                    <td
                      className="px-1.5 py-0 text-right text-[12px] tabular-nums"
                      style={{
                        height: `${lineStep}px`,
                        lineHeight: `${lineStep}px`,
                        borderTop: `1.5px solid ${rulePrimaryColor}`,
                        borderBottom: `2px solid ${rulePrimaryColor}`,
                      }}
                    >
                      {formatPaiseBigIntToIndian(totals.crPaise)}
                    </td>
                  </>
                )}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Clean Right-Aligned Balance Tally Line (No Pill Box, Exact height = lineStep) */}
      <div
        className="flex items-center justify-end px-1"
        style={{
          height: `${lineStep}px`,
          lineHeight: `${lineStep}px`,
          backgroundColor: 'transparent',
        }}
      >
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${
            totals.balanced ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {totals.balanced ? (
            <CheckCircle2 className="w-3 h-3 shrink-0" />
          ) : (
            <Scale className="w-3 h-3 shrink-0" />
          )}
          <span>{totals.statusLabel}</span>
        </span>
      </div>
    </div>
  );
}

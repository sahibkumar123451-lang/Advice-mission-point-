import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  FilePlus2,
  FolderOpen,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { TranslationBundle } from '../../i18n/translations';
import {
  clampZoom,
  computeScaledBoxSize,
  createHistoryState,
  measureCanvasSheetSize,
  pushHistorySnapshot,
  stepRedo,
  stepUndo,
  zoomInStep,
  zoomOutStep,
  type NoteHistoryState,
  type SelfNoteDocument,
} from '../../utils/selfNotesLogic';
import { formatDisplayDate } from '../../utils/coachingLogic';
import { GreyMovingLineLoader } from '../ui/MotionPrimitives';

interface SelfNotesEditorProps {
  notes: SelfNoteDocument[];
  activeNoteId: string;
  isOnline: boolean;
  t: TranslationBundle;
  onSelectNote: (noteId: string) => void;
  onCreateNote: () => void;
  onSaveNote: (note: SelfNoteDocument) => Promise<SelfNoteDocument>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onBackToNotes: () => void;
}

export function SelfNotesEditor({
  notes,
  activeNoteId,
  isOnline,
  t,
  onSelectNote,
  onCreateNote,
  onSaveNote,
  onDeleteNote,
  onBackToNotes,
}: SelfNotesEditorProps) {
  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || notes[0] || null,
    [notes, activeNoteId],
  );

  const [title, setTitle] = useState(activeNote?.title || t.editor.untitled);
  const [content, setContent] = useState(activeNote?.content || '');
  const [zoom, setZoom] = useState(1);
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved' | 'dirty'>('idle');
  const [listOpen, setListOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const historyRef = useRef<NoteHistoryState>(createHistoryState(activeNote?.content || ''));
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
  const sheetEditableRef = useRef<HTMLDivElement>(null);
  const loadedNoteIdRef = useRef<string | null>(null);
  const titleDirtyRef = useRef(false);
  const contentDirtyRef = useRef(false);

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    });
  }, []);

  // Auto create initial blank note if activeNote is missing and list is empty
  useEffect(() => {
    if (!activeNote && notes.length === 0) {
      onCreateNote();
    }
  }, [activeNote, notes.length, onCreateNote]);

  // Load new note into custom editable sheet only when activeNote changes ID
  useEffect(() => {
    if (!activeNote) return;
    if (loadedNoteIdRef.current !== activeNote.id) {
      loadedNoteIdRef.current = activeNote.id;
      setTitle(activeNote.title);
      setContent(activeNote.content);
      historyRef.current = createHistoryState(activeNote.content);
      syncHistoryMeta();
      titleDirtyRef.current = false;
      contentDirtyRef.current = false;
      setSavePhase('saved');
      if (sheetEditableRef.current) {
        if (!activeNote.content || activeNote.content.trim() === '') {
          // Pre-populate 25 empty line rows so clicking anywhere immediately places cursor on that ruled line!
          const initialLines = Array.from({ length: 25 }, () => '<div style="min-height: 36px;"><br></div>').join('');
          sheetEditableRef.current.innerHTML = initialLines;
        } else {
          sheetEditableRef.current.innerHTML = activeNote.content;
        }
      }
    }
  }, [activeNote, syncHistoryMeta]);

  const flushSave = useCallback(async () => {
    if (!activeNote) return;
    setSavePhase('saving');
    const saved = await onSaveNote({
      ...activeNote,
      title: title.trim() || t.editor.untitled,
      content,
    });
    titleDirtyRef.current = false;
    contentDirtyRef.current = false;
    setSavePhase(saved ? 'saved' : 'idle');
  }, [activeNote, content, onSaveNote, t.editor.untitled, title]);

  // Debounced autosave while editing
  useEffect(() => {
    if (!activeNote) return;
    if (!titleDirtyRef.current && !contentDirtyRef.current) return;
    setSavePhase('dirty');
    const timer = window.setTimeout(() => {
      void flushSave();
    }, 550);
    return () => window.clearTimeout(timer);
  }, [activeNote, title, content, flushSave]);

  const [pageType, setPageType] = useState<'plain' | 'hindi'>('plain');
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [shapesMenuOpen, setShapesMenuOpen] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [highlightMenuOpen, setHighlightMenuOpen] = useState(false);

  // Active formatting state (Bold, Italic, Underline)
  const [activeStyles, setActiveStyles] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
  }>({ bold: false, italic: false, underline: false });

  // Visual feedback notification showing which button was clicked
  const [lastActionNotice, setLastActionNotice] = useState<string>('');
  const noticeTimerRef = useRef<number | null>(null);

  const notifyAction = useCallback((label: string) => {
    setLastActionNotice(label);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setLastActionNotice('');
    }, 1800);
  }, []);

  const updateActiveStyles = useCallback(() => {
    if (typeof document !== 'undefined') {
      try {
        setActiveStyles({
          bold: document.queryCommandState('bold'),
          italic: document.queryCommandState('italic'),
          underline: document.queryCommandState('underline'),
        });
      } catch {
        // ignore
      }
    }
  }, []);

  const savedRangeRef = useRef<Range | null>(null);

  const saveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && sheetEditableRef.current) {
      const range = sel.getRangeAt(0);
      if (sheetEditableRef.current.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
        updateActiveStyles();
      }
    }
  }, [updateActiveStyles]);

  // Keep saved range in sync across selection changes (keyboard, mouse, mobile touch)
  useEffect(() => {
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && sheetEditableRef.current) {
        const range = sel.getRangeAt(0);
        if (sheetEditableRef.current.contains(range.commonAncestorContainer)) {
          savedRangeRef.current = range.cloneRange();
          updateActiveStyles();
        }
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [updateActiveStyles]);

  // Close open dropdowns when tapping outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-dropdown-container]')) {
        return;
      }
      setFormatMenuOpen(false);
      setShapesMenuOpen(false);
      setColorMenuOpen(false);
      setHighlightMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, []);

  const restoreSelection = useCallback((): boolean => {
    if (savedRangeRef.current && sheetEditableRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
        return true;
      }
    }
    return false;
  }, []);

  // Free cursor placement: clicking anywhere calculates the line and places the cursor right there
  const handleCanvasFreeClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = sheetEditableRef.current;
      if (!el) return;

      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'BUTTON' ||
        target.closest('table') ||
        target.closest('button')
      ) {
        return;
      }

      const clientX = e.clientX;
      const clientY = e.clientY;
      if (!clientX && !clientY) return;

      // 1. Try browser native caret from point first
      if (typeof document !== 'undefined') {
        let pointRange: Range | null = null;
        const docWithPoints = document as unknown as {
          caretRangeFromPoint?: (x: number, y: number) => Range | null;
          caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
        };

        if (typeof docWithPoints.caretRangeFromPoint === 'function') {
          pointRange = docWithPoints.caretRangeFromPoint(clientX, clientY);
        } else if (typeof docWithPoints.caretPositionFromPoint === 'function') {
          const pos = docWithPoints.caretPositionFromPoint(clientX, clientY);
          if (pos && pos.offsetNode) {
            pointRange = document.createRange();
            pointRange.setStart(pos.offsetNode, pos.offset);
            pointRange.collapse(true);
          }
        }

        if (pointRange && el.contains(pointRange.commonAncestorContainer)) {
          const sel = window.getSelection();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(pointRange);
            savedRangeRef.current = pointRange.cloneRange();
            updateActiveStyles();
            el.focus();
            return;
          }
        }
      }

      // 2. Free cursor: calculate target line from click Y
      const rect = el.getBoundingClientRect();
      const lineHeight = pageType === 'hindi' ? 36 : 28;
      const paddingTop = pageType === 'hindi' ? 36 : 24;

      const clickYRelative = clientY - rect.top - paddingTop;
      const targetLineIndex = Math.max(0, Math.floor(clickYRelative / lineHeight));

      // Append lines if clicked below existing line blocks
      const childCount = el.children.length;
      if (childCount <= targetLineIndex) {
        const needed = targetLineIndex - childCount + 1;
        const frag = document.createDocumentFragment();
        for (let i = 0; i < needed; i++) {
          const lineDiv = document.createElement('div');
          lineDiv.style.minHeight = `${lineHeight}px`;
          lineDiv.innerHTML = '<br>';
          frag.appendChild(lineDiv);
        }
        el.appendChild(frag);
        const nextHtml = el.innerHTML;
        setContent(nextHtml);
        contentDirtyRef.current = true;
      }

      const targetEl = el.children[targetLineIndex] || el.lastElementChild || el;
      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        range.selectNodeContents(targetEl);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        savedRangeRef.current = range.cloneRange();
        updateActiveStyles();
      }
      el.focus();
    },
    [pageType, updateActiveStyles],
  );

  const commitInputFromDom = useCallback(() => {
    const el = sheetEditableRef.current;
    if (!el) return;
    const nextHtml = el.innerHTML;
    setContent(nextHtml);
    contentDirtyRef.current = true;
    historyRef.current = pushHistorySnapshot(historyRef.current, nextHtml);
    syncHistoryMeta();
    saveSelection();
  }, [saveSelection, syncHistoryMeta]);

  const applyProgrammaticContent = useCallback(
    (nextContent: string) => {
      setContent(nextContent);
      contentDirtyRef.current = true;
      if (sheetEditableRef.current) {
        sheetEditableRef.current.innerHTML = nextContent;
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(sheetEditableRef.current);
          range.collapse(false);
          selection.removeAllRanges();
          selection.addRange(range);
        }
      }
      saveSelection();
    },
    [saveSelection],
  );

  const handleUndo = useCallback(() => {
    const nextState = stepUndo(historyRef.current);
    if (nextState.present === historyRef.current.present) return;
    historyRef.current = nextState;
    syncHistoryMeta();
    applyProgrammaticContent(nextState.present);
  }, [applyProgrammaticContent, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const nextState = stepRedo(historyRef.current);
    if (nextState.present === historyRef.current.present) return;
    historyRef.current = nextState;
    syncHistoryMeta();
    applyProgrammaticContent(nextState.present);
  }, [applyProgrammaticContent, syncHistoryMeta]);

  const insertHtmlAtSelection = useCallback(
    (htmlToInsert: string) => {
      const el = sheetEditableRef.current;
      if (!el) return;
      el.focus();
      restoreSelection();

      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        if (el.contains(range.commonAncestorContainer)) {
          range.deleteContents();
          const wrapper = document.createElement('div');
          wrapper.innerHTML = htmlToInsert;
          const frag = document.createDocumentFragment();
          let node: ChildNode | null;
          let lastNode: ChildNode | null = null;
          while ((node = wrapper.firstChild)) {
            lastNode = frag.appendChild(node);
          }
          range.insertNode(frag);
          if (lastNode) {
            range.setStartAfter(lastNode);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
            savedRangeRef.current = range.cloneRange();
          }
          commitInputFromDom();
          return;
        }
      }

      // If selection is not inside editor, append cleanly without re-parsing innerHTML
      const wrapper = document.createElement('div');
      wrapper.innerHTML = htmlToInsert;
      let lastNode: ChildNode | null = null;
      while (wrapper.firstChild) {
        lastNode = el.appendChild(wrapper.firstChild);
      }
      if (lastNode) {
        const sel = window.getSelection();
        if (sel) {
          const newRange = document.createRange();
          newRange.setStartAfter(lastNode);
          newRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(newRange);
          savedRangeRef.current = newRange.cloneRange();
        }
      }
      commitInputFromDom();
    },
    [commitInputFromDom, restoreSelection],
  );

  const executeStyleCommand = useCallback(
    (command: string, value: string | undefined = undefined) => {
      const el = sheetEditableRef.current;
      if (!el) return;
      el.focus();
      restoreSelection();
      document.execCommand(command, false, value);
      commitInputFromDom();
      updateActiveStyles();
    },
    [commitInputFromDom, restoreSelection, updateActiveStyles],
  );

  const insertAccountingFormat = useCallback(
    (formatType: 'journal' | 'ledger' | 'trial_balance' | 'balance_sheet' | 'trading_pl') => {
      const isHindi = pageType === 'hindi';
      let html = '';

      if (formatType === 'journal') {
        html = `
          <div style="margin: 12px 0;">
            <div style="font-weight: 700; margin-bottom: 4px; font-size: 14px; color: ${isHindi ? '#1D4ED8' : '#0F1E3D'};" contenteditable="true">Journal Entries / रोज़नामचा</div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; ${isHindi ? 'line-height: 36px; border: 2px solid #2563EB;' : 'line-height: 28px; border: 1px solid #64748B;'}">
              <thead>
                <tr style="${isHindi ? 'background: #DBEAFE; color: #1E40AF; border-bottom: 2px solid #2563EB;' : 'background: #F1F5F9; color: #0F1E3D; border-bottom: 1px solid #64748B;'}">
                  <th style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 90px; text-align: center;">${isHindi ? 'दिनांक / Date' : 'Date'}</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: left;">${isHindi ? 'विवरण / Particulars' : 'Particulars'}</th>
                  <th style="padding: 6px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 50px; text-align: center;">L.F.</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 110px; text-align: right;">${isHindi ? 'डेबिट ₹ / Dr.' : 'Debit (₹)'}</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 110px; text-align: right;">${isHindi ? 'क्रेडिट ₹ / Cr.' : 'Credit (₹)'}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: center;" contenteditable="true">2026-..</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};" contenteditable="true">... A/c Dr.<br>&nbsp;&nbsp;&nbsp;&nbsp;To ... A/c<br><span style="font-size: 12px; color: #64748B;">(Being ...)</span></td>
                  <td style="padding: 6px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: center;" contenteditable="true"></td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                </tr>
              </tbody>
            </table>
            <p><br></p>
          </div>
        `;
      } else if (formatType === 'ledger') {
        html = `
          <div style="margin: 12px 0;">
            <div style="text-align: center; font-weight: 700; margin-bottom: 4px; font-size: 15px; color: ${isHindi ? '#1D4ED8' : '#0F1E3D'};" contenteditable="true">... Account / खाता</div>
            <table style="width: 100%; border-collapse: collapse; font-size: 12px; ${isHindi ? 'line-height: 36px; border: 2px solid #2563EB;' : 'line-height: 28px; border: 1px solid #64748B;'}">
              <thead>
                <tr style="${isHindi ? 'background: #DBEAFE; color: #1E40AF;' : 'background: #F1F5F9; color: #0F1E3D;'}">
                  <th colspan="4" style="text-align: left; padding: 4px 8px; border-bottom: 1px solid #CBD5E1;">Dr.</th>
                  <th colspan="4" style="text-align: right; padding: 4px 8px; border-bottom: 1px solid #CBD5E1; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'};">Cr.</th>
                </tr>
                <tr style="${isHindi ? 'background: #EFF6FF; color: #1E3A8A; border-bottom: 2px solid #2563EB;' : 'background: #F8FAFC; color: #334155; border-bottom: 1px solid #64748B;'}">
                  <th style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 70px;">${isHindi ? 'दिनांक' : 'Date'}</th>
                  <th style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};">${isHindi ? 'विवरण' : 'Particulars'}</th>
                  <th style="padding: 5px 4px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 40px;">J.F.</th>
                  <th style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 70px;">₹</th>
                  <th style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'}; width: 70px;">${isHindi ? 'दिनांक' : 'Date'}</th>
                  <th style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};">${isHindi ? 'विवरण' : 'Particulars'}</th>
                  <th style="padding: 5px 4px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 40px;">J.F.</th>
                  <th style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 70px;">₹</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: center;" contenteditable="true"></td>
                  <td style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};" contenteditable="true">To ...</td>
                  <td style="padding: 5px 4px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: center;" contenteditable="true"></td>
                  <td style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                  <td style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'}; text-align: center;" contenteditable="true"></td>
                  <td style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};" contenteditable="true">By ...</td>
                  <td style="padding: 5px 4px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: center;" contenteditable="true"></td>
                  <td style="padding: 5px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                </tr>
              </tbody>
            </table>
            <p><br></p>
          </div>
        `;
      } else if (formatType === 'trial_balance') {
        html = `
          <div style="margin: 12px 0;">
            <div style="text-align: center; font-weight: 700; margin-bottom: 4px; font-size: 15px; color: ${isHindi ? '#1D4ED8' : '#0F1E3D'};" contenteditable="true">Trial Balance / तलपट</div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; ${isHindi ? 'line-height: 36px; border: 2px solid #2563EB;' : 'line-height: 28px; border: 1px solid #64748B;'}">
              <thead>
                <tr style="${isHindi ? 'background: #DBEAFE; color: #1E40AF; border-bottom: 2px solid #2563EB;' : 'background: #F1F5F9; color: #0F1E3D; border-bottom: 1px solid #64748B;'}">
                  <th style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 50px; text-align: center;">${isHindi ? 'क्र.सं.' : 'S.N.'}</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: left;">${isHindi ? 'खाते का नाम / Heads of Accounts' : 'Heads of Accounts'}</th>
                  <th style="padding: 6px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 50px; text-align: center;">L.F.</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 110px; text-align: right;">${isHindi ? 'डेबिट ₹ / Dr.' : 'Debit (₹)'}</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 110px; text-align: right;">${isHindi ? 'क्रेडिट ₹ / Cr.' : 'Credit (₹)'}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: center;" contenteditable="true">1</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};" contenteditable="true">Capital A/c</td>
                  <td style="padding: 6px 6px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: center;" contenteditable="true"></td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true"></td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                </tr>
                <tr style="font-weight: 700; ${isHindi ? 'background: #EFF6FF;' : 'background: #F8FAFC;'}">
                  <td colspan="3" style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;">Total / कुल योग</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                </tr>
              </tbody>
            </table>
            <p><br></p>
          </div>
        `;
      } else if (formatType === 'balance_sheet') {
        html = `
          <div style="margin: 12px 0;">
            <div style="text-align: center; font-weight: 700; margin-bottom: 4px; font-size: 15px; color: ${isHindi ? '#1D4ED8' : '#0F1E3D'};" contenteditable="true">Balance Sheet as on ... / आर्थिक चिट्ठा</div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; ${isHindi ? 'line-height: 36px; border: 2px solid #2563EB;' : 'line-height: 28px; border: 1px solid #64748B;'}">
              <thead>
                <tr style="${isHindi ? 'background: #DBEAFE; color: #1E40AF; border-bottom: 2px solid #2563EB;' : 'background: #F1F5F9; color: #0F1E3D; border-bottom: 1px solid #64748B;'}">
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: left;">${isHindi ? 'दायित्व / Liabilities' : 'Liabilities'}</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 110px; text-align: right;">${isHindi ? 'राशि ₹' : 'Amount (₹)'}</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'}; text-align: left;">${isHindi ? 'सम्पत्तियाँ / Assets' : 'Assets'}</th>
                  <th style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 110px; text-align: right;">${isHindi ? 'राशि ₹' : 'Amount (₹)'}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};" contenteditable="true">Capital</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'};" contenteditable="true">Fixed Assets</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                </tr>
                <tr style="font-weight: 700; ${isHindi ? 'background: #EFF6FF;' : 'background: #F8FAFC;'}">
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};">Total / योग</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'};">Total / योग</td>
                  <td style="padding: 6px 10px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                </tr>
              </tbody>
            </table>
            <p><br></p>
          </div>
        `;
      } else if (formatType === 'trading_pl') {
        html = `
          <div style="margin: 12px 0;">
            <div style="text-align: center; font-weight: 700; margin-bottom: 4px; font-size: 15px; color: ${isHindi ? '#1D4ED8' : '#0F1E3D'};" contenteditable="true">Trading & Profit and Loss A/c / व्यापार एवं लाभ-हानि खाता</div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; ${isHindi ? 'line-height: 36px; border: 2px solid #2563EB;' : 'line-height: 28px; border: 1px solid #64748B;'}">
              <thead>
                <tr style="${isHindi ? 'background: #DBEAFE; color: #1E40AF; border-bottom: 2px solid #2563EB;' : 'background: #F1F5F9; color: #0F1E3D; border-bottom: 1px solid #64748B;'}">
                  <th style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: left;">${isHindi ? 'विवरण (Dr.) / Particulars' : 'Particulars (Dr.)'}</th>
                  <th style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 95px; text-align: right;">${isHindi ? 'राशि ₹' : 'Amount (₹)'}</th>
                  <th style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'}; text-align: left;">${isHindi ? 'विवरण (Cr.) / Particulars' : 'Particulars (Cr.)'}</th>
                  <th style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; width: 95px; text-align: right;">${isHindi ? 'राशि ₹' : 'Amount (₹)'}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};" contenteditable="true">To Opening Stock<br>To Purchases</td>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'};" contenteditable="true">By Sales<br>By Closing Stock</td>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                </tr>
                <tr style="font-weight: 700; ${isHindi ? 'background: #EFF6FF;' : 'background: #F8FAFC;'}">
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'};">Gross Profit c/d</td>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; border-left: 2px solid ${isHindi ? '#2563EB' : '#475569'};">Gross Profit b/d</td>
                  <td style="padding: 6px 8px; border: 1px solid ${isHindi ? '#93C5FD' : '#CBD5E1'}; text-align: right;" contenteditable="true">0.00</td>
                </tr>
              </tbody>
            </table>
            <p><br></p>
          </div>
        `;
      }

      insertHtmlAtSelection(html);
      setFormatMenuOpen(false);
    },
    [insertHtmlAtSelection, pageType],
  );

  const insertShapeElement = useCallback(
    (shape: 'rectangle' | 'circle' | 'line' | 'arrow' | 'triangle' | 'table_box') => {
      const isHindi = pageType === 'hindi';
      const strokeColor = isHindi ? '#2563EB' : '#475569';
      const fillColor = isHindi ? 'rgba(37,99,246,0.08)' : 'rgba(100,116,139,0.08)';
      const textColor = isHindi ? '#1D4ED8' : '#0F1E3D';
      const borderColor = isHindi ? '#93C5FD' : '#CBD5E1';
      const lineHeight = isHindi ? '72px' : '60px';
      const boxHeight = isHindi ? '72px' : '60px';

      let shapeHtml = '';
      if (shape === 'rectangle') {
        shapeHtml = `
          <div style="display: inline-block; width: 140px; height: ${boxHeight}; border: 2px solid ${strokeColor}; border-radius: 6px; margin: 6px; vertical-align: middle; background: ${fillColor}; text-align: center; line-height: ${lineHeight}; color: ${textColor}; font-weight: 600;" contenteditable="true">Rectangle</div>
        `;
      } else if (shape === 'circle') {
        shapeHtml = `
          <div style="display: inline-block; width: ${boxHeight}; height: ${boxHeight}; border: 2px solid ${strokeColor}; border-radius: 50%; margin: 6px; vertical-align: middle; background: ${fillColor}; text-align: center; line-height: ${lineHeight}; color: ${textColor}; font-weight: 600;" contenteditable="true">Circle</div>
        `;
      } else if (shape === 'line') {
        shapeHtml = `
          <hr style="border: none; border-top: 2px solid ${strokeColor}; margin: 12px 0; width: 100%;" />
        `;
      } else if (shape === 'arrow') {
        shapeHtml = `
          <div style="display: inline-flex; align-items: center; gap: 4px; margin: 6px; color: ${strokeColor}; font-weight: bold; font-size: 16px;" contenteditable="true">──► <span style="font-size: 13px; color: inherit;">Note</span></div>
        `;
      } else if (shape === 'triangle') {
        shapeHtml = `
          <svg width="70" height="60" viewBox="0 0 70 60" style="display: inline-block; margin: 6px; vertical-align: middle;"><polygon points="35,5 65,55 5,55" style="fill: ${fillColor}; stroke: ${strokeColor}; stroke-width: 2;" /></svg>
        `;
      } else if (shape === 'table_box') {
        shapeHtml = `
          <table style="border-collapse: collapse; margin: 8px 0; min-width: 180px; border: 1.5px solid ${strokeColor}; ${isHindi ? 'line-height: 36px;' : 'line-height: 28px;'}"><tr><td style="border: 1px solid ${borderColor}; padding: 6px 12px;" contenteditable="true">1</td><td style="border: 1px solid ${borderColor}; padding: 6px 12px;" contenteditable="true">2</td></tr><tr><td style="border: 1px solid ${borderColor}; padding: 6px 12px;" contenteditable="true">3</td><td style="border: 1px solid ${borderColor}; padding: 6px 12px;" contenteditable="true">4</td></tr></table><p><br></p>
        `;
      }

      insertHtmlAtSelection(shapeHtml);
      setShapesMenuOpen(false);
    },
    [insertHtmlAtSelection, pageType],
  );

  const handleSheetKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        handleRedo();
      } else {
        handleUndo();
      }
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      handleRedo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      executeStyleCommand('bold');
      return;
    }
    if (mod && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      executeStyleCommand('italic');
      return;
    }
    if (mod && e.key.toLowerCase() === 'u') {
      e.preventDefault();
      executeStyleCommand('underline');
      return;
    }
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void flushSave();
      return;
    }
  };

  const handleSheetPaste = () => {
    setTimeout(() => {
      commitInputFromDom();
    }, 0);
  };

  const handleAttemptBack = () => {
    if (savePhase === 'dirty' || savePhase === 'saving') {
      setConfirmLeaveOpen(true);
      return;
    }
    onBackToNotes();
  };

  const plainTextMetrics = useMemo(() => {
    if (!content) return '';
    const temp = document.createElement('div');
    temp.innerHTML = content;
    return (temp.innerText ?? temp.textContent ?? '').replace(/\r\n/g, '\n');
  }, [content]);

  const dimensions = useMemo(
    () => measureCanvasSheetSize(plainTextMetrics),
    [plainTextMetrics],
  );

  const scaledBox = useMemo(
    () => computeScaledBoxSize(dimensions.widthPx, dimensions.heightPx, zoom),
    [dimensions.widthPx, dimensions.heightPx, zoom],
  );

  const statusText =
    savePhase === 'saving'
      ? t.editor.statusSaving
      : savePhase === 'dirty'
        ? t.editor.statusUnsaved
        : isOnline && activeNote?.syncStatus === 'synced'
          ? t.editor.statusSaved
          : t.editor.statusOfflineSaved;

  return (
    <div className="flex flex-col h-[calc(100vh-52px)] md:h-[calc(100vh-64px)] w-full overflow-hidden bg-slate-100 dark:bg-[#050C1B]">
      {/* Mobile-Keyboard-Safe Sticky Editor Toolbar */}
      <div className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#09142A] px-3 sm:px-5 py-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 basis-full sm:basis-auto sm:flex-1">
            <button
              type="button"
              onClick={handleAttemptBack}
              aria-label={t.editor.backToNotes}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                titleDirtyRef.current = true;
              }}
              aria-label={t.editor.titlePlaceholder}
              placeholder={t.editor.titlePlaceholder}
              className="min-w-0 flex-1 max-w-md h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0B162C] text-sm font-semibold text-[#0F1E3D] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              data-testid="editor-save-status"
              className="text-xs font-medium text-slate-600 dark:text-slate-300 px-1.5 whitespace-nowrap"
            >
              {statusText}
            </span>

            <button
              type="button"
              onClick={() => setListOpen(true)}
              aria-label={t.editor.openList}
              title={t.editor.openList}
              className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.editor.openList}</span>
            </button>

            <button
              type="button"
              onClick={onCreateNote}
              aria-label={t.editor.newNote}
              title={t.editor.newNote}
              className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.editor.newNote}</span>
            </button>

            <button
              type="button"
              onClick={() => void flushSave()}
              className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
            >
              {savePhase === 'saved' ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{t.editor.saveNow}</span>
            </button>
          </div>
        </div>

        {/* Action Click Feedback Toast Banner */}
        {lastActionNotice ? (
          <div className="flex items-center justify-center -my-0.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold shadow-md animate-in fade-in duration-100">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              <span>{lastActionNotice}</span>
            </div>
          </div>
        ) : null}

        {/* Second Row: Ordered Exactly: Page (Plain/Hindi) -> Format -> Shapes -> Undo/Redo -> Bold/Italic/Underline -> Text Color -> Highlight */}
        <div className="relative z-30 flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* 1. Page Type Option: Plain vs Hindi */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setPageType('plain');
                  notifyAction('Page Mode: Plain Sheet');
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  pageType === 'plain'
                    ? 'bg-[#1D4ED8] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Plain
              </button>
              <button
                type="button"
                onClick={() => {
                  setPageType('hindi');
                  notifyAction('Page Mode: Hindi Ruled Copy');
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  pageType === 'hindi'
                    ? 'bg-[#1D4ED8] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Hindi
              </button>
            </div>

            {/* 2. Format Dropdown */}
            <div className="relative" data-dropdown-container>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  saveSelection();
                  setFormatMenuOpen((v) => {
                    const next = !v;
                    notifyAction(next ? 'Opened Format Menu' : 'Closed Format Menu');
                    return next;
                  });
                  setShapesMenuOpen(false);
                  setColorMenuOpen(false);
                  setHighlightMenuOpen(false);
                }}
                className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                  formatMenuOpen
                    ? 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-400/50 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B162C] text-[#0F1E3D] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>Format</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${formatMenuOpen ? 'rotate-180 opacity-100' : 'opacity-60'}`} />
              </button>

              {formatMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-56 rounded-2xl bg-white dark:bg-[#0B162C] border-2 border-blue-500/40 shadow-2xl z-50 py-1.5 text-xs divide-y divide-slate-100 dark:divide-slate-800">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertAccountingFormat('journal');
                      notifyAction('Inserted: Journal Entry Table');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <span className="font-semibold">Journal Entry</span>
                    <span className="text-[11px] text-blue-600 dark:text-blue-400">रोज़नामचा</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertAccountingFormat('ledger');
                      notifyAction('Inserted: Ledger Table');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <span className="font-semibold">Ledger</span>
                    <span className="text-[11px] text-blue-600 dark:text-blue-400">खाता</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertAccountingFormat('trial_balance');
                      notifyAction('Inserted: Trial Balance Table');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <span className="font-semibold">Trial Balance</span>
                    <span className="text-[11px] text-blue-600 dark:text-blue-400">तलपट</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertAccountingFormat('balance_sheet');
                      notifyAction('Inserted: Balance Sheet Table');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <span className="font-semibold">Balance Sheet</span>
                    <span className="text-[11px] text-blue-600 dark:text-blue-400">आर्थिक चिट्ठा</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertAccountingFormat('trading_pl');
                      notifyAction('Inserted: Trading & P/L Table');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <span className="font-semibold">Trading / P&L</span>
                    <span className="text-[11px] text-blue-600 dark:text-blue-400">व्यापार एवं लाभ-हानि</span>
                  </button>
                </div>
              )}
            </div>

            {/* 3. Shapes Dropdown */}
            <div className="relative" data-dropdown-container>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  saveSelection();
                  setShapesMenuOpen((v) => {
                    const next = !v;
                    notifyAction(next ? 'Opened Shapes Menu' : 'Closed Shapes Menu');
                    return next;
                  });
                  setFormatMenuOpen(false);
                  setColorMenuOpen(false);
                  setHighlightMenuOpen(false);
                }}
                className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                  shapesMenuOpen
                    ? 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-400/50 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B162C] text-[#0F1E3D] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>Shapes</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${shapesMenuOpen ? 'rotate-180 opacity-100' : 'opacity-60'}`} />
              </button>

              {shapesMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-48 rounded-2xl bg-white dark:bg-[#0B162C] border-2 border-blue-500/40 shadow-2xl z-50 py-1.5 text-xs">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertShapeElement('rectangle');
                      notifyAction('Inserted: Rectangle Shape');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center gap-2"
                  >
                    <span className="text-blue-600 font-bold">▭</span>
                    <span>Rectangle</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertShapeElement('circle');
                      notifyAction('Inserted: Circle Shape');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center gap-2"
                  >
                    <span className="text-blue-600 font-bold">◯</span>
                    <span>Circle</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertShapeElement('line');
                      notifyAction('Inserted: Divider Line');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center gap-2"
                  >
                    <span className="text-blue-600 font-bold">──</span>
                    <span>Line</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertShapeElement('arrow');
                      notifyAction('Inserted: Arrow Pointer');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center gap-2"
                  >
                    <span className="text-blue-600 font-bold">➜</span>
                    <span>Arrow</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertShapeElement('triangle');
                      notifyAction('Inserted: Triangle Shape');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center gap-2"
                  >
                    <span className="text-blue-600 font-bold">△</span>
                    <span>Triangle</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      insertShapeElement('table_box');
                      notifyAction('Inserted: 2×2 Table Box');
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#0F1E3D] dark:text-white font-medium cursor-pointer flex items-center gap-2"
                  >
                    <span className="text-blue-600 font-bold">⊞</span>
                    <span>Table Box</span>
                  </button>
                </div>
              )}
            </div>

            <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />

            {/* 4. Undo / Redo */}
            <button
              type="button"
              onClick={() => {
                handleUndo();
                notifyAction('Undo Action');
              }}
              disabled={!historyMeta.canUndo}
              aria-label={t.editor.undo}
              title={t.editor.undo}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-transform cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                handleRedo();
                notifyAction('Redo Action');
              }}
              disabled={!historyMeta.canRedo}
              aria-label={t.editor.redo}
              title={t.editor.redo}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-transform cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />

            {/* 5. Bold */}
            <button
              type="button"
              onClick={() => {
                executeStyleCommand('bold');
                notifyAction(`Bold: ${!activeStyles.bold ? 'ON' : 'OFF'}`);
              }}
              title="Bold (Ctrl+B)"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border text-xs cursor-pointer transition-all ${
                activeStyles.bold
                  ? 'bg-blue-600 text-white font-extrabold border-blue-600 ring-2 ring-blue-400/50 shadow-xs'
                  : 'border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold'
              }`}
            >
              B
            </button>

            {/* 6. Italic */}
            <button
              type="button"
              onClick={() => {
                executeStyleCommand('italic');
                notifyAction(`Italic: ${!activeStyles.italic ? 'ON' : 'OFF'}`);
              }}
              title="Italic (Ctrl+I)"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border text-xs cursor-pointer transition-all ${
                activeStyles.italic
                  ? 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-400/50 shadow-xs italic font-serif'
                  : 'border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 italic font-serif'
              }`}
            >
              I
            </button>

            {/* 7. Underline */}
            <button
              type="button"
              onClick={() => {
                executeStyleCommand('underline');
                notifyAction(`Underline: ${!activeStyles.underline ? 'ON' : 'OFF'}`);
              }}
              title="Underline (Ctrl+U)"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                activeStyles.underline
                  ? 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-400/50 shadow-xs underline'
                  : 'border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 underline'
              }`}
            >
              U
            </button>

            {/* 8. Text Color */}
            <div className="relative" data-dropdown-container>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  saveSelection();
                  setColorMenuOpen((v) => {
                    const next = !v;
                    notifyAction(next ? 'Opened Text Color' : 'Closed Color');
                    return next;
                  });
                  setFormatMenuOpen(false);
                  setShapesMenuOpen(false);
                  setHighlightMenuOpen(false);
                }}
                title="Text Color"
                className={`inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg border text-xs font-bold cursor-pointer transition-all ${
                  colorMenuOpen
                    ? 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-400/50 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>A</span>
                <span className="w-2.5 h-1 bg-blue-500 rounded-full" />
              </button>

              {colorMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 p-2 rounded-2xl bg-white dark:bg-[#0B162C] border-2 border-blue-500/40 shadow-2xl z-50 flex items-center gap-1.5">
                  {[
                    { label: 'Default', value: pageType === 'hindi' ? '#1D4ED8' : '#0F1E3D', bg: '#0F1E3D' },
                    { label: 'Blue', value: '#1D4ED8', bg: '#1D4ED8' },
                    { label: 'Red', value: '#DC2626', bg: '#DC2626' },
                    { label: 'Green', value: '#16A34A', bg: '#16A34A' },
                    { label: 'Purple', value: '#7C3AED', bg: '#7C3AED' },
                    { label: 'Amber', value: '#D97706', bg: '#D97706' },
                  ].map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      title={c.label}
                      onClick={(e) => {
                        e.stopPropagation();
                        executeStyleCommand('foreColor', c.value);
                        notifyAction(`Text Color: ${c.label}`);
                        setColorMenuOpen(false);
                      }}
                      style={{ backgroundColor: c.bg }}
                      className="w-5 h-5 rounded-full border border-white/60 cursor-pointer hover:scale-125 transition-transform"
                    />
                  ))}
                </div>
              )}
            </div>

            {/* 9. Highlight */}
            <div className="relative" data-dropdown-container>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  saveSelection();
                  setHighlightMenuOpen((v) => {
                    const next = !v;
                    notifyAction(next ? 'Opened Highlight' : 'Closed Highlight');
                    return next;
                  });
                  setFormatMenuOpen(false);
                  setShapesMenuOpen(false);
                  setColorMenuOpen(false);
                }}
                title="Highlight"
                className={`inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg border text-xs cursor-pointer transition-all ${
                  highlightMenuOpen
                    ? 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-400/50 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="px-1 py-0.5 bg-yellow-200 text-black font-semibold rounded text-[11px]">H</span>
              </button>

              {highlightMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 p-2 rounded-2xl bg-white dark:bg-[#0B162C] border-2 border-blue-500/40 shadow-2xl z-50 flex items-center gap-1.5">
                  {[
                    { label: 'Yellow', value: '#FEF08A' },
                    { label: 'Green', value: '#BBF7D0' },
                    { label: 'Blue', value: '#BAE6FD' },
                    { label: 'Pink', value: '#FBCFE8' },
                    { label: 'Orange', value: '#FED7AA' },
                    { label: 'Clear', value: 'transparent' },
                  ].map((h) => (
                    <button
                      key={h.label}
                      type="button"
                      title={h.label}
                      onClick={(e) => {
                        e.stopPropagation();
                        executeStyleCommand('hiliteColor', h.value);
                        notifyAction(`Highlight: ${h.label}`);
                        setHighlightMenuOpen(false);
                      }}
                      style={{ backgroundColor: h.value === 'transparent' ? '#FFFFFF' : h.value }}
                      className="w-5 h-5 rounded-full border border-slate-400 cursor-pointer hover:scale-125 transition-transform flex items-center justify-center text-[10px]"
                    >
                      {h.value === 'transparent' ? '✕' : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Zoom and Document Details */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => zoomOutStep(z))}
                aria-label={t.editor.zoomOut}
                title={t.editor.zoomOut}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
              >
                <ZoomOut className="w-3 h-3" aria-hidden="true" />
              </button>
              <span
                data-testid="editor-zoom-level"
                className="text-[11px] font-mono tabular-nums px-1 text-[#0F1E3D] dark:text-slate-200"
              >
                {Math.round(clampZoom(zoom) * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => zoomInStep(z))}
                aria-label={t.editor.zoomIn}
                title={t.editor.zoomIn}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
              >
                <ZoomIn className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label={t.editor.resetZoom}
                title={t.editor.resetZoom}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pl-1 border-l border-slate-200 dark:border-slate-700">
              <span className="tabular-nums">
                {t.editor.lineCount}: {dimensions.lineCount}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {t.editor.charCount}: {dimensions.charCount}
              </span>
            </div>

            {activeNote ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label={t.editor.deleteNote}
                title={t.editor.deleteNote}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {savePhase === 'saving' ? <GreyMovingLineLoader /> : null}
      </div>

      {/* Isolated Horizontal & Vertical Scrollable Sheet Workspace */}
      <div
        data-testid="self-notes-viewport"
        className="flex-1 w-full overflow-auto p-4 sm:p-8"
        onClick={() => {
          setFormatMenuOpen(false);
          setShapesMenuOpen(false);
          setColorMenuOpen(false);
          setHighlightMenuOpen(false);
        }}
      >
        <div
          style={{
            width: `${scaledBox.scaledWidth}px`,
            height: `${scaledBox.scaledHeight}px`,
          }}
          className="mx-auto relative"
        >
          <div
            data-testid="self-notes-sheet"
            onClick={handleCanvasFreeClick}
            style={{
              width: `${dimensions.widthPx}px`,
              height: `${dimensions.heightPx}px`,
              transform: `scale(${clampZoom(zoom)})`,
              transformOrigin: 'top left',
            }}
            className={`rounded-xl border border-slate-300 dark:border-slate-700 shadow-sm transition-[box-shadow] focus-within:border-[#1D4ED8] focus-within:ring-2 focus-within:ring-[#1D4ED8]/20 ${
              pageType === 'hindi'
                ? 'bg-[#FEFDF9] dark:bg-[#0A1326]'
                : 'bg-white dark:bg-[#0B162C]'
            }`}
          >
            {/* Document Sheet Header Bar */}
            <div
              className={`px-10 pt-6 pb-2.5 border-b flex items-center justify-between text-xs select-none ${
                pageType === 'hindi'
                  ? 'border-blue-200 dark:border-blue-900/60 text-blue-500 dark:text-blue-400'
                  : 'border-slate-100 dark:border-slate-800/90 text-slate-400 dark:text-slate-500'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold truncate max-w-[380px]">
                  {title || t.editor.untitled}
                </span>
                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                  {pageType === 'hindi' ? 'Hindi Copy' : 'Plain'}
                </span>
              </div>
              <span className="font-mono tabular-nums">
                {dimensions.widthPx} × {dimensions.heightPx}px
              </span>
            </div>

            {/* Document Editable Canvas */}
            <div
              className="relative"
              onClick={handleCanvasFreeClick}
              style={
                pageType === 'hindi'
                  ? {
                      paddingLeft: '84px',
                      paddingRight: '36px',
                      paddingTop: '36px',
                      paddingBottom: '36px',
                      backgroundImage: `
                        linear-gradient(to right, transparent 69px, #EF4444 69px, #EF4444 71px, transparent 71px),
                        repeating-linear-gradient(to bottom, transparent 0px, transparent 35px, #93C5FD 35px, #93C5FD 36px)
                      `,
                    }
                  : {
                      paddingLeft: '48px',
                      paddingRight: '48px',
                      paddingTop: '24px',
                      paddingBottom: '24px',
                    }
              }
            >
              {!content ? (
                <p
                  aria-hidden="true"
                  style={{
                    left: pageType === 'hindi' ? '84px' : '48px',
                    top: pageType === 'hindi' ? '36px' : '24px',
                    lineHeight: pageType === 'hindi' ? '36px' : '28px',
                  }}
                  className="pointer-events-none select-none absolute text-slate-400 dark:text-slate-500 text-[15px] whitespace-nowrap"
                >
                  {pageType === 'hindi'
                    ? 'यहाँ लिखना शुरू करें (Hindi Ruled Copy)...'
                    : t.editor.canvasPlaceholder}
                </p>
              ) : null}

              <div
                ref={sheetEditableRef}
                role="textbox"
                aria-multiline="true"
                aria-label={t.nav.selfNotes}
                data-testid="self-notes-canvas-input"
                contentEditable="true"
                suppressContentEditableWarning
                spellCheck
                onClick={handleCanvasFreeClick}
                onInput={commitInputFromDom}
                onKeyDown={handleSheetKeyDown}
                onTouchEnd={saveSelection}
                onKeyUp={saveSelection}
                onMouseUp={saveSelection}
                onPaste={handleSheetPaste}
                style={{
                  lineHeight: pageType === 'hindi' ? '36px' : '28px',
                  fontSize: pageType === 'hindi' ? '16px' : '15px',
                  minHeight: `${dimensions.heightPx - 100}px`,
                }}
                className={`w-full outline-none caret-[#1D4ED8] dark:caret-[#60A5FA] ${
                  pageType === 'hindi'
                    ? 'font-sans text-[#1E3A8A] dark:text-blue-100'
                    : 'font-sans text-[#0F1E3D] dark:text-slate-100'
                }`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Saved Self Notes Switcher Drawer */}
      {listOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end"
          onClick={() => setListOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.notes.mySelfNotesTitle}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm h-full bg-white dark:bg-[#0B162C] border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-bold text-[#0F1E3D] dark:text-white">
                {t.notes.mySelfNotesTitle}
              </h2>
              <button
                type="button"
                onClick={() => setListOpen(false)}
                aria-label="Close"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2">
              {notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onSelectNote(n.id);
                    setListOpen(false);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    n.id === activeNote?.id
                      ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 dark:bg-[#1D4ED8]/15'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <p className="font-display text-sm font-bold text-[#0F1E3D] dark:text-white truncate">
                    {n.title || t.editor.untitled}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatDisplayDate(n.updatedAt)} ·{' '}
                    {n.syncStatus === 'synced'
                      ? t.editor.statusSaved
                      : t.editor.statusOfflineSaved}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Edits Navigation Guard */}
      {confirmLeaveOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.editor.statusUnsaved}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4 shadow-xl"
          >
            <p className="text-sm text-[#0F1E3D] dark:text-slate-100">
              {t.editor.unsavedPrompt}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  setConfirmLeaveOpen(false);
                  await flushSave();
                }}
                className="h-10 px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
              >
                {t.editor.stayHere}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLeaveOpen(false);
                  onBackToNotes();
                }}
                className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
              >
                {t.editor.leaveAnyway}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Note Confirmation */}
      {confirmDeleteOpen && activeNote && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.notes.confirmDeleteTitle}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B162C] p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-[#0F1E3D] dark:text-white">
              {t.notes.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.notes.confirmDeleteBody}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0F1E3D] dark:text-slate-200 cursor-pointer"
              >
                {t.notes.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  void onDeleteNote(activeNote.id);
                }}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                {t.notes.deleteNote}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface SelfNoteItem {
  id: string;
  title: string;
  subject: string;
  classLevel: string;
  htmlContent: string;
  plainText: string;
  fontSize: 'sm' | 'base' | 'lg';
  createdAt: string;
  updatedAt: string;
}

export interface LocalStudentProfile {
  fullName: string;
  classLevel: string;
  schoolName: string;
  targetGoal: string;
  preferredLanguage: 'Hindi + English' | 'English' | 'Hindi';
  updatedAt: string;
}

export type EditorKeyboardAction =
  | { type: 'format'; command: 'bold' | 'italic' | 'underline' }
  | { type: 'history'; command: 'undo' | 'redo' }
  | { type: 'save' }
  | { type: 'indent'; shift: boolean }
  | { type: 'escape' }
  | null;

export interface KeyboardEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

const SELF_NOTES_STORAGE_KEY = 'acc_self_created_notes_v1';
const STUDENT_PROFILE_STORAGE_KEY = 'acc_local_student_profile_v1';

export const DEFAULT_LOCAL_STUDENT_PROFILE: LocalStudentProfile = {
  fullName: '',
  classLevel: 'Class 12',
  schoolName: '',
  targetGoal: '',
  preferredLanguage: 'Hindi + English',
  updatedAt: '',
};

export function sanitizeNoteHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  return rawHtml
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');
}

export function extractPlainTextFromHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|li|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countNoteWords(plainText: string): number {
  const cleaned = plainText.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function resolveEditorKeyboardAction(event: KeyboardEventLike): EditorKeyboardAction {
  const key = (event.key || '').toLowerCase();
  const hasPrimaryModifier = Boolean(event.ctrlKey || event.metaKey);

  if (key === 'escape') {
    return { type: 'escape' };
  }

  if (key === 'tab' && !hasPrimaryModifier && !event.altKey) {
    return { type: 'indent', shift: Boolean(event.shiftKey) };
  }

  if (!hasPrimaryModifier || event.altKey) {
    return null;
  }

  if (key === 'b' && !event.shiftKey) {
    return { type: 'format', command: 'bold' };
  }
  if (key === 'i' && !event.shiftKey) {
    return { type: 'format', command: 'italic' };
  }
  if (key === 'u' && !event.shiftKey) {
    return { type: 'format', command: 'underline' };
  }
  if (key === 's' && !event.shiftKey) {
    return { type: 'save' };
  }
  if (key === 'z') {
    return { type: 'history', command: event.shiftKey ? 'redo' : 'undo' };
  }
  if (key === 'y' && !event.shiftKey) {
    return { type: 'history', command: 'redo' };
  }

  return null;
}

export function hasUnsavedNoteChanges(
  original: Pick<SelfNoteItem, 'title' | 'subject' | 'classLevel' | 'htmlContent'>,
  draft: Pick<SelfNoteItem, 'title' | 'subject' | 'classLevel' | 'htmlContent'>,
): boolean {
  return (
    original.title.trim() !== draft.title.trim() ||
    original.subject.trim() !== draft.subject.trim() ||
    original.classLevel.trim() !== draft.classLevel.trim() ||
    sanitizeNoteHtml(original.htmlContent).trim() !== sanitizeNoteHtml(draft.htmlContent).trim()
  );
}

export function loadSelfCreatedNotes(): SelfNoteItem[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(SELF_NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SelfNoteItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string')
      .map((item) => {
        const htmlContent = sanitizeNoteHtml(item.htmlContent || '');
        const plainText = extractPlainTextFromHtml(htmlContent);
        const resolvedFontSize: 'sm' | 'base' | 'lg' =
          item.fontSize === 'sm' || item.fontSize === 'lg' ? item.fontSize : 'base';
        return {
          id: item.id,
          title: (item.title || 'Untitled Note').trim(),
          subject: (item.subject || 'General').trim(),
          classLevel: (item.classLevel || 'Class 12').trim(),
          htmlContent,
          plainText,
          fontSize: resolvedFontSize,
          createdAt: item.createdAt || new Date().toISOString(),
          updatedAt: item.updatedAt || new Date().toISOString(),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export function saveSelfCreatedNote(
  note: Omit<SelfNoteItem, 'plainText' | 'createdAt' | 'updatedAt'> & {
    createdAt?: string;
  },
): SelfNoteItem[] {
  const now = new Date().toISOString();
  const cleanHtml = sanitizeNoteHtml(note.htmlContent);
  const cleanItem: SelfNoteItem = {
    id: note.id,
    title: note.title.trim() || 'Untitled Study Note',
    subject: note.subject.trim() || 'General',
    classLevel: note.classLevel.trim() || 'Class 12',
    htmlContent: cleanHtml,
    plainText: extractPlainTextFromHtml(cleanHtml),
    fontSize: note.fontSize || 'base',
    createdAt: note.createdAt || now,
    updatedAt: now,
  };

  const existing = loadSelfCreatedNotes().filter((n) => n.id !== cleanItem.id);
  const next = [cleanItem, ...existing].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SELF_NOTES_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteSelfCreatedNote(id: string): SelfNoteItem[] {
  const next = loadSelfCreatedNotes().filter((n) => n.id !== id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SELF_NOTES_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function loadLocalStudentProfile(): LocalStudentProfile {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_LOCAL_STUDENT_PROFILE };
    const raw = localStorage.getItem(STUDENT_PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_STUDENT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<LocalStudentProfile>;
    return {
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
      classLevel: typeof parsed.classLevel === 'string' && parsed.classLevel ? parsed.classLevel : 'Class 12',
      schoolName: typeof parsed.schoolName === 'string' ? parsed.schoolName : '',
      targetGoal: typeof parsed.targetGoal === 'string' ? parsed.targetGoal : '',
      preferredLanguage:
        parsed.preferredLanguage === 'English' ||
        parsed.preferredLanguage === 'Hindi' ||
        parsed.preferredLanguage === 'Hindi + English'
          ? parsed.preferredLanguage
          : 'Hindi + English',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { ...DEFAULT_LOCAL_STUDENT_PROFILE };
  }
}

export function saveLocalStudentProfile(profile: Omit<LocalStudentProfile, 'updatedAt'>): LocalStudentProfile {
  const next: LocalStudentProfile = {
    fullName: profile.fullName.trim(),
    classLevel: profile.classLevel.trim() || 'Class 12',
    schoolName: profile.schoolName.trim(),
    targetGoal: profile.targetGoal.trim(),
    preferredLanguage: profile.preferredLanguage,
    updatedAt: new Date().toISOString(),
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STUDENT_PROFILE_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function buildExportMarkdown(note: Pick<SelfNoteItem, 'title' | 'subject' | 'classLevel' | 'plainText' | 'updatedAt'>): string {
  const lines = [
    `# ${note.title.trim() || 'Untitled Note'}`,
    `Class: ${note.classLevel} | Subject: ${note.subject}`,
    `Updated: ${note.updatedAt ? note.updatedAt.slice(0, 10) : new Date().toISOString().slice(0, 10)}`,
    '',
    note.plainText.trim(),
  ];
  return lines.join('\n');
}

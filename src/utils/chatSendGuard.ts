export interface ChatMessageLike {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  replyToId?: string;
  status?: 'sent' | 'failed';
}

export interface DuplicateSubmitGuardState {
  textNorm: string;
  atMs: number;
}

const DUPLICATE_WINDOW_MS = 1500;

export function createClientMessageId(prefix: 'u' | 'a' = 'u'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function normalizeSubmitText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Blocks accidental double-click / Enter+Click rapid duplicate submissions within a short window.
 */
export function shouldBlockDuplicateSubmit(
  prev: DuplicateSubmitGuardState | null,
  rawText: string,
  nowMs = Date.now(),
): boolean {
  if (!prev) return false;
  const norm = normalizeSubmitText(rawText);
  if (!norm) return true;
  return prev.textNorm === norm && nowMs - prev.atMs < DUPLICATE_WINDOW_MS;
}

/**
 * Append a message strictly once by ID so duplicate user/assistant messages can never render.
 */
export function appendUniqueMessage<T extends { id: string }>(messages: T[], incoming: T): T[] {
  if (messages.some((m) => m.id === incoming.id)) {
    return messages;
  }
  return [...messages, incoming];
}

/**
 * Insert or replace the single assistant reply tied to a specific user message ID (used on Retry).
 */
export function upsertReplyForUserMessage<
  T extends { id: string; role: 'user' | 'assistant'; replyToId?: string; status?: 'sent' | 'failed' },
>(messages: T[], userMsgId: string, assistantReply: T): T[] {
  const markSent = messages.map((m) =>
    m.id === userMsgId ? { ...m, status: 'sent' as const } : m,
  );
  const existingReplyIdx = markSent.findIndex(
    (m) => m.role === 'assistant' && m.replyToId === userMsgId,
  );
  if (existingReplyIdx >= 0) {
    const next = [...markSent];
    next[existingReplyIdx] = { ...assistantReply, replyToId: userMsgId };
    return next;
  }
  return appendUniqueMessage(markSent, { ...assistantReply, replyToId: userMsgId });
}

export function markUserMessageFailed<
  T extends { id: string; status?: 'sent' | 'failed' },
>(messages: T[], userMsgId: string): T[] {
  return messages.map((m) => (m.id === userMsgId ? { ...m, status: 'failed' as const } : m));
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg =
    err instanceof Error
      ? `${err.name} ${err.message}`.toLowerCase()
      : String(err || '').toLowerCase();
  return (
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('timeout') ||
    msg.includes('abort') ||
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('econnreset')
  );
}

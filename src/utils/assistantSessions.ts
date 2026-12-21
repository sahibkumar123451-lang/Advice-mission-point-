import type { AssistantLang } from './assistantVoice';
import type { AssistantContext, ChatbotSuggestedAction } from './chatbotKnowledgeBase';

export interface StoredAssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  lang: AssistantLang;
  createdAt: string;
  topicId?: string;
  replyToId?: string;
  status?: 'sent' | 'failed';
  suggestedActions?: ChatbotSuggestedAction[];
  followUp?: { question: string; topicId: string };
}

export interface AssistantChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  responseLang: AssistantLang;
  messages: StoredAssistantMessage[];
  context: AssistantContext;
}

const SESSIONS_STORAGE_KEY = 'acc_assistant_sessions_v1';
const ACTIVE_SESSION_KEY = 'acc_assistant_active_session_v1';
const LEGACY_CHAT_KEY = 'acc_assistant_history_v2';
const LEGACY_LANG_KEY = 'acc_assistant_lang_v2';
const MAX_SESSIONS = 40;
const MAX_MESSAGES_PER_SESSION = 80;

export function makeSessionId(): string {
  return `chat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function deriveSessionTitle(messages: StoredAssistantMessage[], lang: AssistantLang): string {
  const firstUser = messages.find((m) => m.role === 'user')?.text.trim() || '';
  if (!firstUser) {
    return lang === 'en' ? 'New chat' : 'नई बातचीत';
  }
  const clean = firstUser.replace(/\s+/g, ' ');
  return clean.length > 44 ? `${clean.slice(0, 44)}…` : clean;
}

export function createEmptySession(lang: AssistantLang = 'hi'): AssistantChatSession {
  const now = new Date().toISOString();
  return {
    id: makeSessionId(),
    title: lang === 'en' ? 'New chat' : 'नई बातचीत',
    createdAt: now,
    updatedAt: now,
    responseLang: lang,
    messages: [],
    context: { responseLanguage: lang },
  };
}

export function loadChatSessions(): AssistantChatSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (s): s is AssistantChatSession =>
            Boolean(s && typeof s.id === 'string' && Array.isArray(s.messages)),
        );
      }
    }

    // One-time migration from legacy single-chat history
    const legacyRaw = localStorage.getItem(LEGACY_CHAT_KEY);
    if (legacyRaw) {
      const legacyMsgs = JSON.parse(legacyRaw);
      if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
        const legacyLang: AssistantLang =
          localStorage.getItem(LEGACY_LANG_KEY) === 'en' ? 'en' : 'hi';
        const migrated: AssistantChatSession = {
          id: makeSessionId(),
          title: deriveSessionTitle(legacyMsgs, legacyLang),
          createdAt: legacyMsgs[0]?.createdAt || new Date().toISOString(),
          updatedAt: legacyMsgs[legacyMsgs.length - 1]?.createdAt || new Date().toISOString(),
          responseLang: legacyLang,
          messages: legacyMsgs.slice(-MAX_MESSAGES_PER_SESSION),
          context: { responseLanguage: legacyLang },
        };
        saveChatSessions([migrated]);
        return [migrated];
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveChatSessions(sessions: AssistantChatSession[]): void {
  if (typeof window === 'undefined') return;
  try {
    const nonEmpty = sessions
      .filter((s) => s.messages.length > 0)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_SESSIONS)
      .map((s) => ({
        ...s,
        messages: s.messages.slice(-MAX_MESSAGES_PER_SESSION),
      }));
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(nonEmpty));
  } catch {
    // ignore storage errors
  }
}

export function loadActiveSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(ACTIVE_SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveActiveSessionId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) localStorage.setItem(ACTIVE_SESSION_KEY, id);
    else localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function upsertSessionInList(
  sessions: AssistantChatSession[],
  updated: AssistantChatSession,
): AssistantChatSession[] {
  if (updated.messages.length === 0) return sessions;
  const next = [updated, ...sessions.filter((s) => s.id !== updated.id)]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_SESSIONS);
  saveChatSessions(next);
  return next;
}

export function deleteSessionFromList(
  sessions: AssistantChatSession[],
  id: string,
): AssistantChatSession[] {
  const next = sessions.filter((s) => s.id !== id);
  saveChatSessions(next);
  return next;
}

/**
 * End the currently active session marker and return a brand-new isolated empty session.
 * Previous non-empty conversations stay separately inside History and NEVER auto-load into a new chat.
 */
export function startFreshAssistantSession(lang: AssistantLang = 'hi'): {
  sessions: AssistantChatSession[];
  activeSession: AssistantChatSession;
} {
  saveActiveSessionId(null);
  const savedSessions = loadChatSessions();
  const activeSession = createEmptySession(lang);
  return { sessions: savedSessions, activeSession };
}

export function endActiveAssistantSession(): void {
  saveActiveSessionId(null);
}


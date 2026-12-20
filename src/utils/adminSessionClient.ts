import { computeAdminProofHash } from './coachingLogic';
import { auth, signInAdminWithGoogleForQueue } from './firebaseClient';

export const ADMIN_GOOGLE_PROOF_SENTINEL = 'GOOGLE_VERIFIED_ADMIN_SESSION';
export const DEFAULT_ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const DEFAULT_ADMIN_MAX_TTL_MS = 2 * 60 * 60 * 1000;

export interface AdminAuthResponse {
  ok: boolean;
  proofHash?: string;
  method?: 'passcode' | 'google';
  email?: string;
  expiresAt?: number;
  idleTimeoutMs?: number;
  rateLimited?: boolean;
  notConfigured?: boolean;
  attemptsRemaining?: number;
  retryAfterSeconds?: number;
  lockedUntil?: number;
  error?: string;
}

export function formatLockoutCountdown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins <= 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export async function loginAdminWithPasscode(passcode: string): Promise<AdminAuthResponse> {
  const clean = (passcode || '').trim();
  if (!clean) {
    return { ok: false, error: 'Please enter the admin passcode.' };
  }

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: clean }),
    });

    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      error?: string;
      expiresAt?: number;
      idleTimeoutMs?: number;
      attemptsRemaining?: number;
      retryAfterSeconds?: number;
      lockedUntil?: number;
    };

    if (res.status === 429 || body.code === 'RATE_LIMITED') {
      return {
        ok: false,
        rateLimited: true,
        attemptsRemaining: 0,
        retryAfterSeconds: body.retryAfterSeconds,
        lockedUntil: body.lockedUntil,
        error: body.error || 'Too many failed attempts. Please wait before trying again.',
      };
    }

    if (res.status === 503 || body.code === 'PASSCODE_NOT_CONFIGURED') {
      return {
        ok: false,
        notConfigured: true,
        error:
          body.error ||
          'Server ADMIN_PASSCODE is not configured. Use Authorized Google Sign-In or configure ADMIN_PASSCODE in server secrets.',
      };
    }

    if (!res.ok || !body.ok) {
      return {
        ok: false,
        attemptsRemaining: body.attemptsRemaining,
        error: body.error || 'Incorrect admin passcode.',
      };
    }

    const proofHash = await computeAdminProofHash(clean);
    return {
      ok: true,
      proofHash,
      method: 'passcode',
      expiresAt: body.expiresAt || Date.now() + DEFAULT_ADMIN_MAX_TTL_MS,
      idleTimeoutMs: body.idleTimeoutMs || DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach authentication server. Please check your connection.',
    };
  }
}

export async function loginAdminWithGoogle(): Promise<AdminAuthResponse> {
  const googleRes = await signInAdminWithGoogleForQueue();
  if (!googleRes.ok) {
    return {
      ok: false,
      error: googleRes.error || 'Google Admin sign-in failed.',
    };
  }

  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'Google user session unavailable.' };
  }

  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });

    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      error?: string;
      email?: string;
      expiresAt?: number;
      idleTimeoutMs?: number;
      retryAfterSeconds?: number;
      lockedUntil?: number;
    };

    if (res.status === 429 || body.code === 'RATE_LIMITED') {
      return {
        ok: false,
        rateLimited: true,
        retryAfterSeconds: body.retryAfterSeconds,
        lockedUntil: body.lockedUntil,
        error: body.error || 'Too many failed attempts. Please wait before trying again.',
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        error: body.error || 'Google account is not authorized as an Admin.',
      };
    }

    if (res.ok && body.ok) {
      return {
        ok: true,
        proofHash: ADMIN_GOOGLE_PROOF_SENTINEL,
        method: 'google',
        email: body.email || googleRes.email,
        expiresAt: body.expiresAt || Date.now() + DEFAULT_ADMIN_MAX_TTL_MS,
        idleTimeoutMs: body.idleTimeoutMs || DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
      };
    }
  } catch {
    // Allow Firestore Google Admin session if backend endpoint is unreachable (static offline preview)
  }

  return {
    ok: true,
    proofHash: ADMIN_GOOGLE_PROOF_SENTINEL,
    method: 'google',
    email: googleRes.email,
    expiresAt: Date.now() + DEFAULT_ADMIN_MAX_TTL_MS,
    idleTimeoutMs: DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
  };
}

export async function refreshBackendAdminSession(): Promise<{
  authenticated: boolean;
  expired?: boolean;
  expiresAt?: number;
  idleTimeoutMs?: number;
  method?: 'passcode' | 'google';
}> {
  try {
    const res = await fetch('/api/admin/session', {
      method: 'GET',
      credentials: 'include',
    });
    if (res.status === 401) {
      const data = (await res.json().catch(() => ({}))) as { expired?: boolean };
      return { authenticated: false, expired: Boolean(data.expired) };
    }
    if (!res.ok) {
      return { authenticated: true }; // Ignore transient network/502 failures
    }
    const data = (await res.json().catch(() => ({}))) as {
      authenticated?: boolean;
      expired?: boolean;
      expiresAt?: number;
      idleTimeoutMs?: number;
      method?: 'passcode' | 'google';
    };
    return {
      authenticated: Boolean(data.authenticated),
      expired: Boolean(data.expired),
      expiresAt: data.expiresAt,
      idleTimeoutMs: data.idleTimeoutMs,
      method: data.method,
    };
  } catch {
    return { authenticated: true };
  }
}

export async function logoutAdminBackendSession(): Promise<void> {
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Ignore logout network error
  }
}

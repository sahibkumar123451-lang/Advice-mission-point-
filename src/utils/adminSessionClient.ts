import { computeAdminProofHash } from './coachingLogic';
import {
  auth,
  signInAdminWithGoogleForQueue,
  verifyAdminPasscodeInCloud,
} from './firebaseClient';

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

const MAX_CLIENT_FAILURES = 5;
const CLIENT_LOCKOUT_MS = 5 * 60 * 1000;
let clientFailedCount = 0;
let clientLockedUntil = 0;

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

  const now = Date.now();
  if (clientLockedUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((clientLockedUntil - now) / 1000));
    return {
      ok: false,
      rateLimited: true,
      attemptsRemaining: 0,
      retryAfterSeconds,
      lockedUntil: clientLockedUntil,
      error: `Too many failed attempts. Please wait ${formatLockoutCountdown(retryAfterSeconds)} before trying again.`,
    };
  }

  // 1. Primary fast path: verify passcode on trusted backend `/api/admin/login` (<20ms)
  let shouldFallbackToCloud = false;
  let backendErrorText = '';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), 2800)
      : null;

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: clean }),
      signal: controller?.signal,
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

    if (res.ok && body.ok) {
      clientFailedCount = 0;
      clientLockedUntil = 0;
      const proofHash = await computeAdminProofHash(clean);
      return {
        ok: true,
        proofHash,
        method: 'passcode',
        expiresAt: body.expiresAt || Date.now() + DEFAULT_ADMIN_MAX_TTL_MS,
        idleTimeoutMs: body.idleTimeoutMs || DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
      };
    }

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

    if (res.status === 503 || res.status === 404 || res.status === 405 || body.code === 'PASSCODE_NOT_CONFIGURED') {
      shouldFallbackToCloud = true;
    } else {
      backendErrorText = body.error || 'Incorrect admin passcode. Please try again.';
    }
  } catch {
    shouldFallbackToCloud = true;
  } finally {
    if (timeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }

  // 2. Fallback to Cloud Firestore check only when backend endpoint is unavailable/unconfigured
  let cloudRes: { ok: boolean; proofHash?: string; error?: string } | null = null;
  if (shouldFallbackToCloud) {
    cloudRes = await verifyAdminPasscodeInCloud(clean);
    if (cloudRes.ok && cloudRes.proofHash) {
      clientFailedCount = 0;
      clientLockedUntil = 0;
      return {
        ok: true,
        proofHash: cloudRes.proofHash,
        method: 'passcode',
        expiresAt: Date.now() + DEFAULT_ADMIN_MAX_TTL_MS,
        idleTimeoutMs: DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
      };
    }
  }

  const errText = cloudRes?.error || backendErrorText || 'Incorrect admin passcode. Please try again.';
  const isNetworkErr = errText.toLowerCase().includes('internet') || errText.toLowerCase().includes('cloud firestore');
  if (!isNetworkErr) {
    clientFailedCount += 1;
    if (clientFailedCount >= MAX_CLIENT_FAILURES) {
      clientLockedUntil = Date.now() + CLIENT_LOCKOUT_MS;
      clientFailedCount = 0;
      return {
        ok: false,
        rateLimited: true,
        attemptsRemaining: 0,
        retryAfterSeconds: Math.ceil(CLIENT_LOCKOUT_MS / 1000),
        lockedUntil: clientLockedUntil,
        error: 'Too many failed attempts. Please wait 5 minutes before trying again.',
      };
    }
  }

  return {
    ok: false,
    attemptsRemaining: isNetworkErr ? undefined : Math.max(0, MAX_CLIENT_FAILURES - clientFailedCount),
    error: errText,
  };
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

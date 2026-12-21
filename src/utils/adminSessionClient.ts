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
  canClaimBootstrap?: boolean;
  attemptsRemaining?: number;
  retryAfterSeconds?: number;
  lockedUntil?: number;
  error?: string;
}

const ADMIN_TAB_SESSION_KEY = 'acc_admin_tab_session_v1';

export function saveAdminTabSession(proofHash: string, expiresAt?: number): void {
  if (typeof window === 'undefined' || !proofHash) return;
  try {
    sessionStorage.setItem(
      ADMIN_TAB_SESSION_KEY,
      JSON.stringify({
        proofHash,
        expiresAt: expiresAt || Date.now() + DEFAULT_ADMIN_MAX_TTL_MS,
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export function loadAdminTabSession(): { proofHash: string; expiresAt: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(ADMIN_TAB_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { proofHash?: string; expiresAt?: number };
    if (
      typeof parsed.proofHash === 'string' &&
      parsed.proofHash.length >= 16 &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now()
    ) {
      return { proofHash: parsed.proofHash, expiresAt: parsed.expiresAt };
    }
    sessionStorage.removeItem(ADMIN_TAB_SESSION_KEY);
    return null;
  } catch {
    return null;
  }
}

export function clearAdminTabSession(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(ADMIN_TAB_SESSION_KEY);
  } catch {
    // ignore
  }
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

export interface AdminBackendStatus {
  passcodeConfigured: boolean;
  canClaimBootstrap: boolean;
  reachable: boolean;
}

export async function checkAdminBackendStatus(): Promise<AdminBackendStatus> {
  try {
    const res = await fetch('/api/admin/status', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !ctype.includes('application/json')) {
      return { passcodeConfigured: true, canClaimBootstrap: false, reachable: false };
    }
    const body = (await res.json().catch(() => ({}))) as {
      passcodeConfigured?: boolean;
      canClaimBootstrap?: boolean;
    };
    return {
      passcodeConfigured: Boolean(body.passcodeConfigured),
      canClaimBootstrap: Boolean(body.canClaimBootstrap),
      reachable: true,
    };
  } catch {
    return { passcodeConfigured: true, canClaimBootstrap: false, reachable: false };
  }
}

export async function claimAdminPasscodeOnServer(passcode: string): Promise<AdminAuthResponse> {
  const clean = (passcode || '').normalize('NFC').trim();
  if (clean.length < 6) {
    return { ok: false, error: 'Admin password must be at least 6 characters.' };
  }
  try {
    const res = await fetch('/api/admin/claim', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: clean }),
    });
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('application/json')) {
      return { ok: false, error: 'Server endpoint unavailable for bootstrap setup.' };
    }
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      expiresAt?: number;
      idleTimeoutMs?: number;
    };
    if (res.ok && body.ok) {
      clientFailedCount = 0;
      clientLockedUntil = 0;
      const proofHash = await computeAdminProofHash(clean);
      const expiresAt = body.expiresAt || Date.now() + DEFAULT_ADMIN_MAX_TTL_MS;
      saveAdminTabSession(proofHash, expiresAt);
      return {
        ok: true,
        proofHash,
        method: 'passcode',
        expiresAt,
        idleTimeoutMs: body.idleTimeoutMs || DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
      };
    }
    return {
      ok: false,
      error: body.error || 'Could not configure admin password.',
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach server. Please check your internet connection.',
    };
  }
}

async function postBackendPasscodeLogin(
  cleanPasscode: string,
  timeoutMs: number,
): Promise<{
  kind: 'json' | 'unavailable';
  status?: number;
  body?: {
    ok?: boolean;
    code?: string;
    error?: string;
    expiresAt?: number;
    idleTimeoutMs?: number;
    canClaimBootstrap?: boolean;
    attemptsRemaining?: number;
    retryAfterSeconds?: number;
    lockedUntil?: number;
  };
}> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : null;

  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: cleanPasscode }),
      signal: controller?.signal,
    });

    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('application/json')) {
      return { kind: 'unavailable', status: res.status };
    }

    const body = (await res.json().catch(() => null)) as {
      ok?: boolean;
      code?: string;
      error?: string;
      expiresAt?: number;
      idleTimeoutMs?: number;
      canClaimBootstrap?: boolean;
      attemptsRemaining?: number;
      retryAfterSeconds?: number;
      lockedUntil?: number;
    } | null;

    if (!body) {
      return { kind: 'unavailable', status: res.status };
    }
    return { kind: 'json', status: res.status, body };
  } catch {
    return { kind: 'unavailable' };
  } finally {
    if (timeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}

export interface PasscodeLoginDeps {
  postBackendLogin?: typeof postBackendPasscodeLogin;
  verifyCloudPasscode?: typeof verifyAdminPasscodeInCloud;
  claimServerBootstrap?: typeof claimAdminPasscodeOnServer;
}

export async function loginAdminWithPasscode(
  passcode: string,
  deps?: PasscodeLoginDeps,
): Promise<AdminAuthResponse> {
  const clean = (passcode || '').normalize('NFC').trim();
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

  const postFn = deps?.postBackendLogin ?? postBackendPasscodeLogin;
  const verifyCloudFn = deps?.verifyCloudPasscode ?? verifyAdminPasscodeInCloud;
  const claimFn = deps?.claimServerBootstrap ?? claimAdminPasscodeOnServer;

  // 1. Primary path: verify passcode on trusted backend `/api/admin/login` (fast 4s timeout, single retry on 502/504)
  let shouldFallbackToCloud = false;
  let backendNotConfigured = false;
  let backendCanClaim = false;
  let backendNetworkTimedOut = false;
  let backendErrorText = '';

  let attempt = await postFn(clean, 4000);
  if (attempt.kind === 'unavailable' || attempt.status === 502 || attempt.status === 504) {
    attempt = await postFn(clean, 3500);
  }

  if (attempt.kind === 'json' && attempt.body) {
    const status = attempt.status || 500;
    const body = attempt.body;

    if (status >= 200 && status < 300 && body.ok) {
      clientFailedCount = 0;
      clientLockedUntil = 0;
      const proofHash = await computeAdminProofHash(clean);
      const expiresAt = body.expiresAt || Date.now() + DEFAULT_ADMIN_MAX_TTL_MS;
      saveAdminTabSession(proofHash, expiresAt);
      return {
        ok: true,
        proofHash,
        method: 'passcode',
        expiresAt,
        idleTimeoutMs: body.idleTimeoutMs || DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
      };
    }

    if (status === 429 || body.code === 'RATE_LIMITED') {
      return {
        ok: false,
        rateLimited: true,
        attemptsRemaining: 0,
        retryAfterSeconds: body.retryAfterSeconds,
        lockedUntil: body.lockedUntil,
        error: body.error || 'Too many failed attempts. Please wait before trying again.',
      };
    }

    if (status === 503 || body.code === 'PASSCODE_NOT_CONFIGURED') {
      backendNotConfigured = true;
      backendCanClaim = Boolean(body.canClaimBootstrap);
      // Always try Cloud Firestore verification even if backend reports bootstrap-claimable,
      // so existing Cloud passcodes work seamlessly across Shared App & fresh containers.
      shouldFallbackToCloud = true;
    } else if (status === 404 || status === 405 || status === 502 || status === 504) {
      backendNetworkTimedOut = true;
      shouldFallbackToCloud = true;
    } else if (status === 401 || body.code === 'INVALID_PASSCODE') {
      backendErrorText = body.error || 'Incorrect admin passcode. Please try again.';
    } else {
      backendErrorText = body.error || 'Unable to verify admin passcode right now.';
    }
  } else {
    backendNetworkTimedOut = true;
    shouldFallbackToCloud = true;
  }

  // 2. Fallback to Cloud Firestore check when backend is offline/unavailable or unconfigured (503)
  let cloudRes: { ok: boolean; proofHash?: string; error?: string } | null = null;
  if (shouldFallbackToCloud) {
    cloudRes = await verifyCloudFn(clean);
    if (cloudRes.ok && cloudRes.proofHash) {
      clientFailedCount = 0;
      clientLockedUntil = 0;
      const expiresAt = Date.now() + DEFAULT_ADMIN_MAX_TTL_MS;
      saveAdminTabSession(cloudRes.proofHash, expiresAt);
      if (backendNotConfigured && backendCanClaim) {
        void claimFn(clean).catch(() => {
          // Non-fatal background sync of server cookie when Cloud already verified
        });
      }
      return {
        ok: true,
        proofHash: cloudRes.proofHash,
        method: 'passcode',
        expiresAt,
        idleTimeoutMs: DEFAULT_ADMIN_IDLE_TIMEOUT_MS,
      };
    }
  }

  const cloudErr = cloudRes?.error || '';
  const isCloudNetworkErr =
    cloudErr.toLowerCase().includes('internet') ||
    cloudErr.toLowerCase().includes('cloud firestore') ||
    cloudErr.toLowerCase().includes('unable to verify passcode right now');

  if (backendNotConfigured) {
    return {
      ok: false,
      notConfigured: true,
      canClaimBootstrap: backendCanClaim,
      error: isCloudNetworkErr
        ? 'Could not reach Cloud Firestore to verify admin passcode. Please check your internet connection and try again.'
        : 'Passcode did not match Cloud security config (or server ADMIN_PASSCODE is not configured on this host yet).',
    };
  }

  const isNetworkErr =
    (backendNetworkTimedOut && !cloudErr) ||
    isCloudNetworkErr;

  const errText = isNetworkErr
    ? 'Network is slow or server could not be reached. Please check your internet connection and try again.'
    : cloudErr || backendErrorText || 'Incorrect admin passcode. Please try again.';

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
  clearAdminTabSession();
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Ignore logout network error
  }
}

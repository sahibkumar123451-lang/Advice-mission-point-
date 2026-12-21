import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

export const ADMIN_SESSION_COOKIE_NAME = 'acc_admin_session';
export const ADMIN_SESSION_MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours absolute TTL
export const ADMIN_SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes inactivity timeout
export const ADMIN_LOGIN_MAX_ATTEMPTS = 5;
export const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minute failure window
export const ADMIN_LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minute lockout duration

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'sahibkumar123451@gmail.com',
  'hariomkumar1169@gmail.com',
]);

// Ephemeral process-lifetime signing key for optional HTTP session cookies (no external SESSION_SECRET needed)
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

interface RateLimitBucket {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number;
}

export interface AdminSessionPayload {
  sub: string;
  method: 'passcode' | 'google';
  iat: number;
  exp: number;
  lastActivityAt: number;
  jti: string;
}

export interface AdminLoginResult {
  status: number;
  ok: boolean;
  code?:
    | 'OK'
    | 'INVALID_PASSCODE'
    | 'PASSCODE_NOT_CONFIGURED'
    | 'RATE_LIMITED'
    | 'INVALID_GOOGLE_TOKEN'
    | 'UNAUTHORIZED_EMAIL'
    | 'BAD_REQUEST';
  error?: string;
  method?: 'passcode' | 'google';
  email?: string;
  expiresAt?: number;
  idleTimeoutMs?: number;
  attemptsRemaining?: number;
  retryAfterSeconds?: number;
  lockedUntil?: number;
  cookieHeader?: string;
}

const loginRateBuckets = new Map<string, RateLimitBucket>();

function getSessionSigningKey(): string {
  return EPHEMERAL_SESSION_SECRET;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Perform dummy comparison to keep timing flat on length mismatches
    crypto.timingSafeEqual(sha256DigestBuf(a), sha256DigestBuf(b));
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function sha256DigestBuf(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function getClientIpIdentifier(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  const rawFwd = Array.isArray(fwd) ? fwd[0] : fwd;
  if (rawFwd && rawFwd.trim()) {
    return rawFwd.split(',')[0].trim().slice(0, 64);
  }
  const realIp = req.headers['x-real-ip'];
  const rawReal = Array.isArray(realIp) ? realIp[0] : realIp;
  if (rawReal && rawReal.trim()) {
    return rawReal.trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || 'unknown-client').slice(0, 64);
}

export function resetAdminRateLimitsForTests(): void {
  loginRateBuckets.clear();
}

function pruneExpiredBuckets(now: number): void {
  if (loginRateBuckets.size < 500) return;
  for (const [key, bucket] of loginRateBuckets.entries()) {
    if (
      bucket.lockedUntil <= now &&
      now - bucket.firstFailureAt > ADMIN_LOGIN_WINDOW_MS
    ) {
      loginRateBuckets.delete(key);
    }
  }
}

export function checkRateLimit(clientKey: string, now = Date.now()): {
  allowed: boolean;
  attemptsRemaining: number;
  retryAfterSeconds: number;
  lockedUntil: number;
} {
  pruneExpiredBuckets(now);
  const bucket = loginRateBuckets.get(clientKey);
  if (!bucket) {
    return {
      allowed: true,
      attemptsRemaining: ADMIN_LOGIN_MAX_ATTEMPTS,
      retryAfterSeconds: 0,
      lockedUntil: 0,
    };
  }
  if (bucket.lockedUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.lockedUntil - now) / 1000));
    return {
      allowed: false,
      attemptsRemaining: 0,
      retryAfterSeconds,
      lockedUntil: bucket.lockedUntil,
    };
  }
  if (now - bucket.firstFailureAt > ADMIN_LOGIN_WINDOW_MS) {
    loginRateBuckets.delete(clientKey);
    return {
      allowed: true,
      attemptsRemaining: ADMIN_LOGIN_MAX_ATTEMPTS,
      retryAfterSeconds: 0,
      lockedUntil: 0,
    };
  }
  return {
    allowed: true,
    attemptsRemaining: Math.max(0, ADMIN_LOGIN_MAX_ATTEMPTS - bucket.failures),
    retryAfterSeconds: 0,
    lockedUntil: 0,
  };
}

function recordFailedAttempt(clientKey: string, now = Date.now()): {
  attemptsRemaining: number;
  lockedUntil: number;
  retryAfterSeconds: number;
} {
  const existing = loginRateBuckets.get(clientKey);
  let bucket: RateLimitBucket;
  if (!existing || now - existing.firstFailureAt > ADMIN_LOGIN_WINDOW_MS) {
    bucket = { failures: 1, firstFailureAt: now, lockedUntil: 0 };
  } else {
    bucket = {
      ...existing,
      failures: existing.failures + 1,
    };
  }
  if (bucket.failures >= ADMIN_LOGIN_MAX_ATTEMPTS) {
    bucket.lockedUntil = now + ADMIN_LOGIN_LOCKOUT_MS;
  }
  loginRateBuckets.set(clientKey, bucket);
  const attemptsRemaining = Math.max(0, ADMIN_LOGIN_MAX_ATTEMPTS - bucket.failures);
  const retryAfterSeconds =
    bucket.lockedUntil > now ? Math.max(1, Math.ceil((bucket.lockedUntil - now) / 1000)) : 0;
  return {
    attemptsRemaining,
    lockedUntil: bucket.lockedUntil,
    retryAfterSeconds,
  };
}

function clearFailedAttempts(clientKey: string): void {
  loginRateBuckets.delete(clientKey);
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(payloadB64, 'utf8')
    .digest('base64url');
}

export function createAdminSessionToken(
  subject: string,
  method: 'passcode' | 'google',
  now = Date.now(),
): { token: string; payload: AdminSessionPayload } {
  const payload: AdminSessionPayload = {
    sub: subject,
    method,
    iat: now,
    exp: now + ADMIN_SESSION_MAX_AGE_MS,
    lastActivityAt: now,
    jti: crypto.randomUUID(),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return { token: `${payloadB64}.${sig}`, payload };
}

export function refreshAdminSessionToken(
  payload: AdminSessionPayload,
  now = Date.now(),
): { token: string; payload: AdminSessionPayload } {
  const nextPayload: AdminSessionPayload = {
    ...payload,
    lastActivityAt: now,
  };
  const payloadB64 = Buffer.from(JSON.stringify(nextPayload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return { token: `${payloadB64}.${sig}`, payload: nextPayload };
}

export function verifyAdminSessionToken(
  token: string | undefined | null,
  now = Date.now(),
): { valid: boolean; expired?: boolean; payload?: AdminSessionPayload } {
  if (!token || typeof token !== 'string') return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return { valid: false };

  const expectedSig = signPayload(payloadB64);
  if (!timingSafeEqualStr(sig, expectedSig)) {
    return { valid: false };
  }

  try {
    const raw = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as Partial<AdminSessionPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      (parsed.method !== 'passcode' && parsed.method !== 'google') ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.lastActivityAt !== 'number' ||
      typeof parsed.jti !== 'string'
    ) {
      return { valid: false };
    }
    if (now >= parsed.exp) {
      return { valid: false, expired: true };
    }
    if (now - parsed.lastActivityAt >= ADMIN_SESSION_IDLE_TIMEOUT_MS) {
      return { valid: false, expired: true };
    }
    return { valid: true, payload: parsed as AdminSessionPayload };
  } catch {
    return { valid: false };
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function buildAdminSessionCookieHeader(
  token: string,
  isHttps: boolean,
  maxAgeSeconds = Math.floor(ADMIN_SESSION_MAX_AGE_MS / 1000),
): string {
  const parts = [
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearAdminSessionCookieHeader(isHttps: boolean): string {
  return buildAdminSessionCookieHeader('', isHttps, 0);
}

export function isRequestHttps(req: IncomingMessage): boolean {
  const proto = req.headers['x-forwarded-proto'];
  const rawProto = Array.isArray(proto) ? proto[0] : proto;
  if (rawProto && rawProto.toLowerCase().includes('https')) return true;
  const socket = req.socket as { encrypted?: boolean } | undefined;
  return Boolean(socket?.encrypted);
}

async function verifyFirebaseIdTokenViaIdentityToolkit(
  idToken: string,
): Promise<{ ok: boolean; email?: string; error?: string }> {
  const apiKey = firebaseConfig?.apiKey;
  if (!apiKey) {
    return { ok: false, error: 'Firebase API key unavailable' };
  }
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!res.ok) {
      return { ok: false, error: 'Invalid or expired Google session token.' };
    }
    const json = (await res.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean; disabled?: boolean }>;
    };
    const user = json.users?.[0];
    if (!user || !user.email || user.emailVerified !== true || user.disabled) {
      return { ok: false, error: 'Verified Google email required.' };
    }
    const normalized = user.email.toLowerCase().trim();
    if (!BOOTSTRAPPED_ADMIN_EMAILS.has(normalized)) {
      return { ok: false, error: 'Google account is not an authorized administrator.' };
    }
    return { ok: true, email: user.email };
  } catch {
    return { ok: false, error: 'Unable to verify Google token with Firebase.' };
  }
}

export async function authenticateAdminLogin(params: {
  clientKey: string;
  isHttps: boolean;
  passcode?: string;
  idToken?: string;
  now?: number;
  verifyIdToken?: (token: string) => Promise<{ ok: boolean; email?: string; error?: string }>;
}): Promise<AdminLoginResult> {
  const now = params.now ?? Date.now();
  const rate = checkRateLimit(params.clientKey, now);
  if (!rate.allowed) {
    return {
      status: 429,
      ok: false,
      code: 'RATE_LIMITED',
      error: `Too many failed admin login attempts. Locked for ${Math.ceil(rate.retryAfterSeconds / 60)} min.`,
      attemptsRemaining: 0,
      retryAfterSeconds: rate.retryAfterSeconds,
      lockedUntil: rate.lockedUntil,
    };
  }

  // Option A: Verified Google Admin Firebase ID token
  if (typeof params.idToken === 'string' && params.idToken.trim().length > 20) {
    const verifier = params.verifyIdToken || verifyFirebaseIdTokenViaIdentityToolkit;
    const verified = await verifier(params.idToken.trim());
    if (!verified.ok || !verified.email) {
      const failState = recordFailedAttempt(params.clientKey, now);
      return {
        status: failState.lockedUntil > now ? 429 : 403,
        ok: false,
        code: failState.lockedUntil > now
          ? 'RATE_LIMITED'
          : verified.error?.includes('not an authorized')
            ? 'UNAUTHORIZED_EMAIL'
            : 'INVALID_GOOGLE_TOKEN',
        error: verified.error || 'Unauthorized Google admin login.',
        attemptsRemaining: failState.attemptsRemaining,
        retryAfterSeconds: failState.retryAfterSeconds || undefined,
        lockedUntil: failState.lockedUntil || undefined,
      };
    }

    clearFailedAttempts(params.clientKey);
    const { token, payload } = createAdminSessionToken(verified.email, 'google', now);
    return {
      status: 200,
      ok: true,
      code: 'OK',
      method: 'google',
      email: verified.email,
      expiresAt: payload.exp,
      idleTimeoutMs: ADMIN_SESSION_IDLE_TIMEOUT_MS,
      cookieHeader: buildAdminSessionCookieHeader(token, params.isHttps),
    };
  }

  // Option B: Environment-configured ADMIN_PASSCODE (never hardcoded)
  const cleanPasscode =
    typeof params.passcode === 'string' ? params.passcode.normalize('NFC').trim() : '';
  if (!cleanPasscode) {
    return {
      status: 400,
      ok: false,
      code: 'BAD_REQUEST',
      error: 'Admin passcode or Google verification is required.',
    };
  }

  const configuredPasscode = process.env.ADMIN_PASSCODE?.normalize('NFC').trim();
  if (!configuredPasscode) {
    return {
      status: 503,
      ok: false,
      code: 'PASSCODE_NOT_CONFIGURED',
      error:
        'Server ADMIN_PASSCODE is not configured in environment secrets. Set ADMIN_PASSCODE or sign in with an authorized Google Admin account.',
    };
  }

  const candidateDigest = sha256Hex(`acc-admin-v1:${cleanPasscode}`);
  const expectedDigest = sha256Hex(`acc-admin-v1:${configuredPasscode}`);
  if (!timingSafeEqualStr(candidateDigest, expectedDigest)) {
    const failState = recordFailedAttempt(params.clientKey, now);
    if (failState.lockedUntil > now) {
      return {
        status: 429,
        ok: false,
        code: 'RATE_LIMITED',
        error: `Too many failed admin login attempts. Locked for ${Math.ceil(failState.retryAfterSeconds / 60)} min.`,
        attemptsRemaining: 0,
        retryAfterSeconds: failState.retryAfterSeconds,
        lockedUntil: failState.lockedUntil,
      };
    }
    return {
      status: 401,
      ok: false,
      code: 'INVALID_PASSCODE',
      error: `Incorrect admin passcode. ${failState.attemptsRemaining} attempt(s) remaining.`,
      attemptsRemaining: failState.attemptsRemaining,
    };
  }

  clearFailedAttempts(params.clientKey);
  const { token, payload } = createAdminSessionToken('passcode-admin', 'passcode', now);
  return {
    status: 200,
    ok: true,
    code: 'OK',
    method: 'passcode',
    expiresAt: payload.exp,
    idleTimeoutMs: ADMIN_SESSION_IDLE_TIMEOUT_MS,
    cookieHeader: buildAdminSessionCookieHeader(token, params.isHttps),
  };
}

export interface ClaimedPasscodeRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

export function hashAdminPasscodeScrypt(passcode: string): ClaimedPasscodeRecord {
  const clean = passcode.normalize('NFC').trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(`acc-claimed-v1:${clean}`, salt, 32).toString('hex');
  return {
    salt,
    hash,
    createdAt: new Date().toISOString(),
  };
}

export function verifyClaimedAdminPasscodeLogin(params: {
  clientKey: string;
  isHttps: boolean;
  passcode?: string;
  record: ClaimedPasscodeRecord;
  now?: number;
}): AdminLoginResult {
  const now = params.now ?? Date.now();
  const rate = checkRateLimit(params.clientKey, now);
  if (!rate.allowed) {
    return {
      status: 429,
      ok: false,
      code: 'RATE_LIMITED',
      error: `Too many failed admin login attempts. Locked for ${Math.ceil(rate.retryAfterSeconds / 60)} min.`,
      attemptsRemaining: 0,
      retryAfterSeconds: rate.retryAfterSeconds,
      lockedUntil: rate.lockedUntil,
    };
  }

  const cleanPasscode =
    typeof params.passcode === 'string' ? params.passcode.normalize('NFC').trim() : '';
  if (!cleanPasscode) {
    return {
      status: 400,
      ok: false,
      code: 'BAD_REQUEST',
      error: 'Admin passcode is required.',
    };
  }

  const derived = crypto
    .scryptSync(`acc-claimed-v1:${cleanPasscode}`, params.record.salt, 32)
    .toString('hex');
  if (!timingSafeEqualStr(derived, params.record.hash)) {
    const failState = recordFailedAttempt(params.clientKey, now);
    if (failState.lockedUntil > now) {
      return {
        status: 429,
        ok: false,
        code: 'RATE_LIMITED',
        error: `Too many failed admin login attempts. Locked for ${Math.ceil(failState.retryAfterSeconds / 60)} min.`,
        attemptsRemaining: 0,
        retryAfterSeconds: failState.retryAfterSeconds,
        lockedUntil: failState.lockedUntil,
      };
    }
    return {
      status: 401,
      ok: false,
      code: 'INVALID_PASSCODE',
      error: `Incorrect admin passcode. ${failState.attemptsRemaining} attempt(s) remaining.`,
      attemptsRemaining: failState.attemptsRemaining,
    };
  }

  clearFailedAttempts(params.clientKey);
  const { token, payload } = createAdminSessionToken('passcode-admin', 'passcode', now);
  return {
    status: 200,
    ok: true,
    code: 'OK',
    method: 'passcode',
    expiresAt: payload.exp,
    idleTimeoutMs: ADMIN_SESSION_IDLE_TIMEOUT_MS,
    cookieHeader: buildAdminSessionCookieHeader(token, params.isHttps),
  };
}


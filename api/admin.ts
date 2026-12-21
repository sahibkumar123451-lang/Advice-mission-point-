import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_IDLE_TIMEOUT_MS,
  authenticateAdminLogin,
  buildAdminSessionCookieHeader,
  buildClearAdminSessionCookieHeader,
  getClientIpIdentifier,
  isRequestHttps,
  parseCookieHeader,
  refreshAdminSessionToken,
  verifyAdminSessionToken,
} from '../src/server/adminAuth.js';

interface VercelReq extends IncomingMessage {
  query?: Record<string, string | string[]>;
  body?: unknown;
}

interface VercelRes extends ServerResponse {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
}

async function readJsonBody(req: VercelReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    if (chunks.reduce((acc, c) => acc + c.length, 0) > 32768) break;
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const parsedUrl = new URL(req.url || '/api/admin', 'http://localhost');
  const queryAction = req.query?.action;
  const actionRaw = Array.isArray(queryAction)
    ? queryAction[0]
    : queryAction || parsedUrl.searchParams.get('action') || '';
  const action = actionRaw.replace(/^\/+|\/+$/g, '').toLowerCase();
  const isHttps = isRequestHttps(req);

  if (action === 'status' && req.method === 'GET') {
    const passcodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.normalize('NFC').trim());
    res.status(200).json({
      ok: true,
      passcodeConfigured,
      canClaimBootstrap: false,
    });
    return;
  }

  if (action === 'login' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const result = await authenticateAdminLogin({
      clientKey: getClientIpIdentifier(req),
      isHttps,
      passcode: typeof body.passcode === 'string' ? body.passcode : undefined,
      idToken: typeof body.idToken === 'string' ? body.idToken : undefined,
    });
    if (result.retryAfterSeconds) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
    }
    if (result.cookieHeader) {
      res.setHeader('Set-Cookie', result.cookieHeader);
    }
    const { cookieHeader: _omitCookie, status, ...publicBody } = result;
    res.status(status).json(publicBody);
    return;
  }

  if (action === 'session' && req.method === 'GET') {
    const cookies = parseCookieHeader(req.headers.cookie);
    const token = cookies[ADMIN_SESSION_COOKIE_NAME];
    const verified = verifyAdminSessionToken(token);
    if (!verified.valid || !verified.payload) {
      res.setHeader('Set-Cookie', buildClearAdminSessionCookieHeader(isHttps));
      res.status(401).json({
        authenticated: false,
        expired: Boolean(verified.expired),
      });
      return;
    }
    const refreshed = refreshAdminSessionToken(verified.payload);
    res.setHeader('Set-Cookie', buildAdminSessionCookieHeader(refreshed.token, isHttps));
    res.status(200).json({
      authenticated: true,
      method: refreshed.payload.method,
      subject: refreshed.payload.sub,
      expiresAt: refreshed.payload.exp,
      idleTimeoutMs: ADMIN_SESSION_IDLE_TIMEOUT_MS,
    });
    return;
  }

  if (action === 'logout' && req.method === 'POST') {
    res.setHeader('Set-Cookie', buildClearAdminSessionCookieHeader(isHttps));
    res.status(200).json({ ok: true });
    return;
  }

  res.status(404).json({ error: 'Unknown admin auth endpoint.' });
}

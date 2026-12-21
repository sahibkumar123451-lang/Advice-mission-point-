import dotenv from 'dotenv';
dotenv.config({ override: true });
import fs from 'node:fs';
import path from 'path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { DEFAULT_APP_SEO_CONFIG } from './src/utils/seedData.ts';
import {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_IDLE_TIMEOUT_MS,
  authenticateAdminLogin,
  buildAdminSessionCookieHeader,
  buildClearAdminSessionCookieHeader,
  createAdminSessionToken,
  getClientIpIdentifier,
  hashAdminPasscodeScrypt,
  isRequestHttps,
  parseCookieHeader,
  refreshAdminSessionToken,
  verifyAdminSessionToken,
  verifyClaimedAdminPasscodeLogin,
  type ClaimedPasscodeRecord,
} from './src/server/adminAuth.ts';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=()');
    next();
  });

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.type('text/plain').send(DEFAULT_APP_SEO_CONFIG.robotsTxt);
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    res.type('application/xml').send(DEFAULT_APP_SEO_CONFIG.sitemapXml);
  });

  const CLAIMED_PASSCODE_DIR = path.resolve(process.cwd(), '.acc-data');
  const CLAIMED_PASSCODE_FILE = path.join(CLAIMED_PASSCODE_DIR, 'admin-passcode.json');
  let inMemoryClaimedPasscode: ClaimedPasscodeRecord | null = null;

  const loadClaimedPasscodeRecord = (): ClaimedPasscodeRecord | null => {
    try {
      if (fs.existsSync(CLAIMED_PASSCODE_FILE)) {
        const raw = fs.readFileSync(CLAIMED_PASSCODE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ClaimedPasscodeRecord>;
        if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string' && parsed.hash.length === 64) {
          const rec: ClaimedPasscodeRecord = {
            salt: parsed.salt,
            hash: parsed.hash,
            createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
          };
          inMemoryClaimedPasscode = rec;
          return rec;
        }
      }
    } catch {
      // Fall through to in-memory record on restricted filesystems
    }
    return inMemoryClaimedPasscode;
  };

  const saveClaimedPasscodeRecord = (record: ClaimedPasscodeRecord): void => {
    inMemoryClaimedPasscode = record;
    try {
      fs.mkdirSync(CLAIMED_PASSCODE_DIR, { recursive: true });
      fs.writeFileSync(CLAIMED_PASSCODE_FILE, JSON.stringify(record, null, 2), { mode: 0o600 });
    } catch {
      // Keep in-memory claimed record when disk is read-only
    }
  };

  const hasEnvPasscode = (): boolean => Boolean(process.env.ADMIN_PASSCODE?.normalize('NFC').trim());

  app.get('/api/admin/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const configured = hasEnvPasscode() || Boolean(loadClaimedPasscodeRecord());
    res.json({
      ok: true,
      passcodeConfigured: configured,
      canClaimBootstrap: !configured,
    });
  });

  // First-run bootstrap claim (strictly disabled if ADMIN_PASSCODE env var or claimed record already exists)
  app.post('/api/admin/claim', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (hasEnvPasscode() || loadClaimedPasscodeRecord()) {
      res.status(409).json({
        ok: false,
        code: 'ALREADY_CONFIGURED',
        error: 'Admin passcode is already configured. Please enter your existing Admin Password.',
      });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawPass = typeof body.passcode === 'string' ? body.passcode.normalize('NFC').trim() : '';
    if (rawPass.length < 6 || rawPass.length > 128) {
      res.status(400).json({
        ok: false,
        code: 'BAD_REQUEST',
        error: 'Admin password must be between 6 and 128 characters.',
      });
      return;
    }
    const record = hashAdminPasscodeScrypt(rawPass);
    saveClaimedPasscodeRecord(record);
    const isHttps = isRequestHttps(req);
    const { token, payload } = createAdminSessionToken('passcode-admin', 'passcode');
    res.setHeader('Set-Cookie', buildAdminSessionCookieHeader(token, isHttps));
    res.status(201).json({
      ok: true,
      code: 'OK',
      method: 'passcode',
      expiresAt: payload.exp,
      idleTimeoutMs: ADMIN_SESSION_IDLE_TIMEOUT_MS,
    });
  });

  // Trusted Backend Admin Authentication with rate-limiting, lockout, and signed HttpOnly sessions
  app.post('/api/admin/login', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const isHttps = isRequestHttps(req);
    const passcodeArg = typeof body.passcode === 'string' ? body.passcode : undefined;
    const idTokenArg = typeof body.idToken === 'string' ? body.idToken : undefined;
    const clientKey = getClientIpIdentifier(req);

    let result = await authenticateAdminLogin({
      clientKey,
      isHttps,
      passcode: passcodeArg,
      idToken: idTokenArg,
    });

    if (result.code === 'PASSCODE_NOT_CONFIGURED') {
      const claimed = loadClaimedPasscodeRecord();
      if (claimed) {
        result = verifyClaimedAdminPasscodeLogin({
          clientKey,
          isHttps,
          passcode: passcodeArg,
          record: claimed,
        });
      }
    }

    if (result.retryAfterSeconds) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
    }
    if (result.cookieHeader) {
      res.setHeader('Set-Cookie', result.cookieHeader);
    }
    const { cookieHeader: _omitCookie, status, ...publicBody } = result;
    if (result.code === 'PASSCODE_NOT_CONFIGURED') {
      res.status(status).json({ ...publicBody, canClaimBootstrap: true });
      return;
    }
    res.status(status).json(publicBody);
  });

  app.get('/api/admin/session', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const isHttps = isRequestHttps(req);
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
    res.json({
      authenticated: true,
      method: refreshed.payload.method,
      subject: refreshed.payload.sub,
      expiresAt: refreshed.payload.exp,
      idleTimeoutMs: ADMIN_SESSION_IDLE_TIMEOUT_MS,
    });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Set-Cookie', buildClearAdminSessionCookieHeader(isRequestHttps(req)));
    res.json({ ok: true });
  });

  // Lightweight cached TTS proxy for reliable, natural Hindi & English voice playback
  const ttsCache = new Map<string, { buf: Buffer; ts: number }>();
  const TTS_CACHE_MAX = 180;
  const TTS_CACHE_TTL_MS = 1000 * 60 * 60 * 12;

  app.get('/api/tts', async (req: Request, res: Response) => {
    try {
      const langRaw = String(req.query.lang || 'hi').toLowerCase();
      const lang = langRaw === 'en' ? 'en' : 'hi';
      const text = String(req.query.q || '')
        .replace(/[\r\n\t]+/g, ' ')
        .trim()
        .slice(0, 200);

      if (!text) {
        res.status(400).json({ error: 'Missing text query' });
        return;
      }

      const cacheKey = `${lang}:${text}`;
      const cached = ttsCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < TTS_CACHE_TTL_MS) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Content-Length', String(cached.buf.length));
        res.send(cached.buf);
        return;
      }

      const upstreamUrl =
        `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3200);
      const upstream = await fetch(upstreamUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'audio/mpeg,*/*',
        },
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (!upstream.ok) {
        res.status(502).json({ error: 'TTS upstream unavailable' });
        return;
      }

      const arrBuf = await upstream.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (buf.length < 100) {
        res.status(502).json({ error: 'Empty TTS response' });
        return;
      }

      if (ttsCache.size >= TTS_CACHE_MAX) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, { buf, ts: Date.now() });

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Content-Length', String(buf.length));
      res.send(buf);
    } catch {
      res.status(502).json({ error: 'TTS failed' });
    }
  });


  // Vite Middleware in Development / Static Dist in Production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in this environment; short-circuit WebSocket creation safely.
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace('const socket = options.createConnection();', 'return;')
          .replace(
            'ws.send(JSON.stringify(data));',
            'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Advice Coaching Classes server running on http://localhost:${PORT}`);
  });
  httpServer.requestTimeout = 0;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

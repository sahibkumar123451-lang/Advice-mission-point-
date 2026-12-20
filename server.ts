import dotenv from 'dotenv';
dotenv.config({ override: true });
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
  getClientIpIdentifier,
  isRequestHttps,
  parseCookieHeader,
  refreshAdminSessionToken,
  verifyAdminSessionToken,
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

  // Trusted Backend Admin Authentication with rate-limiting, lockout, and signed HttpOnly sessions
  app.post('/api/admin/login', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const isHttps = isRequestHttps(req);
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
      const timeout = setTimeout(() => controller.abort(), 2200);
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

  // Zero-key cached general knowledge lookup via Wikipedia (Hindi default, English when requested)
  const knowledgeCache = new Map<string, { title: string; summary: string; ts: number }>();
  const KNOWLEDGE_CACHE_MAX = 150;
  const KNOWLEDGE_CACHE_TTL_MS = 1000 * 60 * 60 * 12;

  const cleanKnowledgeQuery = (raw: string): string =>
    raw
      .replace(/[?!।,;:()"'“”‘’]+/g, ' ')
      .replace(
        /(के बारे में बताओ|के बारे में बताइए|के बारे में|क्या होता है|क्या होती है|क्या होते हैं|क्या है|किसे कहते हैं|कौन थे|कौन थी|कौन हैं|कौन है|कहाँ है|कहाँ स्थित है|कब हुआ था|कब हुई थी|कैसे होता है|का मतलब|का अर्थ|की परिभाषा|समझाओ|समझाइए|बताओ|बताइए|tell me about|what is the|what is a|what is an|what is|who was the|who was|who is the|who is|where is|define|explain|meaning of|\b(?:kya|kaun|kon|kab|kaha|kahan|kaise|kisne|kisko|ke|ki|ka|ko|se|me|mein|hai|hain|tha|the|thi|hota|hoti|batao|bataiye|samjhao|matlab|arth|baare|bare)\b)/gi,
        ' ',
      )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);

  const trimSummary = (raw: string, maxLen = 420): string => {
    const collapsed = raw.replace(/\s+/g, ' ').trim();
    if (!collapsed) return '';
    const parts = collapsed.match(/[^।.?!]+[।.?!]*/g) || [collapsed];
    let out = '';
    for (const part of parts.slice(0, 3)) {
      const piece = part.trim();
      if (!piece) continue;
      if ((out + ' ' + piece).trim().length > maxLen) break;
      out = (out + ' ' + piece).trim();
    }
    if (!out) {
      out = collapsed.slice(0, maxLen).replace(/\s+\S*$/, '').trim();
      if (out && !/[।.?!]$/.test(out)) out += '।';
    }
    return out;
  };

  app.get('/api/knowledge', async (req: Request, res: Response) => {
    try {
      const langRaw = String(req.query.lang || 'hi').toLowerCase();
      const lang = langRaw === 'en' ? 'en' : 'hi';
      const cleaned = cleanKnowledgeQuery(String(req.query.q || ''));

      if (cleaned.length < 2) {
        res.status(400).json({ error: 'Query too short' });
        return;
      }

      const cacheKey = `${lang}:${cleaned.toLowerCase()}`;
      const cached = knowledgeCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < KNOWLEDGE_CACHE_TTL_MS) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.json({ title: cached.title, summary: cached.summary });
        return;
      }

      const host = lang === 'en' ? 'en.wikipedia.org' : 'hi.wikipedia.org';
      const headers = {
        'User-Agent': 'AdviceCoachingClassesAssistant/1.0 (https://advice-mission-point.vercel.app)',
        Accept: 'application/json',
      };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2200);
      try {
        const searchUrl = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleaned)}&format=json&utf8=1&srlimit=1`;
        const searchRes = await fetch(searchUrl, { headers, signal: controller.signal });
        if (!searchRes.ok) {
          res.status(404).json({ error: 'No result' });
          return;
        }
        const searchJson = (await searchRes.json()) as {
          query?: { search?: Array<{ title?: string }> };
        };
        const title = searchJson?.query?.search?.[0]?.title?.trim();
        if (!title) {
          res.status(404).json({ error: 'No match' });
          return;
        }

        const extractUrl = `https://${host}/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}&format=json&utf8=1`;
        const extractRes = await fetch(extractUrl, { headers, signal: controller.signal });
        if (!extractRes.ok) {
          res.status(404).json({ error: 'No extract' });
          return;
        }
        const extractJson = (await extractRes.json()) as {
          query?: { pages?: Record<string, { title?: string; extract?: string }> };
        };
        const pages = extractJson?.query?.pages || {};
        const firstPage = Object.values(pages)[0];
        const summary = trimSummary(firstPage?.extract || '', 420);
        if (summary.length < 20) {
          res.status(404).json({ error: 'Summary too short' });
          return;
        }

        const finalTitle = (firstPage?.title || title).trim();
        if (knowledgeCache.size >= KNOWLEDGE_CACHE_MAX) {
          const oldestKey = knowledgeCache.keys().next().value;
          if (oldestKey) knowledgeCache.delete(oldestKey);
        }
        knowledgeCache.set(cacheKey, { title: finalTitle, summary, ts: Date.now() });

        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.json({ title: finalTitle, summary });
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      res.status(502).json({ error: 'Knowledge lookup failed' });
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

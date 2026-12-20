import type { IncomingMessage, ServerResponse } from 'node:http';

const ttsCache = new Map<string, { buf: Buffer; ts: number }>();
const MAX_CACHE = 120;
const TTL_MS = 1000 * 60 * 60 * 12;

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[]> },
  res: ServerResponse & {
    status: (code: number) => typeof res;
    json: (body: unknown) => void;
    send: (body: Buffer | string) => void;
    setHeader: (name: string, value: string) => void;
  },
) {
  try {
    const parsedUrl = new URL(req.url || '/api/tts', 'http://localhost');
    const langRaw = String(req.query?.lang || parsedUrl.searchParams.get('lang') || 'hi').toLowerCase();
    const lang = langRaw === 'en' ? 'en' : 'hi';
    const rawQ = req.query?.q || parsedUrl.searchParams.get('q') || '';
    const text = String(Array.isArray(rawQ) ? rawQ[0] : rawQ)
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 200);

    if (!text) {
      res.status(400).json({ error: 'Missing text query' });
      return;
    }

    const cacheKey = `${lang}:${text}`;
    const cached = ttsCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TTL_MS) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Content-Length', String(cached.buf.length));
      res.send(cached.buf);
      return;
    }

    const upstreamUrl =
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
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

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length < 100) {
      res.status(502).json({ error: 'Empty TTS response' });
      return;
    }

    if (ttsCache.size >= MAX_CACHE) {
      const oldest = ttsCache.keys().next().value;
      if (oldest) ttsCache.delete(oldest);
    }
    ttsCache.set(cacheKey, { buf, ts: Date.now() });

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Length', String(buf.length));
    res.send(buf);
  } catch {
    res.status(502).json({ error: 'TTS failed' });
  }
}

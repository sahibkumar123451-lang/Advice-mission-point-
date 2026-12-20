import type { IncomingMessage, ServerResponse } from 'node:http';

const knowledgeCache = new Map<string, { title: string; summary: string; ts: number }>();
const MAX_CACHE = 120;
const TTL_MS = 1000 * 60 * 60 * 12;

function cleanKnowledgeQuery(raw: string): string {
  return raw
    .replace(/[?!।,;:()"'“”‘’]+/g, ' ')
    .replace(
      /(के बारे में बताओ|के बारे में बताइए|के बारे में|क्या होता है|क्या होती है|क्या होते हैं|क्या है|किसे कहते हैं|कौन थे|कौन थी|कौन हैं|कौन है|कहाँ है|कहाँ स्थित है|कब हुआ था|कब हुई थी|कैसे होता है|का मतलब|का अर्थ|की परिभाषा|समझाओ|समझाइए|बताओ|बताइए|tell me about|what is the|what is a|what is an|what is|who was the|who was|who is the|who is|where is|define|explain|meaning of|\b(?:kya|kaun|kon|kab|kaha|kahan|kaise|kisne|kisko|ke|ki|ka|ko|se|me|mein|hai|hain|tha|the|thi|hota|hoti|batao|bataiye|samjhao|matlab|arth|baare|bare)\b)/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function trimSummary(raw: string, maxLen = 420): string {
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
}

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[]> },
  res: ServerResponse & {
    status: (code: number) => typeof res;
    json: (body: unknown) => void;
    setHeader: (name: string, value: string) => void;
  },
) {
  try {
    const parsedUrl = new URL(req.url || '/api/knowledge', 'http://localhost');
    const langRaw = String(req.query?.lang || parsedUrl.searchParams.get('lang') || 'hi').toLowerCase();
    const lang = langRaw === 'en' ? 'en' : 'hi';
    const rawQ = req.query?.q || parsedUrl.searchParams.get('q') || '';
    const cleaned = cleanKnowledgeQuery(String(Array.isArray(rawQ) ? rawQ[0] : rawQ));

    if (cleaned.length < 2) {
      res.status(400).json({ error: 'Query too short' });
      return;
    }

    const cacheKey = `${lang}:${cleaned.toLowerCase()}`;
    const cached = knowledgeCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TTL_MS) {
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
      const firstPage = Object.values(extractJson?.query?.pages || {})[0];
      const summary = trimSummary(firstPage?.extract || '', 420);
      if (summary.length < 20) {
        res.status(404).json({ error: 'Summary too short' });
        return;
      }

      const finalTitle = (firstPage?.title || title).trim();
      if (knowledgeCache.size >= MAX_CACHE) {
        const oldest = knowledgeCache.keys().next().value;
        if (oldest) knowledgeCache.delete(oldest);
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
}

import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  setCorsHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function readJsonBody<T>(req: IncomingMessage & { body?: unknown }): Promise<T> {
  if (req.body && typeof req.body === 'object') {
    return req.body as T;
  }
  if (typeof req.body === 'string') {
    return (req.body.trim() ? JSON.parse(req.body) : {}) as T;
  }
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > 24 * 1024 * 1024) {
      throw new Error('File too large for OCR (max 18MB).');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return;
  }

  let body: {
    mimeType?: string;
    dataBase64?: string;
    script?: 'english' | 'hindi' | 'both';
  } = {};

  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Invalid request payload.',
    });
    return;
  }

  const mimeType = (body.mimeType || '').trim().toLowerCase();
  const rawBase64 = (body.dataBase64 || '').trim();
  const script = body.script === 'hindi' || body.script === 'english' ? body.script : 'both';

  if (!rawBase64) {
    sendJson(res, 400, { error: 'Please select an image or PDF file to scan.' });
    return;
  }

  const isSupportedMime =
    mimeType.startsWith('image/') || mimeType === 'application/pdf';
  if (!isSupportedMime) {
    sendJson(res, 400, { error: 'Only image and PDF files are supported for OCR.' });
    return;
  }

  const rawKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!rawKey || rawKey === 'MY_GEMINI_API_KEY') {
    sendJson(res, 503, {
      error: 'OCR requires GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
  const scriptInstruction =
    script === 'hindi'
      ? 'Transcribe all Hindi (Devanagari) text accurately, keeping original line breaks and structure.'
      : script === 'english'
        ? 'Transcribe all English text accurately, keeping original line breaks, punctuation, and numbering.'
        : 'Transcribe all English and Hindi (Devanagari) text accurately, preserving bilingual lines, headings, and lists cleanly.';

  const ai = new GoogleGenAI({
    apiKey: rawKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: cleanBase64,
            },
          },
          {
            text: `Perform clean, exact OCR extraction on this document/image. ${scriptInstruction} Output ONLY the extracted text without markdown fences, introductions, or commentary.`,
          },
        ],
      },
    });

    const text = (response.text || '').trim();
    if (!text) {
      sendJson(res, 422, { error: 'No readable text was detected in this file.' });
      return;
    }
    sendJson(res, 200, { text });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'OCR scanning failed.';
    sendJson(res, 502, { error: msg });
  }
}

import { createWorker, type Worker } from 'tesseract.js';

export interface OcrProgressInfo {
  progress: number;
  status: string;
}

export interface OcrRunOptions {
  lang?: 'eng' | 'eng+hin';
  enhanceContrast?: boolean;
  onProgress?: (info: OcrProgressInfo) => void;
}

export interface OcrRunResult {
  rawText: string;
  cleanedText: string;
  confidence: number;
}

/**
 * Normalizes and cleans up common OCR artifacts, broken line-wraps,
 * hyphenated splits, and stray punctuation while preserving paragraphs and lists.
 */
export function cleanOcrExtractedText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let text = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '') // remove zero-width spaces
    .replace(/\u00A0/g, ' '); // non-breaking space to regular space

  // Normalize smart quotes and dashes
  text = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-');

  // Fix words split across lines with hyphens, e.g. "struc-\nture" -> "structure"
  text = text.replace(/([a-zA-Z\u0900-\u097F])-\s*\n\s*([a-zA-Z\u0900-\u097F])/gu, '$1$2');

  const lines = text.split('\n');
  const cleanedLines: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i].trim();

    // Remove stray single border noise characters (e.g. lines with only "|" or "~" or "_")
    if (/^[|~_`^\\/—–\s.]{1,3}$/.test(line)) {
      continue;
    }

    // Strip leading or trailing pipe artifacts from table borders or margin lines: "| Some text |" -> "Some text"
    line = line.replace(/^[|\u2502\u2503]\s*/, '').replace(/\s*[|\u2502\u2503]$/, '');

    // Collapse multiple spaces within line
    line = line.replace(/[ \t]{2,}/g, ' ');

    cleanedLines.push(line);
  }

  // Join lines with smart newline joining:
  // If a line does not end with a sentence terminator (., !, ?, :, ।, ;, -),
  // and the next line begins with a lowercase letter, join them with a single space.
  const joinedLines: string[] = [];
  for (let i = 0; i < cleanedLines.length; i += 1) {
    const curr = cleanedLines[i];
    const next = cleanedLines[i + 1];

    if (!curr) {
      // Empty line preserved for paragraph break (max 1 empty line in a row)
      if (joinedLines.length > 0 && joinedLines[joinedLines.length - 1] !== '') {
        joinedLines.push('');
      }
      continue;
    }

    // Check if curr should merge with next
    const isListItem = /^[0-9]+[.)]\s|^[a-zA-Z][.)]\s|^[•\-*]\s|^\([0-9ivx]+\)\s/i.test(curr);
    const nextIsListItem = next && /^[0-9]+[.)]\s|^[a-zA-Z][.)]\s|^[•\-*]\s|^\([0-9ivx]+\)\s/i.test(next);
    const endsWithTerminal = /[.?!:;।—\-]$/.test(curr);

    if (
      next &&
      !isListItem &&
      !nextIsListItem &&
      !endsWithTerminal &&
      curr.length > 25 &&
      /^[a-z\u0900-\u097F]/u.test(next)
    ) {
      // Merge with next line
      cleanedLines[i + 1] = `${curr} ${next}`;
      continue;
    }

    joinedLines.push(curr);
  }

  return joinedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Computes Otsu's optimal threshold for grayscale image binarization.
 * Separates foreground text from background paper/shadows.
 */
function computeOtsuThreshold(grayData: Uint8ClampedArray): number {
  const histogram = new Array(256).fill(0);
  const total = grayData.length / 4;

  for (let i = 0; i < grayData.length; i += 4) {
    histogram[grayData[i]] += 1;
  }

  let sum = 0;
  for (let t = 0; t < 256; t += 1) {
    sum += t * histogram[t];
  }

  let sumB = 0;
  let wB = 0;
  let wF = 0;
  let varMax = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t += 1) {
    wB += histogram[t];
    if (wB === 0) continue;
    wF = total - wB;
    if (wF === 0) break;

    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;

    const varBetween = wB * wF * (mB - mF) * (mB - mF);
    if (varBetween > varMax) {
      varMax = varBetween;
      threshold = t;
    }
  }

  return threshold;
}

/**
 * Preprocesses an image on an in-memory HTML Canvas:
 * 1. Rescales large photos down to optimal recognition dimensions (max 1800px)
 * 2. Converts to high-contrast Grayscale
 * 3. Applies Otsu's adaptive binarization to clean paper shadows, yellowing & glare
 */
export async function preprocessImageForOcr(
  source: File | string,
  options: { enhanceContrast?: boolean; maxDimension?: number } = {},
): Promise<{
  canvas: HTMLCanvasElement | null;
  dataUrl: string;
  width: number;
  height: number;
}> {
  if (typeof document === 'undefined') {
    return {
      canvas: null,
      dataUrl: typeof source === 'string' ? source : '',
      width: 0,
      height: 0,
    };
  }

  const enhanceContrast = options.enhanceContrast !== false;
  const maxDimension = options.maxDimension || 1800;

  let imgUrl = '';
  let shouldRevoke = false;

  if (typeof source === 'string') {
    imgUrl = source;
  } else if (source instanceof File) {
    imgUrl = URL.createObjectURL(source);
    shouldRevoke = true;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = (err) => reject(err);
      el.src = imgUrl;
    });

    let { naturalWidth: width, naturalHeight: height } = img;
    if (width === 0 || height === 0) {
      width = img.width || 800;
      height = img.height || 600;
    }

    // Downscale if oversized
    if (width > maxDimension || height > maxDimension) {
      const scale = Math.min(maxDimension / width, maxDimension / height);
      width = Math.max(300, Math.round(width * scale));
      height = Math.max(300, Math.round(height * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { canvas: null, dataUrl: imgUrl, width, height };
    }

    // Draw base image
    ctx.drawImage(img, 0, 0, width, height);

    if (enhanceContrast) {
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData.data;

      // Convert to luminance grayscale
      for (let i = 0; i < data.length; i += 4) {
        const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        data[i] = gray;
        data[i + 1] = gray;
        data[i + 2] = gray;
      }

      // Compute Otsu threshold on the grayscale data
      const otsu = computeOtsuThreshold(data);
      // Soft thresholding with margin to avoid sharp pixelation
      const lower = Math.max(0, otsu - 24);
      const upper = Math.min(255, otsu + 24);

      for (let i = 0; i < data.length; i += 4) {
        const val = data[i];
        if (val < lower) {
          data[i] = 0;
          data[i + 1] = 0;
          data[i + 2] = 0;
        } else if (val > upper) {
          data[i] = 255;
          data[i + 1] = 255;
          data[i + 2] = 255;
        } else {
          // Soft ramp
          const norm = Math.round(((val - lower) / (upper - lower)) * 255);
          data[i] = norm;
          data[i + 1] = norm;
          data[i + 2] = norm;
        }
      }

      ctx.putImageData(imgData, 0, 0);
    }

    const processedDataUrl = canvas.toDataURL('image/png');
    return {
      canvas,
      dataUrl: processedDataUrl,
      width,
      height,
    };
  } finally {
    if (shouldRevoke && imgUrl) {
      URL.revokeObjectURL(imgUrl);
    }
  }
}

/**
 * Local offline path configuration for Tesseract.
 * Points to the self-hosted /tessdata assets in /public/tessdata.
 */
function getTesseractLocalOptions(
  onProgress?: (info: OcrProgressInfo) => void,
) {
  return {
    workerPath: '/tessdata/worker.min.js',
    corePath: '/tessdata',
    langPath: '/tessdata',
    gzip: true,
    workerBlobURL: false,
    logger: (m: { progress?: number; status?: string }) => {
      if (!onProgress) return;
      const progress = typeof m.progress === 'number'
        ? Math.max(5, Math.min(99, Math.round(m.progress * 100)))
        : 10;
      const status = m.status || 'Scanning...';
      onProgress({ progress, status });
    },
  };
}

let activeWorkerInstance: Worker | null = null;
let activeWorkerLang = '';

async function getOrCreateTesseractWorker(
  lang: string,
  onProgress?: (info: OcrProgressInfo) => void,
): Promise<Worker> {
  if (activeWorkerInstance && activeWorkerLang === lang) {
    return activeWorkerInstance;
  }

  if (activeWorkerInstance) {
    try {
      await activeWorkerInstance.terminate();
    } catch {
      // ignore
    }
    activeWorkerInstance = null;
    activeWorkerLang = '';
  }

  const localOpts = getTesseractLocalOptions(onProgress);

  try {
    const worker = await createWorker(lang, 1, localOpts);
    activeWorkerInstance = worker;
    activeWorkerLang = lang;
    return worker;
  } catch (localErr) {
    // If local wasm/worker fails (e.g., in strict security policy), fallback to default CDN
    console.warn('Local OCR worker failed, falling back to CDN worker:', localErr);
    const cdnWorker = await createWorker(lang, 1, {
      logger: (m: { progress?: number; status?: string }) => {
        if (!onProgress) return;
        const progress = typeof m.progress === 'number'
          ? Math.max(5, Math.min(99, Math.round(m.progress * 100)))
          : 10;
        onProgress({ progress, status: m.status || 'Scanning...' });
      },
    });
    activeWorkerInstance = cdnWorker;
    activeWorkerLang = lang;
    return cdnWorker;
  }
}

/**
 * Executes high-accuracy offline OCR on an image file or URL.
 * Automatically runs canvas contrast/Otsu pre-processing, feeds the
 * enhanced image to Tesseract, and cleans up the resulting text.
 */
export async function runOfflineOcr(
  source: File | string,
  options: OcrRunOptions = {},
): Promise<OcrRunResult> {
  const lang = options.lang || 'eng';
  const enhanceContrast = options.enhanceContrast !== false;

  options.onProgress?.({
    progress: 5,
    status: 'Optimizing photo for clear text recognition...',
  });

  // 1. Canvas preprocessing
  let imageToRecognize: string | File = source;
  try {
    const preprocessed = await preprocessImageForOcr(source, { enhanceContrast });
    if (preprocessed.dataUrl) {
      imageToRecognize = preprocessed.dataUrl;
    }
  } catch (err) {
    console.warn('Image preprocessing skipped, recognizing raw source:', err);
  }

  options.onProgress?.({
    progress: 15,
    status: 'Loading offline OCR language models...',
  });

  // 2. Initialize or reuse worker
  const worker = await getOrCreateTesseractWorker(lang, options.onProgress);

  options.onProgress?.({
    progress: 30,
    status: 'Recognizing text...',
  });

  // 3. Recognize
  const result = await worker.recognize(imageToRecognize);

  const rawText = result.data?.text || '';
  const confidence = typeof result.data?.confidence === 'number' ? result.data.confidence : 80;

  // 4. Smart cleanup
  const cleanedText = cleanOcrExtractedText(rawText);

  options.onProgress?.({
    progress: 100,
    status: 'Text extracted successfully!',
  });

  return {
    rawText,
    cleanedText,
    confidence,
  };
}

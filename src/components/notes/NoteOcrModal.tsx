import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Copy,
  FilePlus2,
  Image as ImageIcon,
  ScanText,
  Upload,
  X,
} from 'lucide-react';
import { recognize } from 'tesseract.js';
import { normalizeSafeMediaOrExternalUrl } from '../../utils/coachingLogic';

interface NoteOcrModalProps {
  isOpen: boolean;
  mode: 'create' | 'insert';
  initialImageUrl?: string;
  initialTitle?: string;
  isHindi?: boolean;
  onClose: () => void;
  onApplyText: (text: string, suggestedTitle: string) => void;
}

type OcrLanguageCode = 'eng' | 'eng+hin';

export function NoteOcrModal({
  isOpen,
  mode,
  initialImageUrl = '',
  initialTitle = '',
  isHindi = false,
  onClose,
  onApplyText,
}: NoteOcrModalProps) {
  const [imageSrc, setImageSrc] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [ocrLang, setOcrLang] = useState<OcrLanguageCode>('eng');
  const [isScanning, setIsScanning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [extractedText, setExtractedText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const objectUrlRef = useRef<string | null>(null);
  const scanRunIdRef = useRef(0);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const safeInitial = initialImageUrl
      ? normalizeSafeMediaOrExternalUrl(initialImageUrl)
      : '';
    setImageSrc(safeInitial);
    setNoteTitle(
      initialTitle.trim() ||
        (isHindi ? 'स्कैन किया गया नोट' : 'Scanned Study Note'),
    );
    setExtractedText('');
    setErrorMessage('');
    setProgressPct(0);
    setStatusText('');
    setIsScanning(false);
    setCopied(false);

    return () => {
      scanRunIdRef.current += 1;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [initialImageUrl, initialTitle, isHindi, isOpen]);

  const runOcrOnSource = async (
    source: File | string,
    lang: OcrLanguageCode = ocrLang,
  ) => {
    const runId = ++scanRunIdRef.current;
    setIsScanning(true);
    setErrorMessage('');
    setProgressPct(5);
    setStatusText(isHindi ? 'टेक्स्ट स्कैन शुरू हो रहा है...' : 'Initializing OCR scanner...');

    try {
      const result = await recognize(source, lang, {
        logger: (info) => {
          if (scanRunIdRef.current !== runId) return;
          if (typeof info.progress === 'number') {
            setProgressPct(Math.max(5, Math.min(99, Math.round(info.progress * 100))));
          }
          if (info.status === 'recognizing text') {
            setStatusText(isHindi ? 'इमेज से टेक्स्ट पढ़ा जा रहा है...' : 'Recognizing text from image...');
          } else if (info.status) {
            setStatusText(
              info.status.charAt(0).toUpperCase() + info.status.slice(1) + '...',
            );
          }
        },
      });

      if (scanRunIdRef.current !== runId) return;
      const cleaned = (result.data?.text || '')
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!cleaned) {
        setErrorMessage(
          isHindi
            ? 'इस इमेज में स्पष्ट टेक्स्ट नहीं मिला। कृपया साफ व रोशन फोटो चुनें या नीचे स्वयं लिखें।'
            : 'No readable text detected in this photo. Try a clearer image or type below.',
        );
      } else {
        setExtractedText((prev) => (prev.trim() ? `${prev.trim()}\n\n${cleaned}` : cleaned));
      }
      setProgressPct(100);
      setStatusText(isHindi ? 'स्कैन पूरा हुआ' : 'Scan completed');
    } catch {
      if (scanRunIdRef.current !== runId) return;
      setErrorMessage(
        isHindi
          ? 'OCR स्कैन पूरा नहीं हो सका। यदि ऑफ़लाइन हैं तो डिवाइस से स्पष्ट फोटो चुनें या इंटरनेट जांचें।'
          : 'Could not scan this image right now. Please select a local clear photo or check your connection.',
      );
      setStatusText('');
      setProgressPct(0);
    } finally {
      if (scanRunIdRef.current === runId) {
        setIsScanning(false);
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage(
        isHindi ? 'कृपया केवल फोटो इमेज चुनें।' : 'Please choose a valid image file.',
      );
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    setImageSrc(nextUrl);

    if (!initialTitle.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (cleanName) {
        setNoteTitle(cleanName.slice(0, 60));
      }
    }
    void runOcrOnSource(file, ocrLang);
  };

  const handleCopyText = async () => {
    if (!extractedText.trim() || !navigator.clipboard?.writeText) return;
    await navigator.clipboard.writeText(extractedText.trim());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleApply = () => {
    const text = extractedText.trim();
    if (!text) return;
    onApplyText(
      text,
      noteTitle.trim() || (isHindi ? 'स्कैन किया गया नोट' : 'Scanned Study Note'),
    );
  };

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isHindi ? 'फोटो से नोट्स स्कैन करें (OCR)' : 'Photo to Text OCR Scanner'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[var(--acc-bg)] border border-sky-400/30 shadow-2xl text-[var(--acc-text)] overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--acc-border)] bg-[var(--acc-card)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-400 flex items-center justify-center shrink-0">
              <ScanText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[var(--acc-text)] truncate">
                {isHindi ? 'फोटो से नोट्स स्कैन (OCR)' : 'Scan Photo to Notes (OCR)'}
              </h2>
              <p className="text-[11px] text-[var(--acc-muted)] truncate">
                {isHindi
                  ? 'किताब या बोर्ड की फोटो से टेक्स्ट निकालकर सीधे कॉपी में सेव करें'
                  : 'Extract text from textbook or board photos into your Self Notes'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close OCR scanner"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[var(--acc-muted)] hover:bg-[var(--acc-secondary)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[82dvh] overflow-y-auto">
          {/* Controls row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isScanning}
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isHindi ? 'गैलरी से फोटो चुनें' : 'Upload Photo'}</span>
              </button>
              <button
                type="button"
                disabled={isScanning}
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-secondary)] hover:border-[var(--acc-accent)] text-xs font-semibold text-[var(--acc-text)] cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span>{isHindi ? 'कैमरा से खींचें' : 'Use Camera'}</span>
              </button>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)]">
              <button
                type="button"
                disabled={isScanning}
                onClick={() => setOcrLang('eng')}
                className={`px-2.5 h-7 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  ocrLang === 'eng'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                disabled={isScanning}
                onClick={() => setOcrLang('eng+hin')}
                className={`px-2.5 h-7 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  ocrLang === 'eng+hin'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                Hindi + Eng
              </button>
            </div>
          </div>

          {/* Preview + Rescan button */}
          {imageSrc ? (
            <div className="rounded-xl border border-[var(--acc-border)] bg-slate-950/60 p-3 flex flex-col sm:flex-row items-center gap-3">
              <img
                src={imageSrc}
                alt="Selected note scan preview"
                className="w-full sm:w-36 h-28 object-contain rounded-lg bg-slate-950 border border-white/10 shrink-0"
              />
              <div className="flex-1 w-full space-y-2">
                <p className="text-xs text-[var(--acc-muted)]">
                  {isScanning
                    ? statusText || 'Scanning...'
                    : extractedText
                      ? isHindi
                        ? 'टेक्स्ट नीचे निकाला गया है। आप इसे संपादित भी कर सकते हैं।'
                        : 'Text extracted below. Review or edit before saving.'
                      : isHindi
                        ? 'फ़ोटो लोड हो गई है। स्कैन शुरू करने के लिए बटन दबाएँ।'
                        : 'Photo ready. Tap Scan Image to extract text.'}
                </p>
                {isScanning ? (
                  <div className="space-y-1">
                    <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 via-cyan-400 to-amber-300 transition-all duration-200"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-sky-300 font-mono tabular-nums">
                      {progressPct}%
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void runOcrOnSource(imageSrc, ocrLang)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    <ScanText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isHindi ? 'फोटो स्कैन करें' : 'Scan Image'}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--acc-border)] bg-[var(--acc-card)] p-6 text-center space-y-2">
              <ImageIcon className="w-8 h-8 text-sky-400 mx-auto" aria-hidden="true" />
              <p className="text-xs text-[var(--acc-muted)]">
                {isHindi
                  ? 'टेक्स्ट निकालने के लिए किताब, नोटबुक या बोर्ड की फोटो अपलोड करें।'
                  : 'Upload a clear photo of your book, notebook, or board diagram to extract text.'}
              </p>
            </div>
          )}

          {errorMessage ? (
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              {errorMessage}
            </div>
          ) : null}

          {mode === 'create' ? (
            <div className="space-y-1">
              <label
                htmlFor="ocr-note-title-input"
                className="block text-xs font-semibold text-[var(--acc-muted)]"
              >
                {isHindi ? 'नई कॉपी का शीर्षक' : 'New Self Note Title'}
              </label>
              <input
                id="ocr-note-title-input"
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder={isHindi ? 'नोट का नाम लिखें...' : 'Enter note title...'}
                className="w-full h-10 px-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-sm text-[var(--acc-text)] focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          ) : null}

          {/* Extracted Text Area */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ocr-extracted-textarea"
                className="text-xs font-semibold text-[var(--acc-muted)]"
              >
                {isHindi ? 'स्कैन किया गया टेक्स्ट' : 'Extracted Text'}
              </label>
              <button
                type="button"
                disabled={!extractedText.trim()}
                onClick={() => void handleCopyText()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:underline disabled:opacity-40 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3" aria-hidden="true" />
                    <span>{isHindi ? 'कॉपी हो गया' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>{isHindi ? 'टेक्स्ट कॉपी करें' : 'Copy Text'}</span>
                  </>
                )}
              </button>
            </div>
            <textarea
              id="ocr-extracted-textarea"
              rows={7}
              value={extractedText}
              onChange={(e) => setExtractedText(e.target.value)}
              placeholder={
                isHindi
                  ? 'फोटो स्कैन होने के बाद टेक्स्ट यहाँ दिखेगा...'
                  : 'Scanned text will appear here. You can also edit or type text manually...'
              }
              className="w-full p-3 rounded-xl border border-[var(--acc-border)] bg-[var(--acc-card)] text-sm text-[var(--acc-text)] leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500 resize-y"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--acc-border)] bg-[var(--acc-card)] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-[var(--acc-border)] text-xs font-semibold text-[var(--acc-text)] hover:bg-[var(--acc-secondary)] cursor-pointer"
          >
            {isHindi ? 'रद्द करें' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={!extractedText.trim() || isScanning}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" aria-hidden="true" />
            <span>
              {mode === 'insert'
                ? isHindi
                  ? 'कॉपी में जोड़ें'
                  : 'Insert into Note'
                : isHindi
                  ? 'Self Note में सेव करें'
                  : 'Save as Self Note'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

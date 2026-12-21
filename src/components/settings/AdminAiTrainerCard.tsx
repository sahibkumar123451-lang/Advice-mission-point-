import { useEffect, useState } from 'react';
import { BookPlus, Check, Loader2, Sparkles, Trash2 } from 'lucide-react';
import {
  buildQaLearnedFactRecord,
  loadLocalLearnedFacts,
  mergeLearnedFacts,
  parseBulkTrainingLines,
  removeLocalLearnedFact,
  saveLocalLearnedFacts,
  type LearnedFact,
} from '../../utils/assistantMemory';
import {
  deleteAssistantLearnedFactFromCloud,
  loadAssistantLearnedFactsFromCloud,
  saveAssistantLearnedFactToCloud,
} from '../../utils/firebaseClient';

interface AdminAiTrainerCardProps {
  isHindi: boolean;
  adminProofHash: string | null;
}

export function AdminAiTrainerCard({ isHindi, adminProofHash }: AdminAiTrainerCardProps) {
  const [facts, setFacts] = useState<LearnedFact[]>(() => loadLocalLearnedFacts());
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [questionInput, setQuestionInput] = useState('');
  const [answerInput, setAnswerInput] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadAssistantLearnedFactsFromCloud().then((cloudFacts) => {
      if (!active || cloudFacts.length === 0) return;
      setFacts((prev) => {
        const merged = mergeLearnedFacts(prev, cloudFacts);
        saveLocalLearnedFacts(merged);
        return merged;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const flashFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 3500);
  };

  const handleSaveSingle = async () => {
    const q = questionInput.trim();
    const a = answerInput.trim();
    if (a.length < 2) {
      flashFeedback(
        isHindi ? 'कृपया सही जवाब कम से कम 2 अक्षरों का लिखें।' : 'Please enter an answer (at least 2 characters).',
      );
      return;
    }
    setSaving(true);
    try {
      const record = buildQaLearnedFactRecord(q, a);
      const next = mergeLearnedFacts([record], facts);
      setFacts(next);
      saveLocalLearnedFacts(next);
      const cloudOk = await saveAssistantLearnedFactToCloud(record, adminProofHash);
      setQuestionInput('');
      setAnswerInput('');
      flashFeedback(
        cloudOk
          ? isHindi
            ? 'AI ने यह जानकारी याद कर ली है और सभी छात्रों के लिए सेव हो गई!'
            : 'Saved to AI memory and synced for all users!'
          : isHindi
            ? 'इस फ़ोन में सेव हो गई (इंटरनेट मिलते ही सिंक कर सकते हैं)।'
            : 'Saved locally on this device.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBulk = async () => {
    const parsed = parseBulkTrainingLines(bulkInput);
    if (parsed.length === 0) {
      flashFeedback(
        isHindi
          ? 'कृपया हर लाइन में एक जानकारी या "सवाल = जवाब" लिखें।'
          : 'Enter one fact or "Question = Answer" per line.',
      );
      return;
    }
    setSaving(true);
    try {
      const next = mergeLearnedFacts(parsed, facts);
      setFacts(next);
      saveLocalLearnedFacts(next);
      let synced = 0;
      for (const item of parsed) {
        const ok = await saveAssistantLearnedFactToCloud(item, adminProofHash);
        if (ok) synced += 1;
      }
      setBulkInput('');
      flashFeedback(
        isHindi
          ? `${parsed.length} बातें AI को सिखाई गईं (${synced} क्लाउड में सेव)।`
          : `Trained ${parsed.length} items (${synced} synced to cloud).`,
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const next = removeLocalLearnedFact(id);
      setFacts(next);
      if (adminProofHash) {
        await deleteAssistantLearnedFactFromCloud(id, adminProofHash);
      }
      flashFeedback(isHindi ? 'जानकारी हटा दी गई।' : 'Deleted from AI memory.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--acc-muted)] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
          <span>{isHindi ? 'AI प्रशिक्षण (सिर्फ़ एडमिन)' : 'AI Training (Admin Only)'}</span>
        </h2>
        <span className="text-[11px] font-medium text-[var(--acc-accent)] tabular-nums">
          {facts.length} {isHindi ? 'सीखी बातें' : 'saved'}
        </span>
      </div>

      <section className="acc-card-beam rounded-2xl shadow-sm">
        <div className="rounded-[14.5px] bg-[var(--acc-card)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="text-xs text-[var(--acc-muted)] leading-relaxed">
              {isHindi
                ? 'यह विकल्प केवल आपको दिखता है। यहाँ जो सवाल-जवाब जोड़ेंगे, Advice Assistant उन्हें तुरंत याद रखकर सभी छात्रों को बताएगा।'
                : 'Visible only when admin is unlocked. Entries saved here are remembered by Advice Assistant for everyone.'}
            </p>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`px-3 h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  mode === 'single'
                    ? 'bg-sky-600 text-white'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                {isHindi ? 'एक सवाल' : 'Single'}
              </button>
              <button
                type="button"
                onClick={() => setMode('bulk')}
                className={`px-3 h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  mode === 'bulk'
                    ? 'bg-sky-600 text-white'
                    : 'text-[var(--acc-muted)] hover:text-[var(--acc-text)]'
                }`}
              >
                {isHindi ? 'एक साथ कई' : 'Bulk'}
              </button>
            </div>
          </div>

          {mode === 'single' ? (
            <div className="space-y-2.5">
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder={
                  isHindi
                    ? 'सवाल या विषय (जैसे: कोचिंग कब खुलती है?)'
                    : 'Question / topic (optional, e.g., Coaching timing?)'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400"
              />
              <textarea
                rows={2}
                value={answerInput}
                onChange={(e) => setAnswerInput(e.target.value)}
                placeholder={
                  isHindi
                    ? 'सही जवाब या जानकारी लिखें (जैसे: सुबह 6 बजे खुलती है और शाम 6 बजे बंद होती है।)'
                    : 'Verified answer or fact...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400 resize-y"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveSingle()}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookPlus className="w-4 h-4" />}
                <span>{isHindi ? 'AI को सिखाएँ' : 'Teach AI'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <textarea
                rows={4}
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
                placeholder={
                  isHindi
                    ? 'हर लाइन में एक बात या "सवाल = जवाब" लिखें:\nकोचिंग कब खुलती है = सुबह 6 बजे से शाम 6 बजे तक\nरविवार को क्या होता है = रविवार को साप्ताहिक टेस्ट होता है'
                    : 'One per line ("Question = Answer" or plain fact):\nCoaching timing = 6 AM to 6 PM\nWeekly test = Every Sunday'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-xs leading-relaxed text-[var(--acc-text)] placeholder:text-[var(--acc-muted)] focus:outline-none focus:border-sky-400 resize-y"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveBulk()}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookPlus className="w-4 h-4" />}
                <span>{isHindi ? 'सभी बातें सिखाएँ' : 'Train All'}</span>
              </button>
            </div>
          )}

          {feedback ? (
            <p className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{feedback}</span>
            </p>
          ) : null}

          {facts.length > 0 ? (
            <div className="space-y-1.5 pt-2 border-t border-[var(--acc-border)] max-h-60 overflow-y-auto pr-1">
              {facts.slice(0, 25).map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] px-3 py-2 text-xs"
                >
                  <div className="flex-1 min-w-0 space-y-0.5">
                    {item.questionHint && item.questionHint !== item.factText.slice(0, item.questionHint.length) ? (
                      <p className="font-semibold text-sky-300 truncate">{item.questionHint}</p>
                    ) : null}
                    <p className="text-[var(--acc-text)] leading-snug break-words">{item.factText}</p>
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => void handleDelete(item.id)}
                    aria-label={isHindi ? 'हटाएँ' : 'Delete'}
                    className="p-1.5 rounded-lg text-[var(--acc-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0"
                  >
                    {deletingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

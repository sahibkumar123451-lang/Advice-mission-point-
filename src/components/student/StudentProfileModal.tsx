import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  GraduationCap,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { TranslationBundle } from '../../i18n/translations';
import type { StudentProfile } from '../../types/coaching';
import { CLASS_LEVEL_OPTIONS } from '../../utils/coachingLogic';
import { saveStudentDirectoryProfileToCloud } from '../../utils/firebaseClient';
import { compressImageToDataUrl } from '../../utils/mediaHelpers';
import {
  AVATAR_PRESETS,
  loadStudentProfile,
  saveStudentProfile,
  deleteStudentProfile,
  setProfileWelcomeDismissed,
  validateStudentFullName,
} from '../../utils/studentProfile';

interface StudentProfileModalProps {
  t: TranslationBundle;
  isHindi: boolean;
  isOpen: boolean;
  onClose: () => void;
  onProfileUpdated: (profile: StudentProfile | null) => void;
  isWelcomePrompt?: boolean;
}

export function StudentProfileModal({
  isHindi,
  isOpen,
  onClose,
  onProfileUpdated,
  isWelcomePrompt = false,
}: StudentProfileModalProps) {
  const existing = loadStudentProfile();
  const [name, setName] = useState(existing?.name || '');
  const [classLevel, setClassLevel] = useState(existing?.classLevel || 'Class 12');
  const [avatarId, setAvatarId] = useState(existing?.avatarId || 'scholar-blue');
  const [photoUrl, setPhotoUrl] = useState(existing?.photoUrl || '');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const latest = loadStudentProfile();
    setName(latest?.name || '');
    setClassLevel(latest?.classLevel || 'Class 12');
    setAvatarId(latest?.avatarId || 'scholar-blue');
    setPhotoUrl(latest?.photoUrl || '');
    setError(null);
    setConfirmDelete(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError(
        isHindi
          ? 'फोटो का आकार 4MB से कम होना चाहिए।'
          : 'Profile photo must be under 4MB.',
      );
      return;
    }
    const compressed = await compressImageToDataUrl(file);
    if (compressed) {
      setPhotoUrl(compressed);
      setError(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const nameCheck = validateStudentFullName(name);
    if (!nameCheck.valid) {
      setError(
        isHindi
          ? 'कृपया अपना सही पूरा नाम दर्ज करें।'
          : 'Please enter a valid full name.',
      );
      return;
    }

    const updated = saveStudentProfile({
      name: nameCheck.normalized,
      classLevel,
      photoUrl: photoUrl || undefined,
      avatarId,
    });
    setProfileWelcomeDismissed(true);
    void saveStudentDirectoryProfileToCloud(updated);
    onProfileUpdated(updated);
    onClose();
  };

  const handleSkip = () => {
    setProfileWelcomeDismissed(true);
    onProfileUpdated(existing || null);
    onClose();
  };

  const handleDeleteConfirmed = () => {
    deleteStudentProfile();
    setConfirmDelete(false);
    onProfileUpdated(null);
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={isHindi ? 'स्टूडेंट प्रोफाइल' : 'Student Profile'}
    >
      <div className="w-full max-w-md rounded-3xl bg-[var(--acc-card)] border border-[var(--acc-border)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[var(--acc-border)] flex items-center justify-between bg-[var(--acc-secondary)]/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--acc-text)]">
                {isHindi
                  ? existing ? 'स्टूडेंट प्रोफाइल प्रबंधित करें' : 'स्टूडेंट प्रोफाइल बनाएँ'
                  : existing ? 'Manage Student Profile' : 'Create Student Profile'}
              </h2>
              <p className="text-[11px] text-[var(--acc-muted)]">
                {isHindi ? 'पूरी तरह वैकल्पिक और व्यक्तिगत अनुभव' : 'Optional personalized experience'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isHindi ? 'प्रोफाइल बंद करें' : 'Close profile dialog'}
            className="w-8 h-8 rounded-full hover:bg-[var(--acc-secondary)] flex items-center justify-center text-[var(--acc-muted)] hover:text-[var(--acc-text)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {isWelcomePrompt && !existing && (
            <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-xs text-sky-200 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5">
                <span>👋</span>
                <span>{isHindi ? 'सलाह: प्रोफाइल वैकल्पिक है' : 'Tip: Profile is completely optional'}</span>
              </p>
              <p className="leading-relaxed opacity-90">
                {isHindi
                  ? 'आप चाहें तो अपना नाम और कक्षा जोड़कर सुंदर ग्रीटिंग पा सकते हैं, या "अभी छोड़ें" पर क्लिक करके सीधे वेबसाइट का आनंद ले सकते हैं।'
                  : 'You can add your name and class for a personalized greeting, or click "Skip for Now" to browse immediately.'}
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            {/* Photo / Avatar Section */}
            <div className="flex flex-col items-center justify-center space-y-3 pt-1">
              <div className="relative group">
                <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-sky-400 shadow-md bg-[var(--acc-secondary)] flex items-center justify-center">
                  {photoUrl ? (
                    <img src={photoUrl} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-3xl font-bold text-sky-400">
                      {name ? name.charAt(0).toUpperCase() : '🎓'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
                  title="Upload Photo"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </div>
              {photoUrl && (
                <button
                  type="button"
                  onClick={() => setPhotoUrl('')}
                  className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
                >
                  {isHindi ? 'फोटो हटाएँ' : 'Remove Photo'}
                </button>
              )}
              <div className="flex items-center gap-2 flex-wrap justify-center">
                {AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setAvatarId(preset.id);
                      setPhotoUrl('');
                    }}
                    style={{ backgroundColor: preset.bg, color: preset.accent }}
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm border transition-all cursor-pointer ${
                      avatarId === preset.id && !photoUrl
                        ? 'ring-2 ring-sky-400 scale-110 border-white'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                    title={preset.label}
                  >
                    {preset.emoji}
                  </button>
                ))}
              </div>
            </div>

            {/* Name Input */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--acc-text)]">
                {isHindi ? 'विद्यार्थी का नाम' : 'Student Full Name'} *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--acc-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isHindi ? 'उदा. अमन कुमार' : 'e.g. Aman Kumar'}
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] focus:outline-none focus:ring-2 focus:ring-sky-500"
                  required
                />
              </div>
            </div>

            {/* Class Selection */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--acc-text)]">
                {isHindi ? 'कक्षा (Class)' : 'Class / Batch'} *
              </label>
              <div className="relative">
                <GraduationCap className="w-4 h-4 text-[var(--acc-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <select
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-[var(--acc-secondary)] border border-[var(--acc-border)] text-sm text-[var(--acc-text)] focus:outline-none focus:ring-2 focus:ring-sky-500 appearance-none cursor-pointer"
                >
                  {CLASS_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="bg-[var(--acc-card)] text-[var(--acc-text)]">
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-3 space-y-2">
              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {isHindi
                    ? existing ? 'प्रोफाइल अपडेट करें' : 'प्रोफाइल सहेजें'
                    : existing ? 'Update Profile' : 'Save Profile'}
                </span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSkip}
                  className="flex-1 h-10 rounded-xl bg-[var(--acc-secondary)] hover:bg-[var(--acc-border)] text-[var(--acc-text)] font-semibold text-xs transition-colors cursor-pointer"
                >
                  {isHindi ? 'अभी छोड़ें (Skip)' : 'Skip for Now'}
                </button>
                {existing && !confirmDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="h-10 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isHindi ? 'प्रोफाइल हटाएँ' : 'Delete'}</span>
                  </button>
                )}
              </div>

              {existing && confirmDelete && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-rose-300">
                    {isHindi
                      ? 'क्या आप वाकई प्रोफाइल हटाना चाहते हैं?'
                      : 'Delete your saved profile?'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--acc-secondary)] text-[var(--acc-text)] text-xs font-semibold cursor-pointer"
                    >
                      {isHindi ? 'रद्द करें' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteConfirmed}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      {isHindi ? 'हाँ, हटाएँ' : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}

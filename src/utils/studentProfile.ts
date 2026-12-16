import type { StudentProfile } from '../types/coaching';

export const STUDENT_PROFILE_STORAGE_KEY = 'acc_optional_student_profile_v1';
export const STUDENT_PROFILE_DISMISSED_KEY = 'acc_student_profile_dismissed_v1';
export const STUDENT_DIRECTORY_LOCAL_KEY = 'acc_student_directory_local_v1';

export const AVATAR_PRESETS = [
  { id: 'scholar-blue', label: 'Scholar', bg: '#0D2038', accent: '#38BDF8', emoji: '🎓' },
  { id: 'book-teal', label: 'Reader', bg: '#0F2E36', accent: '#2DD4BF', emoji: '📚' },
  { id: 'star-indigo', label: 'Achiever', bg: '#1A234E', accent: '#818CF8', emoji: '⭐' },
  { id: 'pen-amber', label: 'Writer', bg: '#2B2118', accent: '#FBBF24', emoji: '✍️' },
  { id: 'bulb-emerald', label: 'Thinker', bg: '#102A24', accent: '#34D399', emoji: '💡' },
  { id: 'trophy-rose', label: 'Champion', bg: '#2F1927', accent: '#FB7185', emoji: '🏆' },
] as const;

export function getAvatarPreset(avatarId?: string) {
  return AVATAR_PRESETS.find((p) => p.id === avatarId) || AVATAR_PRESETS[0];
}

export function loadLocalStudentDirectory(): StudentProfile[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STUDENT_DIRECTORY_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is StudentProfile => Boolean(item && item.id && item.name));
  } catch {
    return [];
  }
}

export function saveLocalStudentDirectory(list: StudentProfile[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STUDENT_DIRECTORY_LOCAL_KEY, JSON.stringify(list));
  } catch {
    // ignore quota/storage errors
  }
}

export function upsertLocalStudentDirectory(profile: StudentProfile): StudentProfile[] {
  const current = loadLocalStudentDirectory();
  const next = [profile, ...current.filter((s) => s.id !== profile.id)].sort((a, b) =>
    (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''),
  );
  saveLocalStudentDirectory(next);
  return next;
}

export function removeLocalStudentFromDirectory(id: string): StudentProfile[] {
  const next = loadLocalStudentDirectory().filter((s) => s.id !== id);
  saveLocalStudentDirectory(next);
  return next;
}

export function mergeStudentDirectories(
  cloudStudents: StudentProfile[],
  localStudents: StudentProfile[],
): StudentProfile[] {
  const byId = new Map<string, StudentProfile>();
  for (const s of localStudents) {
    if (s && s.id && s.name) {
      byId.set(s.id, s);
    }
  }
  for (const s of cloudStudents) {
    if (s && s.id && s.name) {
      byId.set(s.id, s);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''),
  );
}

export function loadStudentProfile(): StudentProfile | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STUDENT_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudentProfile;
    if (!parsed || !parsed.name) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStudentProfile(patch: {
  name: string;
  classLevel: string;
  photoUrl?: string;
  avatarId?: string;
}): StudentProfile {
  const existing = loadStudentProfile();
  const now = new Date().toISOString();
  const profile: StudentProfile = {
    id: existing?.id || `stu-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    studentId: existing?.studentId || `ACC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    name: patch.name.trim(),
    classLevel: patch.classLevel || 'Class 12',
    mobile: existing?.mobile || '',
    email: existing?.email || '',
    photoUrl: patch.photoUrl !== undefined ? patch.photoUrl : existing?.photoUrl,
    avatarId: patch.avatarId || existing?.avatarId || 'scholar-blue',
    isActive: true,
    passwordVersion: existing?.passwordVersion || 1,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STUDENT_PROFILE_STORAGE_KEY, JSON.stringify(profile));
      localStorage.removeItem(STUDENT_PROFILE_DISMISSED_KEY);
    }
  } catch {
    // ignore
  }
  upsertLocalStudentDirectory(profile);
  return profile;
}

export function deleteStudentProfile(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STUDENT_PROFILE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function isProfileWelcomeDismissed(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(STUDENT_PROFILE_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setProfileWelcomeDismissed(dismissed: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STUDENT_PROFILE_DISMISSED_KEY, dismissed ? 'true' : 'false');
    }
  } catch {
    // ignore
  }
}

export function validateStudentFullName(rawName: string): {
  valid: boolean;
  normalized: string;
} {
  const normalized = rawName.trim().replace(/\s+/g, ' ');
  if (!normalized || normalized.length < 3 || normalized.length > 80) {
    return { valid: false, normalized };
  }
  // Allow Unicode letters + combining marks (English, Hindi/Devanagari, etc.), spaces, dots, hyphens, and apostrophes
  if (!/^[\p{L}\p{M}\s.'-]+$/u.test(normalized)) {
    return { valid: false, normalized };
  }
  const lettersOnly = normalized.replace(/[^\p{L}]/gu, '');
  if (lettersOnly.length < 3) {
    return { valid: false, normalized };
  }
  // Reject repeated single-character junk like "aaaa" or "zzzz"
  const uniqueChars = new Set(Array.from(lettersOnly.toLowerCase()));
  if (uniqueChars.size < 2) {
    return { valid: false, normalized };
  }
  const words = normalized.split(' ').filter(Boolean);
  const hasMeaningfulWord = words.some(
    (w) => w.replace(/[^\p{L}]/gu, '').length >= 2,
  );
  if (!hasMeaningfulWord) {
    return { valid: false, normalized };
  }
  return { valid: true, normalized };
}

export function validateStudentClassLevel(rawClass: string): boolean {
  return rawClass.trim().length > 0;
}

export function resolvePostLoadingTarget(
  profile: StudentProfile | null,
  welcomeDismissed: boolean,
): 'home' | 'login' {
  if (profile && profile.name.trim().length > 0) {
    return 'home';
  }
  if (welcomeDismissed) {
    return 'home';
  }
  return 'login';
}

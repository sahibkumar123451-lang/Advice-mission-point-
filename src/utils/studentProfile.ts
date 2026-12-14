import type { StudentProfile } from '../types/coaching';

export const STUDENT_PROFILE_STORAGE_KEY = 'acc_optional_student_profile_v1';
export const STUDENT_PROFILE_DISMISSED_KEY = 'acc_student_profile_dismissed_v1';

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

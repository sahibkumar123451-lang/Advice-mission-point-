import type { StudentProfile } from '../types/coaching';

export interface OfflineSessionGrant {
  studentDocId: string;
  studentId: string;
  deviceId: string;
  passwordVersion: number;
  issuedAt: string;
  expiresAt: string;
  signature: string;
}

export interface StoredStudentSession {
  token: string;
  student: StudentProfile;
  offlineGrant: OfflineSessionGrant;
  lastVerifiedOnlineAt: string;
  offlineModeActive?: boolean;
}

export interface AvatarPreset {
  id: string;
  label: string;
  bg: string;
  accent: string;
  emoji: string;
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: 'scholar-blue', label: 'Scholar', bg: '#0D2038', accent: '#38BDF8', emoji: '🎓' },
  { id: 'book-teal', label: 'Reader', bg: '#0F2E36', accent: '#2DD4BF', emoji: '📚' },
  { id: 'star-indigo', label: 'Achiever', bg: '#1A234E', accent: '#818CF8', emoji: '⭐' },
  { id: 'pen-amber', label: 'Writer', bg: '#2B2118', accent: '#FBBF24', emoji: '✍️' },
  { id: 'bulb-emerald', label: 'Thinker', bg: '#102A24', accent: '#34D399', emoji: '💡' },
  { id: 'trophy-rose', label: 'Champion', bg: '#2F1927', accent: '#FB7185', emoji: '🏆' },
] as const;

export function getAvatarPreset(avatarId?: string): AvatarPreset {
  return AVATAR_PRESETS.find((p) => p.id === avatarId) || AVATAR_PRESETS[0];
}

export const STUDENT_SESSION_STORAGE_KEY = 'acc_student_offline_session_v1';
export const STUDENT_DEVICE_ID_KEY = 'acc_student_device_id_v1';

export function normalizeMobileNumber(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidMobileNumber(raw: string): boolean {
  const normalized = normalizeMobileNumber(raw);
  return /^\d{10,15}$/.test(normalized);
}

export function getOrCreateDeviceId(): string {
  try {
    if (typeof localStorage === 'undefined') return 'web-device-default';
    let id = localStorage.getItem(STUDENT_DEVICE_ID_KEY);
    if (!id || id.length < 8) {
      id = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(STUDENT_DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'web-device-default';
  }
}

export function isOfflineGrantStillValid(
  grant: OfflineSessionGrant | undefined | null,
  deviceId: string,
  nowMs = Date.now(),
): boolean {
  if (!grant) return false;
  if (!grant.signature || !grant.studentDocId || !grant.expiresAt) return false;
  if (grant.deviceId !== deviceId) return false;
  const expiryMs = Date.parse(grant.expiresAt);
  if (Number.isNaN(expiryMs) || expiryMs <= nowMs) return false;
  return true;
}

export function loadStoredStudentSession(nowMs = Date.now()): StoredStudentSession | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STUDENT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredStudentSession;
    const deviceId = getOrCreateDeviceId();
    if (
      !parsed?.token ||
      !parsed?.student?.id ||
      !isOfflineGrantStillValid(parsed.offlineGrant, deviceId, nowMs)
    ) {
      localStorage.removeItem(STUDENT_SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredStudentSession(session: StoredStudentSession): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STUDENT_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredStudentSession(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(STUDENT_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredStudentToken(): string {
  return loadStoredStudentSession()?.token || '';
}

export const LOCAL_STUDENTS_STORAGE_KEY = 'acc_local_students_registry_v1';

interface LocalStudentRecord extends StudentProfile {
  password: string;
}

function getLocalStudents(): LocalStudentRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(LOCAL_STUDENTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalStudentRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalStudents(students: LocalStudentRecord[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCAL_STUDENTS_STORAGE_KEY, JSON.stringify(students));
  } catch {}
}

function createLocalOfflineGrant(student: StudentProfile, deviceId: string): OfflineSessionGrant {
  const issuedAtMs = Date.now();
  return {
    studentDocId: student.id,
    studentId: student.studentId,
    deviceId: deviceId || 'web-device-default',
    passwordVersion: student.passwordVersion || 1,
    issuedAt: new Date(issuedAtMs).toISOString(),
    expiresAt: new Date(issuedAtMs + 7 * 24 * 60 * 60 * 1000).toISOString(),
    signature: 'local-fallback-sig-' + Math.random().toString(36),
  };
}

export async function loginStudentOnline(
  mobile: string,
  password: string,
): Promise<StoredStudentSession> {
  const deviceId = getOrCreateDeviceId();
  const normalizedMob = normalizeMobileNumber(mobile);

  try {
    const res = await fetch('/api/student/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: normalizedMob, password, deviceId }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      token?: string;
      student?: StudentProfile;
      offlineGrant?: OfflineSessionGrant;
      error?: string;
    };
    if (res.ok && payload.token && payload.student && payload.offlineGrant) {
      const session: StoredStudentSession = {
        token: payload.token,
        student: payload.student,
        offlineGrant: payload.offlineGrant,
        lastVerifiedOnlineAt: new Date().toISOString(),
        offlineModeActive: false,
      };
      saveStoredStudentSession(session);
      return session;
    }
  } catch {
    // Fall back to local login
  }

  // Local storage login fallback for installed PWA / offline mode
  const localStudents = getLocalStudents();
  const found = localStudents.find((s) => s.mobile === normalizedMob && s.password === password);
  if (!found) {
    throw new Error('Invalid mobile number or password.');
  }

  const token = 'local-token-' + Math.random().toString(36);
  const offlineGrant = createLocalOfflineGrant(found, deviceId);
  const nowIso = new Date().toISOString();
  found.lastLoginAt = nowIso;
  saveLocalStudents(localStudents);

  const publicProfile: StudentProfile = {
    id: found.id,
    studentId: found.studentId,
    name: found.name,
    classLevel: found.classLevel,
    mobile: found.mobile,
    avatarId: found.avatarId,
    photoUrl: found.photoUrl,
    isActive: found.isActive,
    passwordVersion: found.passwordVersion,
    createdAt: found.createdAt,
    updatedAt: found.updatedAt,
    lastLoginAt: found.lastLoginAt,
  };

  const session: StoredStudentSession = {
    token,
    student: publicProfile,
    offlineGrant,
    lastVerifiedOnlineAt: nowIso,
    offlineModeActive: true,
  };
  saveStoredStudentSession(session);
  return session;
}

export async function registerStudentOnline(input: {
  name: string;
  mobile: string;
  classLevel: string;
  password: string;
}): Promise<StoredStudentSession> {
  const deviceId = getOrCreateDeviceId();
  const normalizedMob = normalizeMobileNumber(input.mobile);

  try {
    const res = await fetch('/api/student/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name,
        mobile: normalizedMob,
        classLevel: input.classLevel,
        password: input.password,
        deviceId,
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      token?: string;
      student?: StudentProfile;
      offlineGrant?: OfflineSessionGrant;
      error?: string;
    };
    if (res.ok && payload.token && payload.student && payload.offlineGrant) {
      const session: StoredStudentSession = {
        token: payload.token,
        student: payload.student,
        offlineGrant: payload.offlineGrant,
        lastVerifiedOnlineAt: new Date().toISOString(),
        offlineModeActive: false,
      };
      saveStoredStudentSession(session);
      return session;
    }
  } catch {
    // Fall back to local registration when server API is unreachable (e.g. offline PWA installed app)
  }

  // Local storage registration fallback
  const localStudents = getLocalStudents();
  if (localStudents.some((s) => s.mobile === normalizedMob)) {
    throw new Error('An account with this mobile number already exists. Please login instead.');
  }

  const yearStr = String(new Date().getFullYear());
  const seq = localStudents.length + 1;
  const studentId = `ACC-${yearStr}-${String(seq).padStart(4, '0')}`;
  const nowIso = new Date().toISOString();

  const newStudent: LocalStudentRecord = {
    id: `stu-local-${Math.random().toString(36).slice(2, 10)}`,
    studentId,
    name: input.name.trim(),
    classLevel: input.classLevel || 'Class 12',
    mobile: normalizedMob,
    password: input.password,
    avatarId: 'scholar-blue',
    isActive: true,
    passwordVersion: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    lastLoginAt: nowIso,
  };

  localStudents.unshift(newStudent);
  saveLocalStudents(localStudents);

  const token = 'local-token-' + Math.random().toString(36) + Math.random().toString(36);
  const offlineGrant = createLocalOfflineGrant(newStudent, deviceId);
  const publicProfile: StudentProfile = {
    id: newStudent.id,
    studentId: newStudent.studentId,
    name: newStudent.name,
    classLevel: newStudent.classLevel,
    mobile: newStudent.mobile,
    avatarId: newStudent.avatarId,
    photoUrl: newStudent.photoUrl,
    isActive: newStudent.isActive,
    passwordVersion: newStudent.passwordVersion,
    createdAt: newStudent.createdAt,
    updatedAt: newStudent.updatedAt,
    lastLoginAt: newStudent.lastLoginAt,
  };

  const session: StoredStudentSession = {
    token,
    student: publicProfile,
    offlineGrant,
    lastVerifiedOnlineAt: nowIso,
    offlineModeActive: true,
  };
  saveStoredStudentSession(session);
  return session;
}

export async function verifyStudentSessionOnline(
  current: StoredStudentSession,
): Promise<{ valid: boolean; session?: StoredStudentSession; reason?: string }> {
  const deviceId = getOrCreateDeviceId();
  const res = await fetch('/api/student/verify-session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-student-token': current.token,
    },
    body: JSON.stringify({
      token: current.token,
      deviceId,
      offlineGrant: current.offlineGrant,
    }),
  });
  if (res.status === 401 || res.status === 403) {
    const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
    clearStoredStudentSession();
    return { valid: false, reason: errPayload.error || 'Session expired or revoked.' };
  }
  if (!res.ok) {
    // Network/server error -> keep current valid offline grant until real rejection or expiry
    return { valid: true, session: current };
  }
  const payload = (await res.json()) as {
    valid: boolean;
    token?: string;
    student?: StudentProfile;
    offlineGrant?: OfflineSessionGrant;
  };
  if (!payload.valid || !payload.student || !payload.offlineGrant || !payload.token) {
    clearStoredStudentSession();
    return { valid: false, reason: 'Session is no longer active.' };
  }
  const refreshed: StoredStudentSession = {
    token: payload.token,
    student: payload.student,
    offlineGrant: payload.offlineGrant,
    lastVerifiedOnlineAt: new Date().toISOString(),
    offlineModeActive: false,
  };
  saveStoredStudentSession(refreshed);
  return { valid: true, session: refreshed };
}

export async function logoutStudent(token?: string): Promise<void> {
  const activeToken = token || getStoredStudentToken();
  clearStoredStudentSession();
  if (!activeToken) return;
  try {
    await fetch('/api/student/logout', {
      method: 'POST',
      headers: { 'x-student-token': activeToken },
    });
  } catch {
    // Offline logout clears local device session safely
  }
}

export async function updateStudentProfileOnline(
  token: string,
  patch: {
    name?: string;
    classLevel?: string;
    avatarId?: string;
    photoUrl?: string;
  },
): Promise<StudentProfile> {
  const res = await fetch('/api/student/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-student-token': token,
    },
    body: JSON.stringify(patch),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    student?: StudentProfile;
    error?: string;
  };
  if (!res.ok || !payload.student) {
    throw new Error(payload.error || 'Could not update profile.');
  }
  const current = loadStoredStudentSession();
  if (current) {
    saveStoredStudentSession({ ...current, student: payload.student });
  }
  return payload.student;
}

export async function uploadStudentAvatarOnline(token: string, file: File): Promise<string> {
  const res = await fetch('/api/student/upload-avatar', {
    method: 'POST',
    headers: {
      'x-student-token': token,
      'x-filename': encodeURIComponent(file.name),
      'x-mime-type': file.type || 'image/jpeg',
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  const payload = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !payload.url) {
    throw new Error(payload.error || 'Could not upload profile photo.');
  }
  return payload.url;
}

export async function changeStudentPasswordOnline(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<StoredStudentSession | null> {
  const deviceId = getOrCreateDeviceId();
  const res = await fetch('/api/student/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-student-token': token,
    },
    body: JSON.stringify({ currentPassword, newPassword, deviceId }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    student?: StudentProfile;
    offlineGrant?: OfflineSessionGrant;
    error?: string;
  };
  if (!res.ok || !payload.student || !payload.offlineGrant) {
    throw new Error(payload.error || 'Could not change password.');
  }
  const existing = loadStoredStudentSession();
  if (existing) {
    const next: StoredStudentSession = {
      ...existing,
      student: payload.student,
      offlineGrant: payload.offlineGrant,
      lastVerifiedOnlineAt: new Date().toISOString(),
    };
    saveStoredStudentSession(next);
    return next;
  }
  return null;
}

export async function submitStudentForgotPasswordRequest(input: {
  mobile: string;
  studentId: string;
  note?: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/student/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mobile: normalizeMobileNumber(input.mobile),
      studentId: input.studentId.trim(),
      note: input.note?.trim() || '',
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'Could not submit reset request.');
  }
  return {
    ok: true,
    message:
      payload.message ||
      'Password reset request recorded. Contact Admin / Surendra Sir for your new temporary password.',
  };
}

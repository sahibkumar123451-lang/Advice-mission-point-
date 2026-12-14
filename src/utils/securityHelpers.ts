export interface FixedSecurityQuestionTemplate {
  index: number;
  questionHi: string;
  questionEn: string;
  isCustom: boolean;
}

export const FIXED_SECURITY_QUESTIONS: readonly FixedSecurityQuestionTemplate[] = [
  {
    index: 0,
    questionHi: 'आपका पसंदीदा शिक्षक कौन है?',
    questionEn: 'Who is your favorite teacher?',
    isCustom: false,
  },
  {
    index: 1,
    questionHi: 'आपका पसंदीदा विषय कौन-सा है?',
    questionEn: 'What is your favorite subject?',
    isCustom: false,
  },
  {
    index: 2,
    questionHi: 'आपका पसंदीदा खेल कौन-सा है?',
    questionEn: 'What is your favorite sport?',
    isCustom: false,
  },
  {
    index: 3,
    questionHi: 'अपना खुद का प्रश्न बनाएँ',
    questionEn: 'Create Your Own Question',
    isCustom: true,
  },
] as const;

export const SECURITY_SETUP_HINDI_REMINDER =
  'अपना Security Password और Security Questions के उत्तर याद रखें। यदि आप अपना Login Password, Student ID या अन्य Login Details भूल जाते हैं, तो इनकी मदद से अपना अकाउंट सुरक्षित तरीके से Recover कर सकते हैं।';

export function normalizeEmailAddress(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmailAddress(raw: string): boolean {
  const email = normalizeEmailAddress(raw);
  if (!email || email.length > 180) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function normalizeStudentIdCode(raw: string): string {
  return String(raw || '').trim().toUpperCase();
}

export function isLikelyStudentId(raw: string): boolean {
  const clean = normalizeStudentIdCode(raw);
  return /^ACC-\d{4}-\d{1,8}$/i.test(clean) || /^ACC-\d{3,8}$/i.test(clean);
}

/**
 * Auto-formats Security Question Answers identically on setup and recovery:
 * Unicode NFKC normalization, trim, collapse multiple internal spaces, lowercase.
 * Example: "  SURENDRA   Sir " -> "surendra sir"
 */
export function normalizeSecurityAnswer(raw: string): string {
  return String(raw || '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function formatUniqueStudentId(year: number, sequence: number): string {
  const safeYear = Number.isFinite(year) && year >= 2020 ? Math.floor(year) : new Date().getFullYear();
  const safeSeq = Math.max(1, Math.floor(sequence));
  return `ACC-${safeYear}-${String(safeSeq).padStart(4, '0')}`;
}

export function extractStudentIdYearSequence(studentId: string): { year: number; seq: number } | null {
  const match = /^ACC-(\d{4})-(\d+)$/i.exec((studentId || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const seq = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(seq)) return null;
  return { year, seq };
}

export function evaluatePasswordStrength(password: string): {
  level: 'weak' | 'medium' | 'strong';
  score: number;
} {
  const value = String(password || '');
  if (value.length < 6) {
    return { level: 'weak', score: 1 };
  }
  let score = 1;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;

  if (score >= 4) return { level: 'strong', score };
  if (score >= 2) return { level: 'medium', score };
  return { level: 'weak', score };
}

export function validateSecurityPasswordCandidate(
  securityPassword: string,
  confirmSecurityPassword: string,
  loginPassword?: string,
): { valid: boolean; error?: string } {
  if (!securityPassword || securityPassword.length < 6 || securityPassword.length > 128) {
    return {
      valid: false,
      error: 'Security Password must be 6 to 128 characters (case-sensitive).',
    };
  }
  if (securityPassword !== confirmSecurityPassword) {
    return {
      valid: false,
      error: 'Security Password and Confirm Security Password do not match.',
    };
  }
  if (loginPassword && securityPassword === loginPassword) {
    return {
      valid: false,
      error: 'Security Password must be different from your Login Password.',
    };
  }
  return { valid: true };
}

export function maskIdentifierForLog(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return 'unknown';
  if (clean.includes('@')) {
    const [local, domain] = clean.split('@');
    const prefix = (local || '').slice(0, 2);
    return `${prefix}***@${domain || '***'}`;
  }
  if (/^\d{7,}$/.test(clean.replace(/[^\d]/g, ''))) {
    const digits = clean.replace(/[^\d]/g, '');
    return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
  }
  if (clean.length > 4) {
    return `${clean.slice(0, 4)}***${clean.slice(-2)}`;
  }
  return '***';
}

export function maskStudentNameHint(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Student';
  return parts
    .map((p) => (p.length <= 2 ? `${p[0]}*` : `${p.slice(0, 2)}${'*'.repeat(Math.min(4, p.length - 2))}`))
    .join(' ');
}

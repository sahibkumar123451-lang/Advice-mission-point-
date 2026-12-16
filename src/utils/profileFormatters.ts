import type { CoachingInfo, TeacherProfile } from '../types/coaching.ts';

function containsHeavyLegacyDecoration(text: string): boolean {
  return /━━━━|👉|❤️|🌟|💎|✨|📚|🚀|🎯|🌺/.test(text);
}

export function getCleanTeacherName(teacher: Pick<TeacherProfile, 'name'>): string {
  const raw = (teacher.name || '').trim();
  if (!raw || /^mentor\s*name\s*:/i.test(raw)) {
    return 'Surendra Sir';
  }
  return raw;
}

export function getCleanTeacherExperience(teacher: Pick<TeacherProfile, 'experience'>): string {
  const raw = (teacher.experience || '').trim();
  if (!raw || /placeholder/i.test(raw)) {
    return '8+ Years';
  }
  return raw;
}

export function getCleanTeacherQualifications(teacher: Pick<TeacherProfile, 'qualifications'>): string {
  const raw = (teacher.qualifications || '').trim();
  if (!raw) {
    return 'M.A. (P.S.), ITI, CITS (Electrician)';
  }
  return raw.replace(/\s*,\s*/g, ', ').replace(/\b(electrician)\b/gi, 'Electrician');
}

export function getCleanTeacherClasses(teacher: Pick<TeacherProfile, 'classesTaught'>, coaching: Pick<CoachingInfo, 'classesRangeText'>): string {
  const raw = (teacher.classesTaught || '').replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim();
  if (!raw || /👉/.test(teacher.classesTaught || '')) {
    return 'Class 6 to Class 12';
  }
  return raw || coaching.classesRangeText || 'Class 6 to Class 12';
}

export function getCleanTeacherBio(teacher: Pick<TeacherProfile, 'introduction'>): string {
  const raw = (teacher.introduction || '').trim();
  if (!raw || containsHeavyLegacyDecoration(raw)) {
    return 'Dedicated educator guiding students from Class 6 to Class 12 in Ramauli, Darbhanga with clear conceptual explanations, regular practice, and personal mentorship.';
  }
  return raw;
}

export function getCleanCoachingAbout(coaching: Pick<CoachingInfo, 'aboutDescription'>): string {
  const raw = (coaching.aboutDescription || '').trim();
  if (!raw || containsHeavyLegacyDecoration(raw)) {
    return 'Advice Coaching Classes in Ramauli, Darbhanga provides structured academic guidance for students from Class 6 to Class 12, focusing on strong fundamentals, bilingual clarity in Hindi and English, and disciplined exam preparation.';
  }
  return raw;
}

export function getCleanTagline(coaching: Pick<CoachingInfo, 'tagline'>): string {
  const raw = (coaching.tagline || '').trim();
  if (!raw) return 'TO STRUGGLE, TAKE SUCCESS.';
  return raw.toUpperCase();
}

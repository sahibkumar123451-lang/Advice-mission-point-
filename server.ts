import dotenv from 'dotenv';
dotenv.config({ override: true });
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import type {
  AccountRecoveryRequest,
  AdminDashboardStats,
  AppSeoConfig,
  AuthAuditLogEntry,
  CoachingInfo,
  DailyUpdateItem,
  FeedbackRatingItem,
  GalleryItem,
  LearningResource,
  PublicFeedbackItem,
  SiteData,
  SocialLinks,
  StudentProfile,
  TeacherProfile,
} from './src/types/coaching.ts';
import type { SelfNoteDocument } from './src/utils/selfNotesLogic.ts';
import {
  getUploadLimitForMediaType,
  getYouTubeEmbedUrl,
  hasDuplicateFeedbackEmail,
  isPdfFileOrUrl,
  isVideoFileOrUrl,
  mergeSiteDataPreserveExisting,
  normalizeExternalUrl,
  normalizeSafeMediaOrExternalUrl,
  normalizeSiteBrandData,
  normalizeWhatsAppUrl,
  sortDailyUpdatesByDate,
  validateCoachingInfo,
  validateDailyUpdateInput,
  validateFeedbackInput,
  validateGalleryInput,
  validateLearningResourceInput,
  validateTeacherProfile,
} from './src/utils/coachingLogic.ts';
import {
  extractStudentIdYearSequence,
  FIXED_SECURITY_QUESTIONS,
  formatUniqueStudentId,
  isValidEmailAddress,
  maskIdentifierForLog,
  maskStudentNameHint,
  normalizeEmailAddress,
  normalizeSecurityAnswer,
  normalizeStudentIdCode,
  validateSecurityPasswordCandidate,
} from './src/utils/securityHelpers.ts';
import { DEFAULT_APP_SEO_CONFIG, DEFAULT_SITE_DATA } from './src/utils/seedData.ts';

const PORT = Number(process.env.PORT || 3000);
const adminSessions = new Set<string>();

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'coaching-store.json');
const STUDENTS_FILE = path.join(DATA_DIR, 'students-store.json');
const STUDENT_SESSIONS_FILE = path.join(DATA_DIR, 'students-sessions.json');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const AVATARS_DIR = path.join(UPLOADS_DIR, 'avatars');

interface StoredSecurityQuestionRecord {
  question: string;
  isCustom: boolean;
  answerHash: string;
}

interface StoredStudentRecord extends StudentProfile {
  passwordHash: string;
  securityPasswordHash?: string;
  securityQuestionsData?: StoredSecurityQuestionRecord[];
}

interface StudentsStoreData {
  students: StoredStudentRecord[];
  studentIdCounters: Record<string, number>;
  passwordResetRequests: AccountRecoveryRequest[];
  notesByStudent: Record<string, SelfNoteDocument[]>;
  auditLogs: AuthAuditLogEntry[];
  adminCredentials?: {
    passcodeHash: string;
    updatedAt: string;
  };
}

interface StudentSessionRecord {
  token: string;
  studentDocId: string;
  deviceId: string;
  passwordVersion: number;
  rememberMe?: boolean;
  createdAt: string;
  expiresAt: string;
}

interface OfflineSessionGrantPayload {
  studentDocId: string;
  studentId: string;
  deviceId: string;
  passwordVersion: number;
  issuedAt: string;
  expiresAt: string;
  signature: string;
}

interface RateLimitBucket {
  count: number;
  windowStart: number;
  strikes: number;
  lockedUntil: number;
}

interface RecoveryFlowSession {
  recoveryToken: string;
  studentDocId: string;
  studentId: string;
  stage: 'need_security_password' | 'need_questions' | 'ready_reset';
  questionIndex: number;
  resetToken?: string;
  createdAtMs: number;
  expiresAtMs: number;
}

const OFFLINE_GRANT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STUDENT_SESSION_TTL_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
const STUDENT_SESSION_TTL_SHORT_MS = 12 * 60 * 60 * 1000;
const RECOVERY_FLOW_TTL_MS = 15 * 60 * 1000;

let cachedSessionSecret: string | null = null;
const rateLimitBuckets = new Map<string, RateLimitBucket>();
const recoveryFlows = new Map<string, RecoveryFlowSession>();

// Serialized async mutex queue so concurrent writes & Student ID allocations never race
let studentsStoreQueue: Promise<unknown> = Promise.resolve();
function withStudentsStoreLock<T>(task: () => T | Promise<T>): Promise<T> {
  const run = studentsStoreQueue.then(task, task);
  studentsStoreQueue = run.catch(() => undefined);
  return run;
}

function getClientIpKey(req: Request): string {
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim().slice(0, 80) || 'ip-unknown';
  }
  return (req.ip || req.socket?.remoteAddress || 'ip-unknown').slice(0, 80);
}

function checkRateLimitStatus(
  key: string,
  maxAttempts: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key);
  if (!bucket) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (bucket.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.lockedUntil - now) / 1000)),
    };
  }
  if (now - bucket.windowStart > windowMs) {
    bucket.count = 0;
    bucket.windowStart = now;
  }
  if (bucket.count >= maxAttempts) {
    const lockDuration = Math.min(15 * 60 * 1000, 30 * 1000 * Math.pow(2, bucket.strikes));
    bucket.lockedUntil = now + lockDuration;
    bucket.strikes = Math.min(bucket.strikes + 1, 5);
    bucket.count = 0;
    rateLimitBuckets.set(key, bucket);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(lockDuration / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function recordRateLimitHit(key: string, windowMs: number, maxAttempts: number): void {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key) || {
    count: 0,
    windowStart: now,
    strikes: 0,
    lockedUntil: 0,
  };
  if (now - bucket.windowStart > windowMs) {
    bucket.count = 0;
    bucket.windowStart = now;
  }
  bucket.count += 1;
  if (bucket.count >= maxAttempts) {
    const lockDuration = Math.min(15 * 60 * 1000, 30 * 1000 * Math.pow(2, bucket.strikes));
    bucket.lockedUntil = now + lockDuration;
    bucket.strikes = Math.min(bucket.strikes + 1, 5);
    bucket.count = 0;
  }
  rateLimitBuckets.set(key, bucket);
}

function clearRateLimitKey(key: string): void {
  rateLimitBuckets.delete(key);
}

function ensureStorageDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(AVATARS_DIR)) {
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_SITE_DATA, null, 2), 'utf-8');
  }
  if (!fs.existsSync(STUDENTS_FILE)) {
    const emptyStudents: StudentsStoreData = {
      students: [],
      studentIdCounters: {},
      passwordResetRequests: [],
      notesByStudent: {},
      auditLogs: [],
    };
    fs.writeFileSync(STUDENTS_FILE, JSON.stringify(emptyStudents, null, 2), 'utf-8');
  }
  if (!fs.existsSync(STUDENT_SESSIONS_FILE)) {
    fs.writeFileSync(STUDENT_SESSIONS_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
}

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!cachedSessionSecret) {
    cachedSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedSessionSecret;
}

function normalizeStudentMobile(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function isAdminPasscodeConfigured(): boolean {
  const store = readStudentsStore();
  if (store.adminCredentials?.passcodeHash) {
    return true;
  }
  return Boolean(process.env.ADMIN_PASSCODE?.trim());
}

function verifyAdminPasscode(input: string): boolean {
  if (!input) return false;
  const store = readStudentsStore();
  if (store.adminCredentials?.passcodeHash) {
    return verifyPasswordScrypt(input, store.adminCredentials.passcodeHash);
  }
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    const a = crypto.createHash('sha256').update(input).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  return false;
}

function signOfflineGrant(
  student: StoredStudentRecord,
  deviceId: string,
): OfflineSessionGrantPayload {
  const issuedAtMs = Date.now();
  const payload = {
    studentDocId: student.id,
    studentId: student.studentId,
    deviceId: deviceId || 'web-device-default',
    passwordVersion: Number(student.passwordVersion || 1),
    issuedAt: new Date(issuedAtMs).toISOString(),
    expiresAt: new Date(issuedAtMs + OFFLINE_GRANT_TTL_MS).toISOString(),
  };
  const canonical = `${payload.studentDocId}|${payload.studentId}|${payload.deviceId}|${payload.passwordVersion}|${payload.issuedAt}|${payload.expiresAt}`;
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(canonical)
    .digest('hex');
  return { ...payload, signature };
}

function verifyOfflineGrantSignature(
  grant: Partial<OfflineSessionGrantPayload> | undefined,
  deviceId: string,
): boolean {
  if (
    !grant ||
    !grant.studentDocId ||
    !grant.studentId ||
    !grant.deviceId ||
    !grant.issuedAt ||
    !grant.expiresAt ||
    !grant.signature ||
    typeof grant.passwordVersion !== 'number'
  ) {
    return false;
  }
  if (grant.deviceId !== deviceId) return false;
  const expiryMs = Date.parse(grant.expiresAt);
  if (Number.isNaN(expiryMs) || expiryMs <= Date.now()) return false;
  const canonical = `${grant.studentDocId}|${grant.studentId}|${grant.deviceId}|${grant.passwordVersion}|${grant.issuedAt}|${grant.expiresAt}`;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(canonical)
    .digest();
  const providedSig = Buffer.from(grant.signature, 'hex');
  return expectedSig.length === providedSig.length && crypto.timingSafeEqual(expectedSig, providedSig);
}

function toPublicStudentProfile(rec: StoredStudentRecord): StudentProfile {
  return {
    id: rec.id,
    studentId: rec.studentId,
    name: rec.name,
    classLevel: rec.classLevel,
    mobile: rec.mobile,
    email: rec.email,
    avatarId: rec.avatarId,
    photoUrl: rec.photoUrl,
    isActive: rec.isActive,
    securitySetupCompleted: Boolean(
      rec.securitySetupCompleted &&
        rec.securityPasswordHash &&
        Array.isArray(rec.securityQuestionsData) &&
        rec.securityQuestionsData.length === 4,
    ),
    securityQuestions: Array.isArray(rec.securityQuestionsData)
      ? rec.securityQuestionsData.map((q) => q.question)
      : undefined,
    blockedReason: rec.blockedReason,
    passwordVersion: rec.passwordVersion,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    lastLoginAt: rec.lastLoginAt,
  };
}

function readStudentsStore(): StudentsStoreData {
  ensureStorageDirs();
  try {
    const raw = fs.readFileSync(STUDENTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StudentsStoreData>;
    return {
      students: Array.isArray(parsed.students) ? parsed.students : [],
      studentIdCounters:
        parsed.studentIdCounters && typeof parsed.studentIdCounters === 'object'
          ? parsed.studentIdCounters
          : {},
      passwordResetRequests: Array.isArray(parsed.passwordResetRequests)
        ? parsed.passwordResetRequests
        : [],
      notesByStudent:
        parsed.notesByStudent && typeof parsed.notesByStudent === 'object'
          ? parsed.notesByStudent
          : {},
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      adminCredentials: parsed.adminCredentials,
    };
  } catch {
    return {
      students: [],
      studentIdCounters: {},
      passwordResetRequests: [],
      notesByStudent: {},
      auditLogs: [],
    };
  }
}

function writeStudentsStore(next: StudentsStoreData): void {
  ensureStorageDirs();
  const tmpFile = `${STUDENTS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STUDENTS_FILE);
}

function appendAuditLog(
  store: StudentsStoreData,
  entry: Omit<AuthAuditLogEntry, 'id' | 'timestamp'>,
): void {
  const item: AuthAuditLogEntry = {
    id: `log-${crypto.randomUUID().slice(0, 10)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  store.auditLogs = [item, ...(store.auditLogs || [])].slice(0, 400);
}

function findStudentByIdentifier(
  students: StoredStudentRecord[],
  rawIdentifier: string,
): StoredStudentRecord | undefined {
  const trimmed = String(rawIdentifier || '').trim();
  if (!trimmed) return undefined;
  const upperId = normalizeStudentIdCode(trimmed);
  const byId = students.find((s) => normalizeStudentIdCode(s.studentId) === upperId);
  if (byId) return byId;

  if (trimmed.includes('@')) {
    const email = normalizeEmailAddress(trimmed);
    const byEmail = students.find((s) => s.email && normalizeEmailAddress(s.email) === email);
    if (byEmail) return byEmail;
  }

  const mob = normalizeStudentMobile(trimmed);
  if (mob.length >= 10) {
    return students.find((s) => s.mobile === mob);
  }
  return undefined;
}

/**
 * Atomic, monotonic Unique Student ID allocator (`ACC-YYYY-0001`).
 * Never reuses IDs after deletion and guarantees uniqueness under concurrent registrations.
 */
function allocateNextUniqueStudentId(store: StudentsStoreData): string {
  const year = new Date().getFullYear();
  const yearKey = String(year);
  let maxSeq = Number(store.studentIdCounters?.[yearKey] || 0);
  for (const st of store.students) {
    const parsed = extractStudentIdYearSequence(st.studentId);
    if (parsed && parsed.year === year && parsed.seq > maxSeq) {
      maxSeq = parsed.seq;
    }
  }
  let candidateSeq = maxSeq + 1;
  let candidateId = formatUniqueStudentId(year, candidateSeq);
  const existingSet = new Set(store.students.map((s) => normalizeStudentIdCode(s.studentId)));
  while (existingSet.has(candidateId)) {
    candidateSeq += 1;
    candidateId = formatUniqueStudentId(year, candidateSeq);
  }
  store.studentIdCounters = {
    ...(store.studentIdCounters || {}),
    [yearKey]: candidateSeq,
  };
  return candidateId;
}

function readStudentSessions(): Record<string, StudentSessionRecord> {
  ensureStorageDirs();
  try {
    const raw = fs.readFileSync(STUDENT_SESSIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, StudentSessionRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStudentSessions(sessions: Record<string, StudentSessionRecord>): void {
  ensureStorageDirs();
  const now = Date.now();
  const pruned: Record<string, StudentSessionRecord> = {};
  for (const [k, v] of Object.entries(sessions)) {
    if (v && Date.parse(v.expiresAt) > now) {
      pruned[k] = v;
    }
  }
  const tmpFile = `${STUDENT_SESSIONS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(pruned, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STUDENT_SESSIONS_FILE);
}

function revokeSessionsForStudent(studentDocId: string, keepToken?: string): void {
  const sessions = readStudentSessions();
  for (const [token, rec] of Object.entries(sessions)) {
    if (rec.studentDocId === studentDocId && token !== keepToken) {
      delete sessions[token];
    }
  }
  writeStudentSessions(sessions);
}

function revokeRecoveryFlowsForStudent(studentDocId: string): void {
  for (const [key, flow] of recoveryFlows.entries()) {
    if (flow.studentDocId === studentDocId || flow.expiresAtMs <= Date.now()) {
      recoveryFlows.delete(key);
    }
  }
}

function computeAdminDashboardStats(store: StudentsStoreData): AdminDashboardStats {
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentDayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
  const totalStudents = store.students.length;
  const activeStudents = store.students.filter((s) => s.isActive).length;
  const suspendedStudents = totalStudents - activeStudents;
  const securitySetupCompletedCount = store.students.filter((s) => s.securitySetupCompleted).length;
  const requests = store.passwordResetRequests || [];
  const pendingRecoveryRequests = requests.filter((r) => r.status === 'pending').length;
  const recentRegistrationsCount = store.students.filter(
    (s) => Date.parse(s.createdAt) >= sevenDaysAgoMs,
  ).length;
  const failedAuthAlertsCount = (store.auditLogs || []).filter(
    (l) => !l.success && Date.parse(l.timestamp) >= recentDayAgoMs,
  ).length;

  return {
    totalStudents,
    activeStudents,
    suspendedStudents,
    securitySetupCompletedCount,
    pendingRecoveryRequests,
    totalRecoveryRequests: requests.length,
    recentRegistrationsCount,
    failedAuthAlertsCount,
  };
}

function readStore(): SiteData {
  ensureStorageDirs();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<SiteData>;
    return normalizeSiteBrandData({
      coaching: { ...DEFAULT_SITE_DATA.coaching, ...(parsed.coaching || {}) },
      socialLinks: { ...DEFAULT_SITE_DATA.socialLinks, ...(parsed.socialLinks || {}) },
      teacher: { ...DEFAULT_SITE_DATA.teacher, ...(parsed.teacher || {}) },
      gallery: Array.isArray(parsed.gallery) ? parsed.gallery : DEFAULT_SITE_DATA.gallery,
      learningHub: Array.isArray(parsed.learningHub)
        ? parsed.learningHub
        : DEFAULT_SITE_DATA.learningHub,
      dailyUpdates: Array.isArray(parsed.dailyUpdates)
        ? parsed.dailyUpdates
        : DEFAULT_SITE_DATA.dailyUpdates,
      enquiries: Array.isArray(parsed.enquiries) ? parsed.enquiries : [],
      feedbacks: Array.isArray(parsed.feedbacks) ? parsed.feedbacks : [],
      appConfig: {
        ...DEFAULT_APP_SEO_CONFIG,
        ...(parsed.appConfig || {}),
      },
    });
  } catch {
    return structuredClone(DEFAULT_SITE_DATA);
  }
}

function writeStore(next: SiteData): void {
  ensureStorageDirs();
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = req.header('x-admin-token') || '';
  if (!token || !adminSessions.has(token)) {
    res.status(401).json({ error: 'Unauthorized. Please sign in to the Admin Panel.' });
    return;
  }
  next();
}

interface StudentAuthedRequest extends Request {
  studentRecord?: StoredStudentRecord;
  studentSession?: StudentSessionRecord;
}

function requireStudent(req: StudentAuthedRequest, res: Response, next: NextFunction) {
  const token = req.header('x-student-token') || '';
  if (!token) {
    res.status(401).json({ error: 'Student login required.' });
    return;
  }
  const sessions = readStudentSessions();
  const sess = sessions[token];
  if (!sess || Date.parse(sess.expiresAt) <= Date.now()) {
    if (sess) {
      delete sessions[token];
      writeStudentSessions(sessions);
    }
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const store = readStudentsStore();
  const student = store.students.find((s) => s.id === sess.studentDocId);
  if (!student || !student.isActive || Number(student.passwordVersion || 1) !== sess.passwordVersion) {
    delete sessions[token];
    writeStudentSessions(sessions);
    res.status(401).json({ error: 'Account inactive or credentials changed. Please sign in again.' });
    return;
  }
  req.studentRecord = student;
  req.studentSession = sess;
  next();
}

function isSupportedMediaUpload(filename: string, mimeType: string): boolean {
  const mime = mimeType.toLowerCase();
  if (mime.startsWith('image/') || mime.startsWith('video/') || mime === 'application/pdf') {
    return true;
  }
  const cleanExt = path.extname(filename).toLowerCase();
  return /\.(png|jpe?g|gif|webp|svg|avif|bmp|heic|mp4|webm|mov|m4v|avi|mkv|3gp|pdf)$/.test(cleanExt);
}

async function startServer() {
  ensureStorageDirs();
  const app = express();
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Raw binary file upload endpoint (Photos <= 10MB, PDFs <= 25MB, Videos <= 100MB)
  app.post(
    '/api/admin/upload-file',
    requireAdmin,
    express.raw({ type: '*/*', limit: '105mb' }),
    (req: Request, res: Response) => {
      const rawName = decodeURIComponent(req.header('x-filename') || 'upload.bin');
      const filename = path.basename(rawName) || 'upload.bin';
      const mimeType = req.header('x-mime-type') || req.header('content-type') || '';
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

      if (!buffer.length) {
        res.status(400).json({ error: 'Uploaded file is empty.' });
        return;
      }

      if (!isSupportedMediaUpload(filename, mimeType)) {
        res.status(400).json({ error: 'Only image, video, and PDF files are allowed.' });
        return;
      }

      const limitInfo = getUploadLimitForMediaType(filename, mimeType);
      if (limitInfo.maxBytes > 0 && buffer.length > limitInfo.maxBytes) {
        res.status(413).json({
          error: `File exceeds maximum allowed size (${limitInfo.label} for ${limitInfo.kind} files).`,
        });
        return;
      }

      const ext = path.extname(filename).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
      const safeName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, safeName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, buffer);
      res.status(201).json({ url: `/uploads/${safeName}`, filename });
    },
  );

  // Student Profile Avatar Binary Upload (Images <= 5MB)
  app.post(
    '/api/student/upload-avatar',
    requireStudent,
    express.raw({ type: '*/*', limit: '6mb' }),
    (req: StudentAuthedRequest, res: Response) => {
      const rawName = decodeURIComponent(req.header('x-filename') || 'avatar.jpg');
      const filename = path.basename(rawName) || 'avatar.jpg';
      const mimeType = (req.header('x-mime-type') || req.header('content-type') || '').toLowerCase();
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

      if (!buffer.length) {
        res.status(400).json({ error: 'Selected image is empty.' });
        return;
      }
      if (buffer.length > 5 * 1024 * 1024) {
        res.status(413).json({ error: 'Profile photo must be under 5 MB.' });
        return;
      }
      const cleanExt = path.extname(filename).toLowerCase();
      const isImage =
        mimeType.startsWith('image/') ||
        /\.(png|jpe?g|gif|webp|avif|bmp|heic)$/.test(cleanExt);
      if (!isImage) {
        res.status(400).json({ error: 'Only image files are allowed for profile photos.' });
        return;
      }
      const ext = path.extname(filename).replace(/[^a-zA-Z0-9.]/g, '') || '.jpg';
      const safeName = `${req.studentRecord!.id}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}${ext}`;
      const targetPath = path.resolve(AVATARS_DIR, safeName);
      if (!targetPath.startsWith(AVATARS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, buffer);
      res.status(201).json({ url: `/uploads/avatars/${safeName}` });
    },
  );

  app.use(express.json({ limit: '60mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Public site data (only published items & admin-approved public reviews without PII)
  app.get('/api/site', (_req: Request, res: Response) => {
    const data = readStore();
    const publicFeedbacks: PublicFeedbackItem[] = (data.feedbacks || [])
      .filter((f) => f.approvedForPublic === true)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((f) => ({
        id: f.id,
        fullName: f.fullName,
        rating: f.rating,
        suggestions: Array.isArray(f.suggestions) ? f.suggestions : undefined,
        feedback: f.feedback || '',
        approvedForPublic: true as const,
        createdAt: f.createdAt,
      }));

    res.json({
      coaching: data.coaching,
      socialLinks: data.socialLinks,
      teacher: data.teacher,
      gallery: data.gallery.filter((item) => item.published),
      learningHub: data.learningHub.filter((item) => item.published),
      dailyUpdates: sortDailyUpdatesByDate(
        (data.dailyUpdates || []).filter((item) => item.published),
      ),
      publicFeedbacks,
      appConfig: data.appConfig || DEFAULT_APP_SEO_CONFIG,
    });
  });

  // =========================================================================
  // Student Authentication, Security Setup, Account Recovery & Private Notes
  // =========================================================================

  // Live Duplicate Availability Check (Rate-limited, zero PII leakage)
  app.post('/api/student/check-availability', (req: Request, res: Response) => {
    const ip = getClientIpKey(req);
    const rate = checkRateLimitStatus(`avail:${ip}`, 40, 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        valid: false,
        available: false,
        retryAfterSeconds: rate.retryAfterSeconds,
        message: 'Too many validation requests. Please wait a moment.',
      });
      return;
    }
    recordRateLimitHit(`avail:${ip}`, 60 * 1000, 40);

    const { field, value } = (req.body || {}) as {
      field?: 'mobile' | 'email';
      value?: string;
    };

    const store = readStudentsStore();
    if (field === 'mobile') {
      const normalized = normalizeStudentMobile(value || '');
      if (!/^\d{10,15}$/.test(normalized)) {
        res.json({
          valid: false,
          available: false,
          message: 'Enter a valid 10 to 15 digit mobile number.',
        });
        return;
      }
      const taken = store.students.some((s) => s.mobile === normalized);
      res.json({
        valid: true,
        available: !taken,
        message: taken
          ? 'This mobile number is already registered.'
          : 'Mobile number is available.',
      });
      return;
    }

    if (field === 'email') {
      const normalized = normalizeEmailAddress(value || '');
      if (!isValidEmailAddress(normalized)) {
        res.json({
          valid: false,
          available: false,
          message: 'Enter a valid email address.',
        });
        return;
      }
      const taken = store.students.some(
        (s) => s.email && normalizeEmailAddress(s.email) === normalized,
      );
      res.json({
        valid: true,
        available: !taken,
        message: taken
          ? 'This email address is already registered.'
          : 'Email address is available.',
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported availability check field.' });
  });

  app.post('/api/student/register', async (req: Request, res: Response) => {
    const ip = getClientIpKey(req);
    const rate = checkRateLimitStatus(`reg:${ip}`, 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many registration attempts. Please try again in ${rate.retryAfterSeconds}s.`,
      });
      return;
    }

    const { name, mobile, email, classLevel, password, confirmPassword, deviceId, rememberMe } =
      (req.body || {}) as {
        name?: string;
        mobile?: string;
        email?: string;
        classLevel?: string;
        password?: string;
        confirmPassword?: string;
        deviceId?: string;
        rememberMe?: boolean;
      };

    const cleanName = (name || '').trim().slice(0, 120);
    const cleanClass = (classLevel || '').trim().slice(0, 60) || 'Class 12';
    const normalizedMobile = normalizeStudentMobile(mobile || '');
    const normalizedEmail = normalizeEmailAddress(email || '');
    const cleanPassword = password || '';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Please enter a valid full name (at least 2 characters).' });
      return;
    }
    if (!/^\d{10,15}$/.test(normalizedMobile)) {
      res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number.' });
      return;
    }
    if (email !== undefined && String(email).trim() !== '' && !isValidEmailAddress(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!normalizedEmail) {
      res.status(400).json({ error: 'Email address is required for student registration.' });
      return;
    }
    if (cleanPassword.length < 6 || cleanPassword.length > 128) {
      res.status(400).json({ error: 'Login password must be 6 to 128 characters.' });
      return;
    }
    if (confirmPassword !== undefined && confirmPassword !== cleanPassword) {
      res.status(400).json({ error: 'Login password and confirm password do not match.' });
      return;
    }

    recordRateLimitHit(`reg:${ip}`, 15 * 60 * 1000, 15);

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      if (store.students.some((s) => s.mobile === normalizedMobile)) {
        return {
          status: 409 as const,
          error: 'This mobile number is already registered. Please login instead.',
        };
      }
      if (
        normalizedEmail &&
        store.students.some((s) => s.email && normalizeEmailAddress(s.email) === normalizedEmail)
      ) {
        return {
          status: 409 as const,
          error: 'This email address is already registered. Please login instead.',
        };
      }

      const studentId = allocateNextUniqueStudentId(store);
      const nowIso = new Date().toISOString();
      const newStudent: StoredStudentRecord = {
        id: `stu-${crypto.randomUUID().slice(0, 10)}`,
        studentId,
        name: cleanName,
        classLevel: cleanClass,
        mobile: normalizedMobile,
        email: normalizedEmail,
        avatarId: 'scholar-blue',
        isActive: true,
        securitySetupCompleted: false,
        passwordVersion: 1,
        passwordHash: hashPasswordScrypt(cleanPassword),
        createdAt: nowIso,
        updatedAt: nowIso,
        lastLoginAt: nowIso,
      };

      store.students = [newStudent, ...store.students];
      appendAuditLog(store, {
        eventType: 'STUDENT_REGISTERED',
        actorRole: 'student',
        actorId: newStudent.studentId,
        identifierMasked: maskIdentifierForLog(normalizedMobile),
        success: true,
        detail: `Registered ${newStudent.studentId} (${cleanClass})`,
      });
      writeStudentsStore(store);

      const token = crypto.randomBytes(32).toString('hex');
      const cleanDeviceId = (deviceId || 'web-device-default').slice(0, 120);
      const rememberFlag = rememberMe !== false;
      const ttlMs = rememberFlag ? STUDENT_SESSION_TTL_REMEMBER_MS : STUDENT_SESSION_TTL_SHORT_MS;
      const sessions = readStudentSessions();
      sessions[token] = {
        token,
        studentDocId: newStudent.id,
        deviceId: cleanDeviceId,
        passwordVersion: 1,
        rememberMe: rememberFlag,
        createdAt: nowIso,
        expiresAt: new Date(Date.now() + ttlMs).toISOString(),
      };
      writeStudentSessions(sessions);

      const offlineGrant = signOfflineGrant(newStudent, cleanDeviceId);
      return {
        status: 201 as const,
        payload: {
          token,
          student: toPublicStudentProfile(newStudent),
          offlineGrant,
          requiresSecuritySetup: true,
        },
      };
    });

    if (outcome.status !== 201) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.status(201).json(outcome.payload);
  });

  // Post-Registration Security Setup (Case-Sensitive Security Password + 4 Security Questions)
  app.post('/api/student/security-setup', requireStudent, async (req: StudentAuthedRequest, res: Response) => {
    const body = (req.body || {}) as {
      securityPassword?: string;
      confirmSecurityPassword?: string;
      questions?: Array<{
        question?: string;
        answer?: string;
        isCustom?: boolean;
      }>;
    };

    const securityPassword = String(body.securityPassword || '');
    const confirmSecurityPassword = String(body.confirmSecurityPassword || '');
    const validation = validateSecurityPasswordCandidate(securityPassword, confirmSecurityPassword);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const incomingQuestions = Array.isArray(body.questions) ? body.questions : [];
    if (incomingQuestions.length !== 4) {
      res.status(400).json({ error: 'All 4 security questions and answers are required.' });
      return;
    }

    const preparedQuestions: StoredSecurityQuestionRecord[] = [];
    for (let i = 0; i < 4; i += 1) {
      const q = incomingQuestions[i];
      const template = FIXED_SECURITY_QUESTIONS[i];
      const isCustom = Boolean(template?.isCustom || q?.isCustom);
      const qText = (q?.question || (template ? template.questionHi : '')).trim().slice(0, 220);
      const normalizedAns = normalizeSecurityAnswer(q?.answer || '');

      if (qText.length < 4) {
        res.status(400).json({
          error: `Please provide a valid question text for Question ${i + 1}.`,
        });
        return;
      }
      if (!normalizedAns || normalizedAns.length < 1) {
        res.status(400).json({
          error: `Please enter an answer for Security Question ${i + 1}.`,
        });
        return;
      }

      preparedQuestions.push({
        question: qText,
        isCustom,
        answerHash: hashPasswordScrypt(normalizedAns),
      });
    }

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = store.students.findIndex((s) => s.id === req.studentRecord!.id);
      if (idx === -1) {
        return { status: 404 as const, error: 'Student account not found.' };
      }

      const current = store.students[idx];
      // Enforce strictly that Security Password != Login Password
      if (verifyPasswordScrypt(securityPassword, current.passwordHash)) {
        return {
          status: 400 as const,
          error: 'Security Password must be different from your Login Password.',
        };
      }

      const nowIso = new Date().toISOString();
      const updated: StoredStudentRecord = {
        ...current,
        securityPasswordHash: hashPasswordScrypt(securityPassword),
        securityQuestionsData: preparedQuestions,
        securitySetupCompleted: true,
        updatedAt: nowIso,
      };
      store.students[idx] = updated;
      appendAuditLog(store, {
        eventType: 'SECURITY_SETUP_COMPLETED',
        actorRole: 'student',
        actorId: updated.studentId,
        identifierMasked: maskIdentifierForLog(updated.mobile),
        success: true,
        detail: 'Completed Security Password and 4 Security Questions',
      });
      writeStudentsStore(store);

      return {
        status: 200 as const,
        student: toPublicStudentProfile(updated),
      };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json({ ok: true, student: outcome.student });
  });

  // Student Login via Mobile Number OR Email Address OR Student ID + Login Password
  app.post('/api/student/login', async (req: Request, res: Response) => {
    const ip = getClientIpKey(req);
    const { identifier, mobile, password, deviceId, rememberMe } = (req.body || {}) as {
      identifier?: string;
      mobile?: string;
      password?: string;
      deviceId?: string;
      rememberMe?: boolean;
    };

    const rawIdentifier = (identifier || mobile || '').trim();
    if (!rawIdentifier || !password) {
      res.status(400).json({
        error: 'Please enter your Mobile Number, Email, or Student ID along with your password.',
      });
      return;
    }

    const rateKey = `login:${ip}:${maskIdentifierForLog(rawIdentifier)}`;
    const rate = checkRateLimitStatus(rateKey, 6, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many failed login attempts. Please wait ${rate.retryAfterSeconds} seconds before trying again.`,
        retryAfterSeconds: rate.retryAfterSeconds,
      });
      return;
    }

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const student = findStudentByIdentifier(store.students, rawIdentifier);
      if (!student) {
        recordRateLimitHit(rateKey, 15 * 60 * 1000, 6);
        appendAuditLog(store, {
          eventType: 'STUDENT_LOGIN_FAILED',
          actorRole: 'anonymous',
          identifierMasked: maskIdentifierForLog(rawIdentifier),
          success: false,
          detail: 'Unknown account identifier',
        });
        writeStudentsStore(store);
        return {
          status: 401 as const,
          error: 'Invalid login credentials. Please check your details and try again.',
        };
      }

      if (!student.isActive) {
        appendAuditLog(store, {
          eventType: 'STUDENT_LOGIN_BLOCKED',
          actorRole: 'student',
          actorId: student.studentId,
          identifierMasked: maskIdentifierForLog(rawIdentifier),
          success: false,
          detail: 'Attempted login on suspended account',
        });
        writeStudentsStore(store);
        return {
          status: 403 as const,
          error:
            student.blockedReason ||
            'Your student account is currently suspended/deactivated. Please contact Coaching Admin.',
        };
      }

      if (!verifyPasswordScrypt(password, student.passwordHash)) {
        recordRateLimitHit(rateKey, 15 * 60 * 1000, 6);
        appendAuditLog(store, {
          eventType: 'STUDENT_LOGIN_FAILED',
          actorRole: 'student',
          actorId: student.studentId,
          identifierMasked: maskIdentifierForLog(rawIdentifier),
          success: false,
          detail: 'Wrong login password',
        });
        writeStudentsStore(store);
        return {
          status: 401 as const,
          error: 'Invalid login credentials. Please check your details and try again.',
        };
      }

      clearRateLimitKey(rateKey);
      const nowIso = new Date().toISOString();
      const idx = store.students.findIndex((s) => s.id === student.id);
      if (idx !== -1) {
        store.students[idx] = { ...student, lastLoginAt: nowIso };
      }
      appendAuditLog(store, {
        eventType: 'STUDENT_LOGIN_SUCCESS',
        actorRole: 'student',
        actorId: student.studentId,
        identifierMasked: maskIdentifierForLog(rawIdentifier),
        success: true,
      });
      writeStudentsStore(store);

      const token = crypto.randomBytes(32).toString('hex');
      const cleanDeviceId = (deviceId || 'web-device-default').slice(0, 120);
      const rememberFlag = rememberMe !== false;
      const ttlMs = rememberFlag ? STUDENT_SESSION_TTL_REMEMBER_MS : STUDENT_SESSION_TTL_SHORT_MS;
      const sessions = readStudentSessions();
      sessions[token] = {
        token,
        studentDocId: student.id,
        deviceId: cleanDeviceId,
        passwordVersion: Number(student.passwordVersion || 1),
        rememberMe: rememberFlag,
        createdAt: nowIso,
        expiresAt: new Date(Date.now() + ttlMs).toISOString(),
      };
      writeStudentSessions(sessions);

      const offlineGrant = signOfflineGrant(student, cleanDeviceId);
      const publicProfile = toPublicStudentProfile(
        idx !== -1 ? store.students[idx] : student,
      );
      return {
        status: 200 as const,
        payload: {
          token,
          student: publicProfile,
          offlineGrant,
          requiresSecuritySetup: !publicProfile.securitySetupCompleted,
        },
      };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.payload);
  });

  app.post('/api/student/verify-session', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      token?: string;
      deviceId?: string;
      offlineGrant?: Partial<OfflineSessionGrantPayload>;
    };
    const token = (req.header('x-student-token') || body.token || '').trim();
    const cleanDeviceId = (body.deviceId || 'web-device-default').slice(0, 120);
    const sessions = readStudentSessions();
    const store = readStudentsStore();

    let student: StoredStudentRecord | undefined;
    let activeToken = token;

    if (token && sessions[token] && Date.parse(sessions[token].expiresAt) > Date.now()) {
      const sess = sessions[token];
      const candidate = store.students.find((s) => s.id === sess.studentDocId);
      if (
        candidate &&
        candidate.isActive &&
        Number(candidate.passwordVersion || 1) === sess.passwordVersion
      ) {
        student = candidate;
      }
    }

    if (!student && body.offlineGrant && verifyOfflineGrantSignature(body.offlineGrant, cleanDeviceId)) {
      const candidate = store.students.find((s) => s.id === body.offlineGrant!.studentDocId);
      if (
        candidate &&
        candidate.isActive &&
        Number(candidate.passwordVersion || 1) === body.offlineGrant.passwordVersion
      ) {
        student = candidate;
        if (!activeToken || !sessions[activeToken]) {
          activeToken = crypto.randomBytes(32).toString('hex');
          sessions[activeToken] = {
            token: activeToken,
            studentDocId: candidate.id,
            deviceId: cleanDeviceId,
            passwordVersion: Number(candidate.passwordVersion || 1),
            rememberMe: true,
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + STUDENT_SESSION_TTL_REMEMBER_MS).toISOString(),
          };
          writeStudentSessions(sessions);
        }
      }
    }

    if (!student) {
      if (token && sessions[token]) {
        delete sessions[token];
        writeStudentSessions(sessions);
      }
      res.status(401).json({
        valid: false,
        error: 'Session expired or credentials updated. Please sign in again.',
      });
      return;
    }

    const offlineGrant = signOfflineGrant(student, cleanDeviceId);
    res.json({
      valid: true,
      token: activeToken,
      student: toPublicStudentProfile(student),
      offlineGrant,
    });
  });

  app.post('/api/student/logout', (req: Request, res: Response) => {
    const token = (req.header('x-student-token') || '').trim();
    if (token) {
      const sessions = readStudentSessions();
      if (sessions[token]) {
        delete sessions[token];
        writeStudentSessions(sessions);
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/student/me', requireStudent, (req: StudentAuthedRequest, res: Response) => {
    res.json({ student: toPublicStudentProfile(req.studentRecord!) });
  });

  app.put('/api/student/profile', requireStudent, async (req: StudentAuthedRequest, res: Response) => {
    const body = (req.body || {}) as {
      name?: string;
      classLevel?: string;
      avatarId?: string;
      photoUrl?: string;
    };

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = store.students.findIndex((s) => s.id === req.studentRecord!.id);
      if (idx === -1) {
        return { status: 404 as const, error: 'Student account not found.' };
      }

      const current = store.students[idx];
      const nextName = body.name !== undefined ? body.name.trim().slice(0, 120) : current.name;
      if (!nextName || nextName.length < 2) {
        return { status: 400 as const, error: 'Name must be at least 2 characters.' };
      }

      const nextClass =
        body.classLevel !== undefined
          ? body.classLevel.trim().slice(0, 60)
          : current.classLevel;

      const nextAvatarId =
        body.avatarId !== undefined ? body.avatarId.trim().slice(0, 60) || undefined : current.avatarId;

      const rawPhoto = body.photoUrl !== undefined ? body.photoUrl.trim() : current.photoUrl || '';
      const nextPhoto = rawPhoto ? normalizeSafeMediaOrExternalUrl(rawPhoto) : undefined;

      const updated: StoredStudentRecord = {
        ...current,
        name: nextName,
        classLevel: nextClass,
        avatarId: nextAvatarId,
        photoUrl: nextPhoto,
        updatedAt: new Date().toISOString(),
      };

      store.students[idx] = updated;
      writeStudentsStore(store);
      return { status: 200 as const, student: toPublicStudentProfile(updated) };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ student: outcome.student });
  });

  app.post('/api/student/change-password', requireStudent, async (req: StudentAuthedRequest, res: Response) => {
    const { currentPassword, newPassword, deviceId } = (req.body || {}) as {
      currentPassword?: string;
      newPassword?: string;
      deviceId?: string;
    };

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be 6–128 characters.' });
      return;
    }

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = store.students.findIndex((s) => s.id === req.studentRecord!.id);
      if (idx === -1) {
        return { status: 404 as const, error: 'Student account not found.' };
      }

      const current = store.students[idx];
      if (!verifyPasswordScrypt(currentPassword, current.passwordHash)) {
        return { status: 401 as const, error: 'Current password is incorrect.' };
      }

      const nextVersion = Number(current.passwordVersion || 1) + 1;
      const updated: StoredStudentRecord = {
        ...current,
        passwordHash: hashPasswordScrypt(newPassword),
        passwordVersion: nextVersion,
        updatedAt: new Date().toISOString(),
      };

      store.students[idx] = updated;
      appendAuditLog(store, {
        eventType: 'STUDENT_PASSWORD_CHANGED',
        actorRole: 'student',
        actorId: updated.studentId,
        success: true,
      });
      writeStudentsStore(store);

      const currentToken = req.header('x-student-token') || '';
      const sessions = readStudentSessions();
      if (currentToken && sessions[currentToken]) {
        sessions[currentToken].passwordVersion = nextVersion;
        writeStudentSessions(sessions);
      }
      revokeSessionsForStudent(updated.id, currentToken);

      const cleanDeviceId = (deviceId || req.studentSession?.deviceId || 'web-device-default').slice(0, 120);
      const offlineGrant = signOfflineGrant(updated, cleanDeviceId);
      return {
        status: 200 as const,
        student: toPublicStudentProfile(updated),
        offlineGrant,
      };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({
      ok: true,
      student: outcome.student,
      offlineGrant: outcome.offlineGrant,
    });
  });

  // =========================================================================
  // 4-Step Self-Service Student Account Recovery
  // =========================================================================

  // Step 1: Identify account via Mobile Number, Email, or Student ID
  app.post('/api/student/recovery/identify', (req: Request, res: Response) => {
    const ip = getClientIpKey(req);
    const rate = checkRateLimitStatus(`rec-id:${ip}`, 12, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many recovery attempts. Please try again in ${rate.retryAfterSeconds} seconds.`,
      });
      return;
    }

    const { identifier } = (req.body || {}) as { identifier?: string };
    const clean = (identifier || '').trim();
    if (!clean) {
      res.status(400).json({ error: 'Please enter your Mobile Number, Email, or Student ID.' });
      return;
    }

    recordRateLimitHit(`rec-id:${ip}`, 15 * 60 * 1000, 12);
    const store = readStudentsStore();
    const student = findStudentByIdentifier(store.students, clean);
    if (!student) {
      res.status(404).json({
        error: 'No student account found with these details. Or submit a recovery request to Admin.',
      });
      return;
    }

    if (!student.isActive) {
      res.status(403).json({
        error: 'This account is suspended. Please contact Coaching Admin.',
      });
      return;
    }

    if (
      !student.securitySetupCompleted ||
      !student.securityPasswordHash ||
      !Array.isArray(student.securityQuestionsData) ||
      student.securityQuestionsData.length !== 4
    ) {
      res.status(400).json({
        code: 'SECURITY_SETUP_INCOMPLETE',
        error:
          'Self-service Security Setup was not completed for this account. Please submit an Account Recovery Request to Admin.',
      });
      return;
    }

    const recoveryToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    recoveryFlows.set(recoveryToken, {
      recoveryToken,
      studentDocId: student.id,
      studentId: student.studentId,
      stage: 'need_security_password',
      questionIndex: 0,
      createdAtMs: now,
      expiresAtMs: now + RECOVERY_FLOW_TTL_MS,
    });

    res.json({
      ok: true,
      recoveryToken,
      studentId: student.studentId,
      maskedName: maskStudentNameHint(student.name),
    });
  });

  // Step 2: Verify case-sensitive Security Password
  app.post('/api/student/recovery/verify-security-password', (req: Request, res: Response) => {
    const ip = getClientIpKey(req);
    const { recoveryToken, securityPassword } = (req.body || {}) as {
      recoveryToken?: string;
      securityPassword?: string;
    };

    if (!recoveryToken || !securityPassword) {
      res.status(400).json({ error: 'Recovery session and Security Password are required.' });
      return;
    }

    const flow = recoveryFlows.get(recoveryToken);
    if (!flow || flow.expiresAtMs <= Date.now()) {
      recoveryFlows.delete(recoveryToken);
      res.status(401).json({ error: 'Recovery session expired. Please start again.' });
      return;
    }

    const rateKey = `rec-sp:${ip}:${flow.studentDocId}`;
    const rate = checkRateLimitStatus(rateKey, 5, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many wrong Security Password attempts. Wait ${rate.retryAfterSeconds}s or request Admin help.`,
      });
      return;
    }

    const store = readStudentsStore();
    const student = store.students.find((s) => s.id === flow.studentDocId);
    if (!student || !student.securityPasswordHash || !student.securityQuestionsData?.length) {
      res.status(404).json({ error: 'Student account security details not found.' });
      return;
    }

    if (!verifyPasswordScrypt(securityPassword, student.securityPasswordHash)) {
      recordRateLimitHit(rateKey, 15 * 60 * 1000, 5);
      appendAuditLog(store, {
        eventType: 'RECOVERY_SECURITY_PASSWORD_FAILED',
        actorRole: 'anonymous',
        actorId: student.studentId,
        success: false,
      });
      writeStudentsStore(store);
      res.status(401).json({ error: 'Incorrect Security Password. Note: it is case-sensitive.' });
      return;
    }

    clearRateLimitKey(rateKey);
    flow.stage = 'need_questions';
    flow.questionIndex = 0;
    recoveryFlows.set(recoveryToken, flow);

    res.json({
      ok: true,
      totalQuestions: 4,
      currentIndex: 0,
      question: student.securityQuestionsData[0].question,
    });
  });

  // Step 3: Verify 4 Security Questions sequentially (1-by-1)
  app.post('/api/student/recovery/verify-question', (req: Request, res: Response) => {
    const ip = getClientIpKey(req);
    const { recoveryToken, questionIndex, answer } = (req.body || {}) as {
      recoveryToken?: string;
      questionIndex?: number;
      answer?: string;
    };

    if (!recoveryToken || typeof questionIndex !== 'number' || !answer) {
      res.status(400).json({ error: 'Please enter your answer to continue.' });
      return;
    }

    const flow = recoveryFlows.get(recoveryToken);
    if (!flow || flow.expiresAtMs <= Date.now()) {
      recoveryFlows.delete(recoveryToken);
      res.status(401).json({ error: 'Recovery session expired. Please restart recovery.' });
      return;
    }
    if (flow.stage !== 'need_questions' || questionIndex !== flow.questionIndex) {
      res.status(400).json({ error: 'Please answer security questions in order.' });
      return;
    }

    const rateKey = `rec-sq:${ip}:${flow.studentDocId}`;
    const rate = checkRateLimitStatus(rateKey, 8, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many wrong security answers. Wait ${rate.retryAfterSeconds}s or send an Admin Recovery Request.`,
      });
      return;
    }

    const store = readStudentsStore();
    const student = store.students.find((s) => s.id === flow.studentDocId);
    const qRecord = student?.securityQuestionsData?.[questionIndex];
    if (!student || !qRecord) {
      res.status(404).json({ error: 'Security question data unavailable.' });
      return;
    }

    const normalizedAnswer = normalizeSecurityAnswer(answer);
    if (!verifyPasswordScrypt(normalizedAnswer, qRecord.answerHash)) {
      recordRateLimitHit(rateKey, 15 * 60 * 1000, 8);
      appendAuditLog(store, {
        eventType: 'RECOVERY_QUESTION_FAILED',
        actorRole: 'anonymous',
        actorId: student.studentId,
        success: false,
        detail: `Failed question ${questionIndex + 1} of 4`,
      });
      writeStudentsStore(store);
      res.status(401).json({
        error: 'आपका उत्तर सही नहीं है। कृपया दोबारा जाँचें। (Your answer is incorrect. Please check again.)',
      });
      return;
    }

    clearRateLimitKey(rateKey);
    const nextIndex = questionIndex + 1;
    if (nextIndex < 4) {
      flow.questionIndex = nextIndex;
      recoveryFlows.set(recoveryToken, flow);
      res.json({
        ok: true,
        verifiedCount: nextIndex,
        completed: false,
        nextIndex,
        nextQuestion: student.securityQuestionsData![nextIndex].question,
      });
      return;
    }

    const resetToken = crypto.randomBytes(24).toString('hex');
    flow.stage = 'ready_reset';
    flow.questionIndex = 4;
    flow.resetToken = resetToken;
    recoveryFlows.set(recoveryToken, flow);

    res.json({
      ok: true,
      verifiedCount: 4,
      completed: true,
      resetToken,
    });
  });

  // Step 4: Set New Login Password after all 4 Security Questions pass (never auto-logins!)
  app.post('/api/student/recovery/reset-password', async (req: Request, res: Response) => {
    const { recoveryToken, resetToken, newPassword, confirmPassword } = (req.body || {}) as {
      recoveryToken?: string;
      resetToken?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    if (!recoveryToken || !resetToken || !newPassword || !confirmPassword) {
      res.status(400).json({ error: 'All fields are required to reset your Login Password.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New Login Password must be 6 to 128 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New Password and Confirm Password do not match.' });
      return;
    }

    const flow = recoveryFlows.get(recoveryToken);
    if (
      !flow ||
      flow.expiresAtMs <= Date.now() ||
      flow.stage !== 'ready_reset' ||
      !flow.resetToken ||
      flow.resetToken !== resetToken
    ) {
      res.status(401).json({ error: 'Invalid or expired password reset authorization.' });
      return;
    }

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = store.students.findIndex((s) => s.id === flow.studentDocId);
      if (idx === -1) {
        return { status: 404 as const, error: 'Student account not found.' };
      }

      const current = store.students[idx];
      const nextVersion = Number(current.passwordVersion || 1) + 1;
      const updated: StoredStudentRecord = {
        ...current,
        passwordHash: hashPasswordScrypt(newPassword),
        passwordVersion: nextVersion,
        updatedAt: new Date().toISOString(),
      };
      store.students[idx] = updated;
      appendAuditLog(store, {
        eventType: 'PASSWORD_RECOVERED_SELF_SERVICE',
        actorRole: 'student',
        actorId: updated.studentId,
        success: true,
      });
      writeStudentsStore(store);

      // Single-use token cleanup & revoke all old sessions across devices
      recoveryFlows.delete(recoveryToken);
      revokeSessionsForStudent(updated.id);

      return { status: 200 as const, studentId: updated.studentId };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json({
      ok: true,
      studentId: outcome.studentId,
      message:
        'Your Login Password has been reset successfully. Please log in with your new password.',
    });
  });

  // Forgot Security Details / Admin Recovery Request Submission
  const handleAdminRecoveryRequestSubmit = async (req: Request, res: Response) => {
    const ip = getClientIpKey(req);
    const rate = checkRateLimitStatus(`rec-admin:${ip}`, 8, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many requests. Please try again in ${rate.retryAfterSeconds}s.`,
      });
      return;
    }

    const { identifier, mobile, email, studentId, requestType, note } = (req.body || {}) as {
      identifier?: string;
      mobile?: string;
      email?: string;
      studentId?: string;
      requestType?: 'password_reset' | 'security_recovery';
      note?: string;
    };

    const normalizedMobile = normalizeStudentMobile(mobile || '');
    const normalizedEmail = normalizeEmailAddress(email || '');
    const cleanStudentId = normalizeStudentIdCode(studentId || '');
    const cleanIdentifier = (identifier || cleanStudentId || normalizedMobile || normalizedEmail).trim();

    if (!cleanIdentifier) {
      res.status(400).json({
        error: 'Please enter your Mobile Number, Email Address, or Student ID.',
      });
      return;
    }

    recordRateLimitHit(`rec-admin:${ip}`, 15 * 60 * 1000, 8);

    await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const matched =
        findStudentByIdentifier(store.students, cleanIdentifier) ||
        (normalizedMobile ? store.students.find((s) => s.mobile === normalizedMobile) : undefined) ||
        (normalizedEmail
          ? store.students.find((s) => s.email && normalizeEmailAddress(s.email) === normalizedEmail)
          : undefined);

      const reqItem: AccountRecoveryRequest = {
        id: `pwr-${crypto.randomUUID().slice(0, 10)}`,
        studentId: matched ? matched.studentId : cleanStudentId || cleanIdentifier.slice(0, 60),
        studentDocId: matched?.id,
        studentName: matched?.name,
        mobile: matched?.mobile || normalizedMobile || '',
        email: matched?.email || (normalizedEmail || undefined),
        identifier: cleanIdentifier.slice(0, 120),
        requestType: requestType === 'security_recovery' ? 'security_recovery' : 'password_reset',
        note: (note || '').trim().slice(0, 280) || undefined,
        status: 'pending',
        requestedAt: new Date().toISOString(),
      };

      store.passwordResetRequests = [reqItem, ...(store.passwordResetRequests || [])].slice(0, 250);
      appendAuditLog(store, {
        eventType: 'ADMIN_RECOVERY_REQUEST_SUBMITTED',
        actorRole: 'anonymous',
        actorId: matched?.studentId,
        identifierMasked: maskIdentifierForLog(cleanIdentifier),
        success: true,
        detail: reqItem.requestType,
      });
      writeStudentsStore(store);
    });

    res.status(201).json({
      ok: true,
      message:
        'Your Account Recovery Request has been sent to the Admin Panel. Please contact Coaching Admin / Surendra Sir for verification.',
    });
  };

  app.post('/api/student/recovery/request-admin', handleAdminRecoveryRequestSubmit);
  app.post('/api/student/forgot-password', handleAdminRecoveryRequestSubmit);

  // Per-Student Isolated Private Self Notes
  app.get('/api/student/notes', requireStudent, (req: StudentAuthedRequest, res: Response) => {
    const store = readStudentsStore();
    const notes = store.notesByStudent[req.studentRecord!.id] || [];
    res.json({ notes });
  });

  app.put('/api/student/notes/:noteId', requireStudent, (req: StudentAuthedRequest, res: Response) => {
    const { noteId } = req.params;
    const body = (req.body || {}) as Partial<SelfNoteDocument>;
    if (!noteId || noteId.length > 120) {
      res.status(400).json({ error: 'Invalid note ID.' });
      return;
    }

    const store = readStudentsStore();
    const existingList = store.notesByStudent[req.studentRecord!.id] || [];
    const nowIso = new Date().toISOString();
    const savedNote: SelfNoteDocument = {
      ...(body as SelfNoteDocument),
      id: noteId,
      title: String(body.title || 'Untitled Note').slice(0, 200),
      content: String(body.content || ''),
      createdAt: body.createdAt || nowIso,
      updatedAt: body.updatedAt || nowIso,
      syncStatus: 'synced',
      lastSyncedAt: nowIso,
    };

    const nextList = [savedNote, ...existingList.filter((n) => n.id !== noteId)].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
    store.notesByStudent[req.studentRecord!.id] = nextList;
    writeStudentsStore(store);
    res.json({ note: savedNote });
  });

  app.delete('/api/student/notes/:noteId', requireStudent, (req: StudentAuthedRequest, res: Response) => {
    const { noteId } = req.params;
    const store = readStudentsStore();
    const existingList = store.notesByStudent[req.studentRecord!.id] || [];
    store.notesByStudent[req.studentRecord!.id] = existingList.filter((n) => n.id !== noteId);
    writeStudentsStore(store);
    res.json({ ok: true });
  });

  // Public User Rating & Feedback submission (name + 1-5 rating required; optional suggestions/email/comment)
  app.post('/api/feedback', (req: Request, res: Response) => {
    const body = req.body as {
      id?: string;
      fullName?: string;
      email?: string;
      rating?: unknown;
      suggestions?: string[];
      feedback?: string;
    };

    const validation = validateFeedbackInput(body);
    if (!validation.valid || !validation.rating) {
      res.status(400).json({ error: validation.error || 'Please enter your name and star rating.' });
      return;
    }

    const store = readStore();
    const existingFeedbacks = store.feedbacks || [];
    if (
      validation.normalizedEmail &&
      hasDuplicateFeedbackEmail(existingFeedbacks, validation.normalizedEmail)
    ) {
      res.status(409).json({
        error:
          'Feedback and rating have already been submitted with this email address.',
      });
      return;
    }

    const emailHash = validation.normalizedEmail
      ? crypto
          .createHash('sha256')
          .update(validation.normalizedEmail)
          .digest('hex')
      : undefined;

    const cleanId =
      body.id && /^[a-zA-Z0-9_-]{3,80}$/.test(body.id)
        ? body.id
        : emailHash || `fb-${crypto.randomUUID().slice(0, 16)}`;

    const item: FeedbackRatingItem = {
      id: cleanId,
      fullName: body.fullName!.trim(),
      ...(validation.normalizedEmail && emailHash
        ? { email: validation.normalizedEmail, emailHash }
        : {}),
      rating: validation.rating,
      suggestions: validation.suggestions || [],
      feedback: (body.feedback || '').trim(),
      approvedForPublic: false,
      createdAt: new Date().toISOString(),
    };

    store.feedbacks = [item, ...existingFeedbacks];
    writeStore(store);
    res.status(201).json({ ok: true, id: item.id, createdAt: item.createdAt });
  });

  // Admin Login Verification (with progressive lockout + audit logs)
  app.post('/api/admin/login', async (req: Request, res: Response) => {
    if (!isAdminPasscodeConfigured()) {
      res.status(503).json({
        error: 'Admin passcode is not configured on the server. Set ADMIN_PASSCODE environment variable.',
      });
      return;
    }

    const ip = getClientIpKey(req);
    const rateKey = `admin-login:${ip}`;
    const rate = checkRateLimitStatus(rateKey, 5, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many failed admin login attempts. Locked for ${rate.retryAfterSeconds}s.`,
        retryAfterSeconds: rate.retryAfterSeconds,
      });
      return;
    }

    const { passcode } = req.body as { passcode?: string };
    if (!passcode || !verifyAdminPasscode(passcode)) {
      recordRateLimitHit(rateKey, 15 * 60 * 1000, 5);
      await withStudentsStoreLock(() => {
        const store = readStudentsStore();
        appendAuditLog(store, {
          eventType: 'ADMIN_LOGIN_FAILED',
          actorRole: 'anonymous',
          identifierMasked: ip,
          success: false,
          detail: 'Incorrect admin passcode attempt',
        });
        writeStudentsStore(store);
      });
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }

    clearRateLimitKey(rateKey);
    const token = crypto.randomBytes(32).toString('hex');
    adminSessions.add(token);
    await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      appendAuditLog(store, {
        eventType: 'ADMIN_LOGIN_SUCCESS',
        actorRole: 'admin',
        actorId: 'admin',
        success: true,
      });
      writeStudentsStore(store);
    });
    res.json({ ok: true, token });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = req.header('x-admin-token') || '';
    if (token) {
      adminSessions.delete(token);
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/change-password', requireAdmin, async (req: Request, res: Response) => {
    const { currentPasscode, newPasscode } = (req.body || {}) as {
      currentPasscode?: string;
      newPasscode?: string;
    };
    if (!currentPasscode || !newPasscode) {
      res.status(400).json({ error: 'Current and new admin passcodes are required.' });
      return;
    }
    if (newPasscode.length < 6 || newPasscode.length > 128) {
      res.status(400).json({ error: 'New admin passcode must be 6 to 128 characters.' });
      return;
    }
    if (!verifyAdminPasscode(currentPasscode)) {
      res.status(401).json({ error: 'Current admin passcode is incorrect.' });
      return;
    }

    const currentToken = req.header('x-admin-token') || '';
    await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      store.adminCredentials = {
        passcodeHash: hashPasswordScrypt(newPasscode),
        updatedAt: new Date().toISOString(),
      };
      appendAuditLog(store, {
        eventType: 'ADMIN_PASSCODE_CHANGED',
        actorRole: 'admin',
        actorId: 'admin',
        success: true,
      });
      writeStudentsStore(store);
    });

    for (const tok of Array.from(adminSessions)) {
      if (tok !== currentToken) {
        adminSessions.delete(tok);
      }
    }

    res.json({ ok: true, message: 'Admin passcode updated securely.' });
  });

  app.get('/api/admin/dashboard-stats', requireAdmin, (_req: Request, res: Response) => {
    const store = readStudentsStore();
    res.json({
      stats: computeAdminDashboardStats(store),
      auditLogs: (store.auditLogs || []).slice(0, 80),
      recoveryRequests: store.passwordResetRequests || [],
    });
  });

  // Admin Full Data
  app.get('/api/admin/data', requireAdmin, (_req: Request, res: Response) => {
    res.json(readStore());
  });

  // Update Coaching Info + Google Maps + Social Links
  app.put('/api/admin/coaching', requireAdmin, (req: Request, res: Response) => {
    const { coaching, socialLinks } = req.body as {
      coaching?: Partial<CoachingInfo>;
      socialLinks?: Partial<SocialLinks>;
    };

    const store = readStore();
    const rawHeroUrl =
      coaching?.heroMediaUrl !== undefined ? coaching.heroMediaUrl.trim() : store.coaching.heroMediaUrl;
    const nextHeroUrl = rawHeroUrl ? normalizeSafeMediaOrExternalUrl(rawHeroUrl) : '';

    const nextFeatures = Array.isArray(coaching?.features)
      ? coaching.features
          .map((f) => String(f || '').trim().slice(0, 240))
          .filter(Boolean)
          .slice(0, 30)
      : store.coaching.features || [];

    const nextCoaching: CoachingInfo = {
      ...store.coaching,
      ...(coaching || {}),
      features: nextFeatures,
      heroMediaUrl: nextHeroUrl,
      heroMediaType:
        coaching?.heroMediaType === 'video' || isVideoFileOrUrl(nextHeroUrl || '')
          ? 'video'
          : 'image',
      heroCaptionTitle:
        coaching?.heroCaptionTitle !== undefined
          ? coaching.heroCaptionTitle.trim().slice(0, 160)
          : store.coaching.heroCaptionTitle,
      heroCaptionText:
        coaching?.heroCaptionText !== undefined
          ? coaching.heroCaptionText.trim().slice(0, 500)
          : store.coaching.heroCaptionText,
      googleMapsUrl: normalizeExternalUrl(coaching?.googleMapsUrl ?? store.coaching.googleMapsUrl),
    };
    const nextSocial: SocialLinks = {
      whatsapp: normalizeWhatsAppUrl(socialLinks?.whatsapp ?? store.socialLinks.whatsapp),
      instagram: normalizeExternalUrl(socialLinks?.instagram ?? store.socialLinks.instagram),
      facebook: normalizeExternalUrl(socialLinks?.facebook ?? store.socialLinks.facebook),
      youtube: normalizeExternalUrl(socialLinks?.youtube ?? store.socialLinks.youtube),
    };

    const validation = validateCoachingInfo(nextCoaching, nextSocial);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    store.coaching = nextCoaching;
    store.socialLinks = nextSocial;
    writeStore(store);
    res.json({ coaching: store.coaching, socialLinks: store.socialLinks });
  });

  // Update Teacher Profile
  app.put('/api/admin/teacher', requireAdmin, (req: Request, res: Response) => {
    const incoming = req.body as Partial<TeacherProfile>;
    const store = readStore();
    const nextTeacher: TeacherProfile = {
      ...store.teacher,
      ...incoming,
      photoUrl:
        incoming.photoUrl !== undefined
          ? incoming.photoUrl.trim()
            ? normalizeSafeMediaOrExternalUrl(incoming.photoUrl)
            : ''
          : store.teacher.photoUrl,
      photoCaption:
        incoming.photoCaption !== undefined
          ? incoming.photoCaption.trim().slice(0, 500)
          : store.teacher.photoCaption,
      skills: Array.isArray(incoming.skills)
        ? incoming.skills.map((s) => s.trim()).filter(Boolean)
        : store.teacher.skills,
      subjectsTaught: Array.isArray(incoming.subjectsTaught)
        ? incoming.subjectsTaught.map((s) => s.trim()).filter(Boolean)
        : store.teacher.subjectsTaught,
    };

    const validation = validateTeacherProfile(nextTeacher);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    store.teacher = nextTeacher;
    writeStore(store);
    res.json({ teacher: store.teacher });
  });

  // Restore / Merge Backup Data (non-destructive merge keeps previous items intact)
  app.post('/api/admin/restore', requireAdmin, (req: Request, res: Response) => {
    const { data, mode } = req.body as {
      data?: Partial<SiteData>;
      mode?: 'merge' | 'replace';
    };

    if (!data || typeof data !== 'object') {
      res.status(400).json({ error: 'Invalid backup file format.' });
      return;
    }

    const current = readStore();
    const nextStore: SiteData =
      mode === 'replace'
        ? mergeSiteDataPreserveExisting(DEFAULT_SITE_DATA, data)
        : mergeSiteDataPreserveExisting(current, data);

    const coachingCheck = validateCoachingInfo(nextStore.coaching, nextStore.socialLinks);
    if (!coachingCheck.valid) {
      res.status(400).json({ error: coachingCheck.error });
      return;
    }
    const teacherCheck = validateTeacherProfile(nextStore.teacher);
    if (!teacherCheck.valid) {
      res.status(400).json({ error: teacherCheck.error });
      return;
    }

    writeStore(nextStore);
    res.json({ ok: true, data: nextStore });
  });

  // File Upload Endpoint (Base64 fallback for Photos, Videos & PDFs)
  app.post('/api/admin/upload', requireAdmin, (req: Request, res: Response) => {
    const { filename, mimeType, dataBase64 } = req.body as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };

    if (!filename || !dataBase64) {
      res.status(400).json({ error: 'Missing file upload fields.' });
      return;
    }

    if (!isSupportedMediaUpload(filename, mimeType || '')) {
      res.status(400).json({ error: 'Only image, video, and PDF files are allowed.' });
      return;
    }

    const base64Clean = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length > 50 * 1024 * 1024) {
      res.status(400).json({ error: 'Uploaded file must be under 50 MB for base64 upload.' });
      return;
    }

    const ext = path.extname(filename).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
    const safeName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, safeName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${safeName}`, filename });
  });

  // Gallery CRUD
  app.post('/api/admin/gallery', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<GalleryItem>;
    const validation = validateGalleryInput(body);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const rawMediaUrl = body.mediaUrl!.trim();
    const resolvedMediaType: GalleryItem['mediaType'] =
      body.mediaType === 'pdf' || body.category === 'pdfs' || isPdfFileOrUrl(rawMediaUrl)
        ? 'pdf'
        : body.mediaType === 'video' ||
            body.category === 'videos' ||
            isVideoFileOrUrl(rawMediaUrl) ||
            Boolean(getYouTubeEmbedUrl(rawMediaUrl))
          ? 'video'
          : 'image';

    const store = readStore();
    const item: GalleryItem = {
      id: `gal-${crypto.randomUUID().slice(0, 8)}`,
      title: body.title!.trim(),
      caption: (body.caption || '').trim(),
      category: body.category!,
      mediaType: resolvedMediaType,
      mediaUrl: rawMediaUrl,
      thumbnailUrl: body.thumbnailUrl?.trim() || undefined,
      classLevel: body.classLevel?.trim() || undefined,
      subject: body.subject?.trim() || undefined,
      chapter: body.chapter?.trim() || undefined,
      topic: body.topic?.trim() || undefined,
      published: body.published ?? true,
      createdAt: new Date().toISOString(),
    };

    store.gallery = [item, ...store.gallery];
    writeStore(store);
    res.status(201).json({ item });
  });

  app.put('/api/admin/gallery/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body as Partial<GalleryItem>;
    const store = readStore();
    const idx = store.gallery.findIndex((g) => g.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Gallery item not found.' });
      return;
    }

    const nextCategory = body.category ?? store.gallery[idx].category;
    const nextMediaUrl = (body.mediaUrl ?? store.gallery[idx].mediaUrl).trim();
    const resolvedMediaType: GalleryItem['mediaType'] =
      body.mediaType === 'pdf' || nextCategory === 'pdfs' || isPdfFileOrUrl(nextMediaUrl)
        ? 'pdf'
        : body.mediaType === 'video' ||
            nextCategory === 'videos' ||
            isVideoFileOrUrl(nextMediaUrl) ||
            Boolean(getYouTubeEmbedUrl(nextMediaUrl))
          ? 'video'
          : 'image';

    const updated: GalleryItem = {
      ...store.gallery[idx],
      ...body,
      id,
      category: nextCategory,
      mediaType: resolvedMediaType,
      title: (body.title ?? store.gallery[idx].title).trim(),
      caption: (body.caption ?? store.gallery[idx].caption).trim(),
      mediaUrl: nextMediaUrl,
      classLevel:
        body.classLevel !== undefined
          ? body.classLevel.trim() || undefined
          : store.gallery[idx].classLevel,
      subject:
        body.subject !== undefined
          ? body.subject.trim() || undefined
          : store.gallery[idx].subject,
      chapter:
        body.chapter !== undefined
          ? body.chapter.trim() || undefined
          : store.gallery[idx].chapter,
      topic:
        body.topic !== undefined
          ? body.topic.trim() || undefined
          : store.gallery[idx].topic,
    };

    const validation = validateGalleryInput(updated);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    store.gallery[idx] = updated;
    writeStore(store);
    res.json({ item: updated });
  });

  app.delete('/api/admin/gallery/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const store = readStore();
    const nextGallery = store.gallery.filter((g) => g.id !== id);
    if (nextGallery.length === store.gallery.length) {
      res.status(404).json({ error: 'Gallery item not found.' });
      return;
    }
    store.gallery = nextGallery;
    writeStore(store);
    res.json({ ok: true });
  });

  // Learning Hub CRUD
  app.post('/api/admin/hub', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<LearningResource>;
    const validation = validateLearningResourceInput(body);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const cleanPdfUrl = body.pdfUrl?.trim() || undefined;
    const cleanPdfName = body.pdfName?.trim() || undefined;
    const resolvedTopicArea = (body.topicArea || body.subject || 'General').trim();
    const resolvedKind =
      body.resourceKind === 'pdf' || body.resourceKind === 'note'
        ? body.resourceKind
        : cleanPdfUrl && !(body.content || '').trim()
          ? 'pdf'
          : 'note';

    const store = readStore();
    const resource: LearningResource = {
      id: `hub-${crypto.randomUUID().slice(0, 8)}`,
      title: body.title!.trim(),
      topicArea: resolvedTopicArea,
      resourceKind: resolvedKind,
      classLevel: body.classLevel?.trim() || undefined,
      subject: body.subject?.trim() || undefined,
      chapter: body.chapter?.trim() || undefined,
      topic: body.topic?.trim() || undefined,
      summary: (body.summary || '').trim(),
      content: (body.content || '').trim(),
      languageNote: (body.languageNote || 'Hindi + English Bilingual').trim(),
      keyFormulas: Array.isArray(body.keyFormulas)
        ? body.keyFormulas.map((f) => f.trim()).filter(Boolean)
        : [],
      pdfUrl: cleanPdfUrl,
      pdfName: cleanPdfName,
      published: body.published ?? true,
      updatedAt: new Date().toISOString(),
    };

    store.learningHub = [resource, ...store.learningHub];
    writeStore(store);
    res.status(201).json({ resource });
  });

  app.put('/api/admin/hub/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body as Partial<LearningResource>;
    const store = readStore();
    const idx = store.learningHub.findIndex((h) => h.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Learning resource not found.' });
      return;
    }

    const updated: LearningResource = {
      ...store.learningHub[idx],
      ...body,
      id,
      topicArea: (body.topicArea ?? body.subject ?? store.learningHub[idx].topicArea).trim(),
      classLevel:
        body.classLevel !== undefined
          ? body.classLevel.trim() || undefined
          : store.learningHub[idx].classLevel,
      subject:
        body.subject !== undefined
          ? body.subject.trim() || undefined
          : store.learningHub[idx].subject,
      chapter:
        body.chapter !== undefined
          ? body.chapter.trim() || undefined
          : store.learningHub[idx].chapter,
      topic:
        body.topic !== undefined
          ? body.topic.trim() || undefined
          : store.learningHub[idx].topic,
      pdfUrl: body.pdfUrl !== undefined ? body.pdfUrl.trim() || undefined : store.learningHub[idx].pdfUrl,
      pdfName: body.pdfName !== undefined ? body.pdfName.trim() || undefined : store.learningHub[idx].pdfName,
      updatedAt: new Date().toISOString(),
    };
    const validation = validateLearningResourceInput(updated);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    store.learningHub[idx] = updated;
    writeStore(store);
    res.json({ resource: updated });
  });

  app.delete('/api/admin/hub/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const store = readStore();
    const nextHub = store.learningHub.filter((h) => h.id !== id);
    if (nextHub.length === store.learningHub.length) {
      res.status(404).json({ error: 'Learning resource not found.' });
      return;
    }
    store.learningHub = nextHub;
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin User Feedback & Ratings (View, Approve/Hide for Public, & Delete)
  app.get('/api/admin/feedback', requireAdmin, (_req: Request, res: Response) => {
    const store = readStore();
    const sorted = [...(store.feedbacks || [])].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    res.json({ feedbacks: sorted });
  });

  const handleUpdateFeedbackApproval = (req: Request, res: Response) => {
    const { id } = req.params;
    const { approvedForPublic } = req.body as { approvedForPublic?: boolean };
    const store = readStore();
    const current = store.feedbacks || [];
    const idx = current.findIndex((f) => f.id === id || f.emailHash === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Feedback entry not found.' });
      return;
    }
    const updated: FeedbackRatingItem = {
      ...current[idx],
      approvedForPublic: Boolean(approvedForPublic),
    };
    current[idx] = updated;
    store.feedbacks = current;
    writeStore(store);
    res.json({ ok: true, feedback: updated });
  };

  app.patch('/api/admin/feedback/:id', requireAdmin, handleUpdateFeedbackApproval);
  app.put('/api/admin/feedback/:id', requireAdmin, handleUpdateFeedbackApproval);

  app.delete('/api/admin/feedback/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const store = readStore();
    const current = store.feedbacks || [];
    const next = current.filter((f) => f.id !== id && f.emailHash !== id);
    if (next.length === current.length) {
      res.status(404).json({ error: 'Feedback entry not found.' });
      return;
    }
    store.feedbacks = next;
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin Daily Updates CRUD
  app.post('/api/admin/daily-updates', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<DailyUpdateItem>;
    const rawMediaUrl = (body.mediaUrl || '').trim();
    const cleanMediaUrl = rawMediaUrl ? normalizeSafeMediaOrExternalUrl(rawMediaUrl) : '';
    const resolvedMediaType: DailyUpdateItem['mediaType'] = !cleanMediaUrl
      ? 'none'
      : body.mediaType === 'pdf' || isPdfFileOrUrl(cleanMediaUrl, '')
        ? 'pdf'
        : body.mediaType === 'video' || isVideoFileOrUrl(cleanMediaUrl, '')
          ? 'video'
          : body.mediaType === 'image'
            ? 'image'
            : body.mediaType === 'none'
              ? 'none'
              : 'image';

    const candidate: Partial<DailyUpdateItem> = {
      ...body,
      mediaType: resolvedMediaType,
      mediaUrl: cleanMediaUrl || undefined,
    };

    const validation = validateDailyUpdateInput(candidate);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const now = new Date().toISOString();
    const store = readStore();
    const item: DailyUpdateItem = {
      id: `upd-${crypto.randomUUID().slice(0, 8)}`,
      title: body.title!.trim(),
      description: (body.description || '').trim(),
      date: body.date!.trim(),
      mediaType: resolvedMediaType,
      mediaUrl: resolvedMediaType === 'none' ? undefined : cleanMediaUrl,
      fileName: resolvedMediaType === 'none' ? undefined : body.fileName?.trim() || undefined,
      published: body.published ?? true,
      createdAt: now,
      updatedAt: now,
    };

    store.dailyUpdates = sortDailyUpdatesByDate([item, ...(store.dailyUpdates || [])]);
    writeStore(store);
    res.status(201).json({ update: item });
  });

  app.put('/api/admin/daily-updates/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body as Partial<DailyUpdateItem>;
    const store = readStore();
    const list = store.dailyUpdates || [];
    const idx = list.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Daily update not found.' });
      return;
    }

    const rawMediaUrl =
      body.mediaUrl !== undefined ? body.mediaUrl.trim() : list[idx].mediaUrl || '';
    const cleanMediaUrl = rawMediaUrl ? normalizeSafeMediaOrExternalUrl(rawMediaUrl) : '';
    const requestedType = body.mediaType ?? list[idx].mediaType;
    const resolvedMediaType: DailyUpdateItem['mediaType'] =
      requestedType === 'none' || !cleanMediaUrl
        ? 'none'
        : requestedType === 'pdf' || isPdfFileOrUrl(cleanMediaUrl, '')
          ? 'pdf'
          : requestedType === 'video' || isVideoFileOrUrl(cleanMediaUrl, '')
            ? 'video'
            : 'image';

    const updated: DailyUpdateItem = {
      ...list[idx],
      title: (body.title ?? list[idx].title).trim(),
      description: (body.description ?? list[idx].description).trim(),
      date: (body.date ?? list[idx].date).trim(),
      mediaType: resolvedMediaType,
      mediaUrl: resolvedMediaType === 'none' ? undefined : cleanMediaUrl,
      fileName:
        resolvedMediaType === 'none'
          ? undefined
          : body.fileName !== undefined
            ? body.fileName.trim() || undefined
            : list[idx].fileName,
      published: body.published ?? list[idx].published,
      createdAt: list[idx].createdAt,
      updatedAt: new Date().toISOString(),
    };

    const validation = validateDailyUpdateInput(updated);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    list[idx] = updated;
    store.dailyUpdates = sortDailyUpdatesByDate(list);
    writeStore(store);
    res.json({ update: updated });
  });

  app.delete('/api/admin/daily-updates/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const store = readStore();
    const current = store.dailyUpdates || [];
    const next = current.filter((u) => u.id !== id);
    if (next.length === current.length) {
      res.status(404).json({ error: 'Daily update not found.' });
      return;
    }
    store.dailyUpdates = next;
    writeStore(store);
    res.json({ ok: true });
  });

  // =========================================================================
  // Admin Student Management, Recovery Requests & Audit Logs
  // =========================================================================

  app.get('/api/admin/students', requireAdmin, (_req: Request, res: Response) => {
    const store = readStudentsStore();
    res.json({
      students: store.students.map(toPublicStudentProfile),
      passwordResetRequests: store.passwordResetRequests || [],
      stats: computeAdminDashboardStats(store),
      auditLogs: (store.auditLogs || []).slice(0, 80),
    });
  });

  app.post('/api/admin/students', requireAdmin, async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      name?: string;
      classLevel?: string;
      mobile?: string;
      email?: string;
      studentId?: string;
      password?: string;
      isActive?: boolean;
      avatarId?: string;
    };

    const name = (body.name || '').trim().slice(0, 120);
    const classLevel = (body.classLevel || '').trim().slice(0, 60);
    const mobile = normalizeStudentMobile(body.mobile || '');
    const email = body.email ? normalizeEmailAddress(body.email) : '';
    const password = body.password || '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Student name must be at least 2 characters.' });
      return;
    }
    if (!/^\d{10,15}$/.test(mobile)) {
      res.status(400).json({ error: 'Enter a valid 10 to 15 digit mobile number.' });
      return;
    }
    if (email && !isValidEmailAddress(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Initial password must be 6 to 128 characters.' });
      return;
    }

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      if (store.students.some((s) => s.mobile === mobile)) {
        return {
          status: 409 as const,
          error: 'A student account with this mobile number already exists.',
        };
      }
      if (
        email &&
        store.students.some((s) => s.email && normalizeEmailAddress(s.email) === email)
      ) {
        return {
          status: 409 as const,
          error: 'A student account with this email address already exists.',
        };
      }

      const desiredId = normalizeStudentIdCode((body.studentId || '').slice(0, 60));
      const studentId = desiredId || allocateNextUniqueStudentId(store);
      if (store.students.some((s) => normalizeStudentIdCode(s.studentId) === studentId)) {
        return { status: 409 as const, error: `Student ID "${studentId}" is already assigned.` };
      }

      const nowIso = new Date().toISOString();
      const record: StoredStudentRecord = {
        id: `stu-${crypto.randomUUID().slice(0, 10)}`,
        studentId,
        name,
        classLevel: classLevel || 'Class 12',
        mobile,
        ...(email ? { email } : {}),
        avatarId: body.avatarId || 'scholar-blue',
        isActive: body.isActive ?? true,
        securitySetupCompleted: false,
        passwordVersion: 1,
        passwordHash: hashPasswordScrypt(password),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.students = [record, ...store.students];
      appendAuditLog(store, {
        eventType: 'ADMIN_CREATED_STUDENT',
        actorRole: 'admin',
        actorId: record.studentId,
        success: true,
      });
      writeStudentsStore(store);
      return { status: 201 as const, student: toPublicStudentProfile(record) };
    });

    if (outcome.status !== 201) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.status(201).json({ student: outcome.student });
  });

  app.put('/api/admin/students/:id', requireAdmin, async (req: Request, res: Response) => {
    const { id } = req.params;
    const body = (req.body || {}) as {
      name?: string;
      classLevel?: string;
      mobile?: string;
      email?: string;
      studentId?: string;
      isActive?: boolean;
      blockedReason?: string;
    };

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = store.students.findIndex((s) => s.id === id);
      if (idx === -1) {
        return { status: 404 as const, error: 'Student not found.' };
      }

      const current = store.students[idx];
      const nextName = body.name !== undefined ? body.name.trim().slice(0, 120) : current.name;
      const nextClass =
        body.classLevel !== undefined ? body.classLevel.trim().slice(0, 60) : current.classLevel;
      const nextMobile =
        body.mobile !== undefined ? normalizeStudentMobile(body.mobile) : current.mobile;
      const nextEmail =
        body.email !== undefined
          ? body.email.trim()
            ? normalizeEmailAddress(body.email)
            : undefined
          : current.email;
      const nextStudentId =
        body.studentId !== undefined
          ? normalizeStudentIdCode(body.studentId.slice(0, 60))
          : current.studentId;
      const nextActive = body.isActive !== undefined ? Boolean(body.isActive) : current.isActive;
      const nextBlockedReason = nextActive
        ? undefined
        : body.blockedReason !== undefined
          ? body.blockedReason.trim().slice(0, 200) || undefined
          : current.blockedReason;

      if (nextName.length < 2) {
        return { status: 400 as const, error: 'Student name must be at least 2 characters.' };
      }
      if (!/^\d{10,15}$/.test(nextMobile)) {
        return { status: 400 as const, error: 'Enter a valid 10 to 15 digit mobile number.' };
      }
      if (nextEmail && !isValidEmailAddress(nextEmail)) {
        return { status: 400 as const, error: 'Enter a valid email address.' };
      }
      if (!nextStudentId) {
        return { status: 400 as const, error: 'Student ID cannot be empty.' };
      }
      if (store.students.some((s) => s.id !== id && s.mobile === nextMobile)) {
        return { status: 409 as const, error: 'Another student already uses this mobile number.' };
      }
      if (
        nextEmail &&
        store.students.some(
          (s) => s.id !== id && s.email && normalizeEmailAddress(s.email) === nextEmail,
        )
      ) {
        return { status: 409 as const, error: 'Another student already uses this email address.' };
      }
      if (
        store.students.some(
          (s) => s.id !== id && normalizeStudentIdCode(s.studentId) === nextStudentId,
        )
      ) {
        return { status: 409 as const, error: `Student ID "${nextStudentId}" is already in use.` };
      }

      const updated: StoredStudentRecord = {
        ...current,
        name: nextName,
        classLevel: nextClass,
        mobile: nextMobile,
        email: nextEmail,
        studentId: nextStudentId,
        isActive: nextActive,
        blockedReason: nextBlockedReason,
        updatedAt: new Date().toISOString(),
      };
      store.students[idx] = updated;
      if (nextActive !== current.isActive) {
        appendAuditLog(store, {
          eventType: nextActive ? 'ADMIN_ACTIVATED_STUDENT' : 'ADMIN_SUSPENDED_STUDENT',
          actorRole: 'admin',
          actorId: updated.studentId,
          success: true,
        });
      }
      writeStudentsStore(store);

      if (!nextActive) {
        revokeSessionsForStudent(updated.id);
        revokeRecoveryFlowsForStudent(updated.id);
      }

      return { status: 200 as const, student: toPublicStudentProfile(updated) };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ student: outcome.student });
  });

  app.post('/api/admin/students/:id/reset-password', requireAdmin, async (req: Request, res: Response) => {
    const { id } = req.params;
    const { newPassword } = (req.body || {}) as { newPassword?: string };
    if (!newPassword || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be 6 to 128 characters.' });
      return;
    }

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = store.students.findIndex((s) => s.id === id);
      if (idx === -1) {
        return { status: 404 as const, error: 'Student not found.' };
      }

      const nowIso = new Date().toISOString();
      const current = store.students[idx];
      const updated: StoredStudentRecord = {
        ...current,
        passwordHash: hashPasswordScrypt(newPassword),
        passwordVersion: Number(current.passwordVersion || 1) + 1,
        updatedAt: nowIso,
      };
      store.students[idx] = updated;

      store.passwordResetRequests = (store.passwordResetRequests || []).map((r) =>
        r.status === 'pending' &&
        (r.studentDocId === updated.id || r.mobile === updated.mobile)
          ? { ...r, status: 'completed', resolvedAt: nowIso, updatedAt: nowIso }
          : r,
      );

      appendAuditLog(store, {
        eventType: 'ADMIN_RESET_STUDENT_PASSWORD',
        actorRole: 'admin',
        actorId: updated.studentId,
        success: true,
      });
      writeStudentsStore(store);
      revokeSessionsForStudent(updated.id);
      revokeRecoveryFlowsForStudent(updated.id);
      return { status: 200 as const, student: toPublicStudentProfile(updated) };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true, student: outcome.student });
  });

  // Reset student Security Password & Questions (student must complete setup on next login)
  app.post('/api/admin/students/:id/reset-security', requireAdmin, async (req: Request, res: Response) => {
    const { id } = req.params;
    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = store.students.findIndex((s) => s.id === id);
      if (idx === -1) {
        return { status: 404 as const, error: 'Student not found.' };
      }
      const nowIso = new Date().toISOString();
      const current = store.students[idx];
      const updated: StoredStudentRecord = {
        ...current,
        securityPasswordHash: undefined,
        securityQuestionsData: undefined,
        securitySetupCompleted: false,
        updatedAt: nowIso,
      };
      store.students[idx] = updated;
      appendAuditLog(store, {
        eventType: 'ADMIN_RESET_STUDENT_SECURITY',
        actorRole: 'admin',
        actorId: updated.studentId,
        success: true,
      });
      writeStudentsStore(store);
      revokeRecoveryFlowsForStudent(updated.id);
      return { status: 200 as const, student: toPublicStudentProfile(updated) };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true, student: outcome.student });
  });

  app.delete('/api/admin/students/:id', requireAdmin, async (req: Request, res: Response) => {
    const { id } = req.params;
    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const target = store.students.find((s) => s.id === id);
      if (!target) {
        return { status: 404 as const, error: 'Student not found.' };
      }
      store.students = store.students.filter((s) => s.id !== id);
      delete store.notesByStudent[id];
      appendAuditLog(store, {
        eventType: 'ADMIN_DELETED_STUDENT',
        actorRole: 'admin',
        actorId: target.studentId,
        success: true,
      });
      writeStudentsStore(store);
      revokeSessionsForStudent(id);
      revokeRecoveryFlowsForStudent(id);
      return { status: 200 as const };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/recovery-requests/:id/action', requireAdmin, async (req: Request, res: Response) => {
    const { id } = req.params;
    const { action, tempPassword, adminNote } = (req.body || {}) as {
      action?: 'approve' | 'reject' | 'complete' | 'reset-password' | 'reset-security';
      tempPassword?: string;
      adminNote?: string;
    };

    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = (store.passwordResetRequests || []).findIndex((r) => r.id === id);
      if (idx === -1) {
        return { status: 404 as const, error: 'Recovery request not found.' };
      }
      const reqItem = store.passwordResetRequests[idx];
      const nowIso = new Date().toISOString();
      const matchedIdx = store.students.findIndex(
        (s) =>
          (reqItem.studentDocId && s.id === reqItem.studentDocId) ||
          (reqItem.mobile && s.mobile === reqItem.mobile) ||
          (reqItem.studentId && normalizeStudentIdCode(s.studentId) === normalizeStudentIdCode(reqItem.studentId)),
      );

      let nextStatus = reqItem.status;
      if (action === 'reject') {
        nextStatus = 'rejected';
      } else if (action === 'approve') {
        nextStatus = 'approved';
      } else if (action === 'reset-password') {
        if (!tempPassword || tempPassword.length < 6 || tempPassword.length > 128) {
          return { status: 400 as const, error: 'Temporary password must be 6 to 128 characters.' };
        }
        if (matchedIdx !== -1) {
          const st = store.students[matchedIdx];
          store.students[matchedIdx] = {
            ...st,
            passwordHash: hashPasswordScrypt(tempPassword),
            passwordVersion: Number(st.passwordVersion || 1) + 1,
            updatedAt: nowIso,
          };
          revokeSessionsForStudent(st.id);
        }
        nextStatus = 'completed';
      } else if (action === 'reset-security') {
        if (matchedIdx !== -1) {
          const st = store.students[matchedIdx];
          store.students[matchedIdx] = {
            ...st,
            securityPasswordHash: undefined,
            securityQuestionsData: undefined,
            securitySetupCompleted: false,
            updatedAt: nowIso,
          };
          revokeRecoveryFlowsForStudent(st.id);
        }
        nextStatus = 'completed';
      } else {
        nextStatus = 'completed';
      }

      store.passwordResetRequests[idx] = {
        ...reqItem,
        status: nextStatus,
        adminNote: adminNote !== undefined ? adminNote.trim().slice(0, 240) : reqItem.adminNote,
        updatedAt: nowIso,
        resolvedAt: nextStatus === 'completed' || nextStatus === 'rejected' ? nowIso : undefined,
      };
      appendAuditLog(store, {
        eventType: `ADMIN_RECOVERY_${String(action || 'complete').toUpperCase()}`,
        actorRole: 'admin',
        actorId: reqItem.studentId,
        success: true,
      });
      writeStudentsStore(store);
      return { status: 200 as const, request: store.passwordResetRequests[idx] };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true, request: outcome.request });
  });

  app.post('/api/admin/password-requests/:id/resolve', requireAdmin, async (req: Request, res: Response) => {
    const { id } = req.params;
    const outcome = await withStudentsStoreLock(() => {
      const store = readStudentsStore();
      const idx = (store.passwordResetRequests || []).findIndex((r) => r.id === id);
      if (idx === -1) {
        return { status: 404 as const, error: 'Reset request not found.' };
      }
      const nowIso = new Date().toISOString();
      store.passwordResetRequests[idx] = {
        ...store.passwordResetRequests[idx],
        status: 'completed',
        updatedAt: nowIso,
        resolvedAt: nowIso,
      };
      writeStudentsStore(store);
      return { status: 200 as const, request: store.passwordResetRequests[idx] };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ ok: true, request: outcome.request });
  });

  app.put('/api/admin/app-config', requireAdmin, (req: Request, res: Response) => {
    const incoming = (req.body || {}) as Partial<AppSeoConfig>;
    const store = readStore();
    const prev = store.appConfig || DEFAULT_APP_SEO_CONFIG;

    const cleanExternal = (val: string | undefined, fallback: string) => {
      if (val === undefined) return fallback;
      const trimmed = val.trim();
      return trimmed ? normalizeExternalUrl(trimmed) : '';
    };

    const nextConfig: AppSeoConfig = {
      seoTitle: (incoming.seoTitle ?? prev.seoTitle).trim().slice(0, 160),
      metaDescription: (incoming.metaDescription ?? prev.metaDescription).trim().slice(0, 400),
      keywords: (incoming.keywords ?? prev.keywords).trim().slice(0, 500),
      canonicalUrl: cleanExternal(incoming.canonicalUrl, prev.canonicalUrl),
      faviconUrl:
        incoming.faviconUrl !== undefined
          ? incoming.faviconUrl.trim()
            ? normalizeSafeMediaOrExternalUrl(incoming.faviconUrl)
            : '/favicon-512x512.png'
          : prev.faviconUrl,
      ogTitle: (incoming.ogTitle ?? prev.ogTitle).trim().slice(0, 160),
      ogDescription: (incoming.ogDescription ?? prev.ogDescription).trim().slice(0, 400),
      ogImageUrl:
        incoming.ogImageUrl !== undefined
          ? incoming.ogImageUrl.trim()
            ? normalizeSafeMediaOrExternalUrl(incoming.ogImageUrl)
            : ''
          : prev.ogImageUrl,
      robotsTxt: (incoming.robotsTxt ?? prev.robotsTxt).slice(0, 4000),
      sitemapXml: (incoming.sitemapXml ?? prev.sitemapXml).slice(0, 20000),
      typingAssetsUrl: cleanExternal(incoming.typingAssetsUrl, prev.typingAssetsUrl),
      typingAssetsInstallUrl: cleanExternal(
        incoming.typingAssetsInstallUrl,
        prev.typingAssetsInstallUrl,
      ),
      appVersion: (incoming.appVersion ?? prev.appVersion).trim().slice(0, 40) || '2.1.0',
      appReleaseNotes: (incoming.appReleaseNotes ?? prev.appReleaseNotes).trim().slice(0, 2000),
    };

    store.appConfig = nextConfig;
    writeStore(store);
    res.json({ appConfig: nextConfig });
  });

  // Dynamic robots.txt and sitemap.xml from Admin SEO Config
  app.get('/robots.txt', (_req: Request, res: Response) => {
    const store = readStore();
    const content = store.appConfig?.robotsTxt?.trim() || DEFAULT_APP_SEO_CONFIG.robotsTxt;
    res.type('text/plain').send(content);
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    const store = readStore();
    const content = store.appConfig?.sitemapXml?.trim() || DEFAULT_APP_SEO_CONFIG.sitemapXml;
    res.type('application/xml').send(content);
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite Middleware in Development / Static Dist in Production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in this environment; serve /@vite/client with style/refresh/hot helpers intact
    // while short-circuiting WebSocket creation so transport stays connected as a safe no-op.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'const socket = options.createConnection();',
            'return;',
          )
          .replace(
            'ws.send(JSON.stringify(data));',
            'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Advice Coaching Classes server running on http://localhost:${PORT}`);
  });
  httpServer.requestTimeout = 0;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

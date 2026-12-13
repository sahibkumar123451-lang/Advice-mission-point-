import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import type {
  AppSeoConfig,
  CoachingInfo,
  DailyUpdateItem,
  FeedbackRatingItem,
  GalleryItem,
  LearningResource,
  PasswordResetRequest,
  PublicFeedbackItem,
  SiteData,
  SocialLinks,
  StudentProfile,
  TeacherProfile,
} from './src/types/coaching.ts';
import type { SelfNoteDocument } from './src/utils/selfNotesLogic.ts';
import {
  ADMIN_PASSCODE_HASH,
  ADMIN_PASSCODE_SALT,
  buildMissionAiCacheKey,
  executeMultiModelWithFallback,
  formatFriendlyAiError,
  getUploadLimitForMediaType,
  getYouTubeEmbedUrl,
  hasDuplicateFeedbackEmail,
  isPdfFileOrUrl,
  isTransientGeminiApiError,
  isVideoFileOrUrl,
  mergeSiteDataPreserveExisting,
  normalizeAiConversationHistory,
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
  type MultiModelRouteSpec,
} from './src/utils/coachingLogic.ts';
import { DEFAULT_APP_SEO_CONFIG, DEFAULT_SITE_DATA } from './src/utils/seedData.ts';

const PORT = Number(process.env.PORT || 3000);
const adminSessions = new Set<string>();

function verifyAdminPasscode(input: string): boolean {
  const digest = crypto
    .createHash('sha256')
    .update(`${ADMIN_PASSCODE_SALT}:${input}`)
    .digest();
  const expected = Buffer.from(ADMIN_PASSCODE_HASH, 'hex');
  return digest.length === expected.length && crypto.timingSafeEqual(digest, expected);
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'coaching-store.json');
const STUDENTS_FILE = path.join(DATA_DIR, 'students-store.json');
const STUDENT_SESSIONS_FILE = path.join(DATA_DIR, 'students-sessions.json');
const SESSION_SECRET_FILE = path.join(DATA_DIR, '.session-secret');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const AVATARS_DIR = path.join(UPLOADS_DIR, 'avatars');

interface StoredStudentRecord extends StudentProfile {
  passwordHash: string;
}

interface StudentsStoreData {
  students: StoredStudentRecord[];
  passwordResetRequests: PasswordResetRequest[];
  notesByStudent: Record<string, SelfNoteDocument[]>;
}

interface StudentSessionRecord {
  token: string;
  studentDocId: string;
  deviceId: string;
  passwordVersion: number;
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

const OFFLINE_GRANT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STUDENT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
let cachedSessionSecret: string | null = null;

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
      passwordResetRequests: [],
      notesByStudent: {},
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
  if (cachedSessionSecret) return cachedSessionSecret;
  ensureStorageDirs();
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf-8').trim();
      if (existing.length >= 32) {
        cachedSessionSecret = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600, encoding: 'utf-8' });
    cachedSessionSecret = generated;
    return generated;
  } catch {
    cachedSessionSecret = crypto.randomBytes(32).toString('hex');
    return cachedSessionSecret;
  }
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
    avatarId: rec.avatarId,
    photoUrl: rec.photoUrl,
    isActive: rec.isActive,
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
      passwordResetRequests: Array.isArray(parsed.passwordResetRequests)
        ? parsed.passwordResetRequests
        : [],
      notesByStudent:
        parsed.notesByStudent && typeof parsed.notesByStudent === 'object'
          ? parsed.notesByStudent
          : {},
    };
  } catch {
    return { students: [], passwordResetRequests: [], notesByStudent: {} };
  }
}

function writeStudentsStore(next: StudentsStoreData): void {
  ensureStorageDirs();
  const tmpFile = `${STUDENTS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STUDENTS_FILE);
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

function generateNextStudentId(existing: StoredStudentRecord[]): string {
  let maxNum = 1000;
  for (const st of existing) {
    const m = /^ACC-(\d+)$/i.exec(st.studentId || '');
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `ACC-${maxNum + 1}`;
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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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
  // Student Authentication, Profile & Per-Student Private Notes API
  // =========================================================================

  app.post('/api/student/register', (req: Request, res: Response) => {
    const { name, mobile, classLevel, password, deviceId } = (req.body || {}) as {
      name?: string;
      mobile?: string;
      classLevel?: string;
      password?: string;
      deviceId?: string;
    };

    const cleanName = (name || '').trim().slice(0, 120);
    const cleanClass = (classLevel || '').trim().slice(0, 60) || 'Class 12';
    const normalizedMobile = normalizeStudentMobile(mobile || '');
    const cleanPassword = password || '';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Please enter a valid full name.' });
      return;
    }
    if (!/^\d{10,15}$/.test(normalizedMobile)) {
      res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number.' });
      return;
    }
    if (cleanPassword.length < 6 || cleanPassword.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const store = readStudentsStore();
    if (store.students.some((s) => s.mobile === normalizedMobile)) {
      res.status(409).json({
        error: 'An account with this mobile number already exists. Please login instead.',
      });
      return;
    }

    const yearStr = String(new Date().getFullYear());
    const existingYearStudents = store.students.filter((s) =>
      s.studentId.startsWith(`ACC-${yearStr}-`),
    );
    const nextSeq = existingYearStudents.length + 1;
    const studentId = `ACC-${yearStr}-${String(nextSeq).padStart(4, '0')}`;

    const nowIso = new Date().toISOString();
    const newStudent: StoredStudentRecord = {
      id: `stu-${crypto.randomUUID().slice(0, 10)}`,
      studentId,
      name: cleanName,
      classLevel: cleanClass,
      mobile: normalizedMobile,
      avatarId: 'scholar-blue',
      isActive: true,
      passwordVersion: 1,
      passwordHash: hashPasswordScrypt(cleanPassword),
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    };

    store.students = [newStudent, ...store.students];
    writeStudentsStore(store);

    const token = crypto.randomBytes(32).toString('hex');
    const cleanDeviceId = (deviceId || 'web-device-default').slice(0, 120);
    const sessions = readStudentSessions();
    sessions[token] = {
      token,
      studentDocId: newStudent.id,
      deviceId: cleanDeviceId,
      passwordVersion: 1,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + STUDENT_SESSION_TTL_MS).toISOString(),
    };
    writeStudentSessions(sessions);

    const offlineGrant = signOfflineGrant(newStudent, cleanDeviceId);
    res.status(201).json({
      token,
      student: toPublicStudentProfile(newStudent),
      offlineGrant,
    });
  });

  app.post('/api/student/login', (req: Request, res: Response) => {
    const { mobile, password, deviceId } = (req.body || {}) as {
      mobile?: string;
      password?: string;
      deviceId?: string;
    };
    const normalizedMobile = normalizeStudentMobile(mobile || '');
    if (!normalizedMobile || !password) {
      res.status(400).json({ error: 'Please enter mobile number and password.' });
      return;
    }

    const store = readStudentsStore();
    const idx = store.students.findIndex((s) => s.mobile === normalizedMobile);
    if (idx === -1) {
      res.status(401).json({ error: 'Invalid mobile number or password.' });
      return;
    }

    const student = store.students[idx];
    if (!student.isActive) {
      res.status(403).json({
        error: 'Your student account is currently deactivated. Please contact Admin / Surendra Sir.',
      });
      return;
    }

    if (!verifyPasswordScrypt(password, student.passwordHash)) {
      res.status(401).json({ error: 'Invalid mobile number or password.' });
      return;
    }

    const nowIso = new Date().toISOString();
    student.lastLoginAt = nowIso;
    store.students[idx] = student;
    writeStudentsStore(store);

    const token = crypto.randomBytes(32).toString('hex');
    const cleanDeviceId = (deviceId || 'web-device-default').slice(0, 120);
    const sessions = readStudentSessions();
    sessions[token] = {
      token,
      studentDocId: student.id,
      deviceId: cleanDeviceId,
      passwordVersion: Number(student.passwordVersion || 1),
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + STUDENT_SESSION_TTL_MS).toISOString(),
    };
    writeStudentSessions(sessions);

    const offlineGrant = signOfflineGrant(student, cleanDeviceId);
    res.json({
      token,
      student: toPublicStudentProfile(student),
      offlineGrant,
    });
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
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + STUDENT_SESSION_TTL_MS).toISOString(),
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

  app.put('/api/student/profile', requireStudent, (req: StudentAuthedRequest, res: Response) => {
    const body = (req.body || {}) as {
      name?: string;
      classLevel?: string;
      avatarId?: string;
      photoUrl?: string;
    };

    const store = readStudentsStore();
    const idx = store.students.findIndex((s) => s.id === req.studentRecord!.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }

    const current = store.students[idx];
    const nextName = body.name !== undefined ? body.name.trim().slice(0, 120) : current.name;
    if (!nextName || nextName.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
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
    res.json({ student: toPublicStudentProfile(updated) });
  });

  app.post('/api/student/change-password', requireStudent, (req: StudentAuthedRequest, res: Response) => {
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

    const store = readStudentsStore();
    const idx = store.students.findIndex((s) => s.id === req.studentRecord!.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }

    const current = store.students[idx];
    if (!verifyPasswordScrypt(currentPassword, current.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextVersion = Number(current.passwordVersion || 1) + 1;
    const updated: StoredStudentRecord = {
      ...current,
      passwordHash: hashPasswordScrypt(newPassword),
      passwordVersion: nextVersion,
      updatedAt: new Date().toISOString(),
    };

    store.students[idx] = updated;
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
    res.json({
      ok: true,
      student: toPublicStudentProfile(updated),
      offlineGrant,
    });
  });

  app.post('/api/student/forgot-password', (req: Request, res: Response) => {
    const { mobile, studentId, note } = (req.body || {}) as {
      mobile?: string;
      studentId?: string;
      note?: string;
    };
    const normalizedMobile = normalizeStudentMobile(mobile || '');
    const cleanStudentId = (studentId || '').trim().slice(0, 60);

    if (!normalizedMobile || !/^\d{10,15}$/.test(normalizedMobile) || !cleanStudentId) {
      res.status(400).json({ error: 'Valid mobile number and Student ID are required.' });
      return;
    }

    const store = readStudentsStore();
    const matched = store.students.find(
      (s) =>
        s.mobile === normalizedMobile &&
        s.studentId.toLowerCase() === cleanStudentId.toLowerCase(),
    );

    const reqItem: PasswordResetRequest = {
      id: `pwr-${crypto.randomUUID().slice(0, 10)}`,
      studentId: matched ? matched.studentId : cleanStudentId,
      studentDocId: matched?.id,
      studentName: matched?.name,
      mobile: normalizedMobile,
      note: (note || '').trim().slice(0, 240) || undefined,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    };

    store.passwordResetRequests = [reqItem, ...(store.passwordResetRequests || [])].slice(0, 200);
    writeStudentsStore(store);

    res.status(201).json({
      ok: true,
      message:
        'Password reset request has been sent to Coaching Admin. Contact Surendra Sir / Admin to receive your new password.',
    });
  });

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

  function buildMissionAiPromptContext(
    messages: Array<{ role?: string; text?: string }> | undefined,
    languagePreference?: 'bilingual' | 'english' | 'hindi',
  ) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return { error: 'Please enter a question or doubt first.' };
    }
    const latest = messages[messages.length - 1];
    if (!latest?.text?.trim()) {
      return { error: 'Question cannot be empty.' };
    }
    const normalizedTurns = normalizeAiConversationHistory(messages);
    if (normalizedTurns.length === 0) {
      return { error: 'Please enter a valid question or doubt first.' };
    }

    const store = readStore();
    const publishedTopics = store.learningHub
      .filter((item) => item.published)
      .slice(0, 8)
      .map((item) => `${item.title} (${item.topicArea})`)
      .join('; ');

    const langDirective =
      languagePreference === 'hindi'
        ? 'Respond primarily in simple, clear Hindi (Devanagari) with key technical terms in English brackets.'
        : languagePreference === 'english'
          ? 'Respond in simple, clear student-friendly English, adding brief Hindi meaning for difficult terms when helpful.'
          : 'Respond in clear, simple bilingual Hindi and English (easy-to-read English paired with simple Hindi explanation, or Hinglish/Devanagari where natural) so school students from Class 1 to 12 understand effortlessly.';

    const systemInstruction = `You are "Mission AI", the official AI assistant for "Advice Coaching Classes".

Knowledge Base (use strictly when relevant to the user's question):
- Website / Institute: ${store.coaching.name || 'Advice Coaching Classes'}
- Tagline: "${store.coaching.tagline || 'To Struggle, Take Success.'}"
- Owner / Founder: Surendra Sir
- Assistant Name: Mission AI
- Address: ${store.coaching.address || 'Ramauli, Darbhanga, Bihar, India 847101'}
- Classes: ${store.teacher.classesTaught || 'Class 1 to Class 12'}
- Timings: ${store.coaching.officeHours || 'Mon – Sat · 6:30 AM – 6:30 PM'}
- Subjects: ${(store.teacher.subjectsTaught || []).join(', ') || 'Mathematics, Science (Physics, Chemistry, Biology), English, Social Studies'}
- Contact Email: ${store.coaching.email || 'contact@advicecoachingclasses.in'}
- Phone: ${store.coaching.phone || 'Available in Contact section'}
- Learning Hub Topics: ${publishedTopics || 'Newton Laws of Motion, Algebraic Identities, English Tenses, Photosynthesis'}

STRICT RESPONSE RULES:
1. Answer **exactly** what the user asks — clean, natural, accurate, and directly useful like Gemini.
2. Keep simple answers short and direct.
3. Do NOT add unnecessary introductions (do not introduce yourself unless asked) or unnecessary conclusions ("Feel free to ask", "How can I help today?", etc.).
4. Do NOT repeat greetings in every message. Only start with "नमस्ते!" (in Hindi Devanagari) if the user specifically greets you (e.g., "Hello", "Hi", "Namaste"), and never repeat greetings on study questions or follow-ups.
5. Do NOT add promotional content, coaching advertisements, or unrelated suggestions.
6. Do NOT repeat information already provided in the conversation.
7. Avoid filler words and meaningless sentences.
8. Give detailed explanations only when requested or needed for multi-step accuracy — never sacrifice accuracy just to make an answer shorter.
9. ${langDirective}
10. Use plain Unicode math symbols (×, ÷, ², √) instead of LaTeX $ dollar signs.`;

    return { normalizedTurns, systemInstruction };
  }

  const MISSION_AI_ROUTES: MultiModelRouteSpec[] = [
    {
      model: 'gemini-2.5-flash-lite',
      label: 'Primary Flash Lite',
      supportsThinkingLevel: false,
      useCompactLiteParams: true,
      timeoutMs: 12000,
    },
    {
      model: 'gemini-2.5-flash',
      label: 'Secondary Flash',
      supportsThinkingLevel: false,
      useCompactLiteParams: false,
      timeoutMs: 15000,
    },
  ];

  const modelCooldownUntil = new Map<string, number>();
  const RATE_LIMIT_COOLDOWN_MS = 30_000;
  const serverAiResponseCache = new Map<
    string,
    { answer: string; modelLabel: string; cachedAt: number }
  >();
  const SERVER_AI_CACHE_TTL_MS = 15 * 60 * 1000;
  const SERVER_AI_CACHE_MAX_ENTRIES = 100;

  function getServerCachedAiAnswer(cacheKey: string) {
    const entry = serverAiResponseCache.get(cacheKey);
    if (!entry) return null;
    if (Date.now() - entry.cachedAt >= SERVER_AI_CACHE_TTL_MS) {
      serverAiResponseCache.delete(cacheKey);
      return null;
    }
    return entry;
  }

  function setServerCachedAiAnswer(cacheKey: string, answer: string, modelLabel: string) {
    const clean = answer.trim();
    if (!clean) return;
    serverAiResponseCache.set(cacheKey, { answer: clean, modelLabel, cachedAt: Date.now() });
    if (serverAiResponseCache.size > SERVER_AI_CACHE_MAX_ENTRIES) {
      const oldest = serverAiResponseCache.keys().next().value;
      if (oldest) serverAiResponseCache.delete(oldest);
    }
  }

  function getOrderedMissionAiRoutes(): MultiModelRouteSpec[] {
    const now = Date.now();
    const healthy = MISSION_AI_ROUTES.filter(
      (r) => (modelCooldownUntil.get(r.model) ?? 0) <= now,
    );
    const cooling = MISSION_AI_ROUTES.filter(
      (r) => (modelCooldownUntil.get(r.model) ?? 0) > now,
    );
    return healthy.length > 0 ? [...healthy, ...cooling] : MISSION_AI_ROUTES;
  }

  function recordRateLimitedModel(model: string, error: unknown) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (
      msg.includes('429') ||
      msg.includes('resource_exhausted') ||
      msg.includes('quota') ||
      msg.includes('too many requests')
    ) {
      modelCooldownUntil.set(model, Date.now() + RATE_LIMIT_COOLDOWN_MS);
    }
  }

  function recordHealthyMissionAiModel(model: string) {
    modelCooldownUntil.delete(model);
  }

  function buildGeminiConfig(
    route: MultiModelRouteSpec,
    systemInstruction: string,
    abortSignal?: AbortSignal,
  ) {
    return route.useCompactLiteParams
      ? {
          systemInstruction,
          temperature: 0.55,
          maxOutputTokens: 700,
          abortSignal,
        }
      : {
          systemInstruction,
          temperature: 0.65,
          maxOutputTokens: 1024,
          abortSignal,
        };
  }

  async function runWithAbortTimeout<T>(
    timeoutMs: number,
    task: (controller: AbortController, clearInitialTimeout: () => void) => Promise<T>,
  ): Promise<T> {
    const controller = new AbortController();
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const clearInitialTimeout = () => {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    };

    try {
      return await Promise.race([
        task(controller, clearInitialTimeout),
        new Promise<never>((_resolve, reject) => {
          controller.signal.addEventListener(
            'abort',
            () => {
              reject(
                new Error(
                  timedOut
                    ? 'Request timeout (504) while waiting for AI model'
                    : 'Request aborted',
                ),
              );
            },
            { once: true },
          );
        }),
      ]);
    } finally {
      clearInitialTimeout();
    }
  }

  // Server-side GEMINI_API_KEY verification & optional live communication probe (never leaks secret)
  app.get('/api/mission-ai/health', async (req: Request, res: Response) => {
    const rawKey = process.env.GEMINI_API_KEY?.trim() || '';
    const hasConfiguredKey = Boolean(rawKey && rawKey !== 'MY_GEMINI_API_KEY');
    if (!hasConfiguredKey) {
      res.status(503).json({
        configured: false,
        assistant: 'Mission AI',
        error: 'GEMINI_API_KEY is not configured in server environment.',
      });
      return;
    }

    if (req.query.probe !== '1') {
      res.json({
        configured: true,
        assistant: 'Mission AI',
        website: 'Advice Coaching Classes',
        owner: 'Surendra Sir',
        models: MISSION_AI_ROUTES.map((r) => r.model),
      });
      return;
    }

    const ai = getGeminiClient()!;
    const probeResults: Array<{
      model: string;
      ok: boolean;
      elapsedMs: number;
      preview?: string;
      error?: string;
    }> = [];

    for (const route of MISSION_AI_ROUTES) {
      const started = Date.now();
      try {
        const result = await runWithAbortTimeout(15000, (controller) =>
          ai.models.generateContent({
            model: route.model,
            contents: 'Who is the owner of Advice Coaching Classes? Reply in 1 short sentence.',
            config: buildGeminiConfig(
              route,
              'You are Mission AI, assistant of Advice Coaching Classes owned by Surendra Sir.',
              controller.signal,
            ),
          }),
        );
        const ok = Boolean(result.text?.trim());
        if (ok) {
          recordHealthyMissionAiModel(route.model);
        }
        probeResults.push({
          model: route.model,
          ok,
          elapsedMs: Date.now() - started,
          preview: result.text?.trim().slice(0, 140),
        });
      } catch (err) {
        recordRateLimitedModel(route.model, err);
        probeResults.push({
          model: route.model,
          ok: false,
          elapsedMs: Date.now() - started,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const anyOk = probeResults.some((r) => r.ok);
    res.status(anyOk ? 200 : 503).json({
      configured: true,
      liveConnected: anyOk,
      assistant: 'Mission AI',
      probeResults,
    });
  });

  const handleMissionAiStream = async (req: Request, res: Response) => {
    const { messages, languagePreference } = req.body as {
      messages?: Array<{ role?: 'user' | 'assistant'; text?: string }>;
      languagePreference?: 'bilingual' | 'english' | 'hindi';
    };

    const ctx = buildMissionAiPromptContext(messages, languagePreference);
    if ('error' in ctx) {
      res.status(400).json({ error: ctx.error });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Mission AI is ready once GEMINI_API_KEY is configured in Settings > Secrets.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientDisconnected = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded && !clientDisconnected) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const cacheKey = buildMissionAiCacheKey(
      ctx.normalizedTurns.map((t) => ({ role: t.role, text: t.parts[0]?.text || '' })),
      languagePreference || 'bilingual',
    );
    const cached = getServerCachedAiAnswer(cacheKey);
    if (cached) {
      sendEvent({ delta: cached.answer });
      sendEvent({ done: true, model: cached.modelLabel, cached: true });
      res.end();
      return;
    }

    let emittedAny = false;
    let accumulatedAnswer = '';
    const routes = getOrderedMissionAiRoutes();

    try {
      const { route: winningRoute } = await executeMultiModelWithFallback(
        async (route, attemptIdx) => {
          if (clientDisconnected || res.writableEnded) {
            return;
          }

          const startedAt = Date.now();
          try {
            await runWithAbortTimeout(route.timeoutMs, async (controller, clearInitialTimeout) => {
              const stream = await ai.models.generateContentStream({
                model: route.model,
                contents: ctx.normalizedTurns,
                config: buildGeminiConfig(route, ctx.systemInstruction, controller.signal),
              });

              for await (const chunk of stream) {
                if (clientDisconnected || res.writableEnded) {
                  controller.abort();
                  break;
                }
                const delta = chunk.text;
                if (delta) {
                  if (!emittedAny) {
                    clearInitialTimeout();
                    emittedAny = true;
                  }
                  accumulatedAnswer += delta;
                  sendEvent({ delta });
                }
              }
            });

            if (!emittedAny && !clientDisconnected) {
              throw new Error('Empty model response.');
            }
          } catch (attemptErr) {
            recordRateLimitedModel(route.model, attemptErr);
            const elapsed = Date.now() - startedAt;
            const detail =
              attemptErr instanceof Error ? attemptErr.message : String(attemptErr);
            console.warn(
              `[MissionAI] stream attempt=${attemptIdx + 1} model=${route.model} failed in ${elapsed}ms: ${detail.slice(0, 180)}`,
            );
            throw attemptErr;
          }
        },
        {
          routes,
          maxRetries: 4,
          baseDelayMs: 450,
          maxDelayMs: 3200,
          shouldAbort: () => emittedAny || clientDisconnected || res.writableEnded,
          onStatus: ({ reason }) => {
            sendEvent({
              status: reason,
              message:
                reason === 'failover'
                  ? 'Primary AI is busy — switching automatically to backup Flash model...'
                  : 'High traffic detected — retrying gently in a moment...',
            });
          },
        },
      );

      recordHealthyMissionAiModel(winningRoute.model);
      if (accumulatedAnswer.trim()) {
        setServerCachedAiAnswer(cacheKey, accumulatedAnswer, winningRoute.label);
      }
      sendEvent({ done: true, model: winningRoute.label });
      res.end();
    } catch (err) {
      if (emittedAny) {
        sendEvent({ done: true });
        res.end();
        return;
      }
      const rawMessage =
        err instanceof Error ? err.message : 'Unable to reach Gemini API right now.';
      sendEvent({ error: formatFriendlyAiError(rawMessage) });
      res.end();
    }
  };

  const handleMissionAiAsk = async (req: Request, res: Response) => {
    const { messages, languagePreference } = req.body as {
      messages?: Array<{ role?: 'user' | 'assistant'; text?: string }>;
      languagePreference?: 'bilingual' | 'english' | 'hindi';
    };

    const ctx = buildMissionAiPromptContext(messages, languagePreference);
    if ('error' in ctx) {
      res.status(400).json({ error: ctx.error });
      return;
    }

    const cacheKey = buildMissionAiCacheKey(
      ctx.normalizedTurns.map((t) => ({ role: t.role, text: t.parts[0]?.text || '' })),
      languagePreference || 'bilingual',
    );
    const cached = getServerCachedAiAnswer(cacheKey);
    if (cached) {
      res.json({ answer: cached.answer, cached: true });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Mission AI is ready once GEMINI_API_KEY is configured in Settings > Secrets.',
      });
      return;
    }

    const routes = getOrderedMissionAiRoutes();
    try {
      const { result: answer, route: winningRoute } = await executeMultiModelWithFallback(
        async (route, attemptIdx) => {
          const startedAt = Date.now();
          try {
            const response = await runWithAbortTimeout(
              route.timeoutMs,
              async (controller) =>
                ai.models.generateContent({
                  model: route.model,
                  contents: ctx.normalizedTurns,
                  config: buildGeminiConfig(route, ctx.systemInstruction, controller.signal),
                }),
            );

            const text = response.text?.trim();
            if (!text) {
              throw new Error('Empty model response.');
            }
            return text;
          } catch (attemptErr) {
            recordRateLimitedModel(route.model, attemptErr);
            const elapsed = Date.now() - startedAt;
            const detail =
              attemptErr instanceof Error ? attemptErr.message : String(attemptErr);
            console.warn(
              `[MissionAI] ask attempt=${attemptIdx + 1} model=${route.model} failed in ${elapsed}ms: ${detail.slice(0, 180)}`,
            );
            throw attemptErr;
          }
        },
        {
          routes,
          maxRetries: 4,
          baseDelayMs: 450,
          maxDelayMs: 3200,
        },
      );

      recordHealthyMissionAiModel(winningRoute.model);
      setServerCachedAiAnswer(cacheKey, answer, winningRoute.label);
      res.json({ answer });
    } catch (err) {
      const rawMessage =
        err instanceof Error ? err.message : 'Unable to reach Gemini API right now.';
      const statusCode = isTransientGeminiApiError(err) ? 503 : 502;
      res.status(statusCode).json({
        error: formatFriendlyAiError(rawMessage),
      });
    }
  };

  app.post('/api/mission-ai/stream', handleMissionAiStream);
  app.post('/api/mission-ai/ask', handleMissionAiAsk);
  app.post('/api/ai/stream', handleMissionAiStream);
  app.post('/api/ai/ask', handleMissionAiAsk);

  // Server-side OCR route for Create Notes (+ OCR Scan Menu: English / Hindi / Both)
  app.post('/api/ocr', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      mimeType?: string;
      dataBase64?: string;
      script?: 'english' | 'hindi' | 'both';
    };

    const mimeType = (body.mimeType || '').trim().toLowerCase();
    const rawBase64 = (body.dataBase64 || '').trim();
    const script =
      body.script === 'hindi' || body.script === 'english' ? body.script : 'both';

    if (!rawBase64) {
      res.status(400).json({ error: 'Please select an image or PDF file to scan.' });
      return;
    }

    const isSupportedMime =
      mimeType.startsWith('image/') || mimeType === 'application/pdf';
    if (!isSupportedMime) {
      res.status(400).json({ error: 'Only image and PDF files are supported for OCR.' });
      return;
    }

    const rawKey = process.env.GEMINI_API_KEY?.trim() || '';
    if (!rawKey || rawKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'OCR requires GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
    const scriptInstruction =
      script === 'hindi'
        ? 'Transcribe all Hindi (Devanagari) text accurately, keeping original line breaks and structure.'
        : script === 'english'
          ? 'Transcribe all English text accurately, keeping original line breaks, punctuation, and numbering.'
          : 'Transcribe all English and Hindi (Devanagari) text accurately, preserving bilingual lines, headings, and lists cleanly.';

    const ai = new GoogleGenAI({
      apiKey: rawKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `Perform clean, exact OCR extraction on this document/image. ${scriptInstruction} Output ONLY the extracted text without markdown fences, introductions, or commentary.`,
            },
          ],
        },
      });

      const text = (response.text || '').trim();
      if (!text) {
        res.status(422).json({ error: 'No readable text was detected in this file.' });
        return;
      }
      res.json({ text });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OCR scanning failed.';
      res.status(502).json({ error: msg });
    }
  });

  // Admin Login Verification
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const { passcode } = req.body as { passcode?: string };
    if (!passcode || !verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }
    const token = crypto.randomBytes(32).toString('hex');
    adminSessions.add(token);
    res.json({ ok: true, token });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = req.header('x-admin-token') || '';
    if (token) {
      adminSessions.delete(token);
    }
    res.json({ ok: true });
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
    fs.writeFileSync(path.join(UPLOADS_DIR, safeName), buffer);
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
  // Admin Student Management & App / SEO Configuration Routes
  // =========================================================================

  app.get('/api/admin/students', requireAdmin, (_req: Request, res: Response) => {
    const store = readStudentsStore();
    res.json({
      students: store.students.map(toPublicStudentProfile),
      passwordResetRequests: store.passwordResetRequests || [],
    });
  });

  app.post('/api/admin/students', requireAdmin, (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      name?: string;
      classLevel?: string;
      mobile?: string;
      studentId?: string;
      password?: string;
      isActive?: boolean;
      avatarId?: string;
    };

    const name = (body.name || '').trim().slice(0, 120);
    const classLevel = (body.classLevel || '').trim().slice(0, 60);
    const mobile = normalizeStudentMobile(body.mobile || '');
    const password = body.password || '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Student name must be at least 2 characters.' });
      return;
    }
    if (!/^\d{10,15}$/.test(mobile)) {
      res.status(400).json({ error: 'Enter a valid 10 to 15 digit mobile number.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Initial password must be 6 to 128 characters.' });
      return;
    }

    const store = readStudentsStore();
    if (store.students.some((s) => s.mobile === mobile)) {
      res.status(409).json({ error: 'A student account with this mobile number already exists.' });
      return;
    }

    const desiredId = (body.studentId || '').trim().slice(0, 60);
    const studentId = desiredId || generateNextStudentId(store.students);
    if (store.students.some((s) => s.studentId.toLowerCase() === studentId.toLowerCase())) {
      res.status(409).json({ error: `Student ID "${studentId}" is already assigned.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const record: StoredStudentRecord = {
      id: `stu-${crypto.randomUUID().slice(0, 10)}`,
      studentId,
      name,
      classLevel: classLevel || 'Class 12',
      mobile,
      avatarId: body.avatarId || 'scholar-blue',
      isActive: body.isActive ?? true,
      passwordVersion: 1,
      passwordHash: hashPasswordScrypt(password),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    store.students = [record, ...store.students];
    writeStudentsStore(store);
    res.status(201).json({ student: toPublicStudentProfile(record) });
  });

  app.put('/api/admin/students/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const body = (req.body || {}) as {
      name?: string;
      classLevel?: string;
      mobile?: string;
      studentId?: string;
      isActive?: boolean;
    };

    const store = readStudentsStore();
    const idx = store.students.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const current = store.students[idx];
    const nextName = body.name !== undefined ? body.name.trim().slice(0, 120) : current.name;
    const nextClass =
      body.classLevel !== undefined ? body.classLevel.trim().slice(0, 60) : current.classLevel;
    const nextMobile =
      body.mobile !== undefined ? normalizeStudentMobile(body.mobile) : current.mobile;
    const nextStudentId =
      body.studentId !== undefined ? body.studentId.trim().slice(0, 60) : current.studentId;
    const nextActive = body.isActive !== undefined ? Boolean(body.isActive) : current.isActive;

    if (nextName.length < 2) {
      res.status(400).json({ error: 'Student name must be at least 2 characters.' });
      return;
    }
    if (!/^\d{10,15}$/.test(nextMobile)) {
      res.status(400).json({ error: 'Enter a valid 10 to 15 digit mobile number.' });
      return;
    }
    if (!nextStudentId) {
      res.status(400).json({ error: 'Student ID cannot be empty.' });
      return;
    }
    if (store.students.some((s) => s.id !== id && s.mobile === nextMobile)) {
      res.status(409).json({ error: 'Another student already uses this mobile number.' });
      return;
    }
    if (
      store.students.some(
        (s) => s.id !== id && s.studentId.toLowerCase() === nextStudentId.toLowerCase(),
      )
    ) {
      res.status(409).json({ error: `Student ID "${nextStudentId}" is already in use.` });
      return;
    }

    const updated: StoredStudentRecord = {
      ...current,
      name: nextName,
      classLevel: nextClass,
      mobile: nextMobile,
      studentId: nextStudentId,
      isActive: nextActive,
      updatedAt: new Date().toISOString(),
    };
    store.students[idx] = updated;
    writeStudentsStore(store);

    if (!nextActive) {
      revokeSessionsForStudent(updated.id);
    }

    res.json({ student: toPublicStudentProfile(updated) });
  });

  app.post('/api/admin/students/:id/reset-password', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const { newPassword } = (req.body || {}) as { newPassword?: string };
    if (!newPassword || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be 6 to 128 characters.' });
      return;
    }

    const store = readStudentsStore();
    const idx = store.students.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Student not found.' });
      return;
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
        ? { ...r, status: 'resolved', resolvedAt: nowIso }
        : r,
    );

    writeStudentsStore(store);
    revokeSessionsForStudent(updated.id);
    res.json({ ok: true, student: toPublicStudentProfile(updated) });
  });

  app.delete('/api/admin/students/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const store = readStudentsStore();
    const nextStudents = store.students.filter((s) => s.id !== id);
    if (nextStudents.length === store.students.length) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    store.students = nextStudents;
    delete store.notesByStudent[id];
    writeStudentsStore(store);
    revokeSessionsForStudent(id);
    res.json({ ok: true });
  });

  app.post('/api/admin/password-requests/:id/resolve', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const store = readStudentsStore();
    const idx = (store.passwordResetRequests || []).findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Reset request not found.' });
      return;
    }
    store.passwordResetRequests[idx] = {
      ...store.passwordResetRequests[idx],
      status: 'resolved',
      resolvedAt: new Date().toISOString(),
    };
    writeStudentsStore(store);
    res.json({ ok: true, request: store.passwordResetRequests[idx] });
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

  // Vite Middleware in Development / Static Dist in Production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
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

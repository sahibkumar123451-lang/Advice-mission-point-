import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInAnonymously,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type FirestoreSettings,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AppSeoConfig,
  CoachingInfo,
  DailyUpdateItem,
  FeedbackRatingItem,
  GalleryItem,
  LearningResource,
  LearningResourceKind,
  PublicFeedbackItem,
  SiteData,
  SocialLinks,
  StudentProfile,
  TeacherProfile,
} from '../types/coaching';
import {
  computeAdminProofHash,
  extractFirebaseErrorText,
  hashNormalizedEmail,
  isTransientFirebaseNetworkError,
  retryWithExponentialBackoff,
  sortDailyUpdatesByDate,
  validateFeedbackInput,
} from './coachingLogic';
import {
  loadLocalStudentDirectory,
  mergeStudentDirectories,
  removeLocalStudentFromDirectory,
  upsertLocalStudentDirectory,
} from './studentProfile';
import type { AiLearningQueueItem, LearningQueueStatus } from './aiLearningQueue';
import type { SelfNoteDocument } from './selfNotesLogic';

export const ADMIN_GOOGLE_PROOF_SENTINEL = 'GOOGLE_VERIFIED_ADMIN_SESSION';

function isGoogleSessionSentinel(adminProofHash?: string | null): boolean {
  return adminProofHash === ADMIN_GOOGLE_PROOF_SENTINEL && Boolean(getSignedInAdminQueueEmail());
}

function isQuotaOrOfflineError(error: unknown): boolean {
  if (isTransientFirebaseNetworkError(error)) {
    return true;
  }
  const text = extractFirebaseErrorText(error).toLowerCase();
  return (
    text.includes('offline') ||
    text.includes('unavailable') ||
    text.includes('network') ||
    text.includes('quota') ||
    text.includes('resource-exhausted') ||
    text.includes('failed-precondition') ||
    text.includes('deadline-exceeded')
  );
}

const app = initializeApp(firebaseConfig);
const isBrowserRuntime = typeof window !== 'undefined';
const firestoreSettings: FirestoreSettings = isBrowserRuntime
  ? {
      experimentalAutoDetectLongPolling: true,
      experimentalLongPollingOptions: {
        timeoutSeconds: 20,
      },
    }
  : {};

export const db = initializeFirestore(
  app,
  firestoreSettings,
  firebaseConfig.firestoreDatabaseId,
);
export const auth = getAuth(app);

const FIRESTORE_REST_DOCS_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;

type FirestoreRestValue = {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string | number;
  doubleValue?: number;
  stringValue?: string;
  timestampValue?: string;
  referenceValue?: string;
  bytesValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
  geoPointValue?: { latitude?: number; longitude?: number };
};

interface FirestoreRestDocResponse {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

interface FirestoreRestFieldFilter {
  field: { fieldPath: string };
  op: 'EQUAL' | 'GREATER_THAN_OR_EQUAL' | 'GREATER_THAN' | 'LESS_THAN' | 'LESS_THAN_OR_EQUAL';
  value: FirestoreRestValue;
}

function decodeFirestoreRestValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('referenceValue' in val) return String(val.referenceValue);
  if ('bytesValue' in val) return String(val.bytesValue);
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map((item) => decodeFirestoreRestValue(item))
      : [];
  }
  if ('mapValue' in val) {
    return decodeFirestoreRestFields(val.mapValue?.fields);
  }
  if ('geoPointValue' in val && val.geoPointValue) {
    return {
      latitude: Number(val.geoPointValue.latitude || 0),
      longitude: Number(val.geoPointValue.longitude || 0),
    };
  }
  return undefined;
}

function decodeFirestoreRestFields(
  fields: Record<string, FirestoreRestValue> | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [key, value] of Object.entries(fields)) {
    const decoded = decodeFirestoreRestValue(value);
    if (decoded !== undefined) {
      out[key] = decoded;
    }
  }
  return out;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function firestoreRestGetDoc(
  collectionPath: string,
  docId: string,
  timeoutMs = 8000,
): Promise<{ ok: boolean; exists: boolean; data: Record<string, unknown> }> {
  const url = `${FIRESTORE_REST_DOCS_BASE}/${encodeURIComponent(collectionPath)}/${encodeURIComponent(docId)}`;
  const res = await fetchWithTimeout(
    url,
    { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-cache' },
    timeoutMs,
  );
  if (res.status === 404) {
    return { ok: true, exists: false, data: {} };
  }
  if (!res.ok) {
    return { ok: false, exists: false, data: {} };
  }
  const json = (await res.json()) as FirestoreRestDocResponse;
  return {
    ok: true,
    exists: Boolean(json?.fields),
    data: decodeFirestoreRestFields(json?.fields),
  };
}

async function firestoreRestRunQuery(
  collectionId: string,
  filters: FirestoreRestFieldFilter[],
  maxDocs: number,
  timeoutMs = 12000,
): Promise<{ ok: boolean; docs: Array<{ id: string; data: Record<string, unknown> }> }> {
  const where =
    filters.length === 1
      ? { fieldFilter: filters[0] }
      : {
          compositeFilter: {
            op: 'AND',
            filters: filters.map((fieldFilter) => ({ fieldFilter })),
          },
        };
  const res = await fetchWithTimeout(
    `${FIRESTORE_REST_DOCS_BASE}:runQuery`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where,
          limit: maxDocs,
        },
      }),
    },
    timeoutMs,
  );
  if (!res.ok) {
    return { ok: false, docs: [] };
  }
  const rows = (await res.json()) as Array<{ document?: FirestoreRestDocResponse }>;
  if (!Array.isArray(rows)) {
    return { ok: false, docs: [] };
  }
  const docs: Array<{ id: string; data: Record<string, unknown> }> = [];
  for (const row of rows) {
    const docNode = row?.document;
    if (!docNode?.name) continue;
    const parts = docNode.name.split('/');
    const docId = parts[parts.length - 1] || '';
    if (!docId) continue;
    docs.push({ id: docId, data: decodeFirestoreRestFields(docNode.fields) });
  }
  return { ok: true, docs };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (
    typeof window === 'undefined' ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return;
  }
  try {
    await firestoreRestGetDoc('test', 'connection', 5000);
  } catch {
    // Gracefully operate with cached/offline snapshot data until reconnected
  }
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 1500);
}

function createAdminAuthNonceId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `nonce-${Date.now().toString(36)}-${rand}`;
}

function toIsoString(value: unknown, fallback = new Date().toISOString()): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return fallback;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function mapCoachingDoc(data: Record<string, unknown>): CoachingInfo {
  return {
    name: String(data.name || ''),
    tagline: String(data.tagline || ''),
    welcomeHeadline: String(data.welcomeHeadline || ''),
    welcomeSubtitle: String(data.welcomeSubtitle || ''),
    aboutHeading: String(data.aboutHeading || ''),
    aboutDescription: String(data.aboutDescription || ''),
    classesRangeText: String(data.classesRangeText || ''),
    features: Array.isArray(data.features) ? data.features.map(String) : [],
    address: String(data.address || ''),
    googleMapsUrl: String(data.googleMapsUrl || ''),
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    officeHours: String(data.officeHours || ''),
    heroMediaUrl: typeof data.heroMediaUrl === 'string' ? data.heroMediaUrl : '',
    heroMediaType: data.heroMediaType === 'video' ? 'video' : 'image',
    ...(typeof data.heroCaptionTitle === 'string'
      ? { heroCaptionTitle: data.heroCaptionTitle }
      : {}),
    ...(typeof data.heroCaptionText === 'string'
      ? { heroCaptionText: data.heroCaptionText }
      : {}),
  };
}

function mapTeacherDoc(data: Record<string, unknown>): TeacherProfile {
  return {
    name: String(data.name || ''),
    roleTitle: String(data.roleTitle || ''),
    photoUrl: String(data.photoUrl || ''),
    ...(typeof data.photoCaption === 'string'
      ? { photoCaption: data.photoCaption }
      : {}),
    introduction: String(data.introduction || ''),
    qualifications: String(data.qualifications || ''),
    experience: String(data.experience || ''),
    skills: Array.isArray(data.skills) ? data.skills.map(String) : [],
    classesTaught: String(data.classesTaught || ''),
    subjectsTaught: Array.isArray(data.subjectsTaught)
      ? data.subjectsTaught.map(String)
      : [],
  };
}

function mapAppConfigDoc(data: Record<string, unknown>): AppSeoConfig {
  return {
    seoTitle: String(data.seoTitle || ''),
    metaDescription: String(data.metaDescription || ''),
    keywords: String(data.keywords || ''),
    canonicalUrl: String(data.canonicalUrl || ''),
    faviconUrl: String(data.faviconUrl || ''),
    ogTitle: String(data.ogTitle || ''),
    ogDescription: String(data.ogDescription || ''),
    ogImageUrl: String(data.ogImageUrl || ''),
    robotsTxt: String(data.robotsTxt || ''),
    sitemapXml: String(data.sitemapXml || ''),
    typingAssetsUrl: String(data.typingAssetsUrl || ''),
    typingAssetsInstallUrl: String(data.typingAssetsInstallUrl || ''),
    appVersion: String(data.appVersion || 'v2.4.0'),
    appReleaseNotes: String(data.appReleaseNotes || ''),
  };
}

function mapGalleryDoc(docId: string, data: Record<string, unknown>): GalleryItem {
  return {
    id: String(data.id || docId),
    title: String(data.title || ''),
    caption: String(data.caption || ''),
    category: data.category as GalleryItem['category'],
    mediaType: data.mediaType as GalleryItem['mediaType'],
    mediaUrl: String(data.mediaUrl || ''),
    thumbnailUrl: typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : undefined,
    classLevel: typeof data.classLevel === 'string' ? data.classLevel : undefined,
    subject: typeof data.subject === 'string' ? data.subject : undefined,
    chapter: typeof data.chapter === 'string' ? data.chapter : undefined,
    topic: typeof data.topic === 'string' ? data.topic : undefined,
    published: Boolean(data.published),
    createdAt: toIsoString(data.createdAt),
  };
}

function mapLearningDoc(docId: string, data: Record<string, unknown>): LearningResource {
  return {
    id: String(data.id || docId),
    title: String(data.title || ''),
    topicArea: String(data.topicArea || ''),
    resourceKind: (
      data.resourceKind === 'pdf'
        ? 'pdf'
        : data.resourceKind === 'note'
          ? 'note'
          : undefined
    ) as LearningResourceKind | undefined,
    classLevel: typeof data.classLevel === 'string' ? data.classLevel : undefined,
    subject: typeof data.subject === 'string' ? data.subject : undefined,
    chapter: typeof data.chapter === 'string' ? data.chapter : undefined,
    topic: typeof data.topic === 'string' ? data.topic : undefined,
    summary: String(data.summary || ''),
    content: String(data.content || ''),
    languageNote: String(data.languageNote || 'Hindi + English Bilingual'),
    keyFormulas: Array.isArray(data.keyFormulas)
      ? data.keyFormulas.map(String)
      : [],
    pdfUrl: typeof data.pdfUrl === 'string' ? data.pdfUrl : undefined,
    pdfName: typeof data.pdfName === 'string' ? data.pdfName : undefined,
    published: Boolean(data.published),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapDailyUpdateDoc(docId: string, data: Record<string, unknown>): DailyUpdateItem {
  const mediaType = (data.mediaType || 'none') as DailyUpdateItem['mediaType'];
  return {
    id: String(data.id || docId),
    title: String(data.title || ''),
    description: String(data.description || ''),
    date: String(data.date || ''),
    mediaType,
    mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
    fileName: typeof data.fileName === 'string' ? data.fileName : undefined,
    published: Boolean(data.published),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapFeedbackDoc(docId: string, data: Record<string, unknown>): FeedbackRatingItem {
  return {
    id: String(data.id || docId),
    fullName: String(data.fullName || ''),
    rating: Number(data.rating || 5),
    suggestions: Array.isArray(data.suggestions) ? data.suggestions.map(String) : undefined,
    feedback: String(data.feedback || ''),
    approvedForPublic: Boolean(data.approvedForPublic),
    createdAt: toIsoString(data.createdAt),
  };
}

function mapStudentDirectoryDoc(docId: string, data: Record<string, unknown>): StudentProfile {
  return {
    id: String(data.id || docId),
    studentId: String(data.studentId || docId),
    name: String(data.name || ''),
    classLevel: String(data.classLevel || 'Class 12'),
    mobile: '',
    email: '',
    avatarId: typeof data.avatarId === 'string' ? data.avatarId : 'scholar-blue',
    photoUrl: typeof data.photoUrl === 'string' && data.photoUrl ? data.photoUrl : undefined,
    isActive: data.isActive !== false,
    passwordVersion: 1,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

/**
 * Verifies the Admin Passcode directly against Cloud Firestore rules via a single-use proof write.
 * No Google popup sign-in or backend API is required.
 */
export async function verifyAdminPasscodeInCloud(
  passcode: string,
): Promise<{ ok: boolean; proofHash?: string; error?: string }> {
  const clean = (passcode || '').normalize('NFC').trim();
  if (!clean) {
    return { ok: false, error: 'Please enter the admin passcode.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'Please connect to the internet to verify your admin passcode.',
    };
  }

  try {
    const proofHash = await computeAdminProofHash(clean);
    const nonceId = createAdminAuthNonceId();
    const batch = writeBatch(db);
    batch.set(doc(db, 'adminWriteAuth', nonceId), {
      proofHash,
      createdAt: serverTimestamp(),
    });
    await Promise.race([
      retryWithExponentialBackoff(() => batch.commit(), {
        maxRetries: 0,
        baseDelayMs: 300,
        maxDelayMs: 800,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('cloud-firestore-timeout')), 3500),
      ),
    ]);
    return { ok: true, proofHash };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied') || text.includes('missing or insufficient permissions')) {
      return { ok: false, error: 'Incorrect admin passcode. Please try again.' };
    }
    if (isTransientFirebaseNetworkError(error)) {
      return {
        ok: false,
        error: 'Unable to reach Cloud Firestore. Please check your internet connection.',
      };
    }
    return { ok: false, error: 'Unable to verify passcode right now. Please try again.' };
  }
}

/**
 * Updates the Admin Passcode digest in Cloud Firestore atomically.
 */
export async function changeAdminPasscodeInCloud(
  currentPasscode: string,
  newPasscode: string,
): Promise<{ ok: boolean; newProofHash?: string; error?: string }> {
  const cleanCurrent = (currentPasscode || '').trim();
  const cleanNew = (newPasscode || '').trim();
  if (!cleanCurrent) {
    return { ok: false, error: 'Current passcode is required.' };
  }
  if (cleanNew.length < 6) {
    return { ok: false, error: 'New passcode must be at least 6 characters.' };
  }

  try {
    const currentProofHash = await computeAdminProofHash(cleanCurrent);
    const newProofHash = await computeAdminProofHash(cleanNew);
    const nonceId = createAdminAuthNonceId();
    const batch = writeBatch(db);
    if (!isGoogleSessionSentinel(currentPasscode)) {
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: currentProofHash,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'adminConfig', 'security'), {
      passcodeHash: newProofHash,
      lastAuthNonce: nonceId,
      updatedAt: serverTimestamp(),
    });
    await retryWithExponentialBackoff(() => batch.commit(), {
      maxRetries: 2,
      baseDelayMs: 450,
      maxDelayMs: 1800,
    });
    return { ok: true, newProofHash };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied') || text.includes('missing or insufficient permissions')) {
      return { ok: false, error: 'Current passcode is incorrect or requires Google Admin auth to initialize.' };
    }
    return { ok: false, error: 'Could not update admin passcode right now. Please try again.' };
  }
}

export async function loadPublicSiteFromFirestore(): Promise<Partial<SiteData>> {
  const result: Partial<SiteData> = {};
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return result;
  }

  try {
    const [coachingRes, socialRes, teacherRes, appConfigRes] = await Promise.all([
      firestoreRestGetDoc('coachingConfig', 'main'),
      firestoreRestGetDoc('socialLinksConfig', 'main'),
      firestoreRestGetDoc('teacherConfig', 'main'),
      firestoreRestGetDoc('appConfig', 'main'),
    ]);

    if (coachingRes.ok && coachingRes.exists) {
      result.coaching = mapCoachingDoc(coachingRes.data);
    }

    if (socialRes.ok && socialRes.exists) {
      const data = socialRes.data;
      result.socialLinks = {
        whatsapp: String(data.whatsapp || ''),
        instagram: String(data.instagram || ''),
        facebook: String(data.facebook || ''),
        youtube: String(data.youtube || ''),
      };
    }

    if (teacherRes.ok && teacherRes.exists) {
      result.teacher = mapTeacherDoc(teacherRes.data);
    }

    if (appConfigRes.ok && appConfigRes.exists) {
      result.appConfig = mapAppConfigDoc(appConfigRes.data);
    }
  } catch (error) {
    if (isQuotaOrOfflineError(error)) {
      return result;
    }
  }

  try {
    const galRes = await firestoreRestRunQuery(
      'galleryItems',
      [{ field: { fieldPath: 'published' }, op: 'EQUAL', value: { booleanValue: true } }],
      150,
    );
    if (galRes.ok && galRes.docs.length > 0) {
      result.gallery = galRes.docs
        .map((d) => mapGalleryDoc(d.id, d.data))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch {
    // Keep offline/cached gallery data on transient network failure
  }

  try {
    const hubRes = await firestoreRestRunQuery(
      'learningHubItems',
      [{ field: { fieldPath: 'published' }, op: 'EQUAL', value: { booleanValue: true } }],
      150,
    );
    if (hubRes.ok && hubRes.docs.length > 0) {
      result.learningHub = hubRes.docs
        .map((d) => mapLearningDoc(d.id, d.data))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
  } catch {
    // Keep offline/cached learning hub data on transient network failure
  }

  try {
    const updRes = await firestoreRestRunQuery(
      'dailyUpdates',
      [{ field: { fieldPath: 'published' }, op: 'EQUAL', value: { booleanValue: true } }],
      100,
    );
    if (updRes.ok && updRes.docs.length > 0) {
      result.dailyUpdates = sortDailyUpdatesByDate(
        updRes.docs.map((d) => mapDailyUpdateDoc(d.id, d.data)),
      );
    }
  } catch {
    // Keep offline/cached daily updates on transient network failure
  }

  try {
    const pubFbRes = await firestoreRestRunQuery(
      'feedbackRatings',
      [
        { field: { fieldPath: 'schemaVersion' }, op: 'EQUAL', value: { integerValue: '2' } },
        { field: { fieldPath: 'rating' }, op: 'GREATER_THAN_OR_EQUAL', value: { integerValue: '1' } },
        { field: { fieldPath: 'approvedForPublic' }, op: 'EQUAL', value: { booleanValue: true } },
      ],
      80,
    );
    if (pubFbRes.ok && pubFbRes.docs.length > 0) {
      result.publicFeedbacks = pubFbRes.docs
        .map((d) => mapFeedbackDoc(d.id, d.data))
        .filter((f) => f.approvedForPublic === true)
        .map(
          (f): PublicFeedbackItem => ({
            id: f.id,
            fullName: f.fullName,
            rating: f.rating,
            suggestions: f.suggestions,
            feedback: f.feedback,
            approvedForPublic: true,
            createdAt: f.createdAt,
          }),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch {
    // Public approved feedback query ignores legacy docs or unpopulated collections gracefully
  }

  return result;
}

export function subscribeToPublicSiteFromFirestore(
  onCloudChange: (partial: Partial<SiteData>) => void,
  onError?: (err: Error) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let disposed = false;
  let inFlight = false;
  let lastSyncAt = Date.now();
  const MIN_REFRESH_INTERVAL_MS = 90_000;
  const BACKGROUND_POLL_INTERVAL_MS = 300_000;

  const hasData = (cloud: Partial<SiteData>): boolean =>
    Boolean(
      cloud.coaching ||
        cloud.socialLinks ||
        cloud.teacher ||
        cloud.appConfig ||
        cloud.gallery !== undefined ||
        cloud.learningHub !== undefined ||
        cloud.dailyUpdates !== undefined ||
        cloud.publicFeedbacks !== undefined,
    );

  const runSync = async (force = false) => {
    if (disposed || inFlight) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && !force) return;
    const now = Date.now();
    if (!force && now - lastSyncAt < MIN_REFRESH_INTERVAL_MS) return;

    inFlight = true;
    lastSyncAt = now;
    try {
      const cloud = await loadPublicSiteFromFirestore();
      if (!disposed && hasData(cloud)) {
        onCloudChange(cloud);
      }
    } catch (err) {
      if (!disposed && !isQuotaOrOfflineError(err) && onError && err instanceof Error) {
        onError(err);
      }
    } finally {
      inFlight = false;
    }
  };

  const handleFocus = () => {
    void runSync(false);
  };

  const handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void runSync(false);
    }
  };

  const handleOnline = () => {
    void runSync(true);
  };

  window.addEventListener('focus', handleFocus);
  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  const pollTimer = window.setInterval(() => {
    void runSync(false);
  }, BACKGROUND_POLL_INTERVAL_MS);

  return () => {
    disposed = true;
    window.removeEventListener('focus', handleFocus);
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.clearInterval(pollTimer);
  };
}

export async function loadAllAdminSiteDataFromFirestore(): Promise<Partial<SiteData>> {
  const listAllByPublishedFlag = async (collectionName: string) => {
    const pubSnap = await retryWithExponentialBackoff(
      () => getDocs(query(collection(db, collectionName), where('published', '==', true))),
      { maxRetries: 1, baseDelayMs: 350, maxDelayMs: 1200 },
    );
    const byId = new Map<string, Record<string, unknown>>();
    for (const d of pubSnap.docs) byId.set(d.id, d.data());
    if (getSignedInAdminQueueEmail()) {
      try {
        const draftSnap = await getDocs(
          query(collection(db, collectionName), where('published', '==', false)),
        );
        for (const d of draftSnap.docs) byId.set(d.id, d.data());
      } catch {
        // Ignore if Google admin claims are unavailable
      }
    }
    return Array.from(byId.entries());
  };

  const [publicRes, galEntries, hubEntries, updEntries, studentsList] = await Promise.all([
    loadPublicSiteFromFirestore(),
    listAllByPublishedFlag('galleryItems').catch((error) => {
      if (!isQuotaOrOfflineError(error)) {
        handleFirestoreError(error, OperationType.LIST, 'galleryItems');
      }
      return [] as Array<[string, Record<string, unknown>]>;
    }),
    listAllByPublishedFlag('learningHubItems').catch((error) => {
      if (!isQuotaOrOfflineError(error)) {
        handleFirestoreError(error, OperationType.LIST, 'learningHubItems');
      }
      return [] as Array<[string, Record<string, unknown>]>;
    }),
    listAllByPublishedFlag('dailyUpdates').catch((error) => {
      if (!isQuotaOrOfflineError(error)) {
        handleFirestoreError(error, OperationType.LIST, 'dailyUpdates');
      }
      return [] as Array<[string, Record<string, unknown>]>;
    }),
    loadStudentDirectoryFromCloud().catch(() => []),
  ]);

  const result: Partial<SiteData> = { ...publicRes };

  if (galEntries.length > 0) {
    result.gallery = galEntries
      .map(([id, data]) => mapGalleryDoc(id, data))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  if (hubEntries.length > 0) {
    result.learningHub = hubEntries
      .map(([id, data]) => mapLearningDoc(id, data))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  if (updEntries.length > 0) {
    result.dailyUpdates = sortDailyUpdatesByDate(
      updEntries.map(([id, data]) => mapDailyUpdateDoc(id, data)),
    );
  }

  if (getSignedInAdminQueueEmail()) {
    try {
      const fbSnap = await retryWithExponentialBackoff(
        () =>
          getDocs(
            query(
              collection(db, 'feedbackRatings'),
              where('schemaVersion', '==', 2),
              where('rating', '>=', 1),
            ),
          ),
        { maxRetries: 1, baseDelayMs: 350, maxDelayMs: 1200 },
      );
      if (!fbSnap.empty) {
        result.feedbacks = fbSnap.docs
          .map((d) => mapFeedbackDoc(d.id, d.data()))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }
    } catch {
      // Ignore if unpopulated or permission denied
    }
  } else if (result.publicFeedbacks) {
    result.feedbacks = result.publicFeedbacks.map((f) => ({ ...f }));
  }

  result.students = studentsList;

  return result;
}

export async function saveCoachingAndSocialsToCloud(
  coaching: CoachingInfo,
  socialLinks: SocialLinks,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  const nonceId = createAdminAuthNonceId();
  const useGoogleAuth = isGoogleSessionSentinel(adminProofHash);
  try {
    const batch = writeBatch(db);
    if (!useGoogleAuth) {
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(
      doc(db, 'coachingConfig', 'main'),
      stripUndefined({
        name: coaching.name.slice(0, 120),
        tagline: coaching.tagline.slice(0, 200),
        welcomeHeadline: (coaching.welcomeHeadline || '').slice(0, 240),
        welcomeSubtitle: (coaching.welcomeSubtitle || '').slice(0, 600),
        aboutHeading: (coaching.aboutHeading || '').slice(0, 200),
        aboutDescription: (coaching.aboutDescription || '').slice(0, 3000),
        classesRangeText: (coaching.classesRangeText || '').slice(0, 300),
        features: Array.isArray(coaching.features)
          ? coaching.features.slice(0, 30).map((f) => String(f).slice(0, 240))
          : [],
        address: coaching.address.slice(0, 300),
        googleMapsUrl: coaching.googleMapsUrl.slice(0, 600),
        phone: (coaching.phone || '').slice(0, 80),
        email: (coaching.email || '').slice(0, 160),
        officeHours: (coaching.officeHours || '').slice(0, 160),
        heroMediaUrl: (coaching.heroMediaUrl || '').slice(0, 800000),
        heroMediaType: coaching.heroMediaType === 'video' ? 'video' : 'image',
        heroCaptionTitle:
          coaching.heroCaptionTitle !== undefined
            ? coaching.heroCaptionTitle.trim().slice(0, 160)
            : undefined,
        heroCaptionText:
          coaching.heroCaptionText !== undefined
            ? coaching.heroCaptionText.trim().slice(0, 500)
            : undefined,
        lastAuthNonce: nonceId,
        updatedAt: serverTimestamp(),
      }),
    );
    batch.set(doc(db, 'socialLinksConfig', 'main'), {
      whatsapp: socialLinks.whatsapp.slice(0, 500),
      instagram: socialLinks.instagram.slice(0, 500),
      facebook: socialLinks.facebook.slice(0, 500),
      youtube: socialLinks.youtube.slice(0, 500),
      lastAuthNonce: nonceId,
      updatedAt: serverTimestamp(),
    });

    await retryWithExponentialBackoff(() => batch.commit(), {
      maxRetries: 3,
      baseDelayMs: 500,
      maxDelayMs: 2500,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'coachingConfig/main');
  }
}

export async function saveTeacherToCloud(
  teacher: TeacherProfile,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  const nonceId = createAdminAuthNonceId();
  const useGoogleAuth = isGoogleSessionSentinel(adminProofHash);
  try {
    const batch = writeBatch(db);
    if (!useGoogleAuth) {
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(
      doc(db, 'teacherConfig', 'main'),
      stripUndefined({
        name: teacher.name.slice(0, 160),
        roleTitle: (teacher.roleTitle || '').slice(0, 200),
        photoUrl: (teacher.photoUrl || '').slice(0, 800000),
        photoCaption:
          teacher.photoCaption !== undefined
            ? teacher.photoCaption.trim().slice(0, 500)
            : '',
        introduction: teacher.introduction.slice(0, 3000),
        qualifications: teacher.qualifications.slice(0, 400),
        experience: teacher.experience.slice(0, 400),
        skills: teacher.skills.slice(0, 25).map((s) => s.slice(0, 160)),
        classesTaught: teacher.classesTaught.slice(0, 200),
        subjectsTaught: teacher.subjectsTaught.slice(0, 25).map((s) => s.slice(0, 160)),
        lastAuthNonce: nonceId,
        updatedAt: serverTimestamp(),
      }),
    );

    await retryWithExponentialBackoff(() => batch.commit(), {
      maxRetries: 3,
      baseDelayMs: 500,
      maxDelayMs: 2500,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'teacherConfig/main');
  }
}

export async function saveGalleryItemToCloud(
  item: GalleryItem,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  const ref = doc(db, 'galleryItems', item.id);
  try {
    await retryWithExponentialBackoff(async () => {
      let createdAt: unknown = serverTimestamp();
      try {
        const existing = await getDoc(ref);
        if (existing.exists() && existing.data()?.createdAt) {
          createdAt = existing.data().createdAt;
        }
      } catch {
        // Treat as a new document if pre-read fails
      }
      const nonceId = createAdminAuthNonceId();

      const payload: Record<string, unknown> = {
        id: item.id,
        title: item.title.slice(0, 200),
        caption: (item.caption || '').slice(0, 1000),
        category: item.category,
        mediaType: item.mediaType,
        mediaUrl: item.mediaUrl.slice(0, 800000),
        published: Boolean(item.published),
        lastAuthNonce: nonceId,
        createdAt,
        updatedAt: serverTimestamp(),
      };
      if (item.thumbnailUrl?.trim()) {
        payload.thumbnailUrl = item.thumbnailUrl.trim().slice(0, 800000);
      }
      if (item.classLevel?.trim()) {
        payload.classLevel = item.classLevel.trim().slice(0, 60);
      }
      if (item.subject?.trim()) {
        payload.subject = item.subject.trim().slice(0, 80);
      }
      if (item.chapter?.trim()) {
        payload.chapter = item.chapter.trim().slice(0, 160);
      }
      if (item.topic?.trim()) {
        payload.topic = item.topic.trim().slice(0, 160);
      }

      const batch = writeBatch(db);
      if (!isGoogleSessionSentinel(adminProofHash)) {
        batch.set(doc(db, 'adminWriteAuth', nonceId), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(ref, payload);
      await batch.commit();
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `galleryItems/${item.id}`);
  }
}

export async function deleteGalleryItemFromCloud(
  id: string,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  try {
    await retryWithExponentialBackoff(async () => {
      const batch = writeBatch(db);
      if (!isGoogleSessionSentinel(adminProofHash)) {
        batch.set(doc(db, 'adminDeleteTickets', 'galleryItems', 'items', id), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
      }
      batch.delete(doc(db, 'galleryItems', id));
      await batch.commit();
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `galleryItems/${id}`);
  }
}

export async function saveLearningResourceToCloud(
  resource: LearningResource,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  const ref = doc(db, 'learningHubItems', resource.id);
  try {
    await retryWithExponentialBackoff(async () => {
      const nonceId = createAdminAuthNonceId();
      const payload: Record<string, unknown> = {
        id: resource.id,
        title: resource.title.slice(0, 200),
        topicArea: resource.topicArea.slice(0, 120),
        summary: (resource.summary || '').slice(0, 1000),
        content: (resource.content || '').slice(0, 12000),
        languageNote: (resource.languageNote || 'Hindi + English Bilingual').slice(0, 120),
        keyFormulas: resource.keyFormulas.slice(0, 25).map((f) => f.slice(0, 240)),
        published: Boolean(resource.published),
        lastAuthNonce: nonceId,
        updatedAt: serverTimestamp(),
      };
      if (resource.resourceKind === 'pdf' || resource.resourceKind === 'note') {
        payload.resourceKind = resource.resourceKind;
      }
      if (resource.classLevel?.trim()) {
        payload.classLevel = resource.classLevel.trim().slice(0, 60);
      }
      if (resource.subject?.trim()) {
        payload.subject = resource.subject.trim().slice(0, 80);
      }
      if (resource.chapter?.trim()) {
        payload.chapter = resource.chapter.trim().slice(0, 160);
      }
      if (resource.topic?.trim()) {
        payload.topic = resource.topic.trim().slice(0, 160);
      }
      if (resource.pdfUrl?.trim()) {
        payload.pdfUrl = resource.pdfUrl.trim().slice(0, 800000);
      }
      if (resource.pdfName?.trim()) {
        payload.pdfName = resource.pdfName.trim().slice(0, 240);
      }

      const batch = writeBatch(db);
      if (!isGoogleSessionSentinel(adminProofHash)) {
        batch.set(doc(db, 'adminWriteAuth', nonceId), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(ref, payload);
      await batch.commit();
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `learningHubItems/${resource.id}`);
  }
}

export async function deleteLearningResourceFromCloud(
  id: string,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  try {
    await retryWithExponentialBackoff(async () => {
      const batch = writeBatch(db);
      if (!isGoogleSessionSentinel(adminProofHash)) {
        batch.set(doc(db, 'adminDeleteTickets', 'learningHubItems', 'items', id), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
      }
      batch.delete(doc(db, 'learningHubItems', id));
      await batch.commit();
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `learningHubItems/${id}`);
  }
}

export async function saveDailyUpdateToCloud(
  item: DailyUpdateItem,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  const ref = doc(db, 'dailyUpdates', item.id);
  try {
    await retryWithExponentialBackoff(async () => {
      let createdAt: unknown = serverTimestamp();
      try {
        const existing = await getDoc(ref);
        if (existing.exists() && existing.data()?.createdAt) {
          createdAt = existing.data().createdAt;
        }
      } catch {
        // Treat as a new document if pre-read fails
      }
      const nonceId = createAdminAuthNonceId();

      const payload: Record<string, unknown> = {
        id: item.id,
        title: item.title.slice(0, 200),
        description: (item.description || '').slice(0, 4000),
        date: item.date.slice(0, 10),
        mediaType: item.mediaType,
        published: Boolean(item.published),
        lastAuthNonce: nonceId,
        createdAt,
        updatedAt: serverTimestamp(),
      };
      if (item.mediaType !== 'none' && item.mediaUrl?.trim()) {
        payload.mediaUrl = item.mediaUrl.trim().slice(0, 800000);
      }
      if (item.mediaType !== 'none' && item.fileName?.trim()) {
        payload.fileName = item.fileName.trim().slice(0, 240);
      }

      const batch = writeBatch(db);
      if (!isGoogleSessionSentinel(adminProofHash)) {
        batch.set(doc(db, 'adminWriteAuth', nonceId), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(ref, payload);
      await batch.commit();
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dailyUpdates/${item.id}`);
  }
}

export async function deleteDailyUpdateFromCloud(
  id: string,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  try {
    await retryWithExponentialBackoff(async () => {
      const batch = writeBatch(db);
      if (!isGoogleSessionSentinel(adminProofHash)) {
        batch.set(doc(db, 'adminDeleteTickets', 'dailyUpdates', 'items', id), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
      }
      batch.delete(doc(db, 'dailyUpdates', id));
      await batch.commit();
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `dailyUpdates/${id}`);
  }
}

export async function submitFeedbackToCloud(input: {
  id?: string;
  fullName: string;
  email?: string;
  rating: number;
  suggestions?: string[];
  feedback: string;
}): Promise<{ ok: boolean; duplicate?: boolean; error?: string; id?: string }> {
  const validation = validateFeedbackInput(input);
  if (!validation.valid || !validation.rating) {
    return { ok: false, error: validation.error || 'Please complete your name and rating.' };
  }

  const emailHash = validation.normalizedEmail
    ? await hashNormalizedEmail(validation.normalizedEmail)
    : undefined;
  const docId = (input.id && /^[a-zA-Z0-9_-]{3,80}$/.test(input.id))
    ? input.id
    : emailHash || `fb-${crypto.randomUUID().slice(0, 16)}`;

  const payload: Record<string, unknown> = {
    id: docId,
    fullName: input.fullName.trim().slice(0, 120),
    rating: validation.rating,
    suggestions: (validation.suggestions || []).slice(0, 10).map((s) => s.slice(0, 120)),
    feedback: (input.feedback || '').trim().slice(0, 2000),
    approvedForPublic: false,
    schemaVersion: 2,
    createdAt: serverTimestamp(),
  };

  try {
    await retryWithExponentialBackoff(async () => {
      const batch = writeBatch(db);
      batch.set(doc(db, 'feedbackRatings', docId), payload);
      if (validation.normalizedEmail && emailHash) {
        batch.set(doc(db, 'feedbackPrivateContacts', docId), {
          id: docId,
          email: validation.normalizedEmail.slice(0, 160),
          emailHash,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }, { maxRetries: 2, baseDelayMs: 450, maxDelayMs: 1800 });
    return { ok: true, id: docId };
  } catch (error) {
    const errText = extractFirebaseErrorText(error).toLowerCase();
    if (errText.includes('permission-denied') || errText.includes('already-exists')) {
      return {
        ok: false,
        duplicate: true,
        error: 'Feedback from this email address was already recorded.',
      };
    }
    return {
      ok: false,
      error: 'Unable to submit feedback right now due to a connection issue. Please try again.',
    };
  }
}

export async function updateFeedbackApprovalInCloud(
  id: string,
  approvedForPublic: boolean,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  const nonceId = createAdminAuthNonceId();
  try {
    const batch = writeBatch(db);
    if (!isGoogleSessionSentinel(adminProofHash)) {
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'feedbackRatings', id), {
      approvedForPublic: Boolean(approvedForPublic),
      lastAuthNonce: nonceId,
      updatedAt: serverTimestamp(),
    });
    await retryWithExponentialBackoff(() => batch.commit(), {
      maxRetries: 3,
      baseDelayMs: 500,
      maxDelayMs: 2500,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedbackRatings/${id}`);
  }
}

export async function deleteFeedbackFromCloud(
  id: string,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  try {
    await retryWithExponentialBackoff(async () => {
      const batch = writeBatch(db);
      if (!isGoogleSessionSentinel(adminProofHash)) {
        batch.set(doc(db, 'adminDeleteTickets', 'feedbackRatings', 'items', id), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
      }
      batch.delete(doc(db, 'feedbackRatings', id));
      batch.delete(doc(db, 'feedbackPrivateContacts', id));
      await batch.commit();
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `feedbackRatings/${id}`);
  }
}

export async function saveAppConfigToCloud(
  appConfig: AppSeoConfig,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  const nonceId = createAdminAuthNonceId();
  try {
    const batch = writeBatch(db);
    if (!isGoogleSessionSentinel(adminProofHash)) {
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'appConfig', 'main'), {
      seoTitle: (appConfig.seoTitle || '').slice(0, 200),
      metaDescription: (appConfig.metaDescription || '').slice(0, 600),
      keywords: (appConfig.keywords || '').slice(0, 600),
      canonicalUrl: (appConfig.canonicalUrl || '').slice(0, 500),
      faviconUrl: (appConfig.faviconUrl || '').slice(0, 800000),
      ogTitle: (appConfig.ogTitle || '').slice(0, 200),
      ogDescription: (appConfig.ogDescription || '').slice(0, 600),
      ogImageUrl: (appConfig.ogImageUrl || '').slice(0, 800000),
      robotsTxt: (appConfig.robotsTxt || '').slice(0, 4000),
      sitemapXml: (appConfig.sitemapXml || '').slice(0, 12000),
      typingAssetsUrl: (appConfig.typingAssetsUrl || '').slice(0, 500),
      typingAssetsInstallUrl: (appConfig.typingAssetsInstallUrl || '').slice(0, 500),
      appVersion: (appConfig.appVersion || '').slice(0, 60),
      appReleaseNotes: (appConfig.appReleaseNotes || '').slice(0, 4000),
      lastAuthNonce: nonceId,
      updatedAt: serverTimestamp(),
    });
    await retryWithExponentialBackoff(() => batch.commit(), {
      maxRetries: 3,
      baseDelayMs: 500,
      maxDelayMs: 2500,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/main');
  }
}

/**
 * Syncs local data into Cloud Firestore without erasing existing cloud items.
 */
export async function syncSiteDataToCloudNonDestructive(
  data: SiteData,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  await saveCoachingAndSocialsToCloud(data.coaching, data.socialLinks, adminProofHash);
  await saveTeacherToCloud(data.teacher, adminProofHash);
  if (data.appConfig) {
    await saveAppConfigToCloud(data.appConfig, adminProofHash);
  }

  for (const item of data.gallery) {
    await saveGalleryItemToCloud(item, adminProofHash);
  }
  for (const resource of data.learningHub) {
    await saveLearningResourceToCloud(resource, adminProofHash);
  }
  for (const update of data.dailyUpdates || []) {
    await saveDailyUpdateToCloud(update, adminProofHash);
  }
}

async function ensureStudentAuthUid(): Promise<string | null> {
  if (auth.currentUser?.uid) return auth.currentUser.uid;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  try {
    const cred = await signInAnonymously(auth);
    return cred.user?.uid || null;
  } catch {
    return null;
  }
}

export async function saveStudentDirectoryProfileToCloud(
  profile: StudentProfile,
): Promise<void> {
  if (!profile?.id || !profile?.name?.trim()) return;
  upsertLocalStudentDirectory(profile);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  const uid = await ensureStudentAuthUid();
  if (!uid) return;

  const ref = doc(db, 'studentProfiles', profile.id);
  try {
    await retryWithExponentialBackoff(
      async () => {
        let createdAt: unknown = serverTimestamp();
        let ownerUid = uid;
        try {
          const existingSnap = await getDoc(ref);
          if (existingSnap.exists()) {
            const data = existingSnap.data();
            if (data?.createdAt) createdAt = data.createdAt;
            if (typeof data?.ownerUid === 'string' && data.ownerUid) {
              ownerUid = data.ownerUid;
            }
          }
        } catch {
          // Treat as a new student document if pre-read fails
        }

        const payload: Record<string, unknown> = {
          id: profile.id,
          ownerUid,
          studentId: (profile.studentId || profile.id).slice(0, 40),
          name: profile.name.trim().slice(0, 120),
          classLevel: (profile.classLevel || 'Class 12').trim().slice(0, 40),
          avatarId: (profile.avatarId || 'scholar-blue').trim().slice(0, 60),
          isActive: true,
          schemaVersion: 1,
          createdAt,
          updatedAt: serverTimestamp(),
        };
        if (profile.photoUrl && profile.photoUrl.trim().length > 0 && profile.photoUrl.length <= 800000) {
          payload.photoUrl = profile.photoUrl;
        }

        const batch = writeBatch(db);
        batch.set(ref, payload);
        await batch.commit();
      },
      { maxRetries: 1, baseDelayMs: 400, maxDelayMs: 1200 },
    );
  } catch {
    // Keep student profile safely preserved in local directory if offline or quota-limited
  }
}

export async function loadStudentDirectoryFromCloud(): Promise<StudentProfile[]> {
  const localList = loadLocalStudentDirectory();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return localList;
  }

  // Only verified Google Admin can list the entire student directory; non-admins query only own profile
  const isGoogleAdmin = Boolean(getSignedInAdminQueueEmail());
  const uid = auth.currentUser?.uid;
  if (!isGoogleAdmin && !uid) {
    return localList;
  }

  try {
    const q = isGoogleAdmin
      ? query(
          collection(db, 'studentProfiles'),
          where('schemaVersion', '==', 1),
          where('isActive', '==', true),
        )
      : query(
          collection(db, 'studentProfiles'),
          where('ownerUid', '==', uid),
        );
    const snap = await retryWithExponentialBackoff(
      () => getDocs(q),
      { maxRetries: 1, baseDelayMs: 400, maxDelayMs: 1200 },
    );
    const cloudList = snap.docs.map((d) => mapStudentDirectoryDoc(d.id, d.data()));
    return mergeStudentDirectories(cloudList, localList);
  } catch {
    return localList;
  }
}

export async function deleteStudentDirectoryProfileFromCloud(
  id: string,
  adminProofHash: string,
): Promise<void> {
  if (!adminProofHash) {
    throw new Error('PERMISSION_DENIED: Admin passcode session required.');
  }

  removeLocalStudentFromDirectory(id);

  try {
    await retryWithExponentialBackoff(
      async () => {
        const batch = writeBatch(db);
        if (!isGoogleSessionSentinel(adminProofHash)) {
          batch.set(doc(db, 'adminDeleteTickets', 'studentProfiles', 'items', id), {
            proofHash: adminProofHash,
            createdAt: serverTimestamp(),
          });
        }
        batch.delete(doc(db, 'studentProfiles', id));
        await batch.commit();
      },
      { maxRetries: 2, baseDelayMs: 450, maxDelayMs: 1800 },
    );
  } catch (error) {
    if (isQuotaOrOfflineError(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, `studentProfiles/${id}`);
  }
}

export interface CloudAssistantLearnedFact {
  id: string;
  factText: string;
  questionHint: string;
  keywordsText: string;
  createdAt: string;
}

export async function saveAssistantLearnedFactToCloud(
  fact: CloudAssistantLearnedFact,
  adminProofHash?: string | null,
): Promise<boolean> {
  if (!adminProofHash || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return false;
  }
  const safeId = fact.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const safeText = fact.factText.trim().slice(0, 600);
  if (!safeId || safeText.length < 4) return false;

  const ref = doc(db, 'assistantLearnedFacts', safeId);
  try {
    await retryWithExponentialBackoff(
      async () => {
        const nonceId = createAdminAuthNonceId();
        const batch = writeBatch(db);
        if (!isGoogleSessionSentinel(adminProofHash)) {
          batch.set(doc(db, 'adminWriteAuth', nonceId), {
            proofHash: adminProofHash,
            createdAt: serverTimestamp(),
          });
        }
        batch.set(ref, {
          id: safeId,
          factText: safeText,
          questionHint: fact.questionHint.trim().slice(0, 240),
          keywordsText: fact.keywordsText.trim().slice(0, 400),
          active: true,
          schemaVersion: 1,
          lastAuthNonce: nonceId,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      },
      { maxRetries: 1, baseDelayMs: 350, maxDelayMs: 1000 },
    );
    return true;
  } catch {
    return false;
  }
}

export async function loadAssistantLearnedFactsFromCloud(): Promise<CloudAssistantLearnedFact[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return [];
  }
  try {
    const restRes = await firestoreRestRunQuery(
      'assistantLearnedFacts',
      [
        { field: { fieldPath: 'schemaVersion' }, op: 'EQUAL', value: { integerValue: '1' } },
        { field: { fieldPath: 'active' }, op: 'EQUAL', value: { booleanValue: true } },
      ],
      120,
      8000,
    );
    if (!restRes.ok) {
      return [];
    }
    return restRes.docs
      .map((d) => {
        const data = d.data;
        const createdIso = toIsoString(data.createdAt);
        return {
          id: String(data.id || d.id),
          factText: String(data.factText || '').trim(),
          questionHint: String(data.questionHint || '').trim(),
          keywordsText: String(data.keywordsText || '').trim(),
          createdAt: createdIso,
        };
      })
      .filter((f) => f.factText.length >= 4);
  } catch {
    return [];
  }
}

export async function deleteAssistantLearnedFactFromCloud(
  id: string,
  adminProofHash: string,
): Promise<boolean> {
  if (!adminProofHash || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return false;
  }
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return false;
  try {
    await retryWithExponentialBackoff(
      async () => {
        const batch = writeBatch(db);
        if (!isGoogleSessionSentinel(adminProofHash)) {
          batch.set(doc(db, 'adminDeleteTickets', 'assistantLearnedFacts', 'items', safeId), {
            proofHash: adminProofHash,
            createdAt: serverTimestamp(),
          });
        }
        batch.delete(doc(db, 'assistantLearnedFacts', safeId));
        await batch.commit();
      },
      { maxRetries: 1, baseDelayMs: 350, maxDelayMs: 1000 },
    );
    return true;
  } catch {
    return false;
  }
}

export type AiKnowledgeContentType = 'qa' | 'knowledge' | 'pdf' | 'dataset';

export interface CloudAiKnowledgeItem {
  id: string;
  questionText: string;
  answerText: string;
  category: string;
  keywordsText: string;
  sourceName: string;
  contentType: AiKnowledgeContentType;
  normalizedHash: string;
  searchTokens?: string[];
  importBatchId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function sanitizeSearchTokensForFirestore(tokens: unknown, fallbackText: string): string[] {
  const sourceList = Array.isArray(tokens)
    ? tokens.map((t) => String(t).trim().toLowerCase()).filter((t) => t.length >= 2 && t.length <= 64)
    : [];
  const merged =
    sourceList.length > 0
      ? sourceList
      : fallbackText
          .toLowerCase()
          .replace(/[?!.,।;:'"()[\]{}\\/|`~^*_+=<>-]+/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 2 && t.length <= 64);
  return Array.from(new Set(merged)).slice(0, 40);
}

function mapAiKnowledgeDoc(docId: string, data: Record<string, unknown>): CloudAiKnowledgeItem {
  const cType = data.contentType;
  const contentType: AiKnowledgeContentType =
    cType === 'knowledge' || cType === 'pdf' || cType === 'dataset' ? cType : 'qa';
  const searchTokens = Array.isArray(data.searchTokens)
    ? data.searchTokens.map((t) => String(t).trim().toLowerCase()).filter((t) => t.length >= 2 && t.length <= 64).slice(0, 40)
    : undefined;
  return {
    id: String(data.id || docId),
    questionText: String(data.questionText || '').trim(),
    answerText: String(data.answerText || '').trim(),
    category: String(data.category || 'General').trim(),
    keywordsText: String(data.keywordsText || '').trim(),
    sourceName: String(data.sourceName || 'Manual').trim(),
    contentType,
    normalizedHash: String(data.normalizedHash || ''),
    ...(searchTokens ? { searchTokens } : {}),
    ...(typeof data.importBatchId === 'string' && data.importBatchId
      ? { importBatchId: data.importBatchId.slice(0, 80) }
      : {}),
    active: data.active !== false,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

/**
 * Load active curated AI knowledge entries from Firestore using cursor pagination
 * (supports incremental delta sync via sinceIso when composite index exists, falling back cleanly).
 */
export async function loadAiKnowledgeBaseFromCloud(
  maxItems = 5000,
  sinceIso?: string,
): Promise<CloudAiKnowledgeItem[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return [];
  }
  const targetMax = Math.max(10, Math.min(20000, maxItems));
  const PAGE_SIZE = 500;
  const collected: CloudAiKnowledgeItem[] = [];
  let cursorDoc: QueryDocumentSnapshot | null = null;
  const parsedSinceMs = sinceIso ? Date.parse(sinceIso) : Number.NaN;
  const useDelta = Number.isFinite(parsedSinceMs) && parsedSinceMs > 0;

  try {
    const firstBatchLimit = Math.min(PAGE_SIZE, targetMax);
    const restFilters: FirestoreRestFieldFilter[] = [
      { field: { fieldPath: 'schemaVersion' }, op: 'EQUAL', value: { integerValue: '1' } },
      { field: { fieldPath: 'active' }, op: 'EQUAL', value: { booleanValue: true } },
    ];
    if (useDelta) {
      restFilters.push({
        field: { fieldPath: 'updatedAt' },
        op: 'GREATER_THAN',
        value: { timestampValue: new Date(parsedSinceMs).toISOString() },
      });
    }
    const restFirstPage = await firestoreRestRunQuery(
      'aiKnowledgeBase',
      restFilters,
      firstBatchLimit,
      10000,
    );
    if (restFirstPage.ok && restFirstPage.docs.length < firstBatchLimit) {
      return restFirstPage.docs
        .map((d) => mapAiKnowledgeDoc(d.id, d.data))
        .filter((item) => item.answerText.length >= 2)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    while (collected.length < targetMax) {
      const batchLimit = Math.min(PAGE_SIZE, targetMax - collected.length);
      const q: Query<DocumentData> = useDelta
        ? cursorDoc
          ? query(
              collection(db, 'aiKnowledgeBase'),
              where('schemaVersion', '==', 1),
              where('active', '==', true),
              where('updatedAt', '>', Timestamp.fromMillis(parsedSinceMs)),
              startAfter(cursorDoc),
              limit(batchLimit),
            )
          : query(
              collection(db, 'aiKnowledgeBase'),
              where('schemaVersion', '==', 1),
              where('active', '==', true),
              where('updatedAt', '>', Timestamp.fromMillis(parsedSinceMs)),
              limit(batchLimit),
            )
        : cursorDoc
          ? query(
              collection(db, 'aiKnowledgeBase'),
              where('schemaVersion', '==', 1),
              where('active', '==', true),
              startAfter(cursorDoc),
              limit(batchLimit),
            )
          : query(
              collection(db, 'aiKnowledgeBase'),
              where('schemaVersion', '==', 1),
              where('active', '==', true),
              limit(batchLimit),
            );

      const snap: QuerySnapshot<DocumentData> = await retryWithExponentialBackoff(
        () => getDocs(q),
        {
          maxRetries: 2,
          baseDelayMs: 400,
          maxDelayMs: 1400,
        },
      );

      if (snap.empty) break;
      for (const d of snap.docs) {
        const mapped = mapAiKnowledgeDoc(d.id, d.data());
        if (mapped.answerText.length >= 2) {
          collected.push(mapped);
        }
      }
      if (snap.docs.length < batchLimit) break;
      cursorDoc = snap.docs[snap.docs.length - 1];
    }

    return collected.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    // Graceful fallback if delta composite index is not created yet
    if (useDelta && extractFirebaseErrorText(error).toLowerCase().includes('index')) {
      return loadAiKnowledgeBaseFromCloud(maxItems);
    }
    return collected.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}

/**
 * Direct token-indexed Firestore lookup for huge knowledge bases (10k - 100k+ records).
 * Returns [] silently if offline or if composite index is pending.
 */
export async function queryAiKnowledgeCloudByTokens(
  tokens: string[],
  maxResults = 40,
): Promise<CloudAiKnowledgeItem[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return [];
  }
  const cleanTokens = Array.from(
    new Set(tokens.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 2 && t.length <= 64)),
  ).slice(0, 10);
  if (cleanTokens.length === 0) return [];

  try {
    const q: Query<DocumentData> = query(
      collection(db, 'aiKnowledgeBase'),
      where('schemaVersion', '==', 1),
      where('active', '==', true),
      where('searchTokens', 'array-contains-any', cleanTokens),
      limit(Math.max(10, Math.min(60, maxResults))),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAiKnowledgeDoc(d.id, d.data()))
      .filter((x) => x.answerText.length >= 2);
  } catch {
    return [];
  }
}

/**
 * Read-back server verification confirming newly committed records actually exist in Firestore.
 */
export async function verifyAiKnowledgeDocsInCloud(
  sampleIds: string[],
): Promise<{ verifiedCount: number; checkedCount: number }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { verifiedCount: 0, checkedCount: 0 };
  }
  const cleanIds = Array.from(
    new Set(sampleIds.map((id) => id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)).filter(Boolean)),
  ).slice(0, 5);
  if (cleanIds.length === 0) return { verifiedCount: 0, checkedCount: 0 };

  let verifiedCount = 0;
  for (const id of cleanIds) {
    try {
      const snap = await getDocFromServer(doc(db, 'aiKnowledgeBase', id));
      if (snap.exists() && snap.data()?.active !== false) {
        verifiedCount += 1;
      }
    } catch {
      try {
        const snap = await getDoc(doc(db, 'aiKnowledgeBase', id));
        if (snap.exists() && snap.data()?.active !== false) {
          verifiedCount += 1;
        }
      } catch {
        // ignore single read failure
      }
    }
  }
  return { verifiedCount, checkedCount: cleanIds.length };
}

/**
 * Save (create or update) a single curated AI knowledge item in Firestore.
 * Resolves strictly AFTER Firestore confirms the commit — never fakes success!
 */
export async function saveAiKnowledgeItemToCloud(
  item: CloudAiKnowledgeItem,
  adminProofHash: string,
  isUpdate = false,
): Promise<{ ok: boolean; error?: string; item?: CloudAiKnowledgeItem }> {
  if (!adminProofHash) {
    return { ok: false, error: 'Admin authentication required.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'No internet connection. Please reconnect to save to the database.' };
  }

  const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const answerText = item.answerText.trim().slice(0, 8000);
  if (!safeId || answerText.length < 2) {
    return { ok: false, error: 'Answer/knowledge text must be at least 2 characters.' };
  }

  const searchTokens = sanitizeSearchTokensForFirestore(
    item.searchTokens,
    `${item.questionText} ${item.keywordsText} ${answerText.slice(0, 300)}`,
  );
  const importBatchId = (item.importBatchId || '').trim().slice(0, 80);

  const ref = doc(db, 'aiKnowledgeBase', safeId);
  const useGoogleAuth = isGoogleSessionSentinel(adminProofHash);
  try {
    await retryWithExponentialBackoff(
      async () => {
        let createdAt: unknown = serverTimestamp();
        if (isUpdate) {
          const existingSnap = await getDoc(ref);
          if (existingSnap.exists() && existingSnap.data()?.createdAt) {
            createdAt = existingSnap.data().createdAt;
          }
        }
        const nonceId = createAdminAuthNonceId();
        const batch = writeBatch(db);
        if (!useGoogleAuth) {
          batch.set(doc(db, 'adminWriteAuth', nonceId), {
            proofHash: adminProofHash,
            createdAt: serverTimestamp(),
          });
        }
        const payload: Record<string, unknown> = {
          id: safeId,
          questionText: item.questionText.trim().slice(0, 500),
          answerText,
          category: (item.category.trim() || 'General').slice(0, 80),
          keywordsText: item.keywordsText.trim().slice(0, 800),
          sourceName: (item.sourceName.trim() || 'Manual').slice(0, 160),
          contentType: item.contentType,
          normalizedHash: (item.normalizedHash.trim() || `h_${safeId}`).slice(0, 128),
          searchTokens,
          active: item.active !== false,
          schemaVersion: 1,
          lastAuthNonce: nonceId,
          createdAt,
          updatedAt: serverTimestamp(),
        };
        if (importBatchId) {
          payload.importBatchId = importBatchId;
        }
        batch.set(ref, payload);
        await batch.commit();
      },
      { maxRetries: 2, baseDelayMs: 450, maxDelayMs: 1600 },
    );
    const nowIso = new Date().toISOString();
    return {
      ok: true,
      item: {
        ...item,
        id: safeId,
        answerText,
        searchTokens,
        ...(importBatchId ? { importBatchId } : {}),
        updatedAt: nowIso,
      },
    };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied') || text.includes('missing or insufficient permissions')) {
      return { ok: false, error: 'Permission denied. Please re-verify your Admin session.' };
    }
    if (text.includes('quota') || text.includes('resource-exhausted')) {
      return { ok: false, error: 'Daily database quota reached. Please try again later.' };
    }
    return { ok: false, error: 'Could not save to Cloud Database. Please try again.' };
  }
}

/**
 * Commit a single chunk (<= 200 items) atomically to Firestore with exponential retry.
 */
export async function saveAiKnowledgeChunkToCloud(
  slice: CloudAiKnowledgeItem[],
  adminProofHash: string,
  importBatchId?: string,
): Promise<{
  ok: boolean;
  savedIds: string[];
  failedCount: number;
  error?: string;
  fatal?: boolean;
}> {
  if (!adminProofHash) {
    return { ok: false, savedIds: [], failedCount: slice.length, error: 'Admin authentication required.', fatal: true };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, savedIds: [], failedCount: slice.length, error: 'No internet connection.' };
  }

  const useGoogleAuth = isGoogleSessionSentinel(adminProofHash);
  const nonceId = createAdminAuthNonceId();
  const batch = writeBatch(db);
  if (!useGoogleAuth) {
    batch.set(doc(db, 'adminWriteAuth', nonceId), {
      proofHash: adminProofHash,
      createdAt: serverTimestamp(),
    });
  }

  const validIds: string[] = [];
  let invalidCount = 0;
  const cleanBatchId = (importBatchId || '').trim().slice(0, 80);

  for (const item of slice) {
    const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    const answerText = item.answerText.trim().slice(0, 8000);
    if (!safeId || answerText.length < 2) {
      invalidCount += 1;
      continue;
    }
    const searchTokens = sanitizeSearchTokensForFirestore(
      item.searchTokens,
      `${item.questionText} ${item.keywordsText} ${answerText.slice(0, 300)}`,
    );
    const docPayload: Record<string, unknown> = {
      id: safeId,
      questionText: item.questionText.trim().slice(0, 500),
      answerText,
      category: (item.category.trim() || 'General').slice(0, 80),
      keywordsText: item.keywordsText.trim().slice(0, 800),
      sourceName: (item.sourceName.trim() || 'Import').slice(0, 160),
      contentType: item.contentType,
      normalizedHash: (item.normalizedHash.trim() || `h_${safeId}`).slice(0, 128),
      searchTokens,
      active: true,
      schemaVersion: 1,
      lastAuthNonce: nonceId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const itemBatchId = (item.importBatchId || cleanBatchId).slice(0, 80);
    if (itemBatchId) {
      docPayload.importBatchId = itemBatchId;
    }
    batch.set(doc(db, 'aiKnowledgeBase', safeId), docPayload);
    validIds.push(safeId);
  }

  if (validIds.length === 0) {
    return { ok: true, savedIds: [], failedCount: invalidCount };
  }

  try {
    await retryWithExponentialBackoff(() => batch.commit(), {
      maxRetries: 2,
      baseDelayMs: 500,
      maxDelayMs: 2000,
    });
    return { ok: true, savedIds: validIds, failedCount: invalidCount };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied')) {
      return {
        ok: false,
        savedIds: [],
        failedCount: slice.length,
        error: 'Permission denied. Please re-verify your Admin session.',
        fatal: true,
      };
    }
    if (text.includes('quota') || text.includes('resource-exhausted')) {
      return {
        ok: false,
        savedIds: [],
        failedCount: slice.length,
        error: 'Daily database quota reached.',
        fatal: true,
      };
    }
    return {
      ok: false,
      savedIds: [],
      failedCount: slice.length,
      error: 'Failed to commit chunk to Cloud Database.',
    };
  }
}

/**
 * Batch-save imported knowledge records to Firestore in safe chunks with read-back verification.
 */
export async function batchSaveAiKnowledgeToCloud(
  items: CloudAiKnowledgeItem[],
  adminProofHash: string,
  onProgress?: (savedCount: number, total: number) => void,
  importBatchId?: string,
): Promise<{
  saved: number;
  failed: number;
  savedIds: string[];
  verifiedCount: number;
  error?: string;
}> {
  if (!adminProofHash) {
    return {
      saved: 0,
      failed: items.length,
      savedIds: [],
      verifiedCount: 0,
      error: 'Admin authentication required.',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      saved: 0,
      failed: items.length,
      savedIds: [],
      verifiedCount: 0,
      error: 'No internet connection.',
    };
  }

  const CHUNK_SIZE = 200;
  let saved = 0;
  let failed = 0;
  let lastError = '';
  const savedIds: string[] = [];

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const slice = items.slice(i, i + CHUNK_SIZE);
    const res = await saveAiKnowledgeChunkToCloud(slice, adminProofHash, importBatchId);
    saved += res.savedIds.length;
    failed += res.failedCount;
    if (res.savedIds.length > 0) {
      savedIds.push(...res.savedIds);
    }
    if (res.error) lastError = res.error;
    onProgress?.(saved, items.length);
    if (res.fatal) break;
  }

  // Real Firestore read-back verification on representative samples (first, middle, last)
  let verifiedCount = 0;
  if (savedIds.length > 0) {
    const sampleIds = [
      savedIds[0],
      savedIds[Math.floor(savedIds.length / 2)],
      savedIds[savedIds.length - 1],
    ];
    const verifyRes = await verifyAiKnowledgeDocsInCloud(sampleIds);
    verifiedCount = verifyRes.verifiedCount;
  }

  return { saved, failed, savedIds, verifiedCount, error: lastError || undefined };
}

/**
 * Bulk-update the category of selected knowledge entries in Firestore batches.
 */
export async function batchUpdateCategoryAiKnowledgeToCloud(
  ids: string[],
  nextCategory: string,
  adminProofHash: string,
): Promise<{ updated: number; error?: string }> {
  if (!adminProofHash || ids.length === 0) {
    return { updated: 0, error: 'Admin authentication required.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { updated: 0, error: 'No internet connection.' };
  }

  const safeCategory = (nextCategory.trim() || 'General').slice(0, 80);
  const useGoogleAuth = isGoogleSessionSentinel(adminProofHash);
  const CHUNK_SIZE = 200;
  let updated = 0;

  try {
    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const slice = ids.slice(i, i + CHUNK_SIZE);
      const nonceId = createAdminAuthNonceId();
      const batch = writeBatch(db);
      if (!useGoogleAuth) {
        batch.set(doc(db, 'adminWriteAuth', nonceId), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
      }
      for (const rawId of slice) {
        const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        if (!safeId) continue;
        batch.update(doc(db, 'aiKnowledgeBase', safeId), {
          category: safeCategory,
          lastAuthNonce: nonceId,
          updatedAt: serverTimestamp(),
        });
      }
      await retryWithExponentialBackoff(() => batch.commit(), {
        maxRetries: 2,
        baseDelayMs: 450,
        maxDelayMs: 1600,
      });
      updated += slice.length;
    }
    return { updated };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    return {
      updated,
      error: text.includes('permission-denied')
        ? 'Permission denied. Please re-verify your Admin session.'
        : 'Could not bulk-update records right now.',
    };
  }
}

/**
 * Bulk-delete selected or duplicate knowledge records safely with atomic delete tickets.
 */
export async function batchDeleteAiKnowledgeToCloud(
  ids: string[],
  adminProofHash: string,
): Promise<{ deleted: number; error?: string }> {
  if (!adminProofHash || ids.length === 0) {
    return { deleted: 0, error: 'Admin authentication required.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { deleted: 0, error: 'No internet connection.' };
  }

  const useGoogleAuth = isGoogleSessionSentinel(adminProofHash);
  const CHUNK_SIZE = 180; // 2 writes per deleted item = 360 <= 500 batch limit
  let deleted = 0;

  try {
    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const slice = ids.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const rawId of slice) {
        const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        if (!safeId) continue;
        if (!useGoogleAuth) {
          batch.set(doc(db, 'adminDeleteTickets', 'aiKnowledgeBase', 'items', safeId), {
            proofHash: adminProofHash,
            createdAt: serverTimestamp(),
          });
        }
        batch.delete(doc(db, 'aiKnowledgeBase', safeId));
      }
      await retryWithExponentialBackoff(() => batch.commit(), {
        maxRetries: 2,
        baseDelayMs: 450,
        maxDelayMs: 1600,
      });
      deleted += slice.length;
    }
    return { deleted };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    return {
      deleted,
      error: text.includes('permission-denied')
        ? 'Permission denied. Please re-verify your Admin session.'
        : 'Could not delete selected records from Cloud Database.',
    };
  }
}

/**
 * Permanently delete a curated AI knowledge entry from Firestore using a verified delete ticket.
 */
export async function deleteAiKnowledgeItemFromCloud(
  id: string,
  adminProofHash: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!adminProofHash) {
    return { ok: false, error: 'Admin authentication required.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'No internet connection.' };
  }
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) {
    return { ok: false, error: 'Invalid record ID.' };
  }

  try {
    await retryWithExponentialBackoff(
      async () => {
        const batch = writeBatch(db);
        if (!isGoogleSessionSentinel(adminProofHash)) {
          batch.set(doc(db, 'adminDeleteTickets', 'aiKnowledgeBase', 'items', safeId), {
            proofHash: adminProofHash,
            createdAt: serverTimestamp(),
          });
        }
        batch.delete(doc(db, 'aiKnowledgeBase', safeId));
        await batch.commit();
      },
      { maxRetries: 2, baseDelayMs: 400, maxDelayMs: 1400 },
    );
    return { ok: true };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied')) {
      return { ok: false, error: 'Permission denied. Please re-verify your Admin session.' };
    }
    return { ok: false, error: 'Could not delete record from Cloud Database.' };
  }
}

// ==================== AI LEARNING QUEUE (ANONYMIZED CANDIDATE PIPELINE) ====================

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'sahibkumar123451@gmail.com',
  'hariomkumar1169@gmail.com',
]);

export function getSignedInAdminQueueEmail(): string | null {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) return null;
  if (!BOOTSTRAPPED_ADMIN_EMAILS.has(user.email.toLowerCase())) return null;
  return user.email;
}

export async function signInAdminWithGoogleForQueue(): Promise<{
  ok: boolean;
  email?: string;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'Please connect to the internet first.' };
  }
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const email = cred.user.email?.toLowerCase() || '';
    if (!cred.user.emailVerified || !BOOTSTRAPPED_ADMIN_EMAILS.has(email)) {
      await signOut(auth);
      return {
        ok: false,
        error: 'This Google account is not authorized to read the Cloud Learning Queue.',
      };
    }
    return { ok: true, email: cred.user.email || email };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('popup-closed') || text.includes('cancelled')) {
      return { ok: false, error: 'Sign-in cancelled.' };
    }
    return { ok: false, error: 'Could not sign in with Google right now.' };
  }
}

function mapAiLearningQueueDoc(
  docId: string,
  data: Record<string, unknown>,
): AiLearningQueueItem {
  const lType = data.learningType;
  const learningType: AiLearningQueueItem['learningType'] =
    lType === 'general_fact' || lType === 'language_pattern' ? lType : 'unanswered_question';
  const langVal = data.language;
  const language: AiLearningQueueItem['language'] =
    langVal === 'en' || langVal === 'hinglish' ? langVal : 'hi';
  const srcVal = data.sourceSummary;
  const sourceSummary: AiLearningQueueItem['sourceSummary'] =
    srcVal === 'anonymous_chat' || srcVal === 'anonymous_pattern'
      ? srcVal
      : 'anonymous_unanswered';
  const statusVal = data.status;
  const status: LearningQueueStatus =
    statusVal === 'approved' || statusVal === 'rejected' ? statusVal : 'pending';

  return {
    id: String(data.id || docId),
    candidateQuestion: String(data.candidateQuestion || '').trim(),
    candidateAnswer: String(data.candidateAnswer || '').trim(),
    category: String(data.category || 'General').trim(),
    learningType,
    language,
    sourceSummary,
    normalizedHash: String(data.normalizedHash || '').trim(),
    hitCount: Math.max(1, Number(data.hitCount || 1)),
    confidenceScore: Math.max(0, Math.min(100, Number(data.confidenceScore || 50))),
    status,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

/**
 * Submit a pre-sanitized, consent-gated anonymous candidate strictly as `pending` (`hitCount == 1`).
 * Never writes directly to the shared permanent `aiKnowledgeBase`.
 */
export async function submitAiLearningCandidateToCloud(
  item: AiLearningQueueItem,
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const safeQuestion = item.candidateQuestion.trim().slice(0, 400);
  const safeHash = item.normalizedHash.trim().slice(0, 128);
  if (!safeId || safeQuestion.length < 2 || safeHash.length < 8) {
    return false;
  }

  try {
    await retryWithExponentialBackoff(
      async () => {
        const batch = writeBatch(db);
        batch.set(doc(db, 'aiLearningQueue', safeId), {
          id: safeId,
          candidateQuestion: safeQuestion,
          candidateAnswer: item.candidateAnswer.trim().slice(0, 2000),
          category: (item.category.trim() || 'General').slice(0, 80),
          learningType: item.learningType,
          language: item.language,
          sourceSummary: item.sourceSummary,
          normalizedHash: safeHash,
          hitCount: 1,
          confidenceScore: Math.max(0, Math.min(100, Math.round(item.confidenceScore || 50))),
          status: 'pending',
          schemaVersion: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      },
      { maxRetries: 1, baseDelayMs: 350, maxDelayMs: 1000 },
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Read cross-device Learning Queue items from Firestore (strictly requires verified Admin auth).
 * Gracefully returns [] when not signed in with Google Admin so passcode-only admins still work locally.
 */
export async function loadAiLearningQueueFromCloud(
  maxItems = 150,
): Promise<{ items: AiLearningQueueItem[]; requiresGoogleAuth: boolean }> {
  if (!getSignedInAdminQueueEmail()) {
    return { items: [], requiresGoogleAuth: true };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { items: [], requiresGoogleAuth: false };
  }
  try {
    const q = query(
      collection(db, 'aiLearningQueue'),
      limit(Math.max(10, Math.min(300, maxItems))),
    );
    const snap = await retryWithExponentialBackoff(() => getDocs(q), {
      maxRetries: 2,
      baseDelayMs: 400,
      maxDelayMs: 1400,
    });
    const items = snap.docs
      .map((d) => mapAiLearningQueueDoc(d.id, d.data()))
      .filter((x) => x.candidateQuestion.length >= 2)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { items, requiresGoogleAuth: false };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied')) {
      return { items: [], requiresGoogleAuth: true };
    }
    return { items: [], requiresGoogleAuth: false };
  }
}

export async function updateAiLearningQueueItemInCloud(
  id: string,
  status: LearningQueueStatus,
  adminProofHash: string,
  patch?: {
    candidateQuestion?: string;
    candidateAnswer?: string;
    category?: string;
    confidenceScore?: number;
  },
): Promise<{ ok: boolean; notFound?: boolean; error?: string }> {
  if (!adminProofHash) {
    return { ok: false, error: 'Admin authentication required.' };
  }
  if (!getSignedInAdminQueueEmail()) {
    return { ok: false, notFound: true };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'No internet connection.' };
  }
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return { ok: false, error: 'Invalid queue item ID.' };

  const ref = doc(db, 'aiLearningQueue', safeId);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      return { ok: false, notFound: true };
    }
    const nonceId = createAdminAuthNonceId();
    const batch = writeBatch(db);
    if (!isGoogleSessionSentinel(adminProofHash)) {
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
    }
    const updatePayload: Record<string, unknown> = {
      status,
      lastAuthNonce: nonceId,
      updatedAt: serverTimestamp(),
    };
    if (patch?.candidateQuestion !== undefined) {
      updatePayload.candidateQuestion = patch.candidateQuestion.trim().slice(0, 400);
    }
    if (patch?.candidateAnswer !== undefined) {
      updatePayload.candidateAnswer = patch.candidateAnswer.trim().slice(0, 2000);
    }
    if (patch?.category !== undefined) {
      updatePayload.category = (patch.category.trim() || 'General').slice(0, 80);
    }
    if (patch?.confidenceScore !== undefined) {
      updatePayload.confidenceScore = Math.max(0, Math.min(100, Math.round(patch.confidenceScore)));
    }
    batch.update(ref, updatePayload);
    await batch.commit();
    return { ok: true };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('not-found')) {
      return { ok: false, notFound: true };
    }
    if (text.includes('permission-denied')) {
      return { ok: false, error: 'Permission denied. Please re-verify your Admin session.' };
    }
    return { ok: false, error: 'Could not update Learning Queue item.' };
  }
}

/**
 * Promote an Admin-verified Learning Queue candidate into the permanent shared `aiKnowledgeBase`
 * and mark its cloud queue document `approved` atomically (when present in cloud).
 */
export async function approveLearningCandidateToKnowledgeCloud(
  queueItem: AiLearningQueueItem,
  knowledgeItem: CloudAiKnowledgeItem,
  adminProofHash: string,
): Promise<{ ok: boolean; error?: string; item?: CloudAiKnowledgeItem }> {
  if (!adminProofHash) {
    return { ok: false, error: 'Admin authentication required.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'No internet connection. Please reconnect to approve.' };
  }

  const safeKnowledgeId = knowledgeItem.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const answerText = knowledgeItem.answerText.trim().slice(0, 8000);
  if (!safeKnowledgeId || answerText.length < 2) {
    return { ok: false, error: 'Verified answer must be at least 2 characters.' };
  }

  const safeQueueId = queueItem.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  let queueDocExists = false;
  if (safeQueueId && getSignedInAdminQueueEmail()) {
    try {
      const snap = await getDoc(doc(db, 'aiLearningQueue', safeQueueId));
      queueDocExists = snap.exists();
    } catch {
      queueDocExists = false;
    }
  }

  const useGoogleAuth = isGoogleSessionSentinel(adminProofHash);
  try {
    await retryWithExponentialBackoff(
      async () => {
        const nonceId = createAdminAuthNonceId();
        const batch = writeBatch(db);
        if (!useGoogleAuth) {
          batch.set(doc(db, 'adminWriteAuth', nonceId), {
            proofHash: adminProofHash,
            createdAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'aiKnowledgeBase', safeKnowledgeId), {
          id: safeKnowledgeId,
          questionText: knowledgeItem.questionText.trim().slice(0, 500),
          answerText,
          category: (knowledgeItem.category.trim() || 'General').slice(0, 80),
          keywordsText: knowledgeItem.keywordsText.trim().slice(0, 800),
          sourceName: (knowledgeItem.sourceName.trim() || 'Learning Queue').slice(0, 160),
          contentType: knowledgeItem.contentType,
          normalizedHash: (knowledgeItem.normalizedHash.trim() || `h_${safeKnowledgeId}`).slice(0, 128),
          active: true,
          schemaVersion: 1,
          lastAuthNonce: nonceId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (queueDocExists) {
          batch.update(doc(db, 'aiLearningQueue', safeQueueId), {
            candidateQuestion: knowledgeItem.questionText.trim().slice(0, 400),
            candidateAnswer: answerText.slice(0, 2000),
            category: (knowledgeItem.category.trim() || 'General').slice(0, 80),
            status: 'approved',
            lastAuthNonce: nonceId,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      },
      { maxRetries: 2, baseDelayMs: 450, maxDelayMs: 1600 },
    );

    const nowIso = new Date().toISOString();
    return {
      ok: true,
      item: {
        ...knowledgeItem,
        id: safeKnowledgeId,
        answerText,
        updatedAt: nowIso,
      },
    };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied')) {
      return { ok: false, error: 'Permission denied. Please re-verify your Admin session.' };
    }
    return { ok: false, error: 'Could not publish approved item to Cloud Database.' };
  }
}

export async function deleteAiLearningQueueItemFromCloud(
  id: string,
  adminProofHash: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!adminProofHash || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return { ok: false, error: 'Admin session or internet required.' };
  }
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return { ok: false, error: 'Invalid ID.' };

  try {
    const batch = writeBatch(db);
    if (!isGoogleSessionSentinel(adminProofHash)) {
      batch.set(doc(db, 'adminDeleteTickets', 'aiLearningQueue', 'items', safeId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
    }
    batch.delete(doc(db, 'aiLearningQueue', safeId));
    await batch.commit();
    return { ok: true };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied')) {
      return { ok: false, error: 'Permission denied. Please re-verify your Admin session.' };
    }
    return { ok: false, error: 'Could not delete from Cloud Learning Queue.' };
  }
}

// ==================== OWNER-ISOLATED STUDENT CLOUD NOTES SYNC ====================

export async function syncStudentNoteToCloud(
  note: SelfNoteDocument,
): Promise<{ ok: boolean; offlineOrSkipped?: boolean; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, offlineOrSkipped: true, error: 'Offline' };
  }
  const uid = await ensureStudentAuthUid();
  if (!uid) {
    return { ok: false, offlineOrSkipped: true, error: 'Firebase auth unavailable on device.' };
  }

  const safeNoteId = note.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeNoteId) return { ok: false, error: 'Invalid note ID.' };

  const ref = doc(db, 'studentNotes', uid, 'items', safeNoteId);
  try {
    let createdAt: unknown = serverTimestamp();
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists() && existingSnap.data()?.createdAt) {
        createdAt = existingSnap.data().createdAt;
      }
    } catch {
      // Ignore pre-read miss
    }
    const contentPlain = (note.content || '').slice(0, 40000);
    const wordCount = Math.min(
      50000,
      contentPlain.trim() ? contentPlain.trim().split(/\s+/).length : 0,
    );
    const updatedAtMs = Math.max(0, Date.parse(note.updatedAt) || Date.now());
    await setDoc(ref, {
      id: safeNoteId,
      ownerUid: uid,
      title: (note.title || 'Untitled Copy').slice(0, 240),
      content: contentPlain,
      subject: (note.subject || 'General').slice(0, 80),
      classLevel: (note.classLevel || 'Class 12').slice(0, 40),
      chapter: (note.chapter || '').slice(0, 120),
      pinned: false,
      favorite: Boolean(note.isFavorite),
      isTrashed: Boolean(note.isTrashed),
      wordCount,
      updatedAtMs,
      schemaVersion: 1,
      createdAt,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: extractFirebaseErrorText(error) || 'Cloud note sync failed.' };
  }
}

export async function deleteStudentNoteFromCloud(
  noteId: string,
): Promise<{ ok: boolean; offlineOrSkipped?: boolean; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, offlineOrSkipped: true, error: 'Offline' };
  }
  const uid = await ensureStudentAuthUid();
  if (!uid) {
    return { ok: false, offlineOrSkipped: true, error: 'Firebase auth unavailable.' };
  }
  const safeNoteId = noteId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeNoteId) return { ok: false, error: 'Invalid note ID.' };

  try {
    await deleteDoc(doc(db, 'studentNotes', uid, 'items', safeNoteId));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: extractFirebaseErrorText(error) || 'Cloud note delete failed.' };
  }
}

export async function pullStudentNotesFromCloud(): Promise<{
  ok: boolean;
  notes: SelfNoteDocument[];
}> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, notes: [] };
  }
  const uid = auth.currentUser?.uid || (await ensureStudentAuthUid());
  if (!uid) return { ok: false, notes: [] };

  try {
    const snap = await getDocs(
      query(
        collection(db, 'studentNotes', uid, 'items'),
        where('ownerUid', '==', uid),
        limit(200),
      ),
    );
    const notes: SelfNoteDocument[] = snap.docs.map((d) => {
      const data = d.data();
      const updatedMs = Number(data.updatedAtMs || 0);
      const updatedIso = updatedMs > 0 ? new Date(updatedMs).toISOString() : toIsoString(data.updatedAt);
      return {
        id: String(data.id || d.id),
        title: String(data.title || 'Untitled Copy'),
        content: String(data.content || ''),
        subject: String(data.subject || 'General'),
        classLevel: String(data.classLevel || 'Class 12'),
        chapter: String(data.chapter || ''),
        isFavorite: Boolean(data.favorite),
        isTrashed: Boolean(data.isTrashed),
        createdAt: toIsoString(data.createdAt, updatedIso),
        updatedAt: updatedIso,
        syncStatus: 'synced',
        lastSyncedAt: new Date().toISOString(),
      };
    });
    return { ok: true, notes };
  } catch {
    return { ok: false, notes: [] };
  }
}




import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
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
  setStoredAdminPassHash,
  sortDailyUpdatesByDate,
  validateFeedbackInput,
} from './coachingLogic';
import {
  loadLocalStudentDirectory,
  mergeStudentDirectories,
  removeLocalStudentFromDirectory,
  upsertLocalStudentDirectory,
} from './studentProfile';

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
export const db = initializeFirestore(
  app,
  { experimentalAutoDetectLongPolling: true },
  firebaseConfig.firestoreDatabaseId,
);
export const auth = getAuth(app);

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
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await retryWithExponentialBackoff(
      () => getDocFromServer(doc(db, 'test', 'connection')),
      { maxRetries: 1, baseDelayMs: 400 },
    );
  } catch {
    // Gracefully ignore offline or uninitialized connection test documents
  }
}

void testConnection();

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
  const clean = (passcode || '').trim();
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
    await retryWithExponentialBackoff(() => batch.commit(), {
      maxRetries: 2,
      baseDelayMs: 450,
      maxDelayMs: 1800,
    });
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
    batch.set(doc(db, 'adminWriteAuth', nonceId), {
      proofHash: currentProofHash,
      createdAt: serverTimestamp(),
    });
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
    setStoredAdminPassHash(newProofHash);
    return { ok: true, newProofHash };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied') || text.includes('missing or insufficient permissions')) {
      return { ok: false, error: 'Current passcode is incorrect.' };
    }
    return { ok: false, error: 'Could not update admin passcode right now. Please try again.' };
  }
}

export async function loadPublicSiteFromFirestore(): Promise<Partial<SiteData>> {
  const result: Partial<SiteData> = {};

  try {
    const [coachingSnap, socialSnap, teacherSnap, appConfigSnap] = await retryWithExponentialBackoff(
      () =>
        Promise.all([
          getDoc(doc(db, 'coachingConfig', 'main')),
          getDoc(doc(db, 'socialLinksConfig', 'main')),
          getDoc(doc(db, 'teacherConfig', 'main')),
          getDoc(doc(db, 'appConfig', 'main')),
        ]),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );

    if (coachingSnap.exists()) {
      result.coaching = mapCoachingDoc(coachingSnap.data());
    }

    if (socialSnap.exists()) {
      const data = socialSnap.data();
      result.socialLinks = {
        whatsapp: String(data.whatsapp || ''),
        instagram: String(data.instagram || ''),
        facebook: String(data.facebook || ''),
        youtube: String(data.youtube || ''),
      };
    }

    if (teacherSnap.exists()) {
      result.teacher = mapTeacherDoc(teacherSnap.data());
    }

    if (appConfigSnap.exists()) {
      result.appConfig = mapAppConfigDoc(appConfigSnap.data());
    }
  } catch (error) {
    if (isQuotaOrOfflineError(error)) {
      return result;
    }
    handleFirestoreError(error, OperationType.GET, 'coachingConfig/main');
  }

  try {
    const galQuery = query(
      collection(db, 'galleryItems'),
      where('published', '==', true),
    );
    const galSnap = await retryWithExponentialBackoff(
      () => getDocs(galQuery),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
    if (!galSnap.empty) {
      result.gallery = galSnap.docs
        .map((d) => mapGalleryDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch (error) {
    if (isQuotaOrOfflineError(error)) {
      return result;
    }
    handleFirestoreError(error, OperationType.LIST, 'galleryItems');
  }

  try {
    const hubQuery = query(
      collection(db, 'learningHubItems'),
      where('published', '==', true),
    );
    const hubSnap = await retryWithExponentialBackoff(
      () => getDocs(hubQuery),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
    if (!hubSnap.empty) {
      result.learningHub = hubSnap.docs
        .map((d) => mapLearningDoc(d.id, d.data()))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
  } catch (error) {
    if (isQuotaOrOfflineError(error)) {
      return result;
    }
    handleFirestoreError(error, OperationType.LIST, 'learningHubItems');
  }

  try {
    const updQuery = query(
      collection(db, 'dailyUpdates'),
      where('published', '==', true),
    );
    const updSnap = await retryWithExponentialBackoff(
      () => getDocs(updQuery),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
    if (!updSnap.empty) {
      result.dailyUpdates = sortDailyUpdatesByDate(
        updSnap.docs.map((d) => mapDailyUpdateDoc(d.id, d.data())),
      );
    }
  } catch (error) {
    if (isQuotaOrOfflineError(error)) {
      return result;
    }
    handleFirestoreError(error, OperationType.LIST, 'dailyUpdates');
  }

  try {
    const pubFbQuery = query(
      collection(db, 'feedbackRatings'),
      where('schemaVersion', '==', 2),
      where('rating', '>=', 1),
    );
    const pubFbSnap = await retryWithExponentialBackoff(
      () => getDocs(pubFbQuery),
      { maxRetries: 2, baseDelayMs: 400, maxDelayMs: 1800 },
    );
    if (!pubFbSnap.empty) {
      result.publicFeedbacks = pubFbSnap.docs
        .map((d) => mapFeedbackDoc(d.id, d.data()))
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
  const currentCloud: Partial<SiteData> = {};
  let hasSeenCloudGallery = false;
  let hasSeenCloudHub = false;
  let hasSeenCloudUpdates = false;
  let hasSeenCloudPublicFeedbacks = false;

  const emitIfPopulated = () => {
    if (
      currentCloud.coaching ||
      currentCloud.socialLinks ||
      currentCloud.teacher ||
      currentCloud.appConfig ||
      currentCloud.gallery !== undefined ||
      currentCloud.learningHub !== undefined ||
      currentCloud.dailyUpdates !== undefined ||
      currentCloud.publicFeedbacks !== undefined
    ) {
      onCloudChange({ ...currentCloud });
    }
  };

  const reportError = (err: unknown, op: OperationType, path: string) => {
    if (isQuotaOrOfflineError(err)) {
      return;
    }
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      if (onError && wrapped instanceof Error) {
        onError(wrapped);
      }
    }
  };

  const unsubCoaching = onSnapshot(
    doc(db, 'coachingConfig', 'main'),
    (snap) => {
      if (snap.exists()) {
        currentCloud.coaching = mapCoachingDoc(snap.data());
        emitIfPopulated();
      }
    },
    (error) => reportError(error, OperationType.GET, 'coachingConfig/main'),
  );

  const unsubSocial = onSnapshot(
    doc(db, 'socialLinksConfig', 'main'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        currentCloud.socialLinks = {
          whatsapp: String(data.whatsapp || ''),
          instagram: String(data.instagram || ''),
          facebook: String(data.facebook || ''),
          youtube: String(data.youtube || ''),
        };
        emitIfPopulated();
      }
    },
    (error) => reportError(error, OperationType.GET, 'socialLinksConfig/main'),
  );

  const unsubTeacher = onSnapshot(
    doc(db, 'teacherConfig', 'main'),
    (snap) => {
      if (snap.exists()) {
        currentCloud.teacher = mapTeacherDoc(snap.data());
        emitIfPopulated();
      }
    },
    (error) => reportError(error, OperationType.GET, 'teacherConfig/main'),
  );

  const unsubGallery = onSnapshot(
    query(collection(db, 'galleryItems'), where('published', '==', true)),
    (snap) => {
      if (!snap.empty || hasSeenCloudGallery) {
        hasSeenCloudGallery = true;
        currentCloud.gallery = snap.docs
          .map((d) => mapGalleryDoc(d.id, d.data()))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        emitIfPopulated();
      }
    },
    (error) => reportError(error, OperationType.LIST, 'galleryItems'),
  );

  const unsubHub = onSnapshot(
    query(collection(db, 'learningHubItems'), where('published', '==', true)),
    (snap) => {
      if (!snap.empty || hasSeenCloudHub) {
        hasSeenCloudHub = true;
        currentCloud.learningHub = snap.docs
          .map((d) => mapLearningDoc(d.id, d.data()))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        emitIfPopulated();
      }
    },
    (error) => reportError(error, OperationType.LIST, 'learningHubItems'),
  );

  const unsubUpdates = onSnapshot(
    query(collection(db, 'dailyUpdates'), where('published', '==', true)),
    (snap) => {
      if (!snap.empty || hasSeenCloudUpdates) {
        hasSeenCloudUpdates = true;
        currentCloud.dailyUpdates = sortDailyUpdatesByDate(
          snap.docs.map((d) => mapDailyUpdateDoc(d.id, d.data())),
        );
        emitIfPopulated();
      }
    },
    (error) => reportError(error, OperationType.LIST, 'dailyUpdates'),
  );

  const unsubPublicFeedbacks = onSnapshot(
    query(
      collection(db, 'feedbackRatings'),
      where('schemaVersion', '==', 2),
      where('rating', '>=', 1),
    ),
    (snap) => {
      if (!snap.empty || hasSeenCloudPublicFeedbacks) {
        hasSeenCloudPublicFeedbacks = true;
        currentCloud.publicFeedbacks = snap.docs
          .map((d) => mapFeedbackDoc(d.id, d.data()))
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
        emitIfPopulated();
      }
    },
    () => {
      // Ignore quietly if unpopulated
    },
  );

  const unsubAppConfig = onSnapshot(
    doc(db, 'appConfig', 'main'),
    (snap) => {
      if (snap.exists()) {
        currentCloud.appConfig = mapAppConfigDoc(snap.data());
        emitIfPopulated();
      }
    },
    () => {
      // Ignore quietly if appConfig/main is not created yet
    },
  );

  return () => {
    unsubCoaching();
    unsubSocial();
    unsubTeacher();
    unsubAppConfig();
    unsubGallery();
    unsubHub();
    unsubUpdates();
    unsubPublicFeedbacks();
  };
}

export async function loadAllAdminSiteDataFromFirestore(): Promise<Partial<SiteData>> {
  const result = await loadPublicSiteFromFirestore();

  const listAllByPublishedFlag = async (collectionName: string) => {
    const [pubSnap, draftSnap] = await retryWithExponentialBackoff(
      () =>
        Promise.all([
          getDocs(query(collection(db, collectionName), where('published', '==', true))),
          getDocs(query(collection(db, collectionName), where('published', '==', false))),
        ]),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
    const byId = new Map<string, Record<string, unknown>>();
    for (const d of pubSnap.docs) byId.set(d.id, d.data());
    for (const d of draftSnap.docs) byId.set(d.id, d.data());
    return Array.from(byId.entries());
  };

  try {
    const galEntries = await listAllByPublishedFlag('galleryItems');
    if (galEntries.length > 0) {
      result.gallery = galEntries
        .map(([id, data]) => mapGalleryDoc(id, data))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch (error) {
    if (!isQuotaOrOfflineError(error)) {
      handleFirestoreError(error, OperationType.LIST, 'galleryItems');
    }
  }

  try {
    const hubEntries = await listAllByPublishedFlag('learningHubItems');
    if (hubEntries.length > 0) {
      result.learningHub = hubEntries
        .map(([id, data]) => mapLearningDoc(id, data))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
  } catch (error) {
    if (!isQuotaOrOfflineError(error)) {
      handleFirestoreError(error, OperationType.LIST, 'learningHubItems');
    }
  }

  try {
    const updEntries = await listAllByPublishedFlag('dailyUpdates');
    if (updEntries.length > 0) {
      result.dailyUpdates = sortDailyUpdatesByDate(
        updEntries.map(([id, data]) => mapDailyUpdateDoc(id, data)),
      );
    }
  } catch (error) {
    if (!isQuotaOrOfflineError(error)) {
      handleFirestoreError(error, OperationType.LIST, 'dailyUpdates');
    }
  }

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
      { maxRetries: 2, baseDelayMs: 400, maxDelayMs: 1800 },
    );
    if (!fbSnap.empty) {
      result.feedbacks = fbSnap.docs
        .map((d) => mapFeedbackDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch {
    // Ignore if unpopulated or quota-limited
  }

  result.students = await loadStudentDirectoryFromCloud();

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
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'adminWriteAuth', nonceId), {
      proofHash: adminProofHash,
      createdAt: serverTimestamp(),
    });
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
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'adminWriteAuth', nonceId), {
      proofHash: adminProofHash,
      createdAt: serverTimestamp(),
    });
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
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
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
      batch.set(doc(db, 'adminDeleteTickets', 'galleryItems', 'items', id), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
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
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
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
      batch.set(doc(db, 'adminDeleteTickets', 'learningHubItems', 'items', id), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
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
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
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
      batch.set(doc(db, 'adminDeleteTickets', 'dailyUpdates', 'items', id), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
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
    batch.set(doc(db, 'adminWriteAuth', nonceId), {
      proofHash: adminProofHash,
      createdAt: serverTimestamp(),
    });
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
      batch.set(doc(db, 'adminDeleteTickets', 'feedbackRatings', 'items', id), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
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
    batch.set(doc(db, 'adminWriteAuth', nonceId), {
      proofHash: adminProofHash,
      createdAt: serverTimestamp(),
    });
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

export async function saveStudentDirectoryProfileToCloud(
  profile: StudentProfile,
): Promise<void> {
  if (!profile?.id || !profile?.name?.trim()) return;
  upsertLocalStudentDirectory(profile);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  const ref = doc(db, 'studentProfiles', profile.id);
  try {
    await retryWithExponentialBackoff(
      async () => {
        let createdAt: unknown = serverTimestamp();
        try {
          const existingSnap = await getDoc(ref);
          if (existingSnap.exists() && existingSnap.data()?.createdAt) {
            createdAt = existingSnap.data().createdAt;
          }
        } catch {
          // Treat as a new student document if pre-read fails
        }

        const payload: Record<string, unknown> = {
          id: profile.id,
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

  try {
    const snap = await retryWithExponentialBackoff(
      () =>
        getDocs(
          query(
            collection(db, 'studentProfiles'),
            where('schemaVersion', '==', 1),
            where('isActive', '==', true),
          ),
        ),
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
        batch.set(doc(db, 'adminDeleteTickets', 'studentProfiles', 'items', id), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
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
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const safeId = fact.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const safeText = fact.factText.trim().slice(0, 600);
  if (!safeId || safeText.length < 4) return false;

  const ref = doc(db, 'assistantLearnedFacts', safeId);
  try {
    await retryWithExponentialBackoff(
      async () => {
        const batch = writeBatch(db);
        batch.set(ref, {
          id: safeId,
          factText: safeText,
          questionHint: fact.questionHint.trim().slice(0, 240),
          keywordsText: fact.keywordsText.trim().slice(0, 400),
          active: true,
          schemaVersion: 1,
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
    const snap = await retryWithExponentialBackoff(
      () =>
        getDocs(
          query(
            collection(db, 'assistantLearnedFacts'),
            where('schemaVersion', '==', 1),
            where('active', '==', true),
            limit(120),
          ),
        ),
      { maxRetries: 1, baseDelayMs: 350, maxDelayMs: 1000 },
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.createdAt;
        const createdIso =
          ts && typeof ts.toDate === 'function'
            ? (ts.toDate() as Date).toISOString()
            : typeof ts === 'string'
              ? ts
              : new Date().toISOString();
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
        batch.set(doc(db, 'adminDeleteTickets', 'assistantLearnedFacts', 'items', safeId), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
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
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function mapAiKnowledgeDoc(docId: string, data: Record<string, unknown>): CloudAiKnowledgeItem {
  const cType = data.contentType;
  const contentType: AiKnowledgeContentType =
    cType === 'knowledge' || cType === 'pdf' || cType === 'dataset' ? cType : 'qa';
  return {
    id: String(data.id || docId),
    questionText: String(data.questionText || '').trim(),
    answerText: String(data.answerText || '').trim(),
    category: String(data.category || 'General').trim(),
    keywordsText: String(data.keywordsText || '').trim(),
    sourceName: String(data.sourceName || 'Manual').trim(),
    contentType,
    normalizedHash: String(data.normalizedHash || ''),
    active: data.active !== false,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

/**
 * Load active curated AI knowledge entries from Firestore (bounded for quota efficiency).
 */
export async function loadAiKnowledgeBaseFromCloud(
  maxItems = 600,
): Promise<CloudAiKnowledgeItem[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return [];
  }
  try {
    const q = query(
      collection(db, 'aiKnowledgeBase'),
      where('schemaVersion', '==', 1),
      where('active', '==', true),
      limit(Math.max(10, Math.min(1000, maxItems))),
    );
    const snap = await retryWithExponentialBackoff(() => getDocs(q), {
      maxRetries: 2,
      baseDelayMs: 400,
      maxDelayMs: 1400,
    });
    return snap.docs
      .map((d) => mapAiKnowledgeDoc(d.id, d.data()))
      .filter((x) => x.answerText.length >= 2)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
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

  const ref = doc(db, 'aiKnowledgeBase', safeId);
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
        batch.set(doc(db, 'adminWriteAuth', nonceId), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
        const payload = {
          id: safeId,
          questionText: item.questionText.trim().slice(0, 500),
          answerText,
          category: (item.category.trim() || 'General').slice(0, 80),
          keywordsText: item.keywordsText.trim().slice(0, 800),
          sourceName: (item.sourceName.trim() || 'Manual').slice(0, 160),
          contentType: item.contentType,
          normalizedHash: (item.normalizedHash.trim() || `h_${safeId}`).slice(0, 128),
          active: item.active !== false,
          schemaVersion: 1,
          lastAuthNonce: nonceId,
          createdAt,
          updatedAt: serverTimestamp(),
        };
        if (isUpdate) {
          batch.set(ref, payload);
        } else {
          batch.set(ref, payload);
        }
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
        updatedAt: nowIso,
      },
    };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied') || text.includes('missing or insufficient permissions')) {
      return { ok: false, error: 'Permission denied. Please re-verify your Admin Code.' };
    }
    if (text.includes('quota') || text.includes('resource-exhausted')) {
      return { ok: false, error: 'Daily database quota reached. Please try again later.' };
    }
    return { ok: false, error: 'Could not save to Cloud Database. Please try again.' };
  }
}

/**
 * Batch-save imported knowledge records (JSON/JSONL/CSV/PDF chunks) to Firestore in safe chunks.
 * Uses ONE adminWriteAuth nonce per batch chunk (Firestore allows up to 500 ops per batch).
 */
export async function batchSaveAiKnowledgeToCloud(
  items: CloudAiKnowledgeItem[],
  adminProofHash: string,
  onProgress?: (savedCount: number, total: number) => void,
): Promise<{ saved: number; failed: number; error?: string }> {
  if (!adminProofHash) {
    return { saved: 0, failed: items.length, error: 'Admin authentication required.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { saved: 0, failed: items.length, error: 'No internet connection.' };
  }

  const CHUNK_SIZE = 200; // safe margin under Firestore 500 writes/batch limit
  let saved = 0;
  let failed = 0;
  let lastError = '';

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const slice = items.slice(i, i + CHUNK_SIZE);
    const nonceId = createAdminAuthNonceId();
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'adminWriteAuth', nonceId), {
        proofHash: adminProofHash,
        createdAt: serverTimestamp(),
      });
      for (const item of slice) {
        const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        const answerText = item.answerText.trim().slice(0, 8000);
        if (!safeId || answerText.length < 2) {
          failed += 1;
          continue;
        }
        batch.set(doc(db, 'aiKnowledgeBase', safeId), {
          id: safeId,
          questionText: item.questionText.trim().slice(0, 500),
          answerText,
          category: (item.category.trim() || 'General').slice(0, 80),
          keywordsText: item.keywordsText.trim().slice(0, 800),
          sourceName: (item.sourceName.trim() || 'Import').slice(0, 160),
          contentType: item.contentType,
          normalizedHash: (item.normalizedHash.trim() || `h_${safeId}`).slice(0, 128),
          active: true,
          schemaVersion: 1,
          lastAuthNonce: nonceId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await retryWithExponentialBackoff(() => batch.commit(), {
        maxRetries: 2,
        baseDelayMs: 500,
        maxDelayMs: 1800,
      });
      saved += slice.length;
      onProgress?.(saved, items.length);
    } catch (error) {
      failed += slice.length;
      const text = extractFirebaseErrorText(error).toLowerCase();
      if (text.includes('permission-denied')) {
        lastError = 'Permission denied. Please re-verify your Admin Code.';
        break;
      }
      if (text.includes('quota') || text.includes('resource-exhausted')) {
        lastError = 'Daily database quota reached.';
        break;
      }
      lastError = 'Failed to save batch to Cloud Database.';
    }
  }

  return { saved, failed, error: lastError || undefined };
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
        batch.set(doc(db, 'adminDeleteTickets', 'aiKnowledgeBase', 'items', safeId), {
          proofHash: adminProofHash,
          createdAt: serverTimestamp(),
        });
        batch.delete(doc(db, 'aiKnowledgeBase', safeId));
        await batch.commit();
      },
      { maxRetries: 2, baseDelayMs: 400, maxDelayMs: 1400 },
    );
    return { ok: true };
  } catch (error) {
    const text = extractFirebaseErrorText(error).toLowerCase();
    if (text.includes('permission-denied')) {
      return { ok: false, error: 'Permission denied. Please re-verify your Admin Code.' };
    }
    return { ok: false, error: 'Could not delete record from Cloud Database.' };
  }
}



import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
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
  TeacherProfile,
} from '../types/coaching';
import {
  extractFirebaseErrorText,
  hashNormalizedEmail,
  isTransientFirebaseNetworkError,
  retryWithExponentialBackoff,
  sortDailyUpdatesByDate,
  validateFeedbackInput,
} from './coachingLogic';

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
      { maxRetries: 2, baseDelayMs: 600 },
    );
  } catch (error) {
    if (error instanceof Error && isTransientFirebaseNetworkError(error)) {
      console.warn('Firestore connection check skipped while client is offline.');
    }
  }
}

void testConnection();

export function subscribeToAuthChanges(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function refreshAdminAuthSession(forceRefresh = true): Promise<User | null> {
  if (!auth.currentUser) {
    return null;
  }
  await retryWithExponentialBackoff(
    () => auth.currentUser!.getIdToken(forceRefresh),
    { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
  );
  return auth.currentUser;
}

export async function signInAdminWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await retryWithExponentialBackoff(
    () => signInWithPopup(auth, provider),
    { maxRetries: 2, baseDelayMs: 600, maxDelayMs: 2500 },
  );
  return cred.user;
}

export async function signOutFirebaseAdmin(): Promise<void> {
  await signOut(auth);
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
      const data = coachingSnap.data();
      result.coaching = {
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
      const data = teacherSnap.data();
      result.teacher = {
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

    if (appConfigSnap.exists()) {
      const data = appConfigSnap.data();
      result.appConfig = {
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
  } catch (error) {
    if (isTransientFirebaseNetworkError(error)) {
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
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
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
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch (error) {
    if (isTransientFirebaseNetworkError(error)) {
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
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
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
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
  } catch (error) {
    if (isTransientFirebaseNetworkError(error)) {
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
        updSnap.docs.map((d) => {
          const data = d.data();
          const mediaType = (data.mediaType || 'none') as DailyUpdateItem['mediaType'];
          return {
            id: String(data.id || d.id),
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
        }),
      );
    }
  } catch (error) {
    if (isTransientFirebaseNetworkError(error)) {
      return result;
    }
    handleFirestoreError(error, OperationType.LIST, 'dailyUpdates');
  }

  try {
    const pubFbQuery = query(
      collection(db, 'feedbackRatings'),
      where('approvedForPublic', '==', true),
    );
    const pubFbSnap = await retryWithExponentialBackoff(
      () => getDocs(pubFbQuery),
      { maxRetries: 2, baseDelayMs: 400, maxDelayMs: 1800 },
    );
    if (!pubFbSnap.empty) {
      result.publicFeedbacks = pubFbSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            fullName: String(data.fullName || ''),
            rating: Number(data.rating || 5),
            suggestions: Array.isArray(data.suggestions)
              ? data.suggestions.map(String)
              : undefined,
            feedback: String(data.feedback || ''),
            approvedForPublic: true,
            createdAt: toIsoString(data.createdAt),
          } satisfies PublicFeedbackItem;
        })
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
    if (isTransientFirebaseNetworkError(err)) {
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
        const data = snap.data();
        currentCloud.coaching = {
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
        const data = snap.data();
        currentCloud.teacher = {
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
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              title: String(data.title || ''),
              caption: String(data.caption || ''),
              category: data.category as GalleryItem['category'],
              mediaType: data.mediaType as GalleryItem['mediaType'],
              mediaUrl: String(data.mediaUrl || ''),
              thumbnailUrl:
                typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : undefined,
              classLevel: typeof data.classLevel === 'string' ? data.classLevel : undefined,
              subject: typeof data.subject === 'string' ? data.subject : undefined,
              chapter: typeof data.chapter === 'string' ? data.chapter : undefined,
              topic: typeof data.topic === 'string' ? data.topic : undefined,
              published: Boolean(data.published),
              createdAt: toIsoString(data.createdAt),
            };
          })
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
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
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
          })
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
          snap.docs.map((d) => {
            const data = d.data();
            const mediaType = (data.mediaType || 'none') as DailyUpdateItem['mediaType'];
            return {
              id: String(data.id || d.id),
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
          }),
        );
        emitIfPopulated();
      }
    },
    (error) => reportError(error, OperationType.LIST, 'dailyUpdates'),
  );

  const unsubPublicFeedbacks = onSnapshot(
    query(collection(db, 'feedbackRatings'), where('approvedForPublic', '==', true)),
    (snap) => {
      if (!snap.empty || hasSeenCloudPublicFeedbacks) {
        hasSeenCloudPublicFeedbacks = true;
        currentCloud.publicFeedbacks = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              fullName: String(data.fullName || ''),
              rating: Number(data.rating || 5),
              suggestions: Array.isArray(data.suggestions)
                ? data.suggestions.map(String)
                : undefined,
              feedback: String(data.feedback || ''),
              approvedForPublic: true,
              createdAt: toIsoString(data.createdAt),
            } satisfies PublicFeedbackItem;
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        emitIfPopulated();
      }
    },
    () => {
      // Ignore quietly if rule rejects legacy docs or unpopulated feedback collection
    },
  );

  const unsubAppConfig = onSnapshot(
    doc(db, 'appConfig', 'main'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        currentCloud.appConfig = {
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
  if (!auth.currentUser) {
    return result;
  }
  try {
    await refreshAdminAuthSession(false);
    const galSnap = await retryWithExponentialBackoff(
      () => getDocs(collection(db, 'galleryItems')),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
    if (!galSnap.empty) {
      result.gallery = galSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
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
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'galleryItems');
  }

  try {
    const hubSnap = await retryWithExponentialBackoff(
      () => getDocs(collection(db, 'learningHubItems')),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
    if (!hubSnap.empty) {
      result.learningHub = hubSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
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
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'learningHubItems');
  }

  try {
    const updSnap = await retryWithExponentialBackoff(
      () => getDocs(collection(db, 'dailyUpdates')),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
    if (!updSnap.empty) {
      result.dailyUpdates = sortDailyUpdatesByDate(
        updSnap.docs.map((d) => {
          const data = d.data();
          const mediaType = (data.mediaType || 'none') as DailyUpdateItem['mediaType'];
          return {
            id: String(data.id || d.id),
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
        }),
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'dailyUpdates');
  }

  try {
    const fbSnap = await retryWithExponentialBackoff(
      () => getDocs(collection(db, 'feedbackRatings')),
      { maxRetries: 2, baseDelayMs: 400, maxDelayMs: 1800 },
    );
    if (!fbSnap.empty) {
      result.feedbacks = fbSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            fullName: String(data.fullName || ''),
            email: typeof data.email === 'string' && data.email ? data.email : undefined,
            emailHash: typeof data.emailHash === 'string' && data.emailHash ? data.emailHash : undefined,
            rating: Number(data.rating || 5),
            suggestions: Array.isArray(data.suggestions) ? data.suggestions.map(String) : undefined,
            feedback: String(data.feedback || ''),
            approvedForPublic: Boolean(data.approvedForPublic),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  } catch {
    // feedbackRatings list requires bootstrapped admin authentication; ignore gracefully if non-bootstrapped
  }

  return result;
}

export async function saveCoachingAndSocialsToCloud(
  coaching: CoachingInfo,
  socialLinks: SocialLinks,
): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);

  try {
    await retryWithExponentialBackoff(
      () =>
        setDoc(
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
            updatedAt: serverTimestamp(),
          }),
        ),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'coachingConfig/main');
  }

  try {
    await retryWithExponentialBackoff(
      () =>
        setDoc(doc(db, 'socialLinksConfig', 'main'), {
          whatsapp: socialLinks.whatsapp.slice(0, 500),
          instagram: socialLinks.instagram.slice(0, 500),
          facebook: socialLinks.facebook.slice(0, 500),
          youtube: socialLinks.youtube.slice(0, 500),
          updatedAt: serverTimestamp(),
        }),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'socialLinksConfig/main');
  }
}

export async function saveTeacherToCloud(teacher: TeacherProfile): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  try {
    await retryWithExponentialBackoff(
      () =>
        setDoc(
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
            updatedAt: serverTimestamp(),
          }),
        ),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'teacherConfig/main');
  }
}

export async function saveGalleryItemToCloud(item: GalleryItem): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  const ref = doc(db, 'galleryItems', item.id);
  try {
    await retryWithExponentialBackoff(async () => {
      const existing = await getDoc(ref);
      const createdAt = existing.exists()
        ? existing.data().createdAt
        : serverTimestamp();

      const payload: Record<string, unknown> = {
        id: item.id,
        title: item.title.slice(0, 200),
        caption: (item.caption || '').slice(0, 1000),
        category: item.category,
        mediaType: item.mediaType,
        mediaUrl: item.mediaUrl.slice(0, 800000),
        published: Boolean(item.published),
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
        payload.subject = item.subject.trim().slice(0, 120);
      }
      if (item.chapter?.trim()) {
        payload.chapter = item.chapter.trim().slice(0, 160);
      }
      if (item.topic?.trim()) {
        payload.topic = item.topic.trim().slice(0, 160);
      }

      await setDoc(ref, payload);
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `galleryItems/${item.id}`);
  }
}

export async function deleteGalleryItemFromCloud(id: string): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  try {
    await retryWithExponentialBackoff(
      () => deleteDoc(doc(db, 'galleryItems', id)),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `galleryItems/${id}`);
  }
}

export async function saveLearningResourceToCloud(resource: LearningResource): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  const ref = doc(db, 'learningHubItems', resource.id);
  try {
    const payload: Record<string, unknown> = {
      id: resource.id,
      title: resource.title.slice(0, 200),
      topicArea: resource.topicArea.slice(0, 120),
      summary: (resource.summary || '').slice(0, 1000),
      content: (resource.content || '').slice(0, 12000),
      languageNote: (resource.languageNote || 'Hindi + English Bilingual').slice(0, 120),
      keyFormulas: resource.keyFormulas.slice(0, 25).map((f) => f.slice(0, 240)),
      published: Boolean(resource.published),
      updatedAt: serverTimestamp(),
    };
    if (resource.resourceKind === 'pdf' || resource.resourceKind === 'note') {
      payload.resourceKind = resource.resourceKind;
    }
    if (resource.classLevel?.trim()) {
      payload.classLevel = resource.classLevel.trim().slice(0, 60);
    }
    if (resource.subject?.trim()) {
      payload.subject = resource.subject.trim().slice(0, 120);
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

    await retryWithExponentialBackoff(
      () => setDoc(ref, payload),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `learningHubItems/${resource.id}`);
  }
}

export async function deleteLearningResourceFromCloud(id: string): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  try {
    await retryWithExponentialBackoff(
      () => deleteDoc(doc(db, 'learningHubItems', id)),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `learningHubItems/${id}`);
  }
}

export async function saveDailyUpdateToCloud(item: DailyUpdateItem): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  const ref = doc(db, 'dailyUpdates', item.id);
  try {
    await retryWithExponentialBackoff(async () => {
      const existing = await getDoc(ref);
      const createdAt = existing.exists()
        ? existing.data().createdAt
        : serverTimestamp();

      const payload: Record<string, unknown> = {
        id: item.id,
        title: item.title.slice(0, 200),
        description: (item.description || '').slice(0, 4000),
        date: item.date.slice(0, 10),
        mediaType: item.mediaType,
        published: Boolean(item.published),
        createdAt,
        updatedAt: serverTimestamp(),
      };
      if (item.mediaType !== 'none' && item.mediaUrl?.trim()) {
        payload.mediaUrl = item.mediaUrl.trim().slice(0, 800000);
      }
      if (item.mediaType !== 'none' && item.fileName?.trim()) {
        payload.fileName = item.fileName.trim().slice(0, 240);
      }

      await setDoc(ref, payload);
    }, { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dailyUpdates/${item.id}`);
  }
}

export async function deleteDailyUpdateFromCloud(id: string): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  try {
    await retryWithExponentialBackoff(
      () => deleteDoc(doc(db, 'dailyUpdates', id)),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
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
    createdAt: serverTimestamp(),
  };

  if (validation.normalizedEmail && emailHash) {
    payload.email = validation.normalizedEmail.slice(0, 160);
    payload.emailHash = emailHash;
  }

  try {
    await retryWithExponentialBackoff(
      () => setDoc(doc(db, 'feedbackRatings', docId), payload),
      { maxRetries: 2, baseDelayMs: 450, maxDelayMs: 1800 },
    );
    return { ok: true, id: docId };
  } catch (error) {
    const errText = extractFirebaseErrorText(error).toLowerCase();
    if (errText.includes('permission-denied') || errText.includes('already-exists')) {
      return {
        ok: false,
        duplicate: true,
        error:
          'Feedback and rating could not be recorded due to a duplicate submission.',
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
): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  try {
    await retryWithExponentialBackoff(
      () =>
        updateDoc(doc(db, 'feedbackRatings', id), {
          approvedForPublic: Boolean(approvedForPublic),
        }),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedbackRatings/${id}`);
  }
}

export async function deleteFeedbackFromCloud(id: string): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  try {
    await retryWithExponentialBackoff(
      () => deleteDoc(doc(db, 'feedbackRatings', id)),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `feedbackRatings/${id}`);
  }
}

export async function saveAppConfigToCloud(appConfig: AppSeoConfig): Promise<void> {
  if (!auth.currentUser) return;
  await refreshAdminAuthSession(false);
  try {
    await retryWithExponentialBackoff(
      () =>
        setDoc(doc(db, 'appConfig', 'main'), {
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
          updatedAt: serverTimestamp(),
        }),
      { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 2500 },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/main');
  }
}

/**
 * Syncs local data into Cloud Firestore without erasing existing cloud items.
 */
export async function syncSiteDataToCloudNonDestructive(data: SiteData): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Please connect your Google admin account to sync to the cloud.');
  }

  await saveCoachingAndSocialsToCloud(data.coaching, data.socialLinks);
  await saveTeacherToCloud(data.teacher);
  if (data.appConfig) {
    await saveAppConfigToCloud(data.appConfig);
  }

  for (const item of data.gallery) {
    await saveGalleryItemToCloud(item);
  }
  for (const resource of data.learningHub) {
    await saveLearningResourceToCloud(resource);
  }
  for (const update of data.dailyUpdates || []) {
    await saveDailyUpdateToCloud(update);
  }
}

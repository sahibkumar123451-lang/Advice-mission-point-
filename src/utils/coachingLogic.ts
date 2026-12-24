import type {
  AppSeoConfig,
  CoachingInfo,
  DailyUpdateItem,
  DailyUpdateMediaType,
  EnquiryItem,
  FeedbackRatingItem,
  GalleryCategory,
  GalleryItem,
  LearningResource,
  PublicFeedbackItem,
  SiteData,
  SocialLinks,
  TeacherProfile,
} from '../types/coaching.ts';

export const CLASS_LEVEL_OPTIONS = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
] as const;

export const CLASS_12_ENGLISH_CHAPTERS = [
  'Prose Ch 1: Indian Civilization and Culture',
  'Prose Ch 2: Bharat Is My Home',
  'Prose Ch 3: A Pinch of Snuff',
  'Prose Ch 4: I Have a Dream',
  'Prose Ch 5: Ideas That Have Helped Mankind',
  'Prose Ch 6: The Artist',
  'Prose Ch 7: A Child Is Born',
  'Prose Ch 8: How Free Is the Press',
  'Prose Ch 9: The Earth',
  'Prose Ch 10: India Through a Traveller’s Eyes',
  'Prose Ch 11: A Marriage Proposal',
  'Poetry Ch 1: Sweetest Love, I Do Not Goe',
  'Poetry Ch 2: Song of Myself',
  'Poetry Ch 3: Now the Leaves Are Falling Fast',
  'Poetry Ch 4: Ode to Autumn',
  'Poetry Ch 5: An Epitaph',
  'Poetry Ch 6: The Soldier',
  'Poetry Ch 7: Macavity: The Mystery Cat',
  'Poetry Ch 8: Fire-Hymn',
  'Poetry Ch 9: Snake',
  'Poetry Ch 10: My Grandmother’s House',
  'Grammar & Composition',
] as const;

export const PREDEFINED_FEEDBACK_SUGGESTIONS = [
  'Clear concept teaching',
  'Best Class 12 English notes',
  'Helpful doubt clearing',
  'Disciplined study environment',
  'Regular practice & tests',
] as const;

export function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return '';
  }
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function normalizeWhatsAppUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  if (/^(https?:\/\/)?(wa\.me|api\.whatsapp\.com)/i.test(trimmed)) {
    return normalizeExternalUrl(trimmed);
  }
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) {
    return normalizeExternalUrl(trimmed);
  }
  const normalizedDigits = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalizedDigits}`;
}

export function getYouTubeEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        const id = parsed.searchParams.get('v');
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
      if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/embed/')) {
        const id = parsed.pathname.split('/').filter(Boolean)[1];
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function isClass12EnglishResource(item: {
  classLevel?: string;
  subject?: string;
  topicArea?: string;
  title?: string;
  chapter?: string;
  topic?: string;
}): boolean {
  const cls = (item.classLevel || '').trim().toLowerCase();
  const sub = (item.subject || item.topicArea || '').trim().toLowerCase();
  const text = `${cls} ${sub} ${item.title || ''} ${item.chapter || ''} ${item.topic || ''}`.toLowerCase();
  const hasClass12 = cls.includes('12') || /\bclass\s*12\b/i.test(text);
  const hasEnglish = sub.includes('english') || /\benglish\b/i.test(text);
  return hasClass12 && hasEnglish;
}

export function resolveGalleryMediaKind(item: Pick<GalleryItem, 'mediaType' | 'category' | 'mediaUrl'>): 'image' | 'video' | 'pdf' {
  if (item.mediaType === 'pdf' || item.category === 'pdfs' || isPdfFileOrUrl(item.mediaUrl)) {
    return 'pdf';
  }
  if (
    item.mediaType === 'video' ||
    item.category === 'videos' ||
    isVideoFileOrUrl(item.mediaUrl) ||
    Boolean(getYouTubeEmbedUrl(item.mediaUrl))
  ) {
    return 'video';
  }
  return 'image';
}

export function getPublicPhotoItems(gallery: GalleryItem[]): GalleryItem[] {
  return gallery.filter((item) => item.published && resolveGalleryMediaKind(item) === 'image');
}

export function getPublicVideoItems(gallery: GalleryItem[]): GalleryItem[] {
  return gallery.filter((item) => item.published && resolveGalleryMediaKind(item) === 'video');
}

export interface UnifiedPdfItem {
  id: string;
  source: 'gallery' | 'hub';
  title: string;
  description: string;
  pdfUrl: string;
  pdfName?: string;
  classLevel?: string;
  subject?: string;
  chapter?: string;
  topic?: string;
  updatedAt: string;
}

export function getPublicPdfItems(
  gallery: GalleryItem[],
  learningHub: LearningResource[],
): UnifiedPdfItem[] {
  const fromGallery: UnifiedPdfItem[] = gallery
    .filter((item) => item.published && resolveGalleryMediaKind(item) === 'pdf' && Boolean(item.mediaUrl?.trim()))
    .map((item) => ({
      id: item.id,
      source: 'gallery',
      title: item.title,
      description: item.caption || '',
      pdfUrl: item.mediaUrl,
      classLevel: item.classLevel,
      subject: item.subject,
      chapter: item.chapter,
      topic: item.topic,
      updatedAt: item.createdAt,
    }));

  const fromHub: UnifiedPdfItem[] = learningHub
    .filter(
      (res) =>
        res.published &&
        Boolean(res.pdfUrl?.trim()) &&
        (res.resourceKind === 'pdf' || !res.content?.trim()),
    )
    .map((res) => ({
      id: res.id,
      source: 'hub',
      title: res.title,
      description: res.summary || '',
      pdfUrl: res.pdfUrl!,
      pdfName: res.pdfName,
      classLevel: res.classLevel,
      subject: res.subject || res.topicArea,
      chapter: res.chapter,
      topic: res.topic,
      updatedAt: res.updatedAt,
    }));

  return [...fromGallery, ...fromHub].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getPublicNoteItems(learningHub: LearningResource[]): LearningResource[] {
  return learningHub
    .filter(
      (res) =>
        res.published &&
        res.resourceKind !== 'pdf' &&
        Boolean((res.content || '').trim() || (res.summary || '').trim()),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function filterGalleryItems(
  items: GalleryItem[],
  category: GalleryCategory | 'all',
  includeUnpublished = false,
): GalleryItem[] {
  return items.filter((item) => {
    if (!includeUnpublished && !item.published) {
      return false;
    }
    if (category !== 'all' && item.category !== category) {
      return false;
    }
    return true;
  });
}

export function filterLearningResources(
  items: LearningResource[],
  searchQuery: string,
  topicArea: string,
  includeUnpublished = false,
): LearningResource[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (!includeUnpublished && !item.published) {
      return false;
    }
    if (topicArea !== 'all' && item.topicArea.toLowerCase() !== topicArea.toLowerCase()) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.topicArea.toLowerCase().includes(normalizedQuery) ||
      (item.classLevel || '').toLowerCase().includes(normalizedQuery) ||
      (item.subject || '').toLowerCase().includes(normalizedQuery) ||
      (item.chapter || '').toLowerCase().includes(normalizedQuery) ||
      (item.topic || '').toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery) ||
      item.content.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function filterAdminGalleryItems(
  items: GalleryItem[],
  mediaFilter: 'all' | 'image' | 'video' | 'pdf',
  query: string,
): GalleryItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  return items.filter((item) => {
    const resolvedType = resolveGalleryMediaKind(item);

    if (mediaFilter !== 'all' && resolvedType !== mediaFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.caption.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery) ||
      (item.classLevel || '').toLowerCase().includes(normalizedQuery) ||
      (item.subject || '').toLowerCase().includes(normalizedQuery) ||
      (item.chapter || '').toLowerCase().includes(normalizedQuery) ||
      (item.topic || '').toLowerCase().includes(normalizedQuery)
    );
  });
}

export function filterAdminLearningResources(
  items: LearningResource[],
  query: string,
): LearningResource[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return items;
  }
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.topicArea.toLowerCase().includes(normalizedQuery) ||
      (item.classLevel || '').toLowerCase().includes(normalizedQuery) ||
      (item.subject || '').toLowerCase().includes(normalizedQuery) ||
      (item.chapter || '').toLowerCase().includes(normalizedQuery) ||
      (item.topic || '').toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery) ||
      (item.pdfName || '').toLowerCase().includes(normalizedQuery),
  );
}

export function validateTeacherProfile(profile: Partial<TeacherProfile>): {
  valid: boolean;
  error?: string;
} {
  if (!profile.name?.trim()) {
    return { valid: false, error: 'Teacher name is required.' };
  }
  if (!profile.qualifications?.trim()) {
    return { valid: false, error: 'Qualifications are required.' };
  }
  if (!profile.experience?.trim()) {
    return { valid: false, error: 'Teaching experience is required.' };
  }
  return { valid: true };
}

export function validateCoachingInfo(
  coaching: Partial<CoachingInfo>,
  _socialLinks: Partial<SocialLinks>,
): { valid: boolean; error?: string } {
  if (!coaching.name?.trim()) {
    return { valid: false, error: 'Coaching name is required.' };
  }
  if (!coaching.tagline?.trim()) {
    return { valid: false, error: 'Tagline is required.' };
  }
  if (!coaching.address?.trim()) {
    return { valid: false, error: 'Coaching address is required.' };
  }
  return { valid: true };
}

export function isPdfFileOrUrl(filenameOrUrl: string, mimeType?: string): boolean {
  if (mimeType && mimeType.toLowerCase() === 'application/pdf') {
    return true;
  }
  const clean = filenameOrUrl.split('?')[0].split('#')[0].trim().toLowerCase();
  return clean.endsWith('.pdf');
}

export function isVideoFileOrUrl(filenameOrUrl: string, mimeType?: string): boolean {
  if (mimeType && mimeType.toLowerCase().startsWith('video/')) {
    return true;
  }
  const clean = filenameOrUrl.split('?')[0].split('#')[0].trim().toLowerCase();
  return /\.(mp4|webm|mov|m4v|avi|mkv|3gp)$/.test(clean);
}

export function detectUploadCategoryAndType(
  filename: string,
  mimeType: string,
  preferredImageCategory: GalleryCategory = 'coaching',
): { mediaType: 'image' | 'video' | 'pdf'; category: GalleryCategory } {
  if (isPdfFileOrUrl(filename, mimeType)) {
    return { mediaType: 'pdf', category: 'pdfs' };
  }
  if (isVideoFileOrUrl(filename, mimeType)) {
    return { mediaType: 'video', category: 'videos' };
  }
  const safeImageCat =
    preferredImageCategory === 'videos' || preferredImageCategory === 'pdfs'
      ? 'coaching'
      : preferredImageCategory;
  return { mediaType: 'image', category: safeImageCat };
}

export function formatTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced || 'Coaching Media';
}

export function validateGalleryInput(input: Partial<GalleryItem>): {
  valid: boolean;
  error?: string;
} {
  if (!input.title?.trim()) {
    return { valid: false, error: 'Title is required.' };
  }
  if (!input.mediaUrl?.trim()) {
    return { valid: false, error: 'Please provide an image, video, YouTube link, or PDF URL/file.' };
  }
  const allowedCategories: GalleryCategory[] = [
    'coaching',
    'classroom',
    'activities',
    'events',
    'videos',
    'pdfs',
  ];
  if (!input.category || !allowedCategories.includes(input.category)) {
    return { valid: false, error: 'Please select a valid category.' };
  }
  return { valid: true };
}

export function validateLearningResourceInput(input: Partial<LearningResource>): {
  valid: boolean;
  error?: string;
} {
  if (!input.title?.trim()) {
    return { valid: false, error: 'Resource title is required.' };
  }
  if (!input.topicArea?.trim() && !input.subject?.trim()) {
    return { valid: false, error: 'Subject / Topic area is required.' };
  }
  const hasPdf = Boolean(input.pdfUrl?.trim());
  const hasNoteText = Boolean(input.summary?.trim() || input.content?.trim());
  if (!hasPdf && !hasNoteText) {
    return { valid: false, error: 'Please enter study notes content or attach a PDF file.' };
  }
  return { valid: true };
}

export function validateEnquiryInput(
  input: Pick<Partial<EnquiryItem>, 'studentName' | 'phoneOrEmail' | 'message'>,
): { valid: boolean; error?: string } {
  if (!input.studentName?.trim() || input.studentName.trim().length < 2) {
    return { valid: false, error: 'Please enter the student or parent name.' };
  }
  if (!input.phoneOrEmail?.trim() || input.phoneOrEmail.trim().length < 5) {
    return { valid: false, error: 'Please enter a valid phone number or email.' };
  }
  if (!input.message?.trim() || input.message.trim().length < 5) {
    return { valid: false, error: 'Please enter a brief question or message.' };
  }
  return { valid: true };
}

export function formatDisplayDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Recent';
  }
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function normalizeSafeMediaOrExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:')) {
    return '';
  }
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  if (
    lower.startsWith('data:image/') ||
    lower.startsWith('data:application/pdf;base64,')
  ) {
    return trimmed;
  }
  if (lower.startsWith('data:')) {
    return '';
  }
  return normalizeExternalUrl(trimmed);
}

function omitUndefinedKeys<T extends object>(obj?: Partial<T>): Partial<T> {
  if (!obj) return {};
  const result: Partial<T> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      (result as Record<string, unknown>)[key] = value;
    }
  }
  return result;
}

export function mergeSiteDataPreserveExisting(
  base: SiteData,
  incoming: Partial<SiteData>,
): SiteData {
  const safeCoaching = omitUndefinedKeys<CoachingInfo>(incoming.coaching);
  const safeSocials = omitUndefinedKeys<SocialLinks>(incoming.socialLinks);
  const safeTeacher = omitUndefinedKeys<TeacherProfile>(incoming.teacher);

  const mergedFeatures = Array.isArray(incoming.coaching?.features)
    ? incoming.coaching.features.map((f) => String(f).trim()).filter(Boolean)
    : Array.isArray(base.coaching.features)
      ? base.coaching.features
      : [];

  const mergedCoaching: CoachingInfo = {
    ...base.coaching,
    ...safeCoaching,
    name: incoming.coaching?.name?.trim() || base.coaching.name,
    tagline: incoming.coaching?.tagline?.trim() || base.coaching.tagline,
    address: incoming.coaching?.address?.trim() || base.coaching.address,
    googleMapsUrl:
      incoming.coaching?.googleMapsUrl !== undefined
        ? incoming.coaching.googleMapsUrl.trim()
        : base.coaching.googleMapsUrl,
    features: mergedFeatures,
  };

  const mergedSocials: SocialLinks = {
    ...base.socialLinks,
    ...safeSocials,
    whatsapp:
      incoming.socialLinks?.whatsapp !== undefined
        ? incoming.socialLinks.whatsapp.trim()
        : base.socialLinks.whatsapp,
    instagram:
      incoming.socialLinks?.instagram !== undefined
        ? incoming.socialLinks.instagram.trim()
        : base.socialLinks.instagram,
    facebook:
      incoming.socialLinks?.facebook !== undefined
        ? incoming.socialLinks.facebook.trim()
        : base.socialLinks.facebook,
    youtube:
      incoming.socialLinks?.youtube !== undefined
        ? incoming.socialLinks.youtube.trim()
        : base.socialLinks.youtube,
  };

  const mergedTeacher: TeacherProfile = {
    ...base.teacher,
    ...safeTeacher,
    name: incoming.teacher?.name?.trim() || base.teacher.name,
    skills:
      Array.isArray(incoming.teacher?.skills)
        ? incoming.teacher.skills
        : base.teacher.skills,
    subjectsTaught:
      Array.isArray(incoming.teacher?.subjectsTaught)
        ? incoming.teacher.subjectsTaught
        : base.teacher.subjectsTaught,
  };

  const incomingGallery = Array.isArray(incoming.gallery) ? incoming.gallery : [];
  const incomingGalleryMap = new Map(incomingGallery.map((g) => [g.id, g]));
  const mergedGallery: GalleryItem[] = [
    ...incomingGallery,
    ...base.gallery.filter((g) => !incomingGalleryMap.has(g.id)),
  ];

  const incomingHub = Array.isArray(incoming.learningHub) ? incoming.learningHub : [];
  const incomingHubMap = new Map(incomingHub.map((h) => [h.id, h]));
  const mergedHub: LearningResource[] = [
    ...incomingHub,
    ...base.learningHub.filter((h) => !incomingHubMap.has(h.id)),
  ];

  const incomingEnquiries = Array.isArray(incoming.enquiries) ? incoming.enquiries : [];
  const baseEnquiries = Array.isArray(base.enquiries) ? base.enquiries : [];
  const incomingEnqMap = new Map(incomingEnquiries.map((e) => [e.id, e]));
  const mergedEnquiries: EnquiryItem[] = [
    ...incomingEnquiries,
    ...baseEnquiries.filter((e) => !incomingEnqMap.has(e.id)),
  ];

  const incomingUpdates = Array.isArray(incoming.dailyUpdates) ? incoming.dailyUpdates : [];
  const baseUpdates = Array.isArray(base.dailyUpdates) ? base.dailyUpdates : [];
  const incomingUpdMap = new Map(incomingUpdates.map((u) => [u.id, u]));
  const mergedUpdates = sortDailyUpdatesByDate([
    ...incomingUpdates,
    ...baseUpdates.filter((u) => !incomingUpdMap.has(u.id)),
  ]);

  const incomingFeedbacks = Array.isArray(incoming.feedbacks) ? incoming.feedbacks : [];
  const baseFeedbacks = Array.isArray(base.feedbacks) ? base.feedbacks : [];
  const incomingFbMap = new Map(incomingFeedbacks.map((f) => [f.id, f]));
  const mergedFeedbacks = [
    ...incomingFeedbacks,
    ...baseFeedbacks.filter((f) => !incomingFbMap.has(f.id)),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const incomingPublic = Array.isArray(incoming.publicFeedbacks) ? incoming.publicFeedbacks : [];
  const basePublic = Array.isArray(base.publicFeedbacks) ? base.publicFeedbacks : [];
  const incomingPubMap = new Map(incomingPublic.map((f) => [f.id, f]));
  const mergedPublic: PublicFeedbackItem[] = [
    ...incomingPublic,
    ...basePublic.filter((f) => !incomingPubMap.has(f.id)),
  ]
    .filter((f) => f.approvedForPublic === true)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const mergedAppConfig: AppSeoConfig | undefined =
    base.appConfig || incoming.appConfig
      ? {
          ...(base.appConfig || {}),
          ...omitUndefinedKeys<AppSeoConfig>(incoming.appConfig),
        } as AppSeoConfig
      : undefined;

  return normalizeSiteBrandData({
    coaching: mergedCoaching,
    socialLinks: mergedSocials,
    teacher: mergedTeacher,
    gallery: mergedGallery,
    learningHub: mergedHub,
    dailyUpdates: mergedUpdates,
    enquiries: mergedEnquiries,
    feedbacks: mergedFeedbacks,
    publicFeedbacks: mergedPublic,
    ...(mergedAppConfig ? { appConfig: mergedAppConfig } : {}),
  });
}

export function replaceLegacyCoachingBrand(value: string): string {
  if (!value) return value;
  return value
    .replace(/class\s+1\s+to\s+class\s+12/gi, 'Class 6 to Class 12')
    .replace(/class\s+1\s+to\s+12/gi, 'Class 6 to 12')
    .replace(/कक्षा\s*1\s*से\s*12वीं/g, 'कक्षा 6 से 12वीं')
    .replace(/कक्षा\s*1\s*से\s*कक्षा\s*12/g, 'कक्षा 6 से कक्षा 12');
}

export function normalizeSiteBrandData(data: SiteData): SiteData {
  return {
    ...data,
    coaching: {
      ...data.coaching,
      name: replaceLegacyCoachingBrand(data.coaching.name),
      tagline: replaceLegacyCoachingBrand(data.coaching.tagline),
      welcomeHeadline: replaceLegacyCoachingBrand(data.coaching.welcomeHeadline),
      welcomeSubtitle: replaceLegacyCoachingBrand(data.coaching.welcomeSubtitle),
      aboutHeading: replaceLegacyCoachingBrand(data.coaching.aboutHeading),
      aboutDescription: replaceLegacyCoachingBrand(data.coaching.aboutDescription),
      classesRangeText: replaceLegacyCoachingBrand(data.coaching.classesRangeText),
      features: Array.isArray(data.coaching.features)
        ? data.coaching.features.map(replaceLegacyCoachingBrand)
        : [],
      address: replaceLegacyCoachingBrand(data.coaching.address),
      officeHours: replaceLegacyCoachingBrand(data.coaching.officeHours),
      heroCaptionTitle:
        typeof data.coaching.heroCaptionTitle === 'string'
          ? replaceLegacyCoachingBrand(data.coaching.heroCaptionTitle)
          : undefined,
      heroCaptionText:
        typeof data.coaching.heroCaptionText === 'string'
          ? replaceLegacyCoachingBrand(data.coaching.heroCaptionText)
          : undefined,
    },
    teacher: {
      ...data.teacher,
      name: replaceLegacyCoachingBrand(data.teacher.name),
      roleTitle: replaceLegacyCoachingBrand(data.teacher.roleTitle),
      photoCaption:
        typeof data.teacher.photoCaption === 'string'
          ? replaceLegacyCoachingBrand(data.teacher.photoCaption)
          : undefined,
      introduction: replaceLegacyCoachingBrand(data.teacher.introduction),
      qualifications: replaceLegacyCoachingBrand(data.teacher.qualifications),
      experience: replaceLegacyCoachingBrand(data.teacher.experience),
      classesTaught: replaceLegacyCoachingBrand(data.teacher.classesTaught),
      skills: (data.teacher.skills || []).map(replaceLegacyCoachingBrand),
      subjectsTaught: (data.teacher.subjectsTaught || []).map(replaceLegacyCoachingBrand),
    },
    gallery: (data.gallery || []).map((item) => ({
      ...item,
      title: replaceLegacyCoachingBrand(item.title),
      caption: replaceLegacyCoachingBrand(item.caption),
    })),
    learningHub: (data.learningHub || []).map((res) => ({
      ...res,
      title: replaceLegacyCoachingBrand(res.title),
      summary: replaceLegacyCoachingBrand(res.summary),
      content: replaceLegacyCoachingBrand(res.content),
    })),
    dailyUpdates: (data.dailyUpdates || []).map((upd) => ({
      ...upd,
      title: replaceLegacyCoachingBrand(upd.title),
      description: replaceLegacyCoachingBrand(upd.description),
    })),
    publicFeedbacks: (data.publicFeedbacks || []).filter((f) => f.approvedForPublic === true),
    ...(data.appConfig
      ? {
          appConfig: {
            ...data.appConfig,
            canonicalUrl:
              data.appConfig.canonicalUrl &&
              /^https?:\/\/[a-z0-9-]+\.vercel\.app/i.test(data.appConfig.canonicalUrl) &&
              !/^https?:\/\/advicecoachingclasses\.vercel\.app/i.test(data.appConfig.canonicalUrl)
                ? 'https://advicecoachingclasses.vercel.app/'
                : data.appConfig.canonicalUrl,
            ogImageUrl:
              data.appConfig.ogImageUrl &&
              /^https?:\/\/[a-z0-9-]+\.vercel\.app/i.test(data.appConfig.ogImageUrl) &&
              !/^https?:\/\/advicecoachingclasses\.vercel\.app/i.test(data.appConfig.ogImageUrl)
                ? 'https://advicecoachingclasses.vercel.app/logo.png'
                : data.appConfig.ogImageUrl,
            robotsTxt:
              typeof data.appConfig.robotsTxt === 'string'
                ? data.appConfig.robotsTxt.replace(
                    /https?:\/\/(?!advicecoachingclasses\.vercel\.app)[a-z0-9-]+\.vercel\.app/gi,
                    'https://advicecoachingclasses.vercel.app',
                  )
                : data.appConfig.robotsTxt,
            sitemapXml:
              typeof data.appConfig.sitemapXml === 'string'
                ? data.appConfig.sitemapXml.replace(
                    /https?:\/\/(?!advicecoachingclasses\.vercel\.app)[a-z0-9-]+\.vercel\.app/gi,
                    'https://advicecoachingclasses.vercel.app',
                  )
                : data.appConfig.sitemapXml,
          },
        }
      : {}),
  };
}

export function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

export async function computeAdminProofHash(passcode: string): Promise<string> {
  const clean = (passcode || '').trim();
  const payload = `acc-admin-v1:${clean}`;
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(payload),
    );
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256HexSync(payload);
}

export function applyRealtimeCloudUpdate(
  base: SiteData,
  cloud: Partial<SiteData>,
): SiteData {
  return normalizeSiteBrandData({
    coaching: cloud.coaching
      ? { ...base.coaching, ...omitUndefinedKeys<CoachingInfo>(cloud.coaching) }
      : base.coaching,
    socialLinks: cloud.socialLinks
      ? { ...base.socialLinks, ...omitUndefinedKeys<SocialLinks>(cloud.socialLinks) }
      : base.socialLinks,
    teacher: cloud.teacher
      ? { ...base.teacher, ...omitUndefinedKeys<TeacherProfile>(cloud.teacher) }
      : base.teacher,
    gallery: cloud.gallery !== undefined ? cloud.gallery : base.gallery,
    learningHub: cloud.learningHub !== undefined ? cloud.learningHub : base.learningHub,
    dailyUpdates: cloud.dailyUpdates !== undefined ? cloud.dailyUpdates : base.dailyUpdates,
    enquiries: base.enquiries,
    feedbacks: base.feedbacks,
    publicFeedbacks:
      cloud.publicFeedbacks !== undefined ? cloud.publicFeedbacks : base.publicFeedbacks,
    appConfig: cloud.appConfig
      ? ({ ...(base.appConfig || {}), ...omitUndefinedKeys<AppSeoConfig>(cloud.appConfig) } as AppSeoConfig)
      : base.appConfig,
  });
}

export function extractFirebaseErrorText(error: unknown): string {
  const parts: string[] = [];
  if (error && typeof error === 'object') {
    const maybe = error as { code?: unknown; message?: unknown };
    if (typeof maybe.code === 'string' && maybe.code.trim()) {
      parts.push(maybe.code.trim());
    }
    if (typeof maybe.message === 'string' && maybe.message.trim()) {
      const msg = maybe.message.trim();
      parts.push(msg);
      if (msg.startsWith('{')) {
        try {
          const parsed = JSON.parse(msg) as { error?: unknown };
          if (typeof parsed.error === 'string' && parsed.error.trim()) {
            parts.push(parsed.error.trim());
          }
        } catch {
          // Ignore non-JSON error strings
        }
      }
    }
  } else if (typeof error === 'string') {
    parts.push(error);
  } else if (error != null) {
    parts.push(String(error));
  }
  return parts.join(' ').trim();
}

export function isTransientFirebaseNetworkError(error: unknown): boolean {
  const text = extractFirebaseErrorText(error).toLowerCase();
  if (!text) return false;

  // Non-retryable user/popup/auth-policy or permission failures
  if (
    text.includes('auth/popup-closed-by-user') ||
    text.includes('auth/cancelled-popup-request') ||
    text.includes('auth/popup-blocked') ||
    text.includes('auth/user-cancelled') ||
    text.includes('auth/unauthorized-domain') ||
    text.includes('permission-denied') ||
    text.includes('missing or insufficient permissions') ||
    text.includes('unauthenticated')
  ) {
    return false;
  }

  return (
    text.includes('auth/network-request-failed') ||
    text.includes('network-request-failed') ||
    text.includes('auth/timeout') ||
    text.includes('unavailable') ||
    text.includes('deadline-exceeded') ||
    text.includes('client is offline') ||
    text.includes('failed to fetch') ||
    text.includes('networkerror') ||
    text.includes('network error') ||
    text.includes('err_network') ||
    text.includes('err_internet_disconnected') ||
    text.includes('err_name_not_resolved') ||
    text.includes('econnreset') ||
    text.includes('etimedout') ||
    text.includes('enotfound')
  );
}

export interface RetryBackoffOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  shouldRetry?: (error: unknown) => boolean;
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
}

export async function retryWithExponentialBackoff<T>(
  operation: () => Promise<T>,
  options: RetryBackoffOptions = {},
): Promise<T> {
  const maxRetries = Math.max(0, options.maxRetries ?? 3);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 500);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 4000);
  const shouldRetry = options.shouldRetry ?? isTransientFirebaseNetworkError;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= maxRetries || !shouldRetry(error)) {
        throw error;
      }
      const delayMs = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
      options.onRetry?.(attempt + 1, delayMs, error);
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

export interface FormattedFirebaseAdminError {
  message: string;
  hint?: string;
  isNetworkError: boolean;
  isRetryable: boolean;
}

export function formatFirebaseAdminError(error: unknown): FormattedFirebaseAdminError {
  const text = extractFirebaseErrorText(error).toLowerCase();

  if (isTransientFirebaseNetworkError(error)) {
    return {
      message:
        'Connection to Firebase was interrupted before completing this request.',
      hint: 'Please check your internet connection, DNS settings, or disable any VPN/ad-blocker, then click Retry. Your unsaved edits remain safely preserved locally and can be exported as a JSON backup.',
      isNetworkError: true,
      isRetryable: true,
    };
  }

  if (
    text.includes('permission-denied') ||
    text.includes('missing or insufficient permissions')
  ) {
    return {
      message: 'Admin passcode verification failed or session needs re-unlocking.',
      hint: 'Please verify your Admin Passcode, or sync your Cloud Passcode inside Admin → Security and retry. Your unsaved edits remain safely preserved locally and can be exported as a JSON backup.',
      isNetworkError: false,
      isRetryable: true,
    };
  }

  if (text.includes('resource-exhausted') || text.includes('quota')) {
    return {
      message: 'Cloud database request quota was temporarily reached.',
      hint: 'Your edits are preserved locally. Download a JSON backup now and retry later.',
      isNetworkError: false,
      isRetryable: true,
    };
  }

  return {
    message: 'Could not complete the cloud request right now.',
    hint: 'Your unsaved edits are preserved locally. Please check your connection and click Retry, or export a JSON backup.',
    isNetworkError: false,
    isRetryable: true,
  };
}

export function buildSiteDataWithDraftEdits(
  base: SiteData,
  drafts: {
    coaching?: CoachingInfo | null;
    socialLinks?: SocialLinks | null;
    teacher?: TeacherProfile | null;
    skillsText?: string;
    subjectsText?: string;
  },
): SiteData {
  const nextTeacher: TeacherProfile = drafts.teacher
    ? {
        ...drafts.teacher,
        skills:
          typeof drafts.skillsText === 'string'
            ? drafts.skillsText
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean)
            : drafts.teacher.skills,
        subjectsTaught:
          typeof drafts.subjectsText === 'string'
            ? drafts.subjectsText
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : drafts.teacher.subjectsTaught,
      }
    : base.teacher;

  return {
    coaching: drafts.coaching ? { ...base.coaching, ...drafts.coaching } : base.coaching,
    socialLinks: drafts.socialLinks
      ? { ...base.socialLinks, ...drafts.socialLinks }
      : base.socialLinks,
    teacher: nextTeacher,
    gallery: base.gallery,
    learningHub: base.learningHub,
    dailyUpdates: base.dailyUpdates,
    enquiries: base.enquiries,
    feedbacks: base.feedbacks,
    publicFeedbacks: base.publicFeedbacks,
  };
}

export const ADMIN_DRAFT_STORAGE_KEY = 'acc_admin_unsaved_draft_v1';

export interface AdminDraftSnapshot {
  updatedAt: string;
  reason: 'editing' | 'network-error';
  siteData: SiteData;
  skillsText?: string;
  subjectsText?: string;
  pendingGalleryDraft?: {
    title: string;
    caption: string;
    category: GalleryCategory;
    mediaType: 'image' | 'video' | 'pdf';
    mediaUrl: string;
    thumbnailUrl: string;
    published: boolean;
  };
  pendingHubDraft?: {
    title: string;
    topicArea: string;
    summary: string;
    content: string;
    languageNote: string;
    formulasText: string;
    pdfUrl: string;
    pdfName: string;
    published: boolean;
  };
}

export function saveAdminDraftToStorage(snapshot: AdminDraftSnapshot): boolean {
  try {
    if (!globalThis.localStorage) return false;
    globalThis.localStorage.setItem(ADMIN_DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function loadAdminDraftFromStorage(): AdminDraftSnapshot | null {
  try {
    if (!globalThis.localStorage) return null;
    const raw = globalThis.localStorage.getItem(ADMIN_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminDraftSnapshot>;
    if (!parsed || !parsed.siteData || !parsed.updatedAt) return null;
    return parsed as AdminDraftSnapshot;
  } catch {
    return null;
  }
}

export function clearAdminDraftFromStorage(): void {
  try {
    globalThis.localStorage?.removeItem(ADMIN_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function formatDisplayDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Recent';
  }
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function normalizeFeedbackEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const normalized = normalizeFeedbackEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized) && normalized.length <= 160;
}

export async function hashNormalizedEmail(email: string): Promise<string> {
  const normalized = normalizeFeedbackEmail(email);
  if (!normalized) return '';
  if (globalThis.crypto?.subtle) {
    const encoded = new TextEncoder().encode(normalized);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic 64-char hex only if SubtleCrypto is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`.repeat(4);
}

export function validateFeedbackInput(input: {
  fullName?: string;
  email?: string;
  rating?: unknown;
  suggestions?: string[];
  feedback?: string;
}): {
  valid: boolean;
  error?: string;
  normalizedEmail?: string;
  rating?: number;
  suggestions?: string[];
} {
  const fullName = (input.fullName || '').trim();
  if (fullName.length < 2 || fullName.length > 120) {
    return { valid: false, error: 'Please enter your name (at least 2 characters).' };
  }

  const rawEmail = (input.email || '').trim();
  const normalizedEmail = rawEmail ? normalizeFeedbackEmail(rawEmail) : undefined;
  if (normalizedEmail && !isValidEmailAddress(normalizedEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }

  const numericRating = Number(input.rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    return { valid: false, error: 'Please select a star rating between 1 and 5.' };
  }

  const cleanSuggestions = Array.isArray(input.suggestions)
    ? Array.from(
        new Set(
          input.suggestions
            .map((s) => String(s || '').trim())
            .filter((s) => s.length > 0 && s.length <= 120),
        ),
      ).slice(0, 10)
    : [];

  const feedback = (input.feedback || '').trim();
  if (feedback.length > 2000) {
    return {
      valid: false,
      error: 'Written feedback must be under 2000 characters.',
    };
  }

  return {
    valid: true,
    normalizedEmail,
    rating: numericRating,
    suggestions: cleanSuggestions,
  };
}

export function hasDuplicateFeedbackEmail(
  existing: FeedbackRatingItem[],
  email: string,
): boolean {
  const target = normalizeFeedbackEmail(email);
  if (!target) return false;
  return existing.some(
    (item) => item.email && normalizeFeedbackEmail(item.email) === target,
  );
}

export function filterAdminFeedbacks(
  items: FeedbackRatingItem[],
  starFilter: number | 'all',
  query: string,
): FeedbackRatingItem[] {
  const q = query.trim().toLowerCase();
  return [...items]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((item) => {
      if (starFilter !== 'all' && item.rating !== starFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        (item.suggestions || []).some((s) => s.toLowerCase().includes(q)) ||
        (item.feedback || '').toLowerCase().includes(q)
      );
    });
}

export function computeFeedbackStats(items: FeedbackRatingItem[]): {
  total: number;
  average: number;
} {
  if (!items.length) return { total: 0, average: 0 };
  const sum = items.reduce((acc, item) => acc + (Number(item.rating) || 0), 0);
  return {
    total: items.length,
    average: Number((sum / items.length).toFixed(1)),
  };
}

export function sortDailyUpdatesByDate(items: DailyUpdateItem[]): DailyUpdateItem[] {
  return [...items].sort((a, b) => {
    const dateDiff = (b.date || '').localeCompare(a.date || '');
    if (dateDiff !== 0) return dateDiff;
    const updatedDiff = (b.updatedAt || b.createdAt || '').localeCompare(
      a.updatedAt || a.createdAt || '',
    );
    return updatedDiff;
  });
}

export function filterDailyUpdates(
  items: DailyUpdateItem[],
  mediaFilter: 'all' | DailyUpdateMediaType,
  query: string,
  includeUnpublished = false,
): DailyUpdateItem[] {
  const q = query.trim().toLowerCase();
  return sortDailyUpdatesByDate(items).filter((item) => {
    if (!includeUnpublished && !item.published) return false;
    if (mediaFilter !== 'all' && item.mediaType !== mediaFilter) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.date.toLowerCase().includes(q) ||
      (item.fileName || '').toLowerCase().includes(q)
    );
  });
}

export function validateDailyUpdateInput(input: Partial<DailyUpdateItem>): {
  valid: boolean;
  error?: string;
} {
  const title = (input.title || '').trim();
  if (title.length < 2 || title.length > 200) {
    return { valid: false, error: 'Update title is required (2–200 characters).' };
  }
  const dateStr = (input.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { valid: false, error: 'Please select a valid date (YYYY-MM-DD).' };
  }
  const mediaType = input.mediaType || 'none';
  if (!['none', 'image', 'video', 'pdf'].includes(mediaType)) {
    return { valid: false, error: 'Invalid media type for update.' };
  }
  const hasMedia = Boolean((input.mediaUrl || '').trim());
  const desc = (input.description || '').trim();
  if (mediaType !== 'none' && !hasMedia) {
    return { valid: false, error: 'Please upload a file or paste a valid URL for this update.' };
  }
  if (!desc && mediaType === 'none') {
    return { valid: false, error: 'Please enter a description or attach a photo, video, or PDF.' };
  }
  if (desc.length > 4000) {
    return { valid: false, error: 'Description must be under 4000 characters.' };
  }
  return { valid: true };
}

export function getUploadLimitForMediaType(
  filename: string,
  mimeType: string,
): { kind: 'image' | 'video' | 'pdf' | 'unknown'; maxBytes: number; label: string } {
  if (isPdfFileOrUrl(filename, mimeType)) {
    return { kind: 'pdf', maxBytes: 25 * 1024 * 1024, label: '25 MB' };
  }
  if (isVideoFileOrUrl(filename, mimeType)) {
    return { kind: 'video', maxBytes: 100 * 1024 * 1024, label: '100 MB' };
  }
  const cleanExt = filename.split('.').pop()?.toLowerCase() || '';
  if (
    mimeType.toLowerCase().startsWith('image/') ||
    /^(png|jpe?g|gif|webp|svg|avif|bmp|heic)$/.test(cleanExt)
  ) {
    return { kind: 'image', maxBytes: 10 * 1024 * 1024, label: '10 MB' };
  }
  return { kind: 'unknown', maxBytes: 0, label: '0 MB' };
}

export function resolveHeroCaptionDisplay(coaching: CoachingInfo): {
  title: string;
  text: string;
  visible: boolean;
} {
  const title = (coaching.heroCaptionTitle ?? '').trim();
  const text = (coaching.heroCaptionText ?? '').trim();
  return {
    title,
    text,
    visible: Boolean(title || text),
  };
}





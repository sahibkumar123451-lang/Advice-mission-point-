import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRealtimeCloudUpdate,
  buildMissionAiCacheKey,
  buildSiteDataWithDraftEdits,
  clearAdminDraftFromStorage,
  clearCachedMissionAiResponses,
  computeFeedbackStats,
  detectUploadCategoryAndType,
  executeMultiModelWithFallback,
  filterAdminFeedbacks,
  filterAdminGalleryItems,
  filterAdminLearningResources,
  filterDailyUpdates,
  filterGalleryItems,
  filterLearningResources,
  formatFirebaseAdminError,
  formatFriendlyAiError,
  formatTitleFromFilename,
  getCachedMissionAiResponse,
  getPublicNoteItems,
  getPublicPdfItems,
  getPublicPhotoItems,
  getPublicVideoItems,
  getUploadLimitForMediaType,
  getYouTubeEmbedUrl,
  hasDuplicateFeedbackEmail,
  hashNormalizedEmail,
  isClass12EnglishResource,
  isPdfFileOrUrl,
  isTransientFirebaseNetworkError,
  isTransientGeminiApiError,
  isVideoFileOrUrl,
  loadAdminDraftFromStorage,
  mergeSiteDataPreserveExisting,
  normalizeAiConversationHistory,
  normalizeExternalUrl,
  normalizeSafeMediaOrExternalUrl,
  normalizeSiteBrandData,
  normalizeWhatsAppUrl,
  replaceLegacyCoachingBrand,
  resolveGalleryMediaKind,
  resolveHeroCaptionDisplay,
  retryWithExponentialBackoff,
  saveAdminDraftToStorage,
  setCachedMissionAiResponse,
  sortDailyUpdatesByDate,
  validateCoachingInfo,
  validateDailyUpdateInput,
  validateEnquiryInput,
  validateFeedbackInput,
  validateGalleryInput,
  validateLearningResourceInput,
  validateTeacherProfile,
  verifyAdminPasscodeHash,
} from './coachingLogic';
import { DEFAULT_SITE_DATA } from './seedData';
import type { GalleryItem, LearningResource } from '../types/coaching';

const SAMPLE_GALLERY: GalleryItem[] = [
  {
    id: 'gal-1',
    title: 'Main Classroom',
    caption: 'Interactive session',
    category: 'classroom',
    mediaType: 'image',
    mediaUrl: '/uploads/class1.jpg',
    published: true,
    createdAt: '2026-11-10T00:00:00.000Z',
  },
  {
    id: 'gal-2',
    title: 'Annual Prize Ceremony',
    caption: '',
    category: 'events',
    mediaType: 'image',
    mediaUrl: '/uploads/event1.jpg',
    published: true,
    createdAt: '2026-11-11T00:00:00.000Z',
  },
  {
    id: 'gal-3',
    title: 'Coaching Campus',
    caption: '',
    category: 'coaching',
    mediaType: 'image',
    mediaUrl: '/uploads/campus.jpg',
    published: true,
    createdAt: '2026-11-12T00:00:00.000Z',
  },
  {
    id: 'gal-4',
    title: 'Science Activity',
    caption: '',
    category: 'activities',
    mediaType: 'image',
    mediaUrl: '/uploads/activity.jpg',
    published: true,
    createdAt: '2026-11-13T00:00:00.000Z',
  },
  {
    id: 'gal-5',
    title: 'Class 12 English Lecture',
    caption: 'Indian Civilization and Culture',
    category: 'videos',
    mediaType: 'video',
    mediaUrl: 'https://www.youtube.com/watch?v=abc123XYZ',
    classLevel: 'Class 12',
    subject: 'English',
    chapter: 'Prose Ch 1: Indian Civilization and Culture',
    published: true,
    createdAt: '2026-11-14T00:00:00.000Z',
  },
];

const SAMPLE_HUB: LearningResource[] = [
  {
    id: 'hub-1',
    title: 'Newton Laws of Motion',
    topicArea: 'Physics',
    classLevel: 'Class 11',
    subject: 'Physics',
    summary: 'Complete explanation of inertia and force.',
    content: 'Newton first, second, and third laws with examples.',
    languageNote: 'Bilingual',
    keyFormulas: ['F = ma'],
    published: true,
    updatedAt: '2026-11-10T00:00:00.000Z',
  },
  {
    id: 'hub-2',
    title: 'Quadratic Equations & Algebra',
    topicArea: 'Mathematics',
    classLevel: 'Class 10',
    subject: 'Mathematics',
    summary: 'Factorization and discriminant algebra rules.',
    content: 'Solve ax^2 + bx + c = 0 cleanly.',
    languageNote: 'Bilingual',
    keyFormulas: ['D = b^2 - 4ac'],
    published: true,
    updatedAt: '2026-11-11T00:00:00.000Z',
  },
  {
    id: 'hub-3',
    title: 'Prose Ch 1 Summary',
    topicArea: 'English',
    classLevel: 'Class 12',
    subject: 'English',
    chapter: 'Prose Ch 1: Indian Civilization and Culture',
    topic: 'Mahatma Gandhi essay points',
    summary: 'Key summary and objective points for board exam.',
    content: 'Gandhiji compares Indian and Western civilization.',
    languageNote: 'English + Hindi',
    keyFormulas: [],
    resourceKind: 'note',
    published: true,
    updatedAt: '2026-11-15T00:00:00.000Z',
  },
  {
    id: 'hub-4',
    title: 'Bharat Is My Home PDF Sheet',
    topicArea: 'English',
    classLevel: 'Class 12',
    subject: 'English',
    chapter: 'Prose Ch 2: Bharat Is My Home',
    summary: 'Downloadable question bank',
    content: '',
    languageNote: 'English + Hindi',
    keyFormulas: [],
    resourceKind: 'pdf',
    pdfUrl: '/uploads/bharat-is-my-home.pdf',
    pdfName: 'bharat_is_my_home.pdf',
    published: true,
    updatedAt: '2026-11-16T00:00:00.000Z',
  },
];

test('normalizeExternalUrl blocks unsafe schemes and prepends https', () => {
  assert.equal(normalizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(normalizeExternalUrl('data:text/html,hi'), '');
  assert.equal(normalizeExternalUrl('instagram.com/advicemission'), 'https://instagram.com/advicemission');
  assert.equal(normalizeExternalUrl('https://youtube.com/@amp'), 'https://youtube.com/@amp');
});

test('normalizeWhatsAppUrl converts 10-digit Indian phone numbers and preserves wa.me links', () => {
  assert.equal(normalizeWhatsAppUrl('9876543210'), 'https://wa.me/919876543210');
  assert.equal(normalizeWhatsAppUrl('+91 98765-43210'), 'https://wa.me/919876543210');
  assert.equal(normalizeWhatsAppUrl('https://wa.me/919800000000'), 'https://wa.me/919800000000');
});

test('getYouTubeEmbedUrl parses watch, short, and youtu.be URLs', () => {
  assert.equal(
    getYouTubeEmbedUrl('https://www.youtube.com/watch?v=abc123XYZ'),
    'https://www.youtube.com/embed/abc123XYZ',
  );
  assert.equal(
    getYouTubeEmbedUrl('https://youtu.be/abc123XYZ'),
    'https://www.youtube.com/embed/abc123XYZ',
  );
  assert.equal(
    getYouTubeEmbedUrl('https://youtube.com/shorts/short99'),
    'https://www.youtube.com/embed/short99',
  );
  assert.equal(getYouTubeEmbedUrl('https://example.com/video.mp4'), null);
});

test('filterGalleryItems filters by category and published state', () => {
  const items: GalleryItem[] = [
    ...SAMPLE_GALLERY,
    {
      id: 'draft-1',
      title: 'Unpublished Draft',
      caption: 'Hidden',
      category: 'events' as const,
      mediaType: 'image' as const,
      mediaUrl: '/test.jpg',
      published: false,
      createdAt: '2026-11-16T00:00:00.000Z',
    },
  ];
  assert.equal(filterGalleryItems(items, 'all', false).length, 5);
  assert.equal(filterGalleryItems(items, 'all', true).length, 6);
  assert.equal(filterGalleryItems(items, 'events', false).length, 1);
  assert.equal(filterGalleryItems(items, 'events', true).length, 2);
});

test('filterLearningResources filters by search query and topic area', () => {
  const results = filterLearningResources(SAMPLE_HUB, 'newton', 'all', false);
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'hub-1');

  const mathResults = filterLearningResources(SAMPLE_HUB, '', 'Mathematics', false);
  assert.equal(mathResults.length, 1);
  assert.equal(mathResults[0].id, 'hub-2');
});

test('media type & filename helpers detect photos, videos, and PDFs cleanly', () => {
  assert.equal(isPdfFileOrUrl('notes.PDF'), true);
  assert.equal(isPdfFileOrUrl('/uploads/doc', 'application/pdf'), true);
  assert.equal(isPdfFileOrUrl('/uploads/photo.jpg', 'image/jpeg'), false);

  assert.equal(isVideoFileOrUrl('lecture.mp4'), true);
  assert.equal(isVideoFileOrUrl('clip', 'video/webm'), true);
  assert.equal(isVideoFileOrUrl('photo.png', 'image/png'), false);

  assert.deepEqual(detectUploadCategoryAndType('physics.pdf', 'application/pdf', 'classroom'), {
    mediaType: 'pdf',
    category: 'pdfs',
  });
  assert.deepEqual(detectUploadCategoryAndType('batch_video.mp4', 'video/mp4', 'coaching'), {
    mediaType: 'video',
    category: 'videos',
  });
  assert.deepEqual(detectUploadCategoryAndType('campus.jpg', 'image/jpeg', 'classroom'), {
    mediaType: 'image',
    category: 'classroom',
  });

  assert.equal(formatTitleFromFilename('Class_10-Math_Notes.pdf'), 'Class 10 Math Notes');
});

test('validation helpers catch missing required fields and allow PDF resources', () => {
  assert.equal(validateTeacherProfile({ name: '' }).valid, false);
  assert.equal(validateTeacherProfile(DEFAULT_SITE_DATA.teacher).valid, true);

  assert.equal(
    validateCoachingInfo(DEFAULT_SITE_DATA.coaching, DEFAULT_SITE_DATA.socialLinks).valid,
    true,
  );
  assert.equal(
    validateCoachingInfo({ ...DEFAULT_SITE_DATA.coaching, googleMapsUrl: '' }, DEFAULT_SITE_DATA.socialLinks).valid,
    true,
  );
  assert.equal(
    validateCoachingInfo({ ...DEFAULT_SITE_DATA.coaching, address: '' }, DEFAULT_SITE_DATA.socialLinks).valid,
    false,
  );

  assert.equal(validateGalleryInput({ title: 'Test', mediaUrl: '/x.jpg', category: 'coaching' }).valid, true);
  assert.equal(validateGalleryInput({ title: 'PDF Notes', mediaUrl: '/x.pdf', category: 'pdfs' }).valid, true);
  assert.equal(validateGalleryInput({ title: '', mediaUrl: '/x.jpg', category: 'coaching' }).valid, false);

  assert.equal(
    validateLearningResourceInput({
      title: 'Formula PDF',
      topicArea: 'Mathematics',
      pdfUrl: '/uploads/math.pdf',
      summary: '',
      content: '',
    }).valid,
    true,
  );
  assert.equal(
    validateLearningResourceInput({
      title: 'Empty Resource',
      topicArea: 'Mathematics',
      summary: '',
      content: '',
    }).valid,
    false,
  );

  assert.equal(
    validateEnquiryInput({ studentName: 'Aarav', phoneOrEmail: '9876543210', message: 'Class 10 enquiry' }).valid,
    true,
  );
  assert.equal(
    validateEnquiryInput({ studentName: '', phoneOrEmail: '9876543210', message: 'Hi' }).valid,
    false,
  );
});

test('filterAdminGalleryItems and filterAdminLearningResources support search and media-type tabs', () => {
  const items: GalleryItem[] = [
    ...SAMPLE_GALLERY,
    {
      id: 'gal-pdf-1',
      title: 'Class 10 Trigonometry Sheet',
      caption: 'Important formulas PDF',
      category: 'pdfs' as const,
      mediaType: 'pdf' as const,
      mediaUrl: '/uploads/trig.pdf',
      published: false,
      createdAt: '2026-11-18T00:00:00.000Z',
    },
  ];

  assert.equal(filterAdminGalleryItems(items, 'all', '').length, 6);
  assert.equal(filterAdminGalleryItems(items, 'image', '').length, 4);
  assert.equal(filterAdminGalleryItems(items, 'video', '').length, 1);
  assert.equal(filterAdminGalleryItems(items, 'pdf', '').length, 1);
  assert.equal(filterAdminGalleryItems(items, 'all', 'trigonometry').length, 1);
  assert.equal(filterAdminGalleryItems(items, 'image', 'trigonometry').length, 0);

  const hubWithPdf: LearningResource[] = [
    ...SAMPLE_HUB,
    {
      id: 'hub-pdf-1',
      title: 'Bihar Board Model Set',
      topicArea: 'Science',
      summary: 'Model questions with answers',
      content: 'Open PDF',
      languageNote: 'Hindi + English Bilingual',
      keyFormulas: [],
      pdfUrl: '/uploads/model-set.pdf',
      pdfName: 'bihar_model_2026.pdf',
      published: false,
      updatedAt: '2026-11-18T00:00:00.000Z',
    },
  ];
  assert.equal(filterAdminLearningResources(hubWithPdf, '').length, 5);
  assert.equal(filterAdminLearningResources(hubWithPdf, 'bihar_model').length, 1);
  assert.equal(filterAdminLearningResources(hubWithPdf, 'algebra').length, 1);
});

test('normalizeAiConversationHistory cleans leading assistant turns and merges consecutive user turns', () => {
  const turns = normalizeAiConversationHistory([
    { role: 'assistant', text: 'Welcome!' },
    { role: 'user', text: 'First question' },
    { role: 'user', text: 'Follow-up after error' },
    { role: 'assistant', text: 'Answer' },
    { role: 'user', text: '   ' },
  ]);

  assert.equal(turns.length, 2);
  assert.equal(turns[0].role, 'user');
  assert.equal(turns[0].parts[0].text, 'First question\n\nFollow-up after error');
  assert.equal(turns[1].role, 'model');
  assert.equal(turns[1].parts[0].text, 'Answer');
});

test('normalizeSafeMediaOrExternalUrl allows safe image/pdf data URLs and blocks unsafe schemes', () => {
  assert.equal(
    normalizeSafeMediaOrExternalUrl('data:image/jpeg;base64,abc123'),
    'data:image/jpeg;base64,abc123',
  );
  assert.equal(
    normalizeSafeMediaOrExternalUrl('data:application/pdf;base64,JVBERi0x'),
    'data:application/pdf;base64,JVBERi0x',
  );
  assert.equal(normalizeSafeMediaOrExternalUrl('data:text/html,<script>'), '');
  assert.equal(normalizeSafeMediaOrExternalUrl('javascript:alert(1)'), '');
  assert.equal(normalizeSafeMediaOrExternalUrl('/uploads/pic.jpg'), '/uploads/pic.jpg');
});

test('mergeSiteDataPreserveExisting preserves previous items while applying incoming edits', () => {
  const customOldItem = {
    id: 'gal-old-custom',
    title: 'Old Custom Photo',
    caption: 'Must not disappear',
    category: 'coaching' as const,
    mediaType: 'image' as const,
    mediaUrl: '/uploads/old.jpg',
    published: true,
    createdAt: '2026-10-01T00:00:00.000Z',
  };
  const newItem = {
    id: 'gal-new-custom',
    title: 'New Custom Photo',
    caption: 'Newly added',
    category: 'events' as const,
    mediaType: 'image' as const,
    mediaUrl: '/uploads/new.jpg',
    published: true,
    createdAt: '2026-11-20T00:00:00.000Z',
  };

  const merged = mergeSiteDataPreserveExisting(
    { ...DEFAULT_SITE_DATA, gallery: [customOldItem, ...SAMPLE_GALLERY] },
    {
      coaching: { ...DEFAULT_SITE_DATA.coaching, features: ['Small batches', 'Weekly tests'] },
      teacher: { ...DEFAULT_SITE_DATA.teacher, name: 'Surendra Sir' },
      gallery: [newItem],
    },
  );

  assert.equal(merged.teacher.name, 'Surendra Sir');
  assert.deepEqual(merged.coaching.features, ['Small batches', 'Weekly tests']);
  assert.ok(merged.gallery.some((g) => g.id === 'gal-old-custom'));
  assert.ok(merged.gallery.some((g) => g.id === 'gal-new-custom'));
  assert.ok(merged.gallery.some((g) => g.id === 'gal-1'));
});

test('formatFriendlyAiError hides raw JSON and replaces generic busy wording with Ask Again guidance', () => {
  const msg503 = formatFriendlyAiError('{"error":{"code":503,"status":"UNAVAILABLE"}}');
  assert.equal(msg503.includes('{'), false);
  assert.equal(msg503.toLowerCase().includes('temporarily busy'), false);
  assert.ok(msg503.toLowerCase().includes('ask again'));

  const msg429 = formatFriendlyAiError('429 RESOURCE_EXHAUSTED Too Many Requests');
  assert.ok(msg429.toLowerCase().includes('ask again'));

  const msgTimeout = formatFriendlyAiError('Request timeout (504)');
  assert.ok(msgTimeout.toLowerCase().includes('ask again'));
});

test('isTransientGeminiApiError targets 503, 429, and timeout errors while skipping auth/bad-request errors', () => {
  assert.equal(isTransientGeminiApiError(new Error('503 Service Unavailable')), true);
  assert.equal(isTransientGeminiApiError(new Error('429 RESOURCE_EXHAUSTED Too Many Requests')), true);
  assert.equal(isTransientGeminiApiError(new Error('Request timeout (504)')), true);
  assert.equal(isTransientGeminiApiError(new Error('API_KEY_INVALID 400')), false);
  assert.equal(isTransientGeminiApiError(new Error('403 PERMISSION_DENIED')), false);
  assert.equal(isTransientGeminiApiError(new Error('404 NOT_FOUND')), false);
});

test('verifyAdminPasscodeHash rejects empty and old/invalid passcodes', async () => {
  assert.equal(await verifyAdminPasscodeHash(''), false);
  assert.equal(await verifyAdminPasscodeHash('wrong-passcode'), false);
  assert.equal(await verifyAdminPasscodeHash('@surendra sir 9939'), false);
});

test('applyRealtimeCloudUpdate updates live fields and preserves unchanged sections', () => {
  const baseWithContent = {
    ...DEFAULT_SITE_DATA,
    gallery: SAMPLE_GALLERY,
    learningHub: SAMPLE_HUB,
  };
  const updated = applyRealtimeCloudUpdate(baseWithContent, {
    teacher: { ...DEFAULT_SITE_DATA.teacher, name: 'Hariom Sir' },
    gallery: [SAMPLE_GALLERY[0]],
  });

  assert.equal(updated.teacher.name, 'Hariom Sir');
  assert.equal(updated.coaching.name, DEFAULT_SITE_DATA.coaching.name);
  assert.equal(updated.gallery.length, 1);
  assert.equal(updated.learningHub.length, SAMPLE_HUB.length);
});

test('isTransientFirebaseNetworkError identifies transient network failures and skips user/permission errors', () => {
  assert.equal(
    isTransientFirebaseNetworkError(new Error('Firebase: Error (auth/network-request-failed).')),
    true,
  );
  assert.equal(
    isTransientFirebaseNetworkError(
      new Error(JSON.stringify({ error: 'Firebase: Error (auth/network-request-failed).', path: 'teacherConfig/main' })),
    ),
    true,
  );
  assert.equal(
    isTransientFirebaseNetworkError(new Error('Failed to get document because the client is offline.')),
    true,
  );
  assert.equal(
    isTransientFirebaseNetworkError(new Error('Firebase: Error (auth/popup-closed-by-user).')),
    false,
  );
  assert.equal(
    isTransientFirebaseNetworkError(new Error('Missing or insufficient permissions.')),
    false,
  );
});

test('retryWithExponentialBackoff retries transient failures and stops immediately on non-transient errors', async () => {
  let attempts = 0;
  const delays: number[] = [];
  const result = await retryWithExponentialBackoff(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new Error('Firebase: Error (auth/network-request-failed).');
      }
      return 'connected';
    },
    {
      maxRetries: 3,
      baseDelayMs: 1,
      onRetry: (_attempt, delayMs) => delays.push(delayMs),
    },
  );
  assert.equal(result, 'connected');
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [1, 2]);

  let nonRetryAttempts = 0;
  await assert.rejects(
    retryWithExponentialBackoff(
      async () => {
        nonRetryAttempts += 1;
        throw new Error('Firebase: Error (auth/popup-closed-by-user).');
      },
      { maxRetries: 3, baseDelayMs: 1 },
    ),
  );
  assert.equal(nonRetryAttempts, 1);
});

test('formatFirebaseAdminError replaces raw auth/network-request-failed with clear DNS/VPN/internet guidance', () => {
  const formatted = formatFirebaseAdminError(new Error('Firebase: Error (auth/network-request-failed).'));
  assert.equal(formatted.isNetworkError, true);
  assert.equal(formatted.isRetryable, true);
  assert.equal(formatted.message.includes('auth/network-request-failed'), false);
  assert.ok(formatted.message.toLowerCase().includes('interrupted'));
  assert.ok((formatted.hint || '').toLowerCase().includes('internet'));
  assert.ok((formatted.hint || '').toLowerCase().includes('dns'));
  assert.ok((formatted.hint || '').toLowerCase().includes('vpn'));
});

test('buildSiteDataWithDraftEdits and draft storage preserve unsaved local edits cleanly', () => {
  const drafted = buildSiteDataWithDraftEdits(DEFAULT_SITE_DATA, {
    coaching: { ...DEFAULT_SITE_DATA.coaching, phone: '+91 99999 88888' },
    teacher: { ...DEFAULT_SITE_DATA.teacher, name: 'Updated Teacher' },
    skillsText: 'Physics\nMathematics',
    subjectsText: 'Physics, Maths',
  });

  assert.equal(drafted.coaching.phone, '+91 99999 88888');
  assert.equal(drafted.teacher.name, 'Updated Teacher');
  assert.deepEqual(drafted.teacher.skills, ['Physics', 'Mathematics']);
  assert.deepEqual(drafted.teacher.subjectsTaught, ['Physics', 'Maths']);

  const saved = saveAdminDraftToStorage({
    updatedAt: '2026-11-20T00:00:00.000Z',
    reason: 'network-error',
    siteData: drafted,
  });
  // In Node without window.localStorage, save returns false safely without throwing
  assert.equal(typeof saved, 'boolean');
  assert.equal(loadAdminDraftFromStorage(), null);
  clearAdminDraftFromStorage();
});

test('executeMultiModelWithFallback performs instant failover to secondary model on 503/429/timeout and applies backoff on spikes', async () => {
  const routes = [
    {
      model: 'gemini-2.5-flash-lite',
      label: 'Primary Flash Lite',
      supportsThinkingLevel: false,
      useCompactLiteParams: true,
      timeoutMs: 8000,
    },
    {
      model: 'gemini-2.5-flash',
      label: 'Secondary Flash',
      supportsThinkingLevel: false,
      useCompactLiteParams: false,
      timeoutMs: 8000,
    },
  ];

  // Case 1: Primary throws 503 -> instant failover (0ms delay) to secondary succeeds
  const calledModels1: string[] = [];
  const statuses1: Array<{ reason: string; delayMs: number; nextModel: string }> = [];
  const res1 = await executeMultiModelWithFallback(
    async (route) => {
      calledModels1.push(route.model);
      if (route.model === 'gemini-2.5-flash-lite') {
        throw new Error('503 Service Unavailable');
      }
      return 'Answer from Gemini 2.5 Flash';
    },
    {
      routes,
      maxAttempts: 4,
      baseDelayMs: 5,
      onStatus: (info) =>
        statuses1.push({ reason: info.reason, delayMs: info.delayMs, nextModel: info.route.model }),
    },
  );
  assert.equal(res1.result, 'Answer from Gemini 2.5 Flash');
  assert.equal(res1.route.model, 'gemini-2.5-flash');
  assert.deepEqual(calledModels1, ['gemini-2.5-flash-lite', 'gemini-2.5-flash']);
  assert.equal(statuses1[0].reason, 'failover');
  assert.equal(statuses1[0].delayMs, 0);

  // Case 2: Both hit initial spike (429 + timeout), attempt 3 succeeds with exponential backoff
  const calledModels2: string[] = [];
  const statuses2: Array<{ reason: string; delayMs: number }> = [];
  const res2 = await executeMultiModelWithFallback(
    async (route, attemptIdx) => {
      calledModels2.push(route.model);
      if (attemptIdx === 0) throw new Error('429 Too Many Requests');
      if (attemptIdx === 1) throw new Error('Request timeout (504)');
      return 'Recovered on spike retry';
    },
    {
      routes,
      maxAttempts: 4,
      baseDelayMs: 5,
      maxDelayMs: 50,
      onStatus: (info) => statuses2.push({ reason: info.reason, delayMs: info.delayMs }),
    },
  );
  assert.equal(res2.result, 'Recovered on spike retry');
  assert.equal(calledModels2.length, 3);
  assert.equal(statuses2[0].reason, 'failover');
  assert.equal(statuses2[0].delayMs, 0);
  assert.equal(statuses2[1].reason, 'backoff');
  assert.ok(statuses2[1].delayMs >= 5);

  // Case 3: API_KEY_INVALID aborts immediately without pointless retries
  let authAttempts = 0;
  await assert.rejects(
    executeMultiModelWithFallback(
      async () => {
        authAttempts += 1;
        throw new Error('403 API_KEY_INVALID');
      },
      { routes, maxAttempts: 4, baseDelayMs: 1 },
    ),
  );
  assert.equal(authAttempts, 1);
});

test('feedback rating validation requires name + 1-5 rating, supports optional email/suggestions, and computes stats', async () => {
  assert.equal(
    validateFeedbackInput({
      fullName: 'A',
      rating: 5,
      feedback: 'Good coaching!',
    }).valid,
    false,
  );
  assert.equal(
    validateFeedbackInput({
      fullName: 'Rohan Kumar',
      email: 'not-an-email',
      rating: 5,
    }).valid,
    false,
  );
  assert.equal(
    validateFeedbackInput({
      fullName: 'Rohan Kumar',
      rating: 6,
    }).valid,
    false,
  );

  // Name + star rating only (no email, no written feedback required)
  const nameOnlyCheck = validateFeedbackInput({
    fullName: 'Rohan Kumar',
    rating: 5,
    suggestions: ['Clear concept teaching', 'Clear concept teaching', 'Helpful doubt clearing'],
  });
  assert.equal(nameOnlyCheck.valid, true);
  assert.equal(nameOnlyCheck.normalizedEmail, undefined);
  assert.equal(nameOnlyCheck.rating, 5);
  assert.deepEqual(nameOnlyCheck.suggestions, ['Clear concept teaching', 'Helpful doubt clearing']);

  const validCheck = validateFeedbackInput({
    fullName: 'Rohan Kumar',
    email: '  Rohan@Example.COM  ',
    rating: 5,
    feedback: 'Very helpful Maths and Science classes by Surendra Sir.',
  });
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.normalizedEmail, 'rohan@example.com');
  assert.equal(validCheck.rating, 5);

  const hashA = await hashNormalizedEmail('Rohan@Example.com');
  const hashB = await hashNormalizedEmail(' rohan@example.com ');
  assert.equal(hashA, hashB);
  assert.match(hashA, /^[a-f0-9]{64}$/);

  const feedbacks = [
    {
      id: hashA,
      fullName: 'Rohan Kumar',
      email: 'rohan@example.com',
      emailHash: hashA,
      rating: 5,
      feedback: 'Great faculty!',
      createdAt: '2026-11-22T10:00:00.000Z',
    },
    {
      id: 'hash-2',
      fullName: 'Priya Kumari',
      email: 'priya@example.com',
      emailHash: 'hash-2',
      rating: 3,
      feedback: 'Need more afternoon doubt classes.',
      createdAt: '2026-11-21T09:00:00.000Z',
    },
  ];

  assert.equal(hasDuplicateFeedbackEmail(feedbacks, 'ROHAN@example.com'), true);
  assert.equal(hasDuplicateFeedbackEmail(feedbacks, 'newstudent@example.com'), false);

  assert.equal(filterAdminFeedbacks(feedbacks, 5, '').length, 1);
  assert.equal(filterAdminFeedbacks(feedbacks, 'all', 'doubt').length, 1);
  assert.deepEqual(computeFeedbackStats(feedbacks), { total: 2, average: 4 });
});

test('daily updates validation, chronological sorting, filtering, and upload size limits', () => {
  assert.equal(
    validateDailyUpdateInput({
      title: 'Exam Schedule',
      date: '2026-11-22',
      mediaType: 'pdf',
      mediaUrl: '/uploads/schedule.pdf',
      description: 'Class 10 test schedule.',
    }).valid,
    true,
  );
  assert.equal(
    validateDailyUpdateInput({
      title: 'Missing Media',
      date: '2026-11-22',
      mediaType: 'video',
      mediaUrl: '',
      description: 'Video update',
    }).valid,
    false,
  );
  assert.equal(
    validateDailyUpdateInput({
      title: 'Bad Date',
      date: '22-11-2026',
      mediaType: 'none',
      description: 'Notice',
    }).valid,
    false,
  );

  const updates = [
    {
      id: 'u1',
      title: 'Older Photo',
      description: 'Oct photo',
      date: '2026-10-15',
      mediaType: 'image' as const,
      mediaUrl: '/uploads/a.jpg',
      published: true,
      createdAt: '2026-10-15T08:00:00.000Z',
      updatedAt: '2026-10-15T08:00:00.000Z',
    },
    {
      id: 'u2',
      title: 'Newest PDF',
      description: 'Nov PDF',
      date: '2026-11-22',
      mediaType: 'pdf' as const,
      mediaUrl: '/uploads/b.pdf',
      published: true,
      createdAt: '2026-11-22T08:00:00.000Z',
      updatedAt: '2026-11-22T08:00:00.000Z',
    },
    {
      id: 'u3',
      title: 'Hidden Draft',
      description: 'Draft note',
      date: '2026-11-23',
      mediaType: 'none' as const,
      published: false,
      createdAt: '2026-11-23T08:00:00.000Z',
      updatedAt: '2026-11-23T08:00:00.000Z',
    },
  ];

  const sorted = sortDailyUpdatesByDate(updates);
  assert.equal(sorted[0].id, 'u3');
  assert.equal(sorted[1].id, 'u2');
  assert.equal(sorted[2].id, 'u1');

  const publicOnly = filterDailyUpdates(updates, 'all', '', false);
  assert.equal(publicOnly.length, 2);
  assert.equal(publicOnly[0].id, 'u2');

  assert.equal(filterDailyUpdates(updates, 'pdf', '', false).length, 1);

  assert.equal(getUploadLimitForMediaType('photo.jpg', 'image/jpeg').label, '10 MB');
  assert.equal(getUploadLimitForMediaType('notes.pdf', 'application/pdf').label, '25 MB');
  assert.equal(getUploadLimitForMediaType('lecture.mp4', 'video/mp4').label, '100 MB');
});

test('executeMultiModelWithFallback defaults to max 4 retries (5 attempts) across gemini-2.5-flash-lite and gemini-2.5-flash with jittered backoff', async () => {
  const routes = [
    {
      model: 'gemini-2.5-flash-lite',
      label: 'Primary Flash Lite',
      supportsThinkingLevel: false,
      useCompactLiteParams: true,
      timeoutMs: 8000,
    },
    {
      model: 'gemini-2.5-flash',
      label: 'Secondary Flash',
      supportsThinkingLevel: false,
      useCompactLiteParams: false,
      timeoutMs: 8000,
    },
  ];

  // Exhaust all 4 retries (5 total attempts) on 429 RESOURCE_EXHAUSTED
  const calledModels: string[] = [];
  const delays: number[] = [];
  await assert.rejects(
    executeMultiModelWithFallback(
      async (route) => {
        calledModels.push(route.model);
        throw new Error('429 RESOURCE_EXHAUSTED');
      },
      {
        routes,
        baseDelayMs: 4,
        maxDelayMs: 20,
        onStatus: (info) => delays.push(info.delayMs),
      },
    ),
  );

  assert.deepEqual(calledModels, [
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ]);
  assert.equal(delays.length, 4);
  assert.equal(delays[0], 0); // instant switch to backup model
  assert.ok(delays[1] >= 4);
  assert.ok(delays[2] >= 8);
  assert.ok(delays[3] >= 16);
});

test('Mission AI response cache normalizes identical prompts, serves in-memory hits, respects TTL, and clears cleanly', () => {
  clearCachedMissionAiResponses();

  const keyA = buildMissionAiCacheKey(
    [{ role: 'user', text: '  Explain   Newton Second Law  ' }],
    'bilingual',
  );
  const keyB = buildMissionAiCacheKey(
    [{ role: 'user', text: 'explain newton second law' }],
    'bilingual',
  );
  const keyHindi = buildMissionAiCacheKey(
    [{ role: 'user', text: 'explain newton second law' }],
    'hindi',
  );

  assert.equal(keyA, keyB);
  assert.notEqual(keyA, keyHindi);

  setCachedMissionAiResponse(keyA, 'F = m * a (Force equals mass times acceleration).', 'gemini-2.5-flash-lite', {
    now: 1000,
  });

  const hit = getCachedMissionAiResponse(keyB, { now: 2000, ttlMs: 10_000 });
  assert.ok(hit);
  assert.equal(hit?.answer, 'F = m * a (Force equals mass times acceleration).');
  assert.equal(hit?.model, 'gemini-2.5-flash-lite');

  // Expired TTL returns null and evicts entry
  const expired = getCachedMissionAiResponse(keyB, { now: 20_000, ttlMs: 10_000 });
  assert.equal(expired, null);

  setCachedMissionAiResponse(keyHindi, 'बल = द्रव्यमान × त्वरण', 'gemini-2.5-flash', { now: 5000 });
  assert.ok(getCachedMissionAiResponse(keyHindi, { now: 6000 }));
  clearCachedMissionAiResponses();
  assert.equal(getCachedMissionAiResponse(keyHindi, { now: 6000 }), null);
});

test('replaceLegacyCoachingBrand and normalizeSiteBrandData convert Advice Mission Point variants to Advice Coaching Classes everywhere', () => {
  assert.equal(
    replaceLegacyCoachingBrand('Welcome to Advice Mission Point, Ramauli'),
    'Welcome to Advice Coaching Classes, Ramauli',
  );
  assert.equal(
    replaceLegacyCoachingBrand('advice mission point'),
    'Advice Coaching Classes',
  );
  assert.equal(
    replaceLegacyCoachingBrand('Advice Mission Learning Hub'),
    'Advice Coaching Classes Learning Hub',
  );
  assert.equal(
    replaceLegacyCoachingBrand('Welcome to Advice Mission'),
    'Welcome to Advice Coaching Classes',
  );
  assert.equal(
    replaceLegacyCoachingBrand('एडवाइस मिशन पॉइंट में आपका हार्दिक स्वागत है!'),
    'एडवाइस कोचिंग क्लासेस में आपका हार्दिक स्वागत है!',
  );

  const normalized = normalizeSiteBrandData({
    ...DEFAULT_SITE_DATA,
    coaching: {
      ...DEFAULT_SITE_DATA.coaching,
      name: 'Advice Mission Point',
      aboutDescription: 'Advice Mission Point & एडवाइस मिशन पॉइंट offers Class 1 to 12 guidance.',
      address: 'Ramauli, Advice Mission Point Campus',
    },
    teacher: {
      ...DEFAULT_SITE_DATA.teacher,
      roleTitle: 'Founder — Advice Mission Point',
      introduction: 'एडवाइस मिशन पॉइंट में आपका स्वागत है।',
      skills: ['📚 ADVICE MISSION POINT में शिक्षा', '❤️ ADVICE MISSION'],
    },
  });

  assert.equal(normalized.coaching.name, 'Advice Coaching Classes');
  assert.equal(
    normalized.coaching.aboutDescription,
    'Advice Coaching Classes & एडवाइस कोचिंग क्लासेस offers Class 1 to 12 guidance.',
  );
  assert.equal(normalized.coaching.address, 'Ramauli, Advice Coaching Classes Campus');
  assert.equal(normalized.teacher.roleTitle, 'Founder — Advice Coaching Classes');
  assert.equal(normalized.teacher.introduction, 'एडवाइस कोचिंग क्लासेस में आपका स्वागत है।');
  assert.deepEqual(normalized.teacher.skills, [
    '📚 Advice Coaching Classes में शिक्षा',
    '❤️ Advice Coaching Classes',
  ]);
});

test('resolveHeroCaptionDisplay keeps undefined/blank hidden and supports explicit custom edits', () => {
  const unset = resolveHeroCaptionDisplay({
    ...DEFAULT_SITE_DATA.coaching,
    heroCaptionTitle: undefined,
    heroCaptionText: undefined,
  });
  assert.equal(unset.visible, false);
  assert.equal(unset.title, '');
  assert.equal(unset.text, '');

  const custom = resolveHeroCaptionDisplay({
    ...DEFAULT_SITE_DATA.coaching,
    heroCaptionTitle: 'Morning Foundation Batch',
    heroCaptionText: '6:30 AM Daily Science & Maths',
  });
  assert.equal(custom.visible, true);
  assert.equal(custom.title, 'Morning Foundation Batch');
  assert.equal(custom.text, '6:30 AM Daily Science & Maths');

  const removed = resolveHeroCaptionDisplay({
    ...DEFAULT_SITE_DATA.coaching,
    heroCaptionTitle: '',
    heroCaptionText: '',
  });
  assert.equal(removed.visible, false);
  assert.equal(removed.title, '');
  assert.equal(removed.text, '');

  const normalizedCleared = normalizeSiteBrandData({
    ...DEFAULT_SITE_DATA,
    coaching: {
      ...DEFAULT_SITE_DATA.coaching,
      heroCaptionTitle: '',
      heroCaptionText: '',
    },
    teacher: {
      ...DEFAULT_SITE_DATA.teacher,
      photoCaption: '',
    },
  });
  assert.equal(normalizedCleared.coaching.heroCaptionTitle, '');
  assert.equal(normalizedCleared.coaching.heroCaptionText, '');
  assert.equal(normalizedCleared.teacher.photoCaption, '');
});

test('mergeSiteDataPreserveExisting and applyRealtimeCloudUpdate ignore undefined caption keys from cloud', () => {
  const localCleared = {
    ...DEFAULT_SITE_DATA,
    coaching: {
      ...DEFAULT_SITE_DATA.coaching,
      heroCaptionTitle: '',
      heroCaptionText: '',
    },
    teacher: {
      ...DEFAULT_SITE_DATA.teacher,
      photoCaption: '',
    },
  };

  const cloudWithoutCaptionKeys = {
    coaching: {
      ...DEFAULT_SITE_DATA.coaching,
      address: 'Ramauli, Darbhanga',
      heroCaptionTitle: undefined,
      heroCaptionText: undefined,
    },
    teacher: {
      ...DEFAULT_SITE_DATA.teacher,
      photoCaption: undefined,
    },
  };

  const mergedAdmin = mergeSiteDataPreserveExisting(localCleared, cloudWithoutCaptionKeys);
  assert.equal(mergedAdmin.coaching.heroCaptionTitle, '');
  assert.equal(mergedAdmin.coaching.heroCaptionText, '');
  assert.equal(mergedAdmin.teacher.photoCaption, '');
  assert.equal(resolveHeroCaptionDisplay(mergedAdmin.coaching).visible, false);

  const mergedRealtime = applyRealtimeCloudUpdate(localCleared, cloudWithoutCaptionKeys);
  assert.equal(mergedRealtime.coaching.heroCaptionTitle, '');
  assert.equal(mergedRealtime.coaching.heroCaptionText, '');
  assert.equal(mergedRealtime.teacher.photoCaption, '');
  assert.equal(resolveHeroCaptionDisplay(mergedRealtime.coaching).visible, false);
});

test('public study & gallery selectors separate photos, videos, PDFs, notes, and Class 12 English items cleanly', () => {
  const mixedGallery: GalleryItem[] = [
    ...SAMPLE_GALLERY,
    {
      id: 'gal-pdf-2',
      title: 'Indian Civilization PDF Notes',
      caption: 'Handout',
      category: 'pdfs',
      mediaType: 'pdf',
      mediaUrl: '/uploads/indian-civ.pdf',
      classLevel: 'Class 12',
      subject: 'English',
      chapter: 'Prose Ch 1: Indian Civilization and Culture',
      published: true,
      createdAt: '2026-11-19T00:00:00.000Z',
    },
    {
      id: 'gal-unpublished',
      title: 'Draft Video',
      caption: '',
      category: 'videos',
      mediaType: 'video',
      mediaUrl: 'https://youtu.be/draft123',
      published: false,
      createdAt: '2026-11-20T00:00:00.000Z',
    },
  ];

  assert.equal(resolveGalleryMediaKind(mixedGallery[4]), 'video');
  assert.equal(getPublicPhotoItems(mixedGallery).length, 4);
  assert.equal(getPublicVideoItems(mixedGallery).length, 1);

  const pdfs = getPublicPdfItems(mixedGallery, SAMPLE_HUB);
  assert.equal(pdfs.length, 2);
  assert.equal(pdfs[0].id, 'gal-pdf-2');
  assert.equal(pdfs[1].id, 'hub-4');

  const notes = getPublicNoteItems(SAMPLE_HUB);
  assert.equal(notes.length, 3);
  assert.equal(notes.some((n) => n.id === 'hub-4'), false);
  assert.equal(notes[0].id, 'hub-3');

  assert.equal(isClass12EnglishResource(SAMPLE_HUB[2]), true);
  assert.equal(isClass12EnglishResource(SAMPLE_HUB[0]), false);
  assert.equal(isClass12EnglishResource(mixedGallery[4]), true);
});


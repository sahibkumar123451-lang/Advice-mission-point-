import test from 'node:test';
import assert from 'node:assert/strict';
import type { GalleryItem, LearningResource } from '../types/coaching';
import {
  extractAvailableChapters,
  filterAndSortNotes,
  filterAndSortPdfs,
  filterAndSortVideos,
  getFeaturedCampusPhotos,
} from './studyFilters';
import {
  DEFAULT_APP_SETTINGS,
  normalizeLanguage,
  normalizeSoundEnabled,
  normalizeTheme,
} from './appSettings';

const sampleNotes: LearningResource[] = [
  {
    id: 'n1',
    title: 'Newton Laws',
    topicArea: 'Science',
    classLevel: 'Class 10',
    subject: 'Science',
    chapter: 'Laws of Motion',
    summary: 'Physics basics',
    content: 'Force equals ma',
    languageNote: 'Bilingual',
    keyFormulas: ['F=ma'],
    published: true,
    updatedAt: '2026-12-05T08:00:00Z',
  },
  {
    id: 'n2',
    title: 'Indian Civilization and Culture',
    topicArea: 'English',
    classLevel: 'Class 12',
    subject: 'English',
    chapter: 'Prose Ch 1',
    summary: 'Essay by Mahatma Gandhi',
    content: 'Detailed summary and Q&A',
    languageNote: 'Hindi + English',
    keyFormulas: [],
    published: true,
    updatedAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'p1',
    title: 'Grammar PDF Sheet',
    topicArea: 'English',
    resourceKind: 'pdf',
    classLevel: 'Class 12',
    subject: 'English',
    chapter: 'Grammar',
    summary: 'Downloadable PDF',
    content: '',
    pdfUrl: '/uploads/grammar.pdf',
    pdfName: 'grammar.pdf',
    languageNote: 'English',
    keyFormulas: [],
    published: true,
    updatedAt: '2026-12-04T08:00:00Z',
  },
];

const sampleGallery: GalleryItem[] = [
  {
    id: 'g1',
    title: 'Classroom Batch',
    caption: 'Morning batch',
    category: 'classroom',
    mediaType: 'image',
    mediaUrl: '/uploads/photo1.jpg',
    published: true,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'g2',
    title: 'Class 12 English Poem Lecture',
    caption: 'Ode to Autumn',
    category: 'videos',
    mediaType: 'video',
    mediaUrl: 'https://youtu.be/dQw4w9WgXcQ',
    classLevel: 'Class 12',
    subject: 'English',
    chapter: 'Poetry Ch 4',
    published: true,
    createdAt: '2026-12-02T08:00:00Z',
  },
  {
    id: 'g3',
    title: 'Class 9 Maths Video',
    caption: 'Triangles',
    category: 'videos',
    mediaType: 'video',
    mediaUrl: '/uploads/triangles.mp4',
    classLevel: 'Class 9',
    subject: 'Maths',
    published: true,
    createdAt: '2026-12-06T08:00:00Z',
  },
];

test('filterAndSortNotes prioritizes Class 12 English notes and supports chapter/search filters', () => {
  const all = filterAndSortNotes(sampleNotes, {
    searchQuery: '',
    class12EnglishOnly: false,
    chapterFilter: 'all',
    sortOrder: 'newest',
  });
  assert.equal(all.length, 2);
  assert.equal(all[0].id, 'n2');

  const chapters = extractAvailableChapters(all);
  assert.deepEqual(chapters, ['Laws of Motion', 'Prose Ch 1']);

  const searchResult = filterAndSortNotes(sampleNotes, {
    searchQuery: 'gandhi',
    class12EnglishOnly: true,
    chapterFilter: 'all',
    sortOrder: 'newest',
  });
  assert.equal(searchResult.length, 1);
  assert.equal(searchResult[0].id, 'n2');
});

test('filterAndSortVideos and filterAndSortPdfs place Class 12 English items first', () => {
  const videos = filterAndSortVideos(sampleGallery, '', false);
  assert.equal(videos.length, 2);
  assert.equal(videos[0].id, 'g2');

  const pdfs = filterAndSortPdfs(sampleGallery, sampleNotes, '', true);
  assert.equal(pdfs.length, 1);
  assert.equal(pdfs[0].id, 'p1');

  const featured = getFeaturedCampusPhotos(sampleGallery, 4);
  assert.equal(featured.length, 1);
  assert.equal(featured[0].id, 'g1');
});

test('appSettings normalization defaults sound OFF and navy theme + en language', () => {
  assert.equal(DEFAULT_APP_SETTINGS.theme, 'navy');
  assert.equal(DEFAULT_APP_SETTINGS.language, 'en');
  assert.equal(DEFAULT_APP_SETTINGS.soundEnabled, false);
  assert.equal(normalizeTheme('dark'), 'dark');
  assert.equal(normalizeTheme('light'), 'light');
  assert.equal(normalizeTheme('unexpected'), 'navy');
  assert.equal(normalizeLanguage('hi'), 'hi');
  assert.equal(normalizeLanguage('fr'), 'en');
  assert.equal(normalizeSoundEnabled(undefined), false);
  assert.equal(normalizeSoundEnabled('true'), true);
});

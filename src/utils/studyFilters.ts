import type { GalleryItem, LearningResource } from '../types/coaching';
import {
  getPublicNoteItems,
  getPublicPdfItems,
  getPublicPhotoItems,
  getPublicVideoItems,
  isClass12EnglishResource,
  type UnifiedPdfItem,
} from './coachingLogic';

export type SortOrder = 'newest' | 'oldest';

export interface NoteFilterOptions {
  searchQuery: string;
  class12EnglishOnly: boolean;
  chapterFilter: string;
  sortOrder: SortOrder;
}

export function filterAndSortNotes(
  learningHub: LearningResource[],
  options: NoteFilterOptions,
): LearningResource[] {
  const base = getPublicNoteItems(learningHub);
  const query = options.searchQuery.trim().toLowerCase();
  const chapter = options.chapterFilter.trim().toLowerCase();

  const filtered = base.filter((item) => {
    if (options.class12EnglishOnly && !isClass12EnglishResource(item)) {
      return false;
    }
    if (chapter && chapter !== 'all') {
      const itemChapter = (item.chapter || '').trim().toLowerCase();
      if (itemChapter !== chapter) {
        return false;
      }
    }
    if (!query) return true;
    const haystack = [
      item.title,
      item.topicArea,
      item.classLevel || '',
      item.subject || '',
      item.chapter || '',
      item.topic || '',
      item.summary,
      item.content,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  return [...filtered].sort((a, b) => {
    const aC12 = isClass12EnglishResource(a) ? 1 : 0;
    const bC12 = isClass12EnglishResource(b) ? 1 : 0;
    if (aC12 !== bC12) return bC12 - aC12;
    return options.sortOrder === 'oldest'
      ? a.updatedAt.localeCompare(b.updatedAt)
      : b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function extractAvailableChapters(items: Array<{ chapter?: string }>): string[] {
  const unique = new Set<string>();
  for (const item of items) {
    const clean = (item.chapter || '').trim();
    if (clean) unique.add(clean);
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b));
}

export function filterAndSortVideos(
  gallery: GalleryItem[],
  searchQuery: string,
  class12EnglishOnly: boolean,
): GalleryItem[] {
  const videos = getPublicVideoItems(gallery);
  const query = searchQuery.trim().toLowerCase();

  const filtered = videos.filter((item) => {
    if (class12EnglishOnly && !isClass12EnglishResource(item)) {
      return false;
    }
    if (!query) return true;
    const haystack = [
      item.title,
      item.caption,
      item.classLevel || '',
      item.subject || '',
      item.chapter || '',
      item.topic || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  return [...filtered].sort((a, b) => {
    const aC12 = isClass12EnglishResource(a) ? 1 : 0;
    const bC12 = isClass12EnglishResource(b) ? 1 : 0;
    if (aC12 !== bC12) return bC12 - aC12;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function filterAndSortPdfs(
  gallery: GalleryItem[],
  learningHub: LearningResource[],
  searchQuery: string,
  class12EnglishOnly: boolean,
): UnifiedPdfItem[] {
  const pdfs = getPublicPdfItems(gallery, learningHub);
  const query = searchQuery.trim().toLowerCase();

  const filtered = pdfs.filter((item) => {
    if (class12EnglishOnly && !isClass12EnglishResource(item)) {
      return false;
    }
    if (!query) return true;
    const haystack = [
      item.title,
      item.description,
      item.classLevel || '',
      item.subject || '',
      item.chapter || '',
      item.topic || '',
      item.pdfName || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  return [...filtered].sort((a, b) => {
    const aC12 = isClass12EnglishResource(a) ? 1 : 0;
    const bC12 = isClass12EnglishResource(b) ? 1 : 0;
    if (aC12 !== bC12) return bC12 - aC12;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function getFeaturedCampusPhotos(
  gallery: GalleryItem[],
  maxCount = 4,
): GalleryItem[] {
  const photos = getPublicPhotoItems(gallery).filter(
    (item) => Boolean(item.mediaUrl?.trim()),
  );
  return photos.slice(0, Math.max(0, maxCount));
}

import type { SiteData } from '../types/coaching.ts';
import { mergeSiteDataPreserveExisting } from './coachingLogic.ts';
import { DEFAULT_SITE_DATA } from './seedData.ts';

export const OFFLINE_SITE_CACHE_KEY = 'advice_coaching_offline_site_v1';

export function serializeOfflineSiteSnapshot(siteData: SiteData): string {
  return JSON.stringify({
    cachedAt: new Date().toISOString(),
    data: siteData,
  });
}

export function parseOfflineSiteSnapshot(raw: string | null | undefined): SiteData | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as { data?: Partial<SiteData> } | Partial<SiteData>;
    const candidate =
      parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data
        ? parsed.data
        : (parsed as Partial<SiteData>);
    if (!candidate || typeof candidate !== 'object') return null;
    return mergeSiteDataPreserveExisting(DEFAULT_SITE_DATA, candidate);
  } catch {
    return null;
  }
}

export function saveOfflineSiteSnapshot(siteData: SiteData): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      OFFLINE_SITE_CACHE_KEY,
      serializeOfflineSiteSnapshot(siteData),
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadOfflineSiteSnapshot(): SiteData | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_SITE_CACHE_KEY);
    return parseOfflineSiteSnapshot(raw);
  } catch {
    return null;
  }
}

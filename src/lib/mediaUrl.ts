import { apiUrl } from './api.ts';

const STATIC_COVER_FILES = new Set([
  'cover-art-of-being-a-babe.jpg',
  'cover-camel-ten-commandments.jpg',
  'cover-ron-obedient-tortoise.jpg',
  'cover-unfaithful-hare.jpg',
  'logo-official.png',
]);

const STATIC_HERO_VIDEO_FILES = new Set(['hero-1798666484289.mp4']);

function extractApiPath(url: string): string {
  if (url.startsWith('/api/')) return url;
  const coverIdx = url.indexOf('/api/covers/');
  if (coverIdx >= 0) return url.slice(coverIdx);
  const heroIdx = url.indexOf('/api/media/hero/');
  if (heroIdx >= 0) return url.slice(heroIdx);
  return url;
}

/** Prepends VITE_API_BASE_URL for backend /api/* media paths while leaving static/external URLs unchanged. */
export function resolveBackendMediaUrl(url: string | undefined | null): string {
  if (!url) return '';
  if (url.startsWith('/api/')) {
    return apiUrl(url);
  }
  return url;
}

export function getStaticFallbackMediaUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const apiPath = extractApiPath(url);
  if (apiPath.startsWith('/api/covers/')) {
    const file = apiPath.slice('/api/covers/'.length).split('?')[0];
    if (/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(file)) {
      return `/covers/${file}`;
    }
  }
  if (apiPath.startsWith('/api/media/hero/')) {
    const file = apiPath.slice('/api/media/hero/'.length).split('?')[0];
    if (/^[a-zA-Z0-9_-]+\.(mp4|m4v|webm|mov|mkv|avi|ogv)$/i.test(file)) {
      return `/media/hero/${file}`;
    }
  }
  return null;
}

export function resolveStaticMediaUrl(
  url: string | undefined | null,
  preferStatic = false
): string {
  if (!url) return '';
  if (!preferStatic) return resolveBackendMediaUrl(url);
  const apiPath = extractApiPath(url);
  if (apiPath.startsWith('/api/covers/')) {
    const file = apiPath.slice('/api/covers/'.length).split('?')[0];
    if (STATIC_COVER_FILES.has(file)) {
      return `/covers/${file}`;
    }
  }
  if (apiPath.startsWith('/api/media/hero/')) {
    const file = apiPath.slice('/api/media/hero/'.length).split('?')[0];
    if (STATIC_HERO_VIDEO_FILES.has(file)) {
      return `/media/hero/${file}`;
    }
  }
  return resolveBackendMediaUrl(url);
}

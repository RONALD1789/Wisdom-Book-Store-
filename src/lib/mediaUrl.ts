const STATIC_COVER_FILES = new Set([
  'cover-art-of-being-a-babe.jpg',
  'cover-camel-ten-commandments.jpg',
  'cover-ron-obedient-tortoise.jpg',
  'cover-unfaithful-hare.jpg',
  'logo-official.png',
]);

const STATIC_HERO_VIDEO_FILES = new Set(['hero-1798666484289.mp4']);

export function getStaticFallbackMediaUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  if (url.startsWith('/api/covers/')) {
    const file = url.slice('/api/covers/'.length).split('?')[0];
    if (/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(file)) {
      return `/covers/${file}`;
    }
  }
  if (url.startsWith('/api/media/hero/')) {
    const file = url.slice('/api/media/hero/'.length).split('?')[0];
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
  if (!preferStatic) return url;
  if (url.startsWith('/api/covers/')) {
    const file = url.slice('/api/covers/'.length).split('?')[0];
    if (STATIC_COVER_FILES.has(file)) {
      return `/covers/${file}`;
    }
  }
  if (url.startsWith('/api/media/hero/')) {
    const file = url.slice('/api/media/hero/'.length).split('?')[0];
    if (STATIC_HERO_VIDEO_FILES.has(file)) {
      return `/media/hero/${file}`;
    }
  }
  return url;
}

import type { SiteContent } from '../types.ts';

export interface BrandThemeColors {
  primaryColor: string;
  accentColor: string;
  headingTextColor: string;
  bodyTextColor: string;
  mutedTextColor: string;
  heroTextColor: string;
}

export const DEFAULT_BRAND_THEME: BrandThemeColors = {
  primaryColor: '#0B1F3A',
  accentColor: '#C6973F',
  headingTextColor: '#0B1F3A',
  bodyTextColor: '#334155',
  mutedTextColor: '#64748B',
  heroTextColor: '#FFFFFF',
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const BRAND_THEME_STORAGE_KEY = 'wbs_brand_theme';

export function sanitizeHexColor(value: string | undefined | null, fallback: string): string {
  const cleaned = String(value ?? '').trim();
  return HEX_COLOR_RE.test(cleaned) ? cleaned.toUpperCase() : fallback;
}

export function resolveBrandTheme(
  content?: Partial<
    Pick<
      SiteContent,
      | 'primaryColor'
      | 'accentColor'
      | 'headingTextColor'
      | 'bodyTextColor'
      | 'mutedTextColor'
      | 'heroTextColor'
    >
  > | null
): BrandThemeColors {
  return {
    primaryColor: sanitizeHexColor(content?.primaryColor, DEFAULT_BRAND_THEME.primaryColor),
    accentColor: sanitizeHexColor(content?.accentColor, DEFAULT_BRAND_THEME.accentColor),
    headingTextColor: sanitizeHexColor(
      content?.headingTextColor,
      DEFAULT_BRAND_THEME.headingTextColor
    ),
    bodyTextColor: sanitizeHexColor(content?.bodyTextColor, DEFAULT_BRAND_THEME.bodyTextColor),
    mutedTextColor: sanitizeHexColor(content?.mutedTextColor, DEFAULT_BRAND_THEME.mutedTextColor),
    heroTextColor: sanitizeHexColor(content?.heroTextColor, DEFAULT_BRAND_THEME.heroTextColor),
  };
}

export function readSavedBrandTheme(): BrandThemeColors | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(BRAND_THEME_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as Partial<BrandThemeColors>;
    return {
      primaryColor: sanitizeHexColor(parsed.primaryColor, DEFAULT_BRAND_THEME.primaryColor),
      accentColor: sanitizeHexColor(parsed.accentColor, DEFAULT_BRAND_THEME.accentColor),
      headingTextColor: sanitizeHexColor(parsed.headingTextColor, DEFAULT_BRAND_THEME.headingTextColor),
      bodyTextColor: sanitizeHexColor(parsed.bodyTextColor, DEFAULT_BRAND_THEME.bodyTextColor),
      mutedTextColor: sanitizeHexColor(parsed.mutedTextColor, DEFAULT_BRAND_THEME.mutedTextColor),
      heroTextColor: sanitizeHexColor(parsed.heroTextColor, DEFAULT_BRAND_THEME.heroTextColor),
    };
  } catch {
    return null;
  }
}

export function applyBrandTheme(
  content?: Partial<
    Pick<
      SiteContent,
      | 'primaryColor'
      | 'accentColor'
      | 'headingTextColor'
      | 'bodyTextColor'
      | 'mutedTextColor'
      | 'heroTextColor'
    >
  > | null,
  options: { persist?: boolean } = {}
): void {
  if (typeof document === 'undefined') return;
  const theme = resolveBrandTheme(content);
  const root = document.documentElement.style;
  root.setProperty('--brand-primary', theme.primaryColor);
  root.setProperty('--brand-accent', theme.accentColor);
  root.setProperty('--text-heading', theme.headingTextColor);
  root.setProperty('--text-body', theme.bodyTextColor);
  root.setProperty('--text-muted', theme.mutedTextColor);
  root.setProperty('--text-on-dark', theme.heroTextColor);

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', theme.primaryColor);
  }

  // Keep the last published admin palette available before React and the catalog finish loading.
  if (options.persist !== false) {
    try {
      window.localStorage.setItem(BRAND_THEME_STORAGE_KEY, JSON.stringify(theme));
    } catch {
      // The live theme still applies when storage is unavailable.
    }
  }
}

/** Computes a rough WCAG relative luminance (0 = black, 1 = white) for contrast hints. */
export function getColorLuminance(hex: string): number {
  const safe = sanitizeHexColor(hex, '#000000');
  const r = parseInt(safe.slice(1, 3), 16) / 255;
  const g = parseInt(safe.slice(3, 5), 16) / 255;
  const b = parseInt(safe.slice(5, 7), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getColorLuminance(hexA);
  const l2 = getColorLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

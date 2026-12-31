import { useEffect, useState } from 'react';
import { getStaticFallbackMediaUrl, resolveStaticMediaUrl } from '../lib/mediaUrl.ts';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  storeName?: string;
  accentColor?: string;
  logoUrl?: string;
}

export function BrandLogo({
  variant = 'dark',
  compact = false,
  storeName = 'Wisdom Book Store',
  accentColor,
  logoUrl = '',
}: BrandLogoProps) {
  const [imgSrc, setImgSrc] = useState(() => resolveStaticMediaUrl(logoUrl, true));
  const [triedStaticFallback, setTriedStaticFallback] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [isWideLogo, setIsWideLogo] = useState(false);

  useEffect(() => {
    setImgSrc(resolveStaticMediaUrl(logoUrl, true));
    setTriedStaticFallback(false);
    setImgFailed(false);
    setIsWideLogo(false);
  }, [logoUrl]);

  const handleImgError = () => {
    if (!triedStaticFallback) {
      const staticUrl = getStaticFallbackMediaUrl(imgSrc);
      if (staticUrl && staticUrl !== imgSrc) {
        setTriedStaticFallback(true);
        setImgSrc(staticUrl);
        return;
      }
    }
    setImgFailed(true);
  };

  const textColor = variant === 'light' ? 'text-on-dark' : 'text-heading';
  const strokeMain = variant === 'light' ? 'var(--text-on-dark)' : 'var(--text-heading)';
  const gold = accentColor || 'var(--brand-accent)';

  const hasCustomLogo = Boolean(imgSrc && !imgFailed);

  if (hasCustomLogo && isWideLogo) {
    return (
      <span
        className={`inline-flex items-center shrink-0 ${
          variant === 'light' ? 'rounded-md bg-white px-2.5 py-1.5 shadow-sm' : ''
        }`}
      >
        <img
          src={imgSrc}
          alt={storeName}
          referrerPolicy="no-referrer"
          decoding="async"
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setIsWideLogo(img.naturalWidth > img.naturalHeight * 1.25);
            }
          }}
          onError={handleImgError}
          className={`${
            compact ? 'h-9 sm:h-10 max-w-[180px]' : 'h-11 sm:h-12 max-w-[220px]'
          } w-auto object-contain shrink-0`}
        />
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      {hasCustomLogo ? (
        <img
          src={imgSrc}
          alt={storeName}
          referrerPolicy="no-referrer"
          decoding="async"
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setIsWideLogo(img.naturalWidth > img.naturalHeight * 1.25);
            }
          }}
          onError={handleImgError}
          className={`${compact ? 'h-9 w-9' : 'h-10 w-10'} object-contain rounded-sm shrink-0`}
        />
      ) : (
        <svg
          width={compact ? 26 : 32}
          height={compact ? 26 : 32}
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="2" y="2" width="36" height="36" rx="4" stroke={gold} strokeWidth="1.5" />
          <path
            d="M20 9V14M13.5 11.5L16 15.2M26.5 11.5L24 15.2M10 17.5L13.8 18.8M30 17.5L26.2 18.8"
            stroke={gold}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M9 26.5C12.2 24.4 16.3 24.4 20 26.8C23.7 24.4 27.8 24.4 31 26.5V19.5C27.8 17.5 23.7 17.5 20 19.8C16.3 17.5 12.2 17.5 9 19.5V26.5Z"
            stroke={strokeMain}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <line x1="20" y1="19.8" x2="20" y2="29" stroke={gold} strokeWidth="1.5" strokeLinecap="round" />
          <path
            d="M9 29.2C12.6 27.6 16.6 27.6 20 29.5C23.4 27.6 27.4 27.6 31 29.2"
            stroke={strokeMain}
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      )}
      <span
        className={`font-serif font-semibold tracking-tight ${
          compact ? 'text-[19px]' : 'text-[22px]'
        } leading-none ${textColor}`}
      >
        {storeName}
      </span>
    </span>
  );
}

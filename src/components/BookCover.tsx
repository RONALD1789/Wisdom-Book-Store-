import { useEffect, useState } from 'react';
import { getStaticFallbackMediaUrl, resolveBackendMediaUrl } from '../lib/mediaUrl.ts';
import type { Book } from '../types.ts';

interface BookCoverProps {
  book: Pick<Book, 'title' | 'author' | 'category' | 'coverUrl' | 'coverPalette'>;
  className?: string;
}

function renderMotif(motif: string, color: string) {
  switch (motif) {
    case 'compass':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" fill="none" aria-hidden="true">
          <circle cx="40" cy="40" r="28" stroke={color} strokeWidth="1.2" />
          <circle cx="40" cy="40" r="20" stroke={color} strokeWidth="0.8" opacity="0.7" />
          <path d="M40 8L45 35L72 40L45 45L40 72L35 45L8 40L35 35L40 8Z" stroke={color} strokeWidth="1.2" />
          <circle cx="40" cy="40" r="3" fill={color} />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 80 80" className="w-20 h-16" fill="none" aria-hidden="true">
          <path d="M8 46C20 30 30 62 42 44C52 28 62 56 72 40" stroke={color} strokeWidth="1.6" />
          <path d="M8 56C20 40 30 72 42 54C52 38 62 66 72 50" stroke={color} strokeWidth="1" opacity="0.6" />
          <circle cx="40" cy="24" r="9" stroke={color} strokeWidth="1.3" />
        </svg>
      );
    case 'quill':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" fill="none" aria-hidden="true">
          <path
            d="M58 14C40 16 26 30 22 52L18 66L32 62C50 56 62 36 58 14Z"
            stroke={color}
            strokeWidth="1.3"
          />
          <path d="M18 66L50 22" stroke={color} strokeWidth="1.1" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16" fill="none" aria-hidden="true">
          <path
            d="M14 54C24 48 33 48 40 54C47 48 56 48 66 54V26C56 20 47 20 40 26C33 20 24 20 14 26V54Z"
            stroke={color}
            strokeWidth="1.3"
          />
          <line x1="40" y1="26" x2="40" y2="54" stroke={color} strokeWidth="1.1" />
          <circle cx="40" cy="14" r="2.5" fill={color} />
        </svg>
      );
  }
}

export function BookCover({ book, className = '' }: BookCoverProps) {
  const [imgSrc, setImgSrc] = useState(() => resolveBackendMediaUrl(book.coverUrl || ''));
  const [triedStaticFallback, setTriedStaticFallback] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [isNonPortrait, setIsNonPortrait] = useState(false);

  useEffect(() => {
    setImgSrc(resolveBackendMediaUrl(book.coverUrl || ''));
    setTriedStaticFallback(false);
    setImgFailed(false);
    setIsNonPortrait(false);
  }, [book.coverUrl]);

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

  if (imgSrc && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-brand-primary ${className}`}>
        {isNonPortrait && (
          <img
            src={imgSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full scale-125 object-cover opacity-35 blur-lg"
          />
        )}
        <img
          src={imgSrc}
          alt={book.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setIsNonPortrait(img.naturalWidth > img.naturalHeight * 0.9);
            }
          }}
          onError={handleImgError}
          className={`relative z-10 h-full w-full transition-transform duration-500 ease-editorial group-hover:scale-[1.03] ${
            isNonPortrait ? 'object-contain p-2' : 'object-cover'
          }`}
        />
        {/* Subtle clothbound spine crease & right page edge light */}
        <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-4 bg-gradient-to-r from-black/28 via-white/8 to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-px bg-white/15" />
      </div>
    );
  }

  const palette = book.coverPalette || {
    bg: 'var(--brand-primary)',
    accent: 'var(--brand-accent)',
    text: 'var(--text-on-dark)',
    motif: 'book',
  };

  return (
    <div
      className={`relative flex flex-col items-center justify-between p-6 text-center select-none overflow-hidden ${className}`}
      style={{ backgroundColor: palette.bg, color: palette.text }}
    >
      <div
        className="pointer-events-none absolute inset-3 border"
        style={{ borderColor: `${palette.accent}66` }}
      />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/28 via-white/8 to-transparent" />

      <div className="relative z-10 text-[10px] tracking-[0.18em] uppercase opacity-80 line-clamp-1">
        {book.category.replace(' Books', '')}
      </div>

      <div className="relative z-10 flex flex-col items-center gap-4 px-2">
        {renderMotif(palette.motif, palette.accent)}
        <h4
          className="font-serif text-lg sm:text-xl font-semibold leading-snug line-clamp-3"
          style={{ color: palette.text }}
        >
          {book.title}
        </h4>
      </div>

      <div className="relative z-10 flex flex-col items-center gap-1.5">
        <div className="h-px w-8" style={{ backgroundColor: palette.accent }} />
        <p className="text-[11px] font-medium opacity-85 line-clamp-1">{book.author}</p>
      </div>
    </div>
  );
}

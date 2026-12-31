import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Pause,
  Play,
  Search,
  ShoppingCart,
  Star,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.ts';
import { hasHardCopyOption, isHardCopyInStock } from '../lib/edition.ts';
import { getStaticFallbackMediaUrl, resolveStaticMediaUrl } from '../lib/mediaUrl.ts';
import {
  type Book,
  type BookCategory,
  type Coupon,
  type CurrencyCode,
  type ExchangeRateState,
  type OrderEdition,
  type SiteContent,
  type Testimonial,
} from '../types.ts';
import { BookCard } from './BookCard.tsx';
import { BookCover } from './BookCover.tsx';
import type { AppPage } from './Header.tsx';

interface HomePageProps {
  books: Book[];
  categories: string[];
  offers: Omit<Coupon, 'maxUses' | 'usedCount' | 'active'>[];
  testimonials: Testimonial[];
  siteContent: SiteContent;
  currency: CurrencyCode;
  exchangeRate: ExchangeRateState;
  onCurrencyChange: (code: CurrencyCode) => void;
  onSearchSubmit: (query: string) => void;
  onSelectCategory: (cat: BookCategory) => void;
  onBrowseFormat?: (format: 'all' | 'hard_copy' | 'digital_only') => void;
  onSelectBook: (book: Book) => void;
  onAddToCart: (book: Book, edition?: OrderEdition) => void;
  onNavigate: (page: AppPage) => void;
  onApplyOfferCode: (code: string) => void;
}

export function HomePage({
  books,
  categories,
  offers,
  testimonials,
  siteContent,
  currency,
  exchangeRate,
  onCurrencyChange,
  onSearchSubmit,
  onSelectCategory,
  onBrowseFormat,
  onSelectBook,
  onAddToCart,
  onNavigate,
  onApplyOfferCode,
}: HomePageProps) {
  const [heroSearch, setHeroSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copyFallbackCode, setCopyFallbackCode] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const resolvedHeroVideoUrl = resolveStaticMediaUrl(siteContent.heroVideoUrl || '', true);
  const [heroVideoSrc, setHeroVideoSrc] = useState(() => resolvedHeroVideoUrl);
  const [triedStaticVideoFallback, setTriedStaticVideoFallback] = useState(false);
  const [heroVideoFailed, setHeroVideoFailed] = useState(false);
  // Respect explicit reduced-motion and Data Saver by pausing autoplay rather than
  // hiding the video completely, so visitors can still start it with one tap.
  const [prefersLightMode, setPrefersLightMode] = useState(false);
  const [userRequestedPlay, setUserRequestedPlay] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [videoMeta, setVideoMeta] = useState<{
    width: number;
    height: number;
    ambientBg: string;
  } | null>(null);
  const [heroFrameSize, setHeroFrameSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const heroMediaContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [siteContent.heroImageUrl]);

  useEffect(() => {
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean };
    }).connection;
    const saveData = Boolean(connection?.saveData);
    setPrefersLightMode(reducedMotion || saveData);
  }, []);

  useEffect(() => {
    const el = heroMediaContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setHeroFrameSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setHeroVideoSrc(resolvedHeroVideoUrl);
    setTriedStaticVideoFallback(false);
    setHeroVideoFailed(false);
    setIsVideoPlaying(false);
    setAutoplayBlocked(false);
    setUserRequestedPlay(false);
    setVideoMeta(null);
  }, [resolvedHeroVideoUrl]);

  const shouldAutoPlay = !prefersLightMode || userRequestedPlay;

  const attemptVideoPlay = (video: HTMLVideoElement | null) => {
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    const playPromise = video.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setIsVideoPlaying(true);
          setAutoplayBlocked(false);
        })
        .catch(() => {
          setIsVideoPlaying(false);
          setAutoplayBlocked(true);
        });
    }
  };

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video || !heroVideoSrc || !shouldAutoPlay) return;
    attemptVideoPlay(video);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && heroVideoRef.current && shouldAutoPlay) {
        attemptVideoPlay(heroVideoRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [heroVideoSrc, shouldAutoPlay]);

  const handleToggleHeroVideo = () => {
    const video = heroVideoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      setUserRequestedPlay(true);
      attemptVideoPlay(video);
    } else {
      setUserRequestedPlay(false);
      video.pause();
      setIsVideoPlaying(false);
    }
  };

  const captureVideoFrameBackdrop = (video: HTMLVideoElement) => {
    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    let ambientBg = '';
    if (width > 0 && height > 0) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, 64, 64);
          ambientBg = canvas.toDataURL('image/jpeg', 0.6);
        }
      } catch {
        // Fallback to theme gradient if canvas capture is unavailable
      }
    }
    setVideoMeta((prev) => ({
      width: width || prev?.width || 0,
      height: height || prev?.height || 0,
      ambientBg: ambientBg || prev?.ambientBg || '',
    }));
  };

  const hasHeroVideo = !heroVideoFailed && Boolean(heroVideoSrc);
  const heroVideoFitPref = siteContent.heroVideoFit || 'auto';
  const videoRatio =
    videoMeta && videoMeta.width > 0 && videoMeta.height > 0
      ? videoMeta.width / videoMeta.height
      : 0;
  const containerRatio =
    heroFrameSize.width > 0 && heroFrameSize.height > 0
      ? heroFrameSize.width / heroFrameSize.height
      : 16 / 10;
  const isPortraitVideo = videoRatio > 0 && videoRatio < 0.9;
  const ratioMismatch =
    videoRatio > 0 ? Math.max(videoRatio / containerRatio, containerRatio / videoRatio) : 1;
  const useContainVideo =
    hasHeroVideo &&
    heroVideoFitPref !== 'cover' &&
    (heroVideoFitPref === 'contain' || videoRatio === 0 || isPortraitVideo || ratioMismatch > 1.28);

  const featuredMatched = books.filter((b) => b.featured || b.bestseller);
  const featuredBooks = (featuredMatched.length > 0 ? featuredMatched : books).slice(0, 6);
  const featuredIds = new Set(featuredBooks.map((b) => b.id));
  const distinctNewArrivals = books
    .filter((b) => b.newArrival && !featuredIds.has(b.id))
    .slice(0, 3);
  const topOffer = offers[0];
  const isDuoShowcase = featuredBooks.length > 0 && featuredBooks.length <= 2;
  const hardCopyInStockCount = books.filter(
    (b) => hasHardCopyOption(b) && isHardCopyInStock(b, 1)
  ).length;
  const featuredGridClass =
    featuredBooks.length === 4
      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6'
      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8';

  const handleCopy = async (code: string) => {
    onApplyOfferCode(code);
    setCopiedCode(null);
    setCopyFallbackCode(null);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
    } catch {
      setCopyFallbackCode(code);
    }
    window.setTimeout(() => {
      setCopiedCode((current) => (current === code ? null : current));
      setCopyFallbackCode((current) => (current === code ? null : current));
    }, 2500);
  };

  return (
    <div className="bg-[#F7F8FA]">
      {/* Flagship Editorial Hero */}
      <section className="home-hero relative bg-brand-primary text-on-dark overflow-hidden">
        {/* Subtle warm editorial light pool */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-24 h-[520px] w-[520px] rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--brand-accent) 0%, transparent 70%)' }}
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch min-h-[560px]">
            {/* Left Copy Column */}
            <div className="home-hero__copy lg:col-span-6 py-12 sm:py-16 lg:py-20 flex flex-col justify-center">
              <div className="flex items-center gap-3">
                <span className="h-px w-8 shrink-0 bg-brand-accent" aria-hidden="true" />
                <span className="text-xs font-medium tracking-[0.06em] text-brand-accent-light">
                  {siteContent.heroEyebrow}
                </span>
              </div>

              <h1 className="home-hero__title mt-5 font-serif text-[clamp(2.4rem,4.4vw,3.9rem)] font-semibold leading-[1.06] tracking-[-0.015em] text-on-dark max-w-xl">
                {siteContent.heroTitle}
              </h1>

              <p className="mt-6 text-[15.5px] leading-[1.7] text-on-dark/80 max-w-lg">
                {siteContent.heroSubtitle}
              </p>

              {/* Inline Search */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSearchSubmit(heroSearch.trim());
                }}
                className="mt-8 flex items-center rounded-md bg-white p-1.5 shadow-[0_18px_36px_-14px_rgba(0,0,0,0.45)] max-w-lg"
              >
                <Search className="h-4 w-4 text-muted ml-3 shrink-0" />
                <label className="sr-only" htmlFor="home-hero-search">
                  Search books by title, author, or topic
                </label>
                <input
                  id="home-hero-search"
                  type="search"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder={siteContent.heroSearchPlaceholder}
                  className="flex-1 bg-transparent px-3 py-2 text-sm text-heading placeholder:text-muted/70 focus:outline-none min-w-0"
                />
                <button
                  type="submit"
                  className="rounded-[5px] bg-brand-primary px-5 py-2.5 text-xs font-semibold tracking-[0.02em] text-on-dark whitespace-nowrap shrink-0 cursor-pointer hover:bg-brand-primary-hover transition-colors"
                >
                  Search
                </button>
              </form>

              {/* Primary CTAs + Currency Switcher */}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('catalog')}
                  className="inline-flex h-12 items-center gap-2 rounded-md bg-brand-accent px-6 text-sm font-semibold text-brand-primary-deep hover:bg-brand-accent-light active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shadow-md"
                >
                  {siteContent.heroPrimaryCta}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('featured-editions');
                    if (el) {
                      el.scrollIntoView({ behavior: 'smooth' });
                    } else {
                      onNavigate('catalog');
                    }
                  }}
                  className="inline-flex h-12 items-center gap-2 rounded-md border border-on-dark/30 px-6 text-sm font-semibold text-on-dark hover:bg-on-dark/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {siteContent.heroSecondaryCta}
                </button>
                <div className="inline-flex h-10 items-center rounded-md border border-on-dark/25 bg-on-dark/10 p-0.5 ml-auto sm:ml-2">
                  {(['UGX', 'USD'] as CurrencyCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onCurrencyChange(code)}
                      aria-pressed={currency === code}
                      className={`h-full px-3 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
                        currency === code
                          ? 'bg-white text-heading shadow-xs'
                          : 'text-on-dark/80 hover:text-on-dark'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Full-Bleed Image / Adaptive Looping Video Column */}
            <div
              ref={heroMediaContainerRef}
              className={`home-hero__media lg:col-span-6 relative -mx-4 sm:-mx-6 lg:mx-0 lg:-mr-8 overflow-hidden ${
                hasHeroVideo
                  ? useContainVideo
                    ? 'min-h-[380px] sm:min-h-[460px] lg:min-h-[560px] flex items-center justify-center px-5 py-8 sm:px-8 sm:py-10 lg:px-10'
                    : 'min-h-[320px] sm:min-h-[400px] lg:min-h-full'
                  : 'min-h-[320px] lg:min-h-full'
              }`}
            >
              {hasHeroVideo ? (
                <>
                  {useContainVideo && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 overflow-hidden"
                    >
                      {videoMeta?.ambientBg ? (
                        <img
                          src={videoMeta.ambientBg}
                          alt=""
                          aria-hidden="true"
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full scale-125 object-cover blur-3xl opacity-50"
                        />
                      ) : (
                        <div
                          className="h-full w-full"
                          style={{
                            background:
                              'radial-gradient(circle at 60% 45%, color-mix(in srgb, var(--brand-accent) 24%, transparent), var(--brand-primary) 72%)',
                          }}
                        />
                      )}
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, color-mix(in srgb, var(--brand-primary) 24%, transparent) 0%, color-mix(in srgb, var(--brand-primary) 42%, transparent) 100%)',
                        }}
                      />
                    </div>
                  )}

                  <video
                    ref={heroVideoRef}
                    key={heroVideoSrc}
                    src={heroVideoSrc}
                    poster={siteContent.heroImageUrl || undefined}
                    autoPlay={!prefersLightMode}
                    loop
                    muted
                    playsInline
                    preload={prefersLightMode && !userRequestedPlay ? 'metadata' : 'auto'}
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      if (v.videoWidth > 0 && v.videoHeight > 0) {
                        setVideoMeta((prev) => ({
                          width: v.videoWidth,
                          height: v.videoHeight,
                          ambientBg: prev?.ambientBg || '',
                        }));
                      }
                      if (shouldAutoPlay) attemptVideoPlay(v);
                    }}
                    onLoadedData={(e) => {
                      captureVideoFrameBackdrop(e.currentTarget);
                      if (shouldAutoPlay) attemptVideoPlay(e.currentTarget);
                    }}
                    onCanPlay={(e) => {
                      if (shouldAutoPlay && e.currentTarget.paused) {
                        attemptVideoPlay(e.currentTarget);
                      }
                    }}
                    onPlay={() => {
                      setIsVideoPlaying(true);
                      setAutoplayBlocked(false);
                    }}
                    onPlaying={() => {
                      setIsVideoPlaying(true);
                      setAutoplayBlocked(false);
                    }}
                    onPause={() => {
                      setIsVideoPlaying(false);
                    }}
                    onEnded={(e) => {
                      e.currentTarget.currentTime = 0;
                      attemptVideoPlay(e.currentTarget);
                    }}
                    onError={() => {
                      if (!triedStaticVideoFallback) {
                        const staticUrl = getStaticFallbackMediaUrl(heroVideoSrc);
                        if (staticUrl && staticUrl !== heroVideoSrc) {
                          setTriedStaticVideoFallback(true);
                          setHeroVideoSrc(staticUrl);
                          setIsVideoPlaying(false);
                          setAutoplayBlocked(false);
                          return;
                        }
                      }
                      setHeroVideoFailed(true);
                    }}
                    className={
                      useContainVideo
                        ? isPortraitVideo
                          ? 'relative z-10 max-h-[460px] sm:max-h-[500px] lg:max-h-[510px] w-auto max-w-full rounded-xl border border-on-dark/20 bg-black/25 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.55)] object-contain transition-opacity duration-300'
                          : 'relative z-10 max-h-[420px] sm:max-h-[470px] lg:max-h-[490px] w-full max-w-full rounded-xl border border-on-dark/20 bg-black/25 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.55)] object-contain transition-opacity duration-300'
                        : 'absolute inset-0 h-full w-full object-cover transition-opacity duration-300'
                    }
                  />

                  {(!isVideoPlaying && (prefersLightMode || autoplayBlocked)) ? (
                    <button
                      type="button"
                      onClick={handleToggleHeroVideo}
                      aria-label="Play hero video"
                      className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 rounded-full border border-white/30 bg-brand-primary-deep/85 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-sm hover:bg-brand-primary cursor-pointer transition-colors"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Play video
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleToggleHeroVideo}
                      aria-label={isVideoPlaying ? 'Pause hero video' : 'Play hero video'}
                      className="absolute bottom-4 right-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-brand-primary-deep/75 text-white shadow-md backdrop-blur-sm hover:bg-brand-primary cursor-pointer transition-colors"
                    >
                      {isVideoPlaying ? (
                        <Pause className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                  )}

                  {!useContainVideo && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(to right, color-mix(in srgb, var(--brand-primary) 60%, transparent), color-mix(in srgb, var(--brand-primary) 12%, transparent) 32%, transparent 65%)',
                      }}
                    />
                  )}
                </>
              ) : !heroImgFailed && siteContent.heroImageUrl ? (
                <>
                  <img
                    src={siteContent.heroImageUrl}
                    alt={siteContent.heroTitle}
                    referrerPolicy="no-referrer"
                    fetchPriority="high"
                    decoding="async"
                    onError={() => setHeroImgFailed(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(to right, color-mix(in srgb, var(--brand-primary) 80%, transparent), color-mix(in srgb, var(--brand-primary) 20%, transparent), transparent)',
                    }}
                  />
                </>
              ) : (
                <>
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle at 70% 40%, color-mix(in srgb, var(--brand-accent) 22%, transparent), var(--brand-primary))',
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(to right, color-mix(in srgb, var(--brand-primary) 80%, transparent), color-mix(in srgb, var(--brand-primary) 20%, transparent), transparent)',
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Trust Strip */}
      <section className="border-b border-[#E5E8EE] bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EBEEF3]">
          {siteContent.trustItems.map((item, idx) => (
            <div key={idx} className="py-5 sm:py-6 lg:px-6 first:lg:pl-0 last:lg:pr-0">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-[11px] font-medium text-brand-accent-dark tabular-nums">
                  0{idx + 1}.
                </span>
                <p className="text-[13.5px] font-semibold text-heading">{item.title}</p>
              </div>
              <p className="mt-1 pl-7 text-xs text-muted tabular-nums leading-relaxed">
                {idx === 2
                  ? `1 USD ≈ UGX ${exchangeRate.ugxPerUsd.toLocaleString()}`
                  : item.subtitle}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Collection */}
      <section id="featured-editions" className="featured-collection mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E5E8EE]">
          <div>
            <p className="text-xs font-semibold tracking-[0.06em] text-brand-accent-dark">
              {siteContent.featuredEyebrow}
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-[42px] font-semibold leading-[1.1] tracking-[-0.01em] text-heading">
              {siteContent.featuredTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onBrowseFormat) onBrowseFormat('all');
              else onNavigate('catalog');
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-heading border-b border-heading/30 pb-1 hover:border-brand-accent-dark hover:text-brand-accent-dark transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            Browse full catalog
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Amazon-style Quick Format & Availability Bar */}
        <div className="featured-collection__toolbar mt-5 mb-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Browse books by format">
            {onBrowseFormat && (
              <>
                <button
                  type="button"
                  onClick={() => onBrowseFormat('all')}
                  className="featured-collection__filter px-3.5 py-1.5 rounded-md bg-white border border-[#DCE1E8] text-xs font-medium text-heading hover:border-brand-primary transition-colors cursor-pointer tabular-nums"
                >
                  All Books ({books.length})
                </button>
                <button
                  type="button"
                  onClick={() => onBrowseFormat('hard_copy')}
                  className="px-3.5 py-1.5 rounded-md bg-white border border-[#DCE1E8] text-xs font-medium text-heading hover:border-brand-primary transition-colors cursor-pointer tabular-nums"
                >
                  Hard Copy Available ({hardCopyInStockCount})
                </button>
                <button
                  type="button"
                  onClick={() => onBrowseFormat('digital_only')}
                  className="px-3.5 py-1.5 rounded-md bg-white border border-[#DCE1E8] text-xs font-medium text-heading hover:border-brand-primary transition-colors cursor-pointer tabular-nums"
                >
                  Digital PDF Only ({books.length - hardCopyInStockCount})
                </button>
              </>
            )}
          </div>
          <p className="featured-collection__availability text-xs text-muted" role="status" aria-live="polite">
            {hardCopyInStockCount > 0
              ? `${hardCopyInStockCount} ${hardCopyInStockCount === 1 ? 'title' : 'titles'} ready in print & PDF`
              : 'Every title shows hard copy availability on its page'}
          </p>
        </div>

        {isDuoShowcase ? (
          <div className="space-y-12 lg:space-y-16">
            {featuredBooks.map((book, idx) => {
              const reversed = idx % 2 === 1;
              const hasDiscount =
                typeof book.compareAtPriceUgx === 'number' && book.compareAtPriceUgx > book.priceUgx;
              return (
                <article
                  key={book.id}
                  className="group grid grid-cols-1 lg:grid-cols-12 rounded-lg border border-[#E5E8EE] bg-white overflow-hidden transition-shadow duration-300 ease-editorial hover:shadow-[0_20px_48px_-20px_color-mix(in_srgb,var(--brand-primary)_18%,transparent)]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectBook(book)}
                    className={`lg:col-span-5 relative flex items-center justify-center bg-[#F1F2F4] bg-archival-grid p-10 sm:p-12 lg:p-14 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-accent ${
                      reversed ? 'lg:order-2' : ''
                    }`}
                    aria-label={`View details for ${book.title}`}
                  >
                    <div className="w-56 sm:w-64 aspect-[3/4] rounded-[3px] overflow-hidden book-edition-shadow-lg transition-transform duration-500 ease-editorial group-hover:-translate-y-1.5">
                      <BookCover book={book} className="h-full w-full" />
                    </div>
                  </button>

                  <div
                    className={`lg:col-span-7 p-8 sm:p-12 lg:p-14 flex flex-col justify-center ${
                      reversed ? 'lg:order-1' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-[0.03em] text-muted">
                      <span className="font-mono text-brand-accent-dark font-semibold tabular-nums">
                        Edition 0{idx + 1}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span>{book.category}</span>
                      {book.isOwnPublication && (
                        <>
                          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          <span className="text-heading">Original Publication</span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectBook(book)}
                      className="mt-3 text-left cursor-pointer focus-visible:outline-none focus-visible:underline"
                    >
                      <h3 className="font-serif text-3xl sm:text-[40px] font-semibold leading-[1.1] tracking-[-0.015em] text-heading group-hover:text-brand-primary-soft transition-colors">
                        {book.title}
                      </h3>
                    </button>

                    {book.subtitle && (
                      <p className="mt-2 font-serif text-lg italic text-muted">
                        {book.subtitle}
                      </p>
                    )}

                    <p className="mt-4 text-xs font-medium text-muted">
                      By <span className="text-heading font-semibold">{book.author}</span>
                      <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">·</span>
                      <span className="tabular-nums">{book.pages} pages</span>
                      <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">·</span>
                      <span>{book.language}</span>
                      <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">·</span>
                      <span className="tabular-nums">{book.publishedYear}</span>
                    </p>

                    <p className="mt-5 text-[15px] leading-[1.72] text-body max-w-xl line-clamp-4">
                      {book.description || book.summary}
                    </p>

                    <div className="mt-8 pt-6 border-t border-[#EBEEF3] flex flex-wrap items-center justify-between gap-5">
                      <div>
                        <div className="flex items-baseline gap-3">
                          <span className="text-2xl font-bold text-heading tabular-nums">
                            {formatMoney(book.priceUgx, currency, exchangeRate.ugxPerUsd)}
                          </span>
                          {hasDiscount && (
                            <span className="text-sm text-muted/70 line-through tabular-nums">
                              {formatMoney(book.compareAtPriceUgx!, currency, exchangeRate.ugxPerUsd)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {hasHardCopyOption(book) ? (
                            <>
                              Digital PDF · Hard copy{' '}
                              <span className="font-mono text-heading">
                                {formatMoney(book.hardCopyPriceUgx!, currency, exchangeRate.ugxPerUsd)}
                              </span>
                              {!isHardCopyInStock(book, 1) ? ' (Out of stock)' : ''}
                            </>
                          ) : (
                            `${book.format} · Instant protected delivery`
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectBook(book)}
                          className="inline-flex h-11 items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-5 text-xs font-semibold text-heading hover:border-brand-primary hover:bg-[#F7F8FA] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-brand-accent-dark" />
                          {hasHardCopyOption(book) ? 'Choose Edition' : 'Read Preview'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddToCart(book, 'digital')}
                          className="inline-flex h-11 items-center gap-2 rounded-md bg-brand-primary px-5 text-xs font-semibold text-on-dark hover:bg-brand-primary-hover active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                        >
                          <ShoppingCart className="h-3.5 w-3.5 text-brand-accent-light" />
                          Add PDF
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className={featuredGridClass}>
            {featuredBooks.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                currency={currency}
                ugxPerUsd={exchangeRate.ugxPerUsd}
                onSelect={onSelectBook}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>
        )}
      </section>

      {/* Bookplate Special Offer Invitation */}
      {topOffer && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
          <div className="relative rounded-lg bg-brand-primary text-on-dark p-2.5 shadow-[0_22px_48px_-20px_color-mix(in_srgb,var(--brand-primary)_38%,transparent)]">
            <div className="rounded-[5px] border border-brand-accent/35 px-6 sm:px-12 py-9 sm:py-12 flex flex-col md:flex-row md:items-center justify-between gap-8">
              <div className="max-w-xl">
                <p className="text-xs font-medium tracking-[0.06em] text-brand-accent-light">
                  {siteContent.specialOfferEyebrow}
                </p>
                <h3 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-on-dark leading-tight">
                  {topOffer.title}
                </h3>
                <p className="mt-2.5 text-[14.5px] leading-relaxed text-on-dark/80">
                  {topOffer.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(topOffer.code)}
                  aria-label={`Apply offer code ${topOffer.code} and copy it`}
                  className="inline-flex h-12 items-center gap-2 rounded-md border border-dashed border-brand-accent-light px-5 font-mono text-sm font-semibold tracking-wider text-brand-accent-light hover:bg-on-dark/10 transition-colors cursor-pointer"
                >
                  {copiedCode === topOffer.code ? (
                    <>
                      <Check className="h-4 w-4" />
                      Copied {topOffer.code}
                    </>
                  ) : copyFallbackCode === topOffer.code ? (
                    <>Use {topOffer.code} in your bag</>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      {topOffer.code}
                    </>
                  )}
                </button>
                {(copiedCode === topOffer.code || copyFallbackCode === topOffer.code) && (
                  <span className="sr-only" role="status" aria-live="polite">
                    {copiedCode === topOffer.code
                      ? `Offer code ${topOffer.code} copied to clipboard.`
                      : `Offer code ${topOffer.code} applied. Copy it manually if needed.`}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('catalog')}
                  className="inline-flex h-12 items-center rounded-md bg-white px-6 text-sm font-semibold text-heading hover:bg-brand-accent-soft transition-colors cursor-pointer whitespace-nowrap"
                >
                  Shop Collection
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Additional New Arrivals */}
      {distinctNewArrivals.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
          <div className="flex items-end justify-between gap-4 pb-6 border-b border-[#E5E8EE] mb-10">
            <div>
              <p className="text-xs font-semibold tracking-[0.06em] text-brand-accent-dark">
                {siteContent.newArrivalsEyebrow}
              </p>
              <h2 className="mt-1.5 font-serif text-3xl sm:text-4xl font-semibold text-heading">
                {siteContent.newArrivalsTitle}
              </h2>
            </div>
            <span className="hidden sm:inline text-xs text-muted tabular-nums">
              Prices shown in {currency}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
            {distinctNewArrivals.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                currency={currency}
                ugxPerUsd={exchangeRate.ugxPerUsd}
                onSelect={onSelectBook}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>
        </section>
      )}

      {/* Publishing Departments Directory */}
      <section id="popular-categories" className="border-y border-[#E5E8EE] bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.06em] text-brand-accent-dark">
              {siteContent.categoriesEyebrow}
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-heading">
              {siteContent.categoriesTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-[#E5E8EE]">
            {categories.map((category, idx) => {
              const count = books.filter((b) => b.category === category).length;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => onSelectCategory(category)}
                  className={`flex items-center justify-between border-b border-[#E5E8EE] py-5 sm:px-5 text-left transition-colors duration-150 group cursor-pointer ${
                    count > 0 ? 'hover:bg-[#F7F8FA]' : 'hover:bg-[#FAFAFC]'
                  } ${idx % 3 === 0 ? 'lg:pl-0' : ''}`}
                >
                  <div className="min-w-0 pr-3">
                    <p
                      className={`font-serif text-[21px] font-semibold truncate transition-colors ${
                        count > 0
                          ? 'text-heading group-hover:text-brand-accent-dark'
                          : 'text-body group-hover:text-heading'
                      }`}
                    >
                      {category}
                    </p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                      {count > 0
                        ? `${count} ${count === 1 ? 'edition' : 'editions'} available`
                        : 'Coming soon'}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted/60 group-hover:text-brand-accent-dark group-hover:translate-x-1 transition-all duration-150 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Reader Endorsements */}
      {testimonials.length > 0 && (
        <section className="py-16 sm:py-24 bg-[#F7F8FA]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-12 max-w-2xl">
              <p className="text-xs font-semibold tracking-[0.06em] text-brand-accent-dark">
                {siteContent.testimonialsEyebrow}
              </p>
              <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-heading">
                {siteContent.testimonialsTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
              {testimonials.map((t) => (
                <figure
                  key={t.id}
                  className="flex flex-col justify-between rounded-lg border border-[#E5E8EE] bg-white p-7 sm:p-9"
                >
                  <div>
                    <div className="flex items-center gap-1 text-brand-accent">
                      {Array.from({ length: t.rating }).map((_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    <blockquote className="mt-5 font-serif text-[22px] leading-[1.48] text-heading">
                      “{t.quote}”
                    </blockquote>
                  </div>
                  <figcaption className="mt-7 pt-4 border-t border-[#EBEEF3] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-heading">{t.name}</span>
                      {t.role && <span className="text-muted"> · {t.role}</span>}
                    </div>
                    <span className="text-muted">{t.location}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

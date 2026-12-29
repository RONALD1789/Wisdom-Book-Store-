import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Check,
  Search,
  Star,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.ts';
import {
  type Book,
  type BookCategory,
  type Coupon,
  type CurrencyCode,
  type ExchangeRateState,
  type SiteContent,
  type Testimonial,
} from '../types.ts';
import { BookCard } from './BookCard.tsx';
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
  onSelectBook: (book: Book) => void;
  onAddToCart: (book: Book) => void;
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
  onSelectBook,
  onAddToCart,
  onNavigate,
  onApplyOfferCode,
}: HomePageProps) {
  const [heroSearch, setHeroSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [heroVideoFailed, setHeroVideoFailed] = useState(false);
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
    setHeroVideoFailed(false);
    setVideoMeta(null);
    const video = heroVideoRef.current;
    if (!video || !siteContent.heroVideoUrl) return;
    video.muted = true;
    void video.play().catch(() => {});

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && heroVideoRef.current) {
        heroVideoRef.current.muted = true;
        void heroVideoRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [siteContent.heroVideoUrl]);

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

  const hasHeroVideo = !heroVideoFailed && Boolean(siteContent.heroVideoUrl);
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
  const newMatched = books.filter((b) => b.newArrival);
  const newArrivals = (newMatched.length > 0 ? newMatched : books).slice(0, 3);
  const topOffer = offers[0];

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    onApplyOfferCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="bg-[#F8F9FB]">
      {/* Hero Section */}
      <section
        className="relative text-white overflow-hidden"
        style={{ backgroundColor: siteContent.primaryColor || '#0B1F3A' }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch min-h-[540px]">
            {/* Left Copy Column */}
            <div className="lg:col-span-6 py-12 lg:py-16 flex flex-col justify-center">
              <div
                className="flex flex-wrap items-center gap-3 text-xs font-medium tracking-wide"
                style={{ color: siteContent.accentColor || '#D8AF5E' }}
              >
                <span>{siteContent.heroEyebrow}</span>
              </div>

              <h1 className="mt-4 font-serif text-4xl sm:text-5xl lg:text-[56px] font-semibold leading-[1.08] tracking-tight text-white">
                {siteContent.heroTitle}
              </h1>

              <p className="mt-5 text-[15px] sm:text-base leading-relaxed text-[#CBD5E1] max-w-xl">
                {siteContent.heroSubtitle}
              </p>

              {/* Inline Search */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSearchSubmit(heroSearch.trim());
                }}
                className="mt-7 flex items-center rounded-md bg-white p-1.5 shadow-lg max-w-lg"
              >
                <Search className="h-4 w-4 text-[#64748B] ml-2.5 shrink-0" />
                <input
                  type="search"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder={siteContent.heroSearchPlaceholder}
                  className="flex-1 bg-transparent px-3 py-2 text-sm text-[#0B1F3A] placeholder:text-[#94A3B8] focus:outline-none min-w-0"
                />
                <button
                  type="submit"
                  className="rounded-[5px] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ backgroundColor: siteContent.primaryColor || '#0B1F3A' }}
                >
                  Search
                </button>
              </form>

              {/* Primary CTAs + Currency Switcher */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('catalog')}
                  className="inline-flex items-center gap-2 rounded-md px-6 py-3 text-sm font-semibold text-[#0B1F3A] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: siteContent.accentColor || '#C6973F' }}
                >
                  {siteContent.heroPrimaryCta}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('popular-categories');
                    if (el) {
                      el.scrollIntoView({ behavior: 'smooth' });
                    } else {
                      onNavigate('catalog');
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-md border border-white/30 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {siteContent.heroSecondaryCta}
                </button>
                <div className="inline-flex rounded-md border border-white/25 bg-white/10 p-0.5 ml-auto sm:ml-2">
                  {(['UGX', 'USD'] as CurrencyCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onCurrencyChange(code)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
                        currency === code
                          ? 'bg-white text-[#0B1F3A]'
                          : 'text-white/80 hover:text-white'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Full-Bleed Image / Adaptive Video Column */}
            <div
              ref={heroMediaContainerRef}
              className={`lg:col-span-6 relative -mx-4 sm:-mx-6 lg:mx-0 lg:-mr-8 overflow-hidden ${
                hasHeroVideo
                  ? useContainVideo
                    ? 'min-h-[360px] sm:min-h-[440px] lg:min-h-[540px] flex items-center justify-center px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-8'
                    : 'min-h-[300px] sm:min-h-[380px] lg:min-h-full'
                  : 'min-h-[300px] lg:min-h-full'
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
                          className="h-full w-full scale-125 object-cover blur-3xl opacity-55"
                        />
                      ) : (
                        <div
                          className="h-full w-full"
                          style={{
                            background: `radial-gradient(circle at 60% 45%, ${siteContent.accentColor || '#C6973F'}40, ${siteContent.primaryColor || '#0B1F3A'} 72%)`,
                          }}
                        />
                      )}
                      <div
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(180deg, ${siteContent.primaryColor || '#0B1F3A'}40 0%, ${siteContent.primaryColor || '#0B1F3A'}70 100%)`,
                        }}
                      />
                    </div>
                  )}

                  <video
                    ref={heroVideoRef}
                    key={siteContent.heroVideoUrl}
                    src={siteContent.heroVideoUrl}
                    poster={siteContent.heroImageUrl || undefined}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="auto"
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      if (v.videoWidth > 0 && v.videoHeight > 0) {
                        setVideoMeta((prev) => ({
                          width: v.videoWidth,
                          height: v.videoHeight,
                          ambientBg: prev?.ambientBg || '',
                        }));
                      }
                    }}
                    onLoadedData={(e) => {
                      captureVideoFrameBackdrop(e.currentTarget);
                    }}
                    onEnded={(e) => {
                      e.currentTarget.currentTime = 0;
                      void e.currentTarget.play().catch(() => {});
                    }}
                    onError={() => setHeroVideoFailed(true)}
                    className={
                      useContainVideo
                        ? isPortraitVideo
                          ? 'relative z-10 max-h-[460px] sm:max-h-[500px] lg:max-h-[500px] w-auto max-w-full rounded-xl border border-white/15 bg-black/20 shadow-2xl object-contain transition-opacity duration-300'
                          : 'relative z-10 max-h-[420px] sm:max-h-[470px] lg:max-h-[490px] w-full max-w-full rounded-xl border border-white/15 bg-black/20 shadow-2xl object-contain transition-opacity duration-300'
                        : 'absolute inset-0 h-full w-full object-cover transition-opacity duration-300'
                    }
                  />

                  {!useContainVideo && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: `linear-gradient(to right, ${siteContent.primaryColor || '#0B1F3A'}99, ${siteContent.primaryColor || '#0B1F3A'}1F 32%, transparent 65%)`,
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
                    onError={() => setHeroImgFailed(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `linear-gradient(to right, ${siteContent.primaryColor || '#0B1F3A'}CC, ${siteContent.primaryColor || '#0B1F3A'}33, transparent)`,
                    }}
                  />
                </>
              ) : (
                <>
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `radial-gradient(circle at 70% 40%, ${siteContent.accentColor || '#C6973F'}33, ${siteContent.primaryColor || '#0B1F3A'})`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `linear-gradient(to right, ${siteContent.primaryColor || '#0B1F3A'}CC, ${siteContent.primaryColor || '#0B1F3A'}33, transparent)`,
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Trust Strip */}
      <section className="border-b border-[#E6E9EF] bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          {siteContent.trustItems.map((item, idx) => (
            <div key={idx}>
              <p className="font-semibold text-[#0B1F3A]">{item.title}</p>
              <p className="text-xs text-[#64748B] tabular-nums">
                {idx === 2
                  ? `1 USD ≈ UGX ${exchangeRate.ugxPerUsd.toLocaleString()}`
                  : item.subtitle}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured & Bestsellers */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold text-[#9E7426] tracking-wide">
              {siteContent.featuredEyebrow}
            </p>
            <h2 className="mt-1 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
              {siteContent.featuredTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1F3A] hover:text-[#9E7426] transition-colors cursor-pointer self-start sm:self-auto"
          >
            View all books
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div
          className={`grid grid-cols-1 gap-6 lg:gap-8 ${
            featuredBooks.length <= 2 ? 'sm:grid-cols-2 max-w-4xl' : 'sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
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
      </section>

      {/* Popular Categories */}
      <section id="popular-categories" className="border-y border-[#E6E9EF] bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10">
            <p className="text-xs font-semibold text-[#9E7426] tracking-wide">
              {siteContent.categoriesEyebrow}
            </p>
            <h2 className="mt-1 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
              {siteContent.categoriesTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#E6E9EF] border border-[#E6E9EF] rounded-md overflow-hidden">
            {categories.map((category) => {
              const count = books.filter((b) => b.category === category).length;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => onSelectCategory(category)}
                  className="flex items-center justify-between bg-white px-6 py-5 text-left hover:bg-[#F8F9FB] transition-colors group cursor-pointer"
                >
                  <div>
                    <p className="font-serif text-xl font-semibold text-[#0B1F3A] group-hover:text-[#9E7426] transition-colors">
                      {category}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                      {count} {count === 1 ? 'title' : 'titles'} available
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#94A3B8] group-hover:text-[#0B1F3A] group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* New Arrivals + Special Offer Split */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        {topOffer && (
          <div
            className="mb-14 rounded-lg text-white px-6 sm:px-10 py-8 sm:py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b-2"
            style={{
              backgroundColor: siteContent.primaryColor || '#0B1F3A',
              borderBottomColor: siteContent.accentColor || '#C6973F',
            }}
          >
            <div className="max-w-xl">
              <p
                className="text-xs font-semibold tracking-wide"
                style={{ color: siteContent.accentColor || '#D8AF5E' }}
              >
                {siteContent.specialOfferEyebrow}
              </p>
              <h3 className="mt-1.5 font-serif text-3xl font-semibold text-white">
                {topOffer.title}
              </h3>
              <p className="mt-2 text-sm text-[#CBD5E1]">{topOffer.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy(topOffer.code)}
                className="inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-sm font-mono font-semibold hover:bg-white/10 cursor-pointer"
                style={{
                  borderColor: siteContent.accentColor || '#C6973F',
                  color: siteContent.accentColor || '#D8AF5E',
                }}
              >
                {copiedCode === topOffer.code ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied {topOffer.code}
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    {topOffer.code}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-[#0B1F3A] hover:bg-[#F6EEDB] transition-colors cursor-pointer"
              >
                Shop Discounted Books
              </button>
            </div>
          </div>
        )}

        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-[#9E7426] tracking-wide">
              {siteContent.newArrivalsEyebrow}
            </p>
            <h2 className="mt-1 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
              {siteContent.newArrivalsTitle}
            </h2>
          </div>
          <span className="hidden sm:inline text-xs text-[#64748B] tabular-nums">
            Showing prices in {currency} ({formatMoney(20000, currency, exchangeRate.ugxPerUsd)} example)
          </span>
        </div>

        <div
          className={`grid grid-cols-1 gap-6 lg:gap-8 ${
            newArrivals.length <= 2 ? 'sm:grid-cols-2 max-w-4xl' : 'sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {newArrivals.map((book) => (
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

      {/* Customer Testimonials */}
      {testimonials.length > 0 && (
        <section className="border-t border-[#E6E9EF] bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-semibold text-[#9E7426] tracking-wide">
                {siteContent.testimonialsEyebrow}
              </p>
              <h2 className="mt-1 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
                {siteContent.testimonialsTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
              {testimonials.map((t) => (
                <figure
                  key={t.id}
                  className="flex flex-col justify-between rounded-md border border-[#E6E9EF] bg-[#F8F9FB] p-6 sm:p-8"
                >
                  <div>
                    <div className="flex items-center gap-0.5 text-[#C6973F]">
                      {Array.from({ length: t.rating }).map((_, idx) => (
                        <Star key={idx} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                    <blockquote className="mt-4 font-serif text-xl leading-relaxed text-[#0B1F3A]">
                      “{t.quote}”
                    </blockquote>
                  </div>
                  <figcaption className="mt-6 pt-4 border-t border-[#E6E9EF] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-[#0B1F3A]">{t.name}</span>
                      {t.role && <span className="text-[#64748B]"> · {t.role}</span>}
                    </div>
                    <span className="text-[#64748B]">{t.location}</span>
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

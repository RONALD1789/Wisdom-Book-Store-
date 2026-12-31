import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  FileText,
  Lock,
  Maximize2,
  Minimize2,
  Package,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  ThumbsUp,
  UserRound,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.ts';
import {
  getEditionUnitPriceUgx,
  hasHardCopyOption,
  isHardCopyInStock,
} from '../lib/edition.ts';
import type { Book, BookCategory, CurrencyCode, OrderEdition } from '../types.ts';
import {
  emptyReviewSummary,
  fetchBookReviews,
  formatReviewDate,
  submitBookReview,
} from '../lib/reviews.ts';
import type { PublicReview, ReviewSummary } from '../types.ts';
import { BookCover } from './BookCover.tsx';

interface BookDetailModalProps {
  book: Book | null;
  allBooks?: Book[];
  currency: CurrencyCode;
  ugxPerUsd: number;
  linkExpiryHours: number;
  hardCopyDeliveryFeeUgx?: number;
  onClose: () => void;
  onSelectBook?: (book: Book) => void;
  onCategoryClick?: (category: BookCategory) => void;
  onAuthorClick?: (author: string) => void;
  onAddToCart: (book: Book, edition: OrderEdition, quantity?: number) => void;
  onBuyNow: (book: Book, edition: OrderEdition, quantity?: number) => void;
  onReviewPublished?: () => void;
}

export function BookDetailModal({
  book,
  allBooks = [],
  currency,
  ugxPerUsd,
  linkExpiryHours,
  hardCopyDeliveryFeeUgx = 0,
  onClose,
  onSelectBook,
  onCategoryClick,
  onAuthorClick,
  onAddToCart,
  onBuyNow,
  onReviewPublished,
}: BookDetailModalProps) {
  const [tab, setTab] = useState<'overview' | 'preview'>('overview');
  const [edition, setEdition] = useState<OrderEdition>('digital');
  const [quantity, setQuantity] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Reader reviews
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [reviewSummary, setReviewSummary] = useState<ReviewSummary>(emptyReviewSummary);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState('');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [reviewHover, setReviewHover] = useState(0);
  const [reviewForm, setReviewForm] = useState({
    name: '',
    email: '',
    txRef: '',
    rating: 5,
    title: '',
    comment: '',
  });

  useEffect(() => {
    setTab('overview');
    setEdition('digital');
    setQuantity(1);
    setZoomed(false);
    setShowReviewForm(false);
    setReviewFeedback(null);
    setReviewHover(0);
    setReviewForm((prev) => ({ ...prev, txRef: '', rating: 5, title: '', comment: '' }));
  }, [book?.id]);

  // Remember the reviewer's name and email between visits
  useEffect(() => {
    try {
      const raw = localStorage.getItem('wbs_reviewer');
      if (!raw) return;
      const saved = JSON.parse(raw) as { name?: string; email?: string };
      setReviewForm((prev) => ({
        ...prev,
        name: prev.name || saved.name || '',
        email: prev.email || saved.email || '',
      }));
    } catch {
      // ignore malformed storage
    }
  }, []);

  // Load reader reviews whenever the open book changes
  useEffect(() => {
    const bookId = book?.id;
    if (!bookId) return;
    let cancelled = false;
    setReviewsLoading(true);
    setReviewsError('');
    setReviews([]);
    setReviewSummary(emptyReviewSummary());
    fetchBookReviews(bookId)
      .then((data) => {
        if (cancelled) return;
        setReviews(data.reviews);
        setReviewSummary(data.summary);
      })
      .catch(() => {
        if (cancelled) return;
        setReviewsError('Reader reviews are unavailable right now.');
      })
      .finally(() => {
        if (!cancelled) setReviewsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [book?.id]);

  useEffect(() => {
    if (!book) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const panel = dialogRef.current;
    const firstControl = panel?.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    (firstControl ?? panel)?.focus();

    return () => previouslyFocused?.focus();
  }, [book?.id]);

  useEffect(() => {
    if (!book) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomed) setZoomed(false);
        else onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = dialogRef.current;
      if (!panel) return;
      const controls = Array.from(panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((element) => element.getAttribute('aria-hidden') !== 'true');
      if (controls.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [book, zoomed, onClose]);

  if (!book) return null;

  const hardCopyEnabled = hasHardCopyOption(book);
  const hardCopyInStock = isHardCopyInStock(book, 1);
  const hardCopyStockCount =
    hardCopyEnabled && typeof book.hardCopyStock === 'number' && Number.isFinite(book.hardCopyStock)
      ? Math.max(0, book.hardCopyStock)
      : null;
  const hardCopyLowStock =
    hardCopyEnabled && hardCopyInStock && hardCopyStockCount !== null && hardCopyStockCount <= 5;

  const activeEdition: OrderEdition =
    edition === 'hard_copy' && hardCopyEnabled ? 'hard_copy' : 'digital';
  const unitPriceUgx = getEditionUnitPriceUgx(book, activeEdition);
  const isSelectedUnavailable = activeEdition === 'hard_copy' && !hardCopyInStock;

  const maxQty =
    activeEdition === 'hard_copy'
      ? hardCopyStockCount !== null
        ? Math.min(10, Math.max(1, hardCopyStockCount))
        : 10
      : 10;
  const safeQty = Math.min(quantity, maxQty);
  const totalSelectedUgx = unitPriceUgx * safeQty;

  const hasDiscount =
    activeEdition === 'digital' &&
    typeof book.compareAtPriceUgx === 'number' &&
    book.compareAtPriceUgx > book.priceUgx;
  const discountPct = hasDiscount
    ? Math.round(((book.compareAtPriceUgx! - book.priceUgx) / book.compareAtPriceUgx!) * 100)
    : 0;
  const savingsUgx = hasDiscount ? book.compareAtPriceUgx! - book.priceUgx : 0;
  const secondaryCurrency: CurrencyCode = currency === 'UGX' ? 'USD' : 'UGX';

  const relatedBooks = allBooks.filter((b) => b.id !== book.id).slice(0, 4);

  // Real reviews win over seeded marketing numbers once they exist
  const displayRating = reviewSummary.total > 0 ? reviewSummary.averageRating : book.rating;
  const displayCount = reviewSummary.total > 0 ? reviewSummary.total : book.reviewCount;
  const ratingBuckets: Array<'5' | '4' | '3' | '2' | '1'> = ['5', '4', '3', '2', '1'];

  const handleReviewSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (reviewSubmitting) return;
    setReviewFeedback(null);

    const name = reviewForm.name.trim();
    const email = reviewForm.email.trim();
    const comment = reviewForm.comment.trim();

    if (name.length < 2) {
      setReviewFeedback({ type: 'error', message: 'Please enter your name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setReviewFeedback({ type: 'error', message: 'Enter the email address you used at checkout.' });
      return;
    }
    if (comment.length < 10) {
      setReviewFeedback({ type: 'error', message: 'Please write at least 10 characters.' });
      return;
    }

    setReviewSubmitting(true);
    try {
      const result = await submitBookReview({
        bookId: book.id,
        name,
        email,
        rating: reviewForm.rating,
        title: reviewForm.title.trim() || undefined,
        comment,
        txRef: reviewForm.txRef.trim() || undefined,
      });
      setReviewFeedback({ type: 'success', message: result.message });
      setReviewForm((prev) => ({ ...prev, txRef: '', title: '', comment: '' }));
      try {
        localStorage.setItem('wbs_reviewer', JSON.stringify({ name, email }));
      } catch {
        // ignore storage failures
      }
      if (result.status === 'published') {
        const data = await fetchBookReviews(book.id);
        setReviews(data.reviews);
        setReviewSummary(data.summary);
        setShowReviewForm(false);
        onReviewPublished?.();
      }
    } catch (err) {
      setReviewFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not submit your review right now.',
      });
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-brand-primary-deep/72 backdrop-blur-sm sm:p-4 lg:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-detail-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="book-detail-panel relative w-full max-w-[1260px] bg-white sm:rounded-md shadow-2xl border border-[#DCE1E8] overflow-hidden my-auto flex flex-col max-h-[100dvh] sm:max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Breadcrumb Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[#E6E9EF] bg-white/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex items-center gap-2 text-xs text-muted min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 font-semibold text-heading hover:text-brand-accent-dark transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to store</span>
            </button>
            <ChevronRight className="h-3.5 w-3.5 text-[#CBD5E1] shrink-0 hidden sm:inline" />
            {onCategoryClick ? (
              <button
                type="button"
                onClick={() => {
                  onCategoryClick(book.category);
                  onClose();
                }}
                className="hidden sm:inline truncate hover:text-heading hover:underline cursor-pointer"
              >
                {book.category}
              </button>
            ) : (
              <span className="hidden sm:inline truncate">{book.category}</span>
            )}
            <ChevronRight className="h-3.5 w-3.5 text-[#CBD5E1] shrink-0 hidden md:inline" />
            <span className="hidden md:inline truncate text-muted/70">{book.title}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#DCE1E8] text-heading hover:bg-[#F7F8FA] hover:border-brand-primary transition-colors shrink-0 cursor-pointer"
            aria-label="Close book details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable 3-Column Amazon-style Product Content */}
        <div className="overflow-y-auto flex-1">
          <div className="book-detail-layout grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-9 p-5 sm:p-7 lg:p-9 items-start">
            {/* Column 1: Cover Gallery + Look Inside */}
            <div className="lg:col-span-4 flex flex-col items-center">
              <div className="book-detail-gallery relative w-full bg-[#F1F2F4] bg-archival-grid border border-[#E6E9EF] rounded-md p-6 sm:p-8 flex flex-col items-center justify-center">
                <button
                  type="button"
                  onClick={() => setZoomed(true)}
                  className="group relative w-56 sm:w-64 lg:w-full max-w-[270px] aspect-[3/4] book-edition-shadow-lg overflow-hidden rounded-[2px] cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
                  aria-label={`Enlarge cover of ${book.title}`}
                >
                  <BookCover book={book} className="h-full w-full" />
                </button>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('preview');
                      document.getElementById('pdp-tabs-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-heading hover:text-brand-accent-dark transition-colors cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-brand-accent-dark" />
                    <span>Look Inside</span>
                  </button>
                  <span aria-hidden="true" className="text-[#CBD5E1]">|</span>
                  <button
                    type="button"
                    onClick={() => setZoomed(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-heading transition-colors cursor-pointer"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Enlarge cover</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 w-full flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
                <span className="tabular-nums">{book.pages} pages</span>
                <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                <span>{book.language}</span>
                <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                <span className="tabular-nums">{book.publishedYear}</span>
              </div>
            </div>

            {/* Column 2: Title, Ratings, Edition Options, Description & Specs */}
            <div className="lg:col-span-5 flex flex-col min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>{book.category}</span>
                {book.isOwnPublication && (
                  <>
                    <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                    <span className="text-brand-accent-dark font-semibold">Wisdom Original</span>
                  </>
                )}
              </div>

              <h1
                id="book-detail-title"
                className="mt-2 font-serif text-3xl sm:text-[36px] font-semibold text-heading leading-[1.12] tracking-[-0.015em] text-balance"
              >
                {book.title}
              </h1>
              {book.subtitle && (
                <p className="mt-2 text-[14.5px] text-muted leading-relaxed">
                  {book.subtitle}
                </p>
              )}

              <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-body">
                <span>
                  by{' '}
                  {onAuthorClick ? (
                    <button
                      type="button"
                      onClick={() => {
                        onAuthorClick(book.author);
                        onClose();
                      }}
                      className="font-semibold text-heading hover:text-brand-accent-dark hover:underline cursor-pointer"
                    >
                      {book.author}
                    </button>
                  ) : (
                    <strong className="font-semibold text-heading">{book.author}</strong>
                  )}
                </span>
                <span aria-hidden="true" className="text-[#CBD5E1]">|</span>
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById('pdp-reviews')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="inline-flex items-center gap-1.5 tabular-nums text-xs text-muted hover:text-heading transition-colors cursor-pointer"
                  aria-label={`Rated ${displayRating.toFixed(1)} out of 5 from ${displayCount} reader reviews`}
                >
                  <span className="flex items-center gap-0.5 text-brand-accent">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${
                          i < Math.round(displayRating) ? 'fill-current' : 'text-[#DCE1E8]'
                        }`}
                      />
                    ))}
                  </span>
                  <span className="font-semibold text-heading">{displayRating.toFixed(1)}</span>
                  <span>
                    {displayCount > 0 ? `(${displayCount} reader reviews)` : '(No reviews yet)'}
                  </span>
                </button>
              </div>

              <div className="mt-4 pt-4 border-t border-[#E6E9EF]">
                <p className="text-xs font-semibold text-heading mb-2.5">
                  Select Format & Availability
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Book edition">
                  {/* Digital PDF Tile */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={activeEdition === 'digital'}
                    onClick={() => {
                      setEdition('digital');
                      setQuantity(1);
                    }}
                    className={`rounded-md border p-3.5 text-left transition-all cursor-pointer ${
                      activeEdition === 'digital'
                        ? 'border-brand-primary bg-[#F7F8FA] ring-1 ring-brand-primary'
                        : 'border-[#DCE1E8] bg-white hover:border-brand-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-heading">
                        <FileText
                          className={`h-3.5 w-3.5 ${
                            activeEdition === 'digital' ? 'text-brand-accent-dark' : 'text-muted'
                          }`}
                        />
                        Digital PDF
                      </span>
                      {hasDiscount && (
                        <span className="text-[11px] font-semibold text-brand-accent-dark tabular-nums">
                          -{discountPct}%
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 font-mono text-[15px] font-semibold text-heading tabular-nums">
                      {formatMoney(book.priceUgx, currency, ugxPerUsd)}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#166534]">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      Instant download
                    </p>
                  </button>

                  {/* Hard Copy Tile */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={activeEdition === 'hard_copy'}
                    disabled={!hardCopyEnabled}
                    onClick={() => {
                      if (!hardCopyEnabled) return;
                      setEdition('hard_copy');
                      setQuantity(1);
                    }}
                    className={`rounded-md border p-3.5 text-left transition-all ${
                      !hardCopyEnabled
                        ? 'border-dashed border-[#CBD5E1] bg-[#F8FAFC] cursor-not-allowed'
                        : activeEdition === 'hard_copy'
                          ? 'border-brand-primary bg-[#F7F8FA] ring-1 ring-brand-primary cursor-pointer'
                          : 'border-[#DCE1E8] bg-white hover:border-brand-primary/50 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-heading">
                      <Package
                        className={`h-3.5 w-3.5 ${
                          !hardCopyEnabled
                            ? 'text-muted/60'
                            : activeEdition === 'hard_copy'
                              ? 'text-brand-accent-dark'
                              : 'text-muted'
                        }`}
                      />
                      <span className={!hardCopyEnabled ? 'text-muted' : ''}>
                        Hard Copy (Print)
                      </span>
                    </div>

                    {hardCopyEnabled ? (
                      <>
                        <p className="mt-1.5 font-mono text-[15px] font-semibold text-heading tabular-nums">
                          {formatMoney(book.hardCopyPriceUgx!, currency, ugxPerUsd)}
                        </p>
                        <p
                          className={`mt-1 inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
                            !hardCopyInStock
                              ? 'text-[#B91C1C]'
                              : hardCopyLowStock
                                ? 'text-[#9A5B06]'
                                : 'text-[#166534]'
                          }`}
                        >
                          {!hardCopyInStock ? (
                            <>
                              <XCircle className="h-3 w-3 shrink-0" />
                              Out of stock
                            </>
                          ) : hardCopyLowStock ? (
                            <>
                              <AlertCircle className="h-3 w-3 shrink-0" />
                              Only {hardCopyStockCount} left
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              {hardCopyStockCount !== null
                                ? `In stock (${hardCopyStockCount})`
                                : 'In stock'}
                            </>
                          )}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-1.5 text-[13px] font-medium text-muted">
                          Not available
                        </p>
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted">
                          <XCircle className="h-3 w-3 shrink-0 text-muted/60" />
                          Digital PDF only
                        </p>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Overview & Look Inside Tabs */}
              <div id="pdp-tabs-anchor" className="mt-6 flex items-center gap-6 border-b border-[#E6E9EF]">
                <button
                  type="button"
                  onClick={() => setTab('overview')}
                  className={`relative pb-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === 'overview'
                      ? 'text-heading'
                      : 'text-muted hover:text-heading'
                  }`}
                >
                  About this book
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-[-1px] h-[2px] bg-brand-accent transition-transform duration-200 origin-left ${
                      tab === 'overview' ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setTab('preview')}
                  className={`relative pb-2.5 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === 'preview'
                      ? 'text-heading'
                      : 'text-muted hover:text-heading'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Read Excerpt
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-[-1px] h-[2px] bg-brand-accent transition-transform duration-200 origin-left ${
                      tab === 'preview' ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="mt-4">
                {tab === 'overview' ? (
                  <div className="space-y-4 text-[14px] leading-[1.68] text-body">
                    <p>{book.description}</p>
                    {book.summary && (
                      <p className="font-serif text-[17px] italic text-muted leading-relaxed border-t border-[#F0F2F5] pt-3">
                        {book.summary}
                      </p>
                    )}

                    <div className="pt-4 border-t border-[#E6E9EF]">
                      <h3 className="text-xs font-semibold text-heading mb-3">
                        Product details
                      </h3>
                      <dl className="grid grid-cols-2 gap-x-5 gap-y-3 text-xs">
                        <div>
                          <dt className="text-muted">Length</dt>
                          <dd className="mt-0.5 font-medium text-heading tabular-nums">
                            {book.pages} pages
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted">Language</dt>
                          <dd className="mt-0.5 font-medium text-heading">{book.language}</dd>
                        </div>
                        <div>
                          <dt className="text-muted">Publication year</dt>
                          <dd className="mt-0.5 font-medium text-heading tabular-nums">
                            {book.publishedYear}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted">Publisher</dt>
                          <dd className="mt-0.5 font-medium text-heading">
                            {book.isOwnPublication ? 'Wisdom Book Store' : book.author}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted">Hard copy status</dt>
                          <dd className="mt-0.5 font-medium text-heading">
                            {hardCopyEnabled
                              ? hardCopyInStock
                                ? hardCopyStockCount !== null
                                  ? `Available (${hardCopyStockCount} in stock)`
                                  : 'Available'
                                : 'Out of stock'
                              : 'Not available (PDF only)'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted">ISBN</dt>
                          <dd className="mt-0.5 font-mono text-heading">
                            {book.isbn || 'Issued on print/order'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md bg-[#F7F8FA] border border-[#E6E9EF] p-5 sm:p-6">
                    <p className="text-[11px] font-semibold text-brand-accent-dark mb-3">
                      Preview Excerpt
                    </p>
                    <div className="font-serif text-[17px] leading-[1.78] text-body whitespace-pre-line">
                      {book.previewExcerpt}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Column 3: Sticky Buy Box */}
            <aside className="book-detail-purchase lg:col-span-3 lg:sticky lg:top-6">
              <div className="book-detail-purchase__card rounded-md border border-[#DCE1E8] bg-white p-5 sm:p-6 space-y-4">
                <div>
                  <p className="text-xs font-medium text-muted">
                    {activeEdition === 'hard_copy' ? 'Hard Copy (Print)' : 'Digital PDF Edition'}
                  </p>
                  <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
                    <span className="font-mono text-[26px] font-bold text-heading tabular-nums tracking-tight leading-none">
                      {formatMoney(unitPriceUgx, currency, ugxPerUsd)}
                    </span>
                    {hasDiscount && (
                      <span className="font-mono text-xs text-muted/70 line-through tabular-nums">
                        {formatMoney(book.compareAtPriceUgx!, currency, ugxPerUsd)}
                      </span>
                    )}
                  </div>
                  {hasDiscount && (
                    <p className="mt-1.5 text-xs font-medium text-brand-accent-dark tabular-nums">
                      You save {formatMoney(savingsUgx, currency, ugxPerUsd)} ({discountPct}% off)
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted tabular-nums">
                    Approx. {formatMoney(unitPriceUgx, secondaryCurrency, ugxPerUsd)}
                  </p>
                </div>

                {/* Explicit Stock Status Line (semantic green/amber/red preserved) */}
                <div className="pt-3 border-t border-[#EBEEF3]">
                  {activeEdition === 'digital' ? (
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#166534]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>In Stock — Instant PDF</span>
                    </p>
                  ) : isSelectedUnavailable ? (
                    <div className="space-y-2">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-[#B91C1C]">
                        <XCircle className="h-4 w-4 shrink-0" />
                        <span>Currently out of stock</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setEdition('digital')}
                        className="text-xs font-semibold text-heading underline underline-offset-2 hover:text-brand-accent-dark cursor-pointer"
                      >
                        Switch to Digital PDF instead
                      </button>
                    </div>
                  ) : hardCopyLowStock ? (
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#9A5B06] tabular-nums">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Only {hardCopyStockCount} left in stock</span>
                    </p>
                  ) : (
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-[#166534] tabular-nums">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        In Stock
                        {hardCopyStockCount !== null ? ` (${hardCopyStockCount} ready)` : ''}
                      </span>
                    </p>
                  )}

                  <div className="mt-3 space-y-2 text-xs text-body leading-relaxed">
                    {activeEdition === 'hard_copy' ? (
                      <>
                        <p className="flex items-start gap-2">
                          <Store className="h-3.5 w-3.5 text-brand-accent-dark shrink-0 mt-0.5" />
                          <span>Free pickup in Kampala</span>
                        </p>
                        <p className="flex items-start gap-2">
                          <Truck className="h-3.5 w-3.5 text-brand-accent-dark shrink-0 mt-0.5" />
                          <span>
                            {hardCopyDeliveryFeeUgx > 0
                              ? `Delivery available (${formatMoney(hardCopyDeliveryFeeUgx, currency, ugxPerUsd)})`
                              : 'Arranged delivery across Uganda'}
                          </span>
                        </p>
                      </>
                    ) : (
                      <p className="flex items-start gap-2">
                        <FileText className="h-3.5 w-3.5 text-brand-accent-dark shrink-0 mt-0.5" />
                        <span>
                          Private {linkExpiryHours}h PDF download link delivered immediately after payment.
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {!isSelectedUnavailable && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <label htmlFor="pdp-qty" className="text-xs font-medium text-body">
                      Quantity
                    </label>
                    <select
                      id="pdp-qty"
                      value={safeQty}
                      onChange={(e) => setQuantity(Number(e.target.value))}
                      className="rounded-md border border-[#DCE1E8] bg-[#F7F8FA] px-3 py-1.5 text-sm font-medium text-heading tabular-nums focus:outline-none focus:border-brand-primary"
                    >
                      {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {safeQty > 1 && !isSelectedUnavailable && (
                  <div className="flex items-center justify-between text-xs text-muted tabular-nums">
                    <span>Subtotal ({safeQty})</span>
                    <span className="font-semibold text-heading">
                      {formatMoney(totalSelectedUgx, currency, ugxPerUsd)}
                    </span>
                  </div>
                )}

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isSelectedUnavailable}
                    onClick={() => {
                      onAddToCart(book, activeEdition, safeQty);
                      onClose();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-brand-primary px-4 py-3 text-sm font-semibold text-on-dark hover:bg-brand-primary-hover active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <ShoppingCart className="h-4 w-4 text-brand-accent-light" />
                    <span>Add to Cart</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSelectedUnavailable}
                    onClick={() => onBuyNow(book, activeEdition, safeQty)}
                    className="w-full inline-flex items-center justify-center rounded-md bg-brand-accent px-4 py-3 text-sm font-semibold text-brand-primary-deep hover:bg-brand-accent-light active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    {isSelectedUnavailable
                      ? 'Unavailable'
                      : activeEdition === 'hard_copy'
                        ? 'Order Hard Copy Now'
                        : 'Buy Now'}
                  </button>
                </div>

                <div className="pt-3 border-t border-[#EBEEF3] space-y-2 text-[11.5px] text-muted">
                  <p className="flex items-center justify-between gap-2">
                    <span>Sold by</span>
                    <span className="font-medium text-heading">Wisdom Book Store</span>
                  </p>
                  <p className="flex items-center justify-between gap-2">
                    <span>Hard copy</span>
                    <span className="font-medium text-heading">
                      {hardCopyEnabled
                        ? hardCopyInStock
                          ? 'Available'
                          : 'Out of stock'
                        : 'PDF only'}
                    </span>
                  </p>
                  <p className="flex items-start gap-2 pt-1.5 leading-relaxed">
                    <Lock className="h-3.5 w-3.5 text-brand-accent-dark shrink-0 mt-0.5" />
                    <span>Secure checkout: MTN MoMo, Airtel Money, Visa & Mastercard.</span>
                  </p>
                  <p className="flex items-start gap-2 leading-relaxed">
                    <ShieldCheck className="h-3.5 w-3.5 text-brand-accent-dark shrink-0 mt-0.5" />
                    <span>Server-verified payment via Flutterwave.</span>
                  </p>
                </div>
              </div>
            </aside>
          </div>


          {/* Reader Reviews */}
          <section
            id="pdp-reviews"
            className="border-t border-[#E6E9EF] px-5 sm:px-7 lg:px-9 py-8 scroll-mt-20"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-brand-accent-dark">Reader Reviews</p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-heading">
                  What readers say about this book
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowReviewForm((open) => !open);
                  setReviewFeedback(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE1E8] px-3.5 py-2 text-xs font-semibold text-heading hover:border-brand-primary hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                aria-expanded={showReviewForm}
                aria-controls="pdp-review-form"
              >
                <Star className="h-3.5 w-3.5 text-brand-accent-dark" />
                <span>{showReviewForm ? 'Cancel review' : 'Write a review'}</span>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Rating summary */}
              <div className="lg:col-span-4">
                <div className="rounded-md border border-[#E6E9EF] bg-[#F7F8FA] p-5">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-4xl font-bold text-heading tabular-nums">
                      {reviewSummary.total > 0 ? reviewSummary.averageRating.toFixed(1) : '—'}
                    </span>
                    <span className="text-xs text-muted">out of 5</span>
                  </div>
                  <div
                    className="mt-1.5 flex items-center gap-0.5 text-brand-accent"
                    role="img"
                    aria-label={`Average rating ${reviewSummary.total > 0 ? reviewSummary.averageRating.toFixed(1) : 0} out of 5`}
                  >
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${
                          i < Math.round(reviewSummary.averageRating) ? 'fill-current' : 'text-[#DCE1E8]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-muted tabular-nums">
                    {reviewSummary.total > 0
                      ? `${reviewSummary.total} published ${reviewSummary.total === 1 ? 'review' : 'reviews'}`
                      : 'No published reviews yet'}
                  </p>

                  <div className="mt-4 space-y-1.5">
                    {ratingBuckets.map((bucket) => {
                      const count = reviewSummary.distribution[bucket] || 0;
                      const pct =
                        reviewSummary.total > 0 ? Math.round((count / reviewSummary.total) * 100) : 0;
                      return (
                        <div
                          key={bucket}
                          className="flex items-center gap-2 text-[11px] text-muted tabular-nums"
                        >
                          <span className="w-6 shrink-0">{bucket}★</span>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E2E6EC]">
                            <span
                              className="block h-full rounded-full bg-brand-accent transition-[width] duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                          <span className="w-5 shrink-0 text-right">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Form and list */}
              <div className="lg:col-span-8 space-y-4">
                {showReviewForm && (
                  <form
                    id="pdp-review-form"
                    onSubmit={handleReviewSubmit}
                    className="rounded-md border border-[#DCE1E8] bg-white p-4 sm:p-5 space-y-3.5"
                  >
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-heading">
                        Share your thoughts
                      </h3>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                        Reviews from buyers are published immediately. Use the email and order
                        reference from your receipt and we will mark it as a verified purchase.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="rv-name" className="text-[11px] font-semibold text-body">
                          Your name
                        </label>
                        <input
                          id="rv-name"
                          required
                          value={reviewForm.name}
                          onChange={(e) => setReviewForm({ ...reviewForm, name: e.target.value })}
                          placeholder="e.g. Grace N."
                          className="mt-1 w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-heading focus:outline-none focus:border-brand-primary"
                        />
                      </div>
                      <div>
                        <label htmlFor="rv-email" className="text-[11px] font-semibold text-body">
                          Email used at checkout
                        </label>
                        <input
                          id="rv-email"
                          type="email"
                          required
                          value={reviewForm.email}
                          onChange={(e) => setReviewForm({ ...reviewForm, email: e.target.value })}
                          placeholder="you@example.com"
                          className="mt-1 w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-heading focus:outline-none focus:border-brand-primary"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="rv-txref" className="text-[11px] font-semibold text-body">
                        Order reference <span className="font-normal text-muted">(optional)</span>
                      </label>
                      <input
                        id="rv-txref"
                        value={reviewForm.txRef}
                        onChange={(e) => setReviewForm({ ...reviewForm, txRef: e.target.value })}
                        placeholder="e.g. WBS-8F3K2L"
                        className="mt-1 w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-heading uppercase focus:outline-none focus:border-brand-primary"
                      />
                    </div>

                    <div>
                      <span className="text-[11px] font-semibold text-body">Your rating</span>
                      <div className="mt-1 flex items-center gap-1" role="group" aria-label="Star rating">
                        {[1, 2, 3, 4, 5].map((value) => {
                          const active = value <= (reviewHover || reviewForm.rating);
                          return (
                            <button
                              key={value}
                              type="button"
                              onMouseEnter={() => setReviewHover(value)}
                              onMouseLeave={() => setReviewHover(0)}
                              onFocus={() => setReviewHover(value)}
                              onBlur={() => setReviewHover(0)}
                              onClick={() => setReviewForm({ ...reviewForm, rating: value })}
                              aria-pressed={reviewForm.rating === value}
                              aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                              className="p-0.5 text-brand-accent cursor-pointer"
                            >
                              <Star className={`h-6 w-6 ${active ? 'fill-current' : 'text-[#DCE1E8]'}`} />
                            </button>
                          );
                        })}
                        <span className="ml-2 text-xs font-semibold text-heading tabular-nums">
                          {reviewForm.rating}.0
                        </span>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="rv-title" className="text-[11px] font-semibold text-body">
                        Headline <span className="font-normal text-muted">(optional)</span>
                      </label>
                      <input
                        id="rv-title"
                        value={reviewForm.title}
                        onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                        placeholder="Sum up your experience"
                        maxLength={90}
                        className="mt-1 w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-heading focus:outline-none focus:border-brand-primary"
                      />
                    </div>

                    <div>
                      <label htmlFor="rv-comment" className="text-[11px] font-semibold text-body">
                        Your review
                      </label>
                      <textarea
                        id="rv-comment"
                        required
                        rows={4}
                        value={reviewForm.comment}
                        onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                        placeholder="What did you think of the content, the writing, the delivery?"
                        maxLength={1500}
                        className="mt-1 w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-heading leading-relaxed focus:outline-none focus:border-brand-primary"
                      />
                      <p className="mt-1 text-[11px] text-muted tabular-nums">
                        {reviewForm.comment.trim().length}/1500 characters
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={reviewSubmitting}
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-brand-primary px-4 py-2.5 text-sm font-semibold text-on-dark hover:bg-brand-primary-hover disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {reviewSubmitting ? 'Submitting...' : 'Submit review'}
                    </button>
                  </form>
                )}

                {reviewFeedback && (
                  <p
                    role="status"
                    className={`flex items-start gap-2 rounded-md border px-3.5 py-2.5 text-xs leading-relaxed ${
                      reviewFeedback.type === 'success'
                        ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                        : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                    }`}
                  >
                    {reviewFeedback.type === 'success' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    )}
                    <span>{reviewFeedback.message}</span>
                  </p>
                )}

                {reviewsLoading ? (
                  <p className="rounded-md border border-[#E6E9EF] bg-white px-4 py-6 text-center text-xs text-muted">
                    Loading reader reviews...
                  </p>
                ) : reviewsError ? (
                  <p className="rounded-md border border-[#E6E9EF] bg-white px-4 py-6 text-center text-xs text-muted">
                    {reviewsError}
                  </p>
                ) : reviews.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[#DCE1E8] bg-white px-4 py-8 text-center">
                    <UserRound className="mx-auto h-5 w-5 text-[#CBD5E1]" />
                    <p className="mt-2 font-serif text-[17px] font-semibold text-heading">
                      No reviews yet
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Be the first to tell other readers what you thought of this book.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {reviews.map((review) => {
                      const initials = review.authorName
                        .split(' ')
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part) => part.charAt(0).toUpperCase())
                        .join('');
                      return (
                        <article
                          key={review.id}
                          className="rounded-md border border-[#E6E9EF] bg-white p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1F2F4] text-[11px] font-semibold text-heading">
                                {initials || 'R'}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-heading">
                                  {review.authorName}
                                </p>
                                <p className="text-[11px] text-muted tabular-nums">
                                  {formatReviewDate(review.createdAt)}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span
                                className="flex items-center gap-0.5 text-brand-accent"
                                role="img"
                                aria-label={`${review.rating} out of 5 stars`}
                              >
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`h-3 w-3 ${i < review.rating ? 'fill-current' : 'text-[#DCE1E8]'}`}
                                  />
                                ))}
                              </span>
                              {review.verifiedPurchase && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-semibold text-[#166534]">
                                  <ThumbsUp className="h-2.5 w-2.5" />
                                  Verified purchase
                                </span>
                              )}
                            </div>
                          </div>
                          {review.title && (
                            <p className="mt-2.5 font-serif text-[15px] font-semibold text-heading">
                              {review.title}
                            </p>
                          )}
                          <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-body">
                            {review.comment}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {relatedBooks.length > 0 && onSelectBook && (
            <section className="border-t border-[#E6E9EF] bg-[#F7F8FA] px-5 sm:px-7 lg:px-9 py-7">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-serif text-2xl font-semibold text-heading">
                  More Books You May Like
                </h2>
                <span className="text-xs text-muted tabular-nums">
                  {relatedBooks.length} more {relatedBooks.length === 1 ? 'title' : 'titles'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {relatedBooks.slice(0, 3).map((item) => {
                  const itemHasHardCopy = hasHardCopyOption(item);
                  const itemHcInStock = isHardCopyInStock(item, 1);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectBook(item)}
                      className="flex items-center gap-3.5 rounded-md border border-[#E6E9EF] bg-white p-3 text-left hover:border-brand-primary/40 hover:shadow-sm transition-all cursor-pointer group"
                    >
                      <div className="h-20 w-16 shrink-0 rounded-[2px] overflow-hidden book-edition-shadow">
                        <BookCover book={item} className="h-full w-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-[16px] font-semibold text-heading leading-snug line-clamp-2 group-hover:text-brand-accent-dark transition-colors">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-muted truncate">{item.author}</p>
                        <div className="mt-1.5 flex items-center gap-2 text-xs">
                          <span className="font-semibold text-heading tabular-nums">
                            {formatMoney(item.priceUgx, currency, ugxPerUsd)}
                          </span>
                          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          <span className="text-[11px] text-muted truncate">
                            {itemHasHardCopy
                              ? itemHcInStock
                                ? 'Hard copy in stock'
                                : 'HC out of stock'
                              : 'PDF only'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Cover Zoom Lightbox */}
      {zoomed && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 cursor-zoom-out"
          onClick={(e) => {
            e.stopPropagation();
            setZoomed(false);
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
            }}
            aria-label="Close enlarged cover"
            className="fixed right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-md bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
          >
            <Minimize2 className="h-5 w-5" />
          </button>
          <img
            src={book.coverUrl}
            alt={book.title}
            loading="lazy"
            decoding="async"
            className="max-h-[90vh] max-w-[92vw] object-contain rounded-sm shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

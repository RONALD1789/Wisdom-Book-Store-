import { useEffect, useState } from 'react';
import { BookOpen, FileText, ShieldCheck, ShoppingBag, Star, X } from 'lucide-react';
import { formatMoney } from '../lib/currency.ts';
import type { Book, CurrencyCode } from '../types.ts';
import { BookCover } from './BookCover.tsx';

interface BookDetailModalProps {
  book: Book | null;
  currency: CurrencyCode;
  ugxPerUsd: number;
  linkExpiryHours: number;
  onClose: () => void;
  onAddToCart: (book: Book) => void;
  onBuyNow: (book: Book) => void;
}

export function BookDetailModal({
  book,
  currency,
  ugxPerUsd,
  linkExpiryHours,
  onClose,
  onAddToCart,
  onBuyNow,
}: BookDetailModalProps) {
  const [tab, setTab] = useState<'overview' | 'preview'>('overview');

  useEffect(() => {
    setTab('overview');
  }, [book?.id]);

  if (!book) return null;

  const hasDiscount =
    typeof book.compareAtPriceUgx === 'number' && book.compareAtPriceUgx > book.priceUgx;
  const secondaryCurrency: CurrencyCode = currency === 'UGX' ? 'USD' : 'UGX';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071528]/72 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-detail-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl rounded-sm bg-white shadow-2xl border border-[#DCE1E8] overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-sm bg-white/95 border border-[#DCE1E8] text-[#0B1F3A] hover:bg-[#F7F8FA] hover:border-[#0B1F3A] transition-colors cursor-pointer"
          aria-label="Close book details"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 overflow-y-auto">
          {/* Left: Archival Mat Cover Presentation */}
          <div className="md:col-span-5 bg-[#F1F2F4] bg-archival-grid p-8 sm:p-10 lg:p-12 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-[#E2E6EC]">
            <div className="w-56 sm:w-64 aspect-[3/4] book-edition-shadow-lg overflow-hidden">
              <BookCover book={book} className="h-full w-full" />
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#526074]">
              <FileText className="h-3.5 w-3.5 text-[#9E7426]" />
              <span>{book.format}</span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="tabular-nums">{book.pages} pages</span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span>{book.language}</span>
            </div>
          </div>

          {/* Right: Editorial Details & Purchase Column */}
          <div className="md:col-span-7 p-6 sm:p-9 lg:p-10 flex flex-col">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
              <span>{book.category}</span>
              {book.isOwnPublication && (
                <>
                  <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                  <span className="text-[#9E7426]">Wisdom Original</span>
                </>
              )}
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="tabular-nums">{book.publishedYear}</span>
            </div>

            <h2
              id="book-detail-title"
              className="mt-2.5 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A] leading-[1.12] tracking-[-0.015em] pr-10 text-balance"
            >
              {book.title}
            </h2>
            {book.subtitle && (
              <p className="mt-2 text-sm text-[#526074] leading-relaxed">{book.subtitle}</p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-[#334155]">
              <span>
                By <strong className="font-semibold text-[#0B1F3A]">{book.author}</strong>
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1]">|</span>
              <span className="inline-flex items-center gap-1.5 tabular-nums text-xs font-medium text-[#526074]">
                <Star className="h-3.5 w-3.5 fill-[#C6973F] text-[#C6973F]" />
                <span className="font-semibold text-[#0B1F3A]">{book.rating.toFixed(1)}</span>
                <span>({book.reviewCount} reviews)</span>
              </span>
            </div>

            {/* Pricing Block */}
            <div className="mt-6 py-4 border-y border-[#E6E9EF] flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-2xl font-semibold text-[#0B1F3A] tabular-nums tracking-tight">
                  {formatMoney(book.priceUgx, currency, ugxPerUsd)}
                </span>
                {hasDiscount && (
                  <span className="font-mono text-sm text-[#94A3B8] line-through tabular-nums">
                    {formatMoney(book.compareAtPriceUgx!, currency, ugxPerUsd)}
                  </span>
                )}
              </div>
              <span className="text-xs text-[#64748B] tabular-nums">
                Approx. {formatMoney(book.priceUgx, secondaryCurrency, ugxPerUsd)}
              </span>
            </div>

            {/* Tabs */}
            <div className="mt-6 flex items-center gap-7 border-b border-[#E6E9EF]">
              <button
                type="button"
                onClick={() => setTab('overview')}
                className={`relative pb-3 text-xs font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer ${
                  tab === 'overview'
                    ? 'text-[#0B1F3A]'
                    : 'text-[#64748B] hover:text-[#0B1F3A]'
                }`}
              >
                Overview
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#C6973F] transition-transform duration-300 ease-editorial origin-left ${
                    tab === 'overview' ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`relative pb-3 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer ${
                  tab === 'preview'
                    ? 'text-[#0B1F3A]'
                    : 'text-[#64748B] hover:text-[#0B1F3A]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Read Preview
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#C6973F] transition-transform duration-300 ease-editorial origin-left ${
                    tab === 'preview' ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="mt-5 min-h-[150px] flex-1">
              {tab === 'overview' ? (
                <div className="space-y-4 text-sm leading-relaxed text-[#334155]">
                  <p>{book.description}</p>
                  {book.summary && (
                    <p className="font-serif text-base italic text-[#526074] leading-relaxed border-t border-[#F0F2F5] pt-3">
                      {book.summary}
                    </p>
                  )}
                  <div className="pt-3 border-t border-[#F0F2F5] grid grid-cols-2 gap-4 text-xs text-[#526074]">
                    <div>
                      <span className="uppercase tracking-[0.1em] text-[10px] text-[#94A3B8] block">
                        ISBN
                      </span>
                      <span className="mt-0.5 block font-mono text-[#0B1F3A]">
                        {book.isbn || 'Available on purchase'}
                      </span>
                    </div>
                    <div>
                      <span className="uppercase tracking-[0.1em] text-[10px] text-[#94A3B8] block">
                        Instant Delivery
                      </span>
                      <span className="mt-0.5 block text-[#0B1F3A]">
                        Protected PDF ({linkExpiryHours}h link)
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-sm bg-[#F7F8FA] border border-[#E6E9EF] p-6 sm:p-7">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9E7426] mb-3">
                    Excerpt
                  </p>
                  <div className="font-serif text-[17px] leading-[1.8] text-[#1E293B] whitespace-pre-line max-w-[60ch]">
                    {book.previewExcerpt}
                  </div>
                </div>
              )}
            </div>

            {/* Purchase CTAs */}
            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => onBuyNow(book)}
                className="flex-1 rounded-sm bg-[#0B1F3A] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#132D52] active:scale-[0.99] transition-all cursor-pointer"
              >
                Buy Now — Instant PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddToCart(book);
                  onClose();
                }}
                className="inline-flex items-center justify-center gap-2 rounded-sm border border-[#0B1F3A] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#0B1F3A] hover:bg-[#F7F8FA] active:scale-[0.99] transition-all cursor-pointer"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Add to Bag
              </button>
            </div>

            <div className="mt-4 flex items-start gap-2.5 text-xs text-[#64748B] leading-relaxed">
              <ShieldCheck className="h-4 w-4 text-[#9E7426] shrink-0 mt-0.5" />
              <span>
                Verified server-side via Flutterwave (MTN MoMo, Airtel Money, Visa, Mastercard). A private expiring PDF download link is issued immediately after payment.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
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

  if (!book) return null;

  const hasDiscount =
    typeof book.compareAtPriceUgx === 'number' && book.compareAtPriceUgx > book.priceUgx;
  const secondaryCurrency: CurrencyCode = currency === 'UGX' ? 'USD' : 'UGX';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071528]/70 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-detail-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl rounded-lg bg-white shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-md bg-white/90 border border-[#E2E6EC] text-[#0B1F3A] hover:bg-[#F8F9FB] cursor-pointer"
          aria-label="Close book details"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 overflow-y-auto">
          {/* Left: Cover Column */}
          <div className="md:col-span-5 bg-[#F4F5F7] p-6 sm:p-8 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-[#E6E9EF]">
            <div className="w-56 sm:w-64 aspect-[3/4] shadow-xl rounded-sm overflow-hidden">
              <BookCover book={book} className="h-full w-full" />
            </div>
            <div className="mt-5 flex items-center gap-2 text-xs text-[#526074]">
              <FileText className="h-3.5 w-3.5 text-[#9E7426]" />
              <span>{book.format}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{book.pages} pages</span>
              <span aria-hidden="true">·</span>
              <span>{book.language}</span>
            </div>
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#64748B]">
              <span>{book.category}</span>
              {book.isOwnPublication && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#9E7426]">Wisdom Original</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{book.publishedYear}</span>
            </div>

            <h2
              id="book-detail-title"
              className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A] leading-tight pr-8"
            >
              {book.title}
            </h2>
            {book.subtitle && (
              <p className="mt-1.5 text-sm text-[#526074]">{book.subtitle}</p>
            )}

            <div className="mt-3 flex items-center gap-3 text-sm text-[#334155]">
              <span>
                By <strong className="font-semibold text-[#0B1F3A]">{book.author}</strong>
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1]">|</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Star className="h-3.5 w-3.5 fill-[#C6973F] text-[#C6973F]" />
                {book.rating.toFixed(1)} ({book.reviewCount})
              </span>
            </div>

            {/* Pricing Block */}
            <div className="mt-5 py-4 border-y border-[#E6E9EF] flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-bold text-[#0B1F3A] tabular-nums">
                  {formatMoney(book.priceUgx, currency, ugxPerUsd)}
                </span>
                {hasDiscount && (
                  <span className="text-sm text-[#94A3B8] line-through tabular-nums">
                    {formatMoney(book.compareAtPriceUgx!, currency, ugxPerUsd)}
                  </span>
                )}
              </div>
              <span className="text-xs text-[#64748B] tabular-nums">
                Approx. {formatMoney(book.priceUgx, secondaryCurrency, ugxPerUsd)}
              </span>
            </div>

            {/* Tabs: Overview / Chapter Preview */}
            <div className="mt-5 flex items-center gap-6 border-b border-[#E6E9EF]">
              <button
                type="button"
                onClick={() => setTab('overview')}
                className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                  tab === 'overview'
                    ? 'border-[#C6973F] text-[#0B1F3A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0B1F3A]'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`pb-2.5 inline-flex items-center gap-1.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                  tab === 'preview'
                    ? 'border-[#C6973F] text-[#0B1F3A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0B1F3A]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Read Preview
              </button>
            </div>

            <div className="mt-4 min-h-[140px] flex-1">
              {tab === 'overview' ? (
                <div className="space-y-3 text-sm leading-relaxed text-[#334155]">
                  <p>{book.description}</p>
                  <p className="text-[#526074] italic">{book.summary}</p>
                  <div className="pt-2 grid grid-cols-2 gap-3 text-xs text-[#526074]">
                    <div>
                      <span className="text-[#94A3B8] block">ISBN</span>
                      <span className="font-mono text-[#0B1F3A]">{book.isbn || 'Available on purchase'}</span>
                    </div>
                    <div>
                      <span className="text-[#94A3B8] block">Instant Delivery</span>
                      <span className="text-[#0B1F3A]">Protected PDF ({linkExpiryHours}h link)</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-md bg-[#F8F9FB] border border-[#E6E9EF] p-5 text-sm leading-7 text-[#1E293B] whitespace-pre-line font-serif text-[16px]">
                  {book.previewExcerpt}
                </div>
              )}
            </div>

            {/* CTAs */}
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => onBuyNow(book)}
                className="flex-1 rounded-md bg-[#0B1F3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#132D52] transition-colors cursor-pointer"
              >
                Buy Now — Instant PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddToCart(book);
                  onClose();
                }}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-[#0B1F3A] px-5 py-3 text-sm font-semibold text-[#0B1F3A] hover:bg-[#F8F9FB] transition-colors cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4" />
                Add to Cart
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs text-[#64748B]">
              <ShieldCheck className="h-4 w-4 text-[#9E7426] shrink-0" />
              <span>
                Verified server-side via Flutterwave (MTN MoMo, Airtel Money, Visa, Mastercard). Unique expiring PDF link sent to your email.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

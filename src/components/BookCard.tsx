import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  ShoppingBag,
  Star,
  XCircle,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.ts';
import { hasHardCopyOption, isHardCopyInStock } from '../lib/edition.ts';
import type { Book, CurrencyCode } from '../types.ts';
import { BookCover } from './BookCover.tsx';

interface BookCardProps {
  book: Book;
  currency: CurrencyCode;
  ugxPerUsd: number;
  onSelect: (book: Book) => void;
  onAddToCart: (book: Book) => void;
}

export function BookCard({
  book,
  currency,
  ugxPerUsd,
  onSelect,
  onAddToCart,
}: BookCardProps) {
  const hasDiscount =
    typeof book.compareAtPriceUgx === 'number' && book.compareAtPriceUgx > book.priceUgx;
  const discountPct = hasDiscount
    ? Math.round(((book.compareAtPriceUgx! - book.priceUgx) / book.compareAtPriceUgx!) * 100)
    : 0;

  const hardCopyEnabled = hasHardCopyOption(book);
  const hardCopyInStock = isHardCopyInStock(book, 1);
  const hardCopyLowStock =
    hardCopyEnabled &&
    hardCopyInStock &&
    typeof book.hardCopyStock === 'number' &&
    book.hardCopyStock > 0 &&
    book.hardCopyStock <= 5;

  return (
    <article className="group flex flex-col bg-white border border-[#E6E9EF] rounded-md overflow-hidden transition-all duration-200 ease-editorial hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-12px_rgba(11,31,58,0.14)]">
      {/* Gallery mat framing the book edition */}
      <button
        type="button"
        onClick={() => onSelect(book)}
        className="relative flex w-full aspect-[4/5] items-center justify-center bg-[#F1F2F4] bg-archival-grid p-5 sm:p-6 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C6973F]"
        aria-label={`View details for ${book.title}`}
      >
        <div className="h-full w-auto max-w-[84%] aspect-[3/4] rounded-[2px] overflow-hidden book-edition-shadow transition-transform duration-300 ease-editorial group-hover:-translate-y-1">
          <BookCover book={book} className="h-full w-full" />
        </div>
      </button>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.02em] text-[#64748B] truncate">
          <span className="truncate">{book.category}</span>
          {hasDiscount ? (
            <>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="text-[#9E7426] font-semibold shrink-0 tabular-nums">
                Save {discountPct}%
              </span>
            </>
          ) : book.isOwnPublication ? (
            <>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="text-[#9E7426] shrink-0">Original</span>
            </>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onSelect(book)}
          className="mt-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:underline"
        >
          <h3 className="font-serif text-[21px] font-semibold leading-[1.2] tracking-[-0.01em] text-[#0B1F3A] line-clamp-2 min-h-[50px] group-hover:text-[#1E3E6B] transition-colors">
            {book.title}
          </h3>
        </button>

        <p className="mt-1 text-[12.5px] text-[#526074] truncate">
          {book.author} · {book.pages} pages
        </p>

        {/* Rating row (Amazon-style quick confidence signal) */}
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          <div className="flex items-center gap-0.5 text-[#C6973F]" aria-label={`Rated ${book.rating} out of 5`}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Star
                key={i}
                className={`h-3 w-3 ${
                  i < Math.round(book.rating) ? 'fill-current' : 'text-[#DCE1E8]'
                }`}
              />
            ))}
          </div>
          <span className="font-semibold text-[#0B1F3A] tabular-nums">
            {book.rating.toFixed(1)}
          </span>
          <span className="text-[#64748B] tabular-nums">({book.reviewCount})</span>
        </div>

        {/* Explicit Hard Copy & Digital availability status (never color alone) */}
        <div className="mt-3 pt-3 border-t border-[#F0F2F5] space-y-1">
          {hardCopyEnabled ? (
            hardCopyInStock ? (
              <p
                className={`flex items-center gap-1.5 text-[11.5px] font-medium ${
                  hardCopyLowStock ? 'text-[#9A5B06]' : 'text-[#166534]'
                }`}
              >
                {hardCopyLowStock ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate tabular-nums">
                  {hardCopyLowStock
                    ? `Hard copy: only ${book.hardCopyStock} left`
                    : 'Hard copy in stock'}
                </span>
              </p>
            ) : (
              <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#B91C1C]">
                <XCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Hard copy out of stock</span>
              </p>
            )
          ) : (
            <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#526074]">
              <FileText className="h-3.5 w-3.5 shrink-0 text-[#9E7426]" />
              <span className="truncate">Digital PDF only · No hard copy</span>
            </p>
          )}
        </div>

        <div className="mt-auto pt-3.5 flex items-end justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-[15.5px] font-semibold text-[#0B1F3A] tabular-nums">
                {formatMoney(book.priceUgx, currency, ugxPerUsd)}
              </span>
              {hasDiscount && (
                <span className="text-[11px] text-[#94A3B8] line-through tabular-nums">
                  {formatMoney(book.compareAtPriceUgx!, currency, ugxPerUsd)}
                </span>
              )}
            </div>
            <span className="text-[11px] text-[#64748B] truncate tabular-nums">
              {hardCopyEnabled && typeof book.hardCopyPriceUgx === 'number'
                ? `Print: ${formatMoney(book.hardCopyPriceUgx, currency, ugxPerUsd)}`
                : 'Instant PDF delivery'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelect(book)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#DCE1E8] text-[#0B1F3A] hover:border-[#0B1F3A] hover:bg-[#F7F8FA] transition-colors cursor-pointer"
              title="View details & editions"
              aria-label={`View details for ${book.title}`}
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onAddToCart(book)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3 text-xs font-semibold text-white hover:bg-[#132D52] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[#D8AF5E]" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

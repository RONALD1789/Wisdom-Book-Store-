import { Eye, ShoppingBag } from 'lucide-react';
import { formatMoney } from '../lib/currency.ts';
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

  return (
    <article className="group flex flex-col bg-white border border-[#E6E9EF] rounded-md overflow-hidden transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => onSelect(book)}
        className="relative block w-full aspect-[3/4] overflow-hidden cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C6973F]"
        aria-label={`View details for ${book.title}`}
      >
        <BookCover book={book} className="h-full w-full" />
      </button>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] truncate">
          <span className="truncate">{book.category}</span>
          {hasDiscount && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#9E7426] shrink-0">Save {discountPct}%</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(book)}
          className="mt-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:underline"
        >
          <h3 className="font-serif text-[20px] font-semibold leading-snug text-[#0B1F3A] line-clamp-2 group-hover:text-[#1E3E6B] transition-colors">
            {book.title}
          </h3>
        </button>

        <p className="mt-1 text-xs text-[#526074] truncate">
          by {book.author}
          {book.isOwnPublication ? ' · Original Edition' : ''}
        </p>

        <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-[#F0F2F5]">
          <div className="flex flex-col">
            <span className="text-[15px] font-semibold text-[#0B1F3A] tabular-nums">
              {formatMoney(book.priceUgx, currency, ugxPerUsd)}
            </span>
            {hasDiscount ? (
              <span className="text-[11px] text-[#94A3B8] line-through tabular-nums">
                {formatMoney(book.compareAtPriceUgx!, currency, ugxPerUsd)}
              </span>
            ) : (
              <span className="text-[11px] text-[#64748B]">{book.format}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelect(book)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#DCE1E8] text-[#0B1F3A] hover:border-[#0B1F3A] hover:bg-[#F8F9FB] transition-colors cursor-pointer"
              title="Preview & Details"
              aria-label={`Preview ${book.title}`}
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onAddToCart(book)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3 text-xs font-semibold text-white hover:bg-[#132D52] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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

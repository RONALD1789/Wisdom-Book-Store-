import { useState } from 'react';
import { Check, Copy, Tag } from 'lucide-react';
import { formatMoney } from '../lib/currency.ts';
import type { Book, Coupon, CurrencyCode, ExchangeRateState, SiteContent } from '../types.ts';
import { BookCard } from './BookCard.tsx';

interface OffersPageProps {
  books: Book[];
  offers: Omit<Coupon, 'maxUses' | 'usedCount' | 'active'>[];
  siteContent: SiteContent;
  currency: CurrencyCode;
  exchangeRate: ExchangeRateState;
  onSelectBook: (book: Book) => void;
  onAddToCart: (book: Book) => void;
  onApplyOfferCode: (code: string) => void;
}

export function OffersPage({
  books,
  offers,
  siteContent,
  currency,
  exchangeRate,
  onSelectBook,
  onAddToCart,
  onApplyOfferCode,
}: OffersPageProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const discountedBooks = books.filter(
    (b) => typeof b.compareAtPriceUgx === 'number' && b.compareAtPriceUgx > b.priceUgx
  );

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(code);
    onApplyOfferCode(code);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 space-y-14">
      <div className="border-b border-[#E6E9EF] pb-8">
        <p className="text-xs font-semibold text-[#9E7426] tracking-wide">
          {siteContent.offersEyebrow}
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-[#0B1F3A]">
          {siteContent.offersTitle}
        </h1>
        <p className="mt-2 text-sm text-[#526074] max-w-2xl">
          {siteContent.offersSubtitle}
        </p>
      </div>

      {/* Promo Codes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {offers.map((offer) => (
          <div
            key={offer.id}
            className="flex flex-col justify-between rounded-md border border-[#E6E9EF] bg-white p-6"
          >
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9E7426]">
                <Tag className="h-3.5 w-3.5" />
                <span>
                  {offer.discountType === 'percent'
                    ? `${offer.discountValue}% Off`
                    : `${formatMoney(offer.discountValue, currency, exchangeRate.ugxPerUsd)} Off`}
                </span>
              </div>
              <h2 className="mt-2 font-serif text-2xl font-semibold text-[#0B1F3A]">
                {offer.title}
              </h2>
              <p className="mt-2 text-sm text-[#526074]">{offer.description}</p>
              {offer.minOrderUgx > 0 && (
                <p className="mt-2 text-xs text-[#64748B] tabular-nums">
                  Minimum order: {formatMoney(offer.minOrderUgx, currency, exchangeRate.ugxPerUsd)}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleCopy(offer.code)}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#0B1F3A] bg-[#F8F9FB] px-4 py-2.5 font-mono text-sm font-semibold text-[#0B1F3A] hover:bg-[#0B1F3A] hover:text-white transition-colors cursor-pointer"
            >
              {copied === offer.code ? (
                <>
                  <Check className="h-4 w-4 text-[#C6973F]" />
                  Copied {offer.code}
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy {offer.code}
                </>
              )}
            </button>
          </div>
        ))}
      </div>

      {/* Discounted Titles */}
      <section>
        <h2 className="font-serif text-3xl font-semibold text-[#0B1F3A] mb-6">
          Marked-Down Editions
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {discountedBooks.map((book) => (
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
    </div>
  );
}

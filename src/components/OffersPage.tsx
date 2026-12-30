import { useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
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
  onBrowseCatalog?: () => void;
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
  onBrowseCatalog,
}: OffersPageProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const discountedBooks = books.filter(
    (b) => typeof b.compareAtPriceUgx === 'number' && b.compareAtPriceUgx > b.priceUgx
  );

  const handleCopy = async (code: string) => {
    setCopyError(null);
    onApplyOfferCode(code);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(code);
      setCopied(code);
      window.setTimeout(() => setCopied((current) => current === code ? null : current), 2000);
    } catch {
      setCopied(null);
      setCopyError(code);
    }
  };

  return (
    <div className="bg-[#F7F8FA] min-h-[70vh]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-16">
        {/* Header */}
        <div className="border-b border-[#DCE1E8] pb-9 max-w-3xl">
          <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-accent-dark">
            <span className="h-px w-8 bg-brand-accent" aria-hidden="true" />
            <span>{siteContent.offersEyebrow}</span>
          </div>
          <h1 className="mt-3 font-serif text-4xl sm:text-5xl font-semibold text-heading leading-[1.08] tracking-[-0.015em] text-balance">
            {siteContent.offersTitle}
          </h1>
          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-body max-w-2xl">
            {siteContent.offersSubtitle}
          </p>
        </div>

        {/* Bookplate Voucher Grid */}
        {offers.length === 0 ? (
          <div role="status" className="rounded-sm border border-[#E6E9EF] bg-white px-6 py-16 text-center">
            <p className="font-serif text-3xl text-heading">No active promotional codes right now</p>
            <p className="mt-2.5 text-sm text-muted">
              Check back soon for seasonal offers on our digital editions.
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-6 lg:gap-8 ${
              offers.length === 1
                ? 'max-w-lg'
                : offers.length === 2
                  ? 'md:grid-cols-2 max-w-4xl'
                  : 'md:grid-cols-3'
            }`}
          >
            {offers.map((offer, idx) => (
              <article
                key={offer.id}
                className="relative flex flex-col justify-between bg-white border border-[#DCE1E8] p-2 transition-shadow duration-300 hover:shadow-md"
              >
                <div className="flex flex-1 flex-col justify-between border border-brand-accent/45 p-6 sm:p-7">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-accent-dark">
                      <span className="font-mono text-muted/70">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="tabular-nums">
                        {offer.discountType === 'percent'
                          ? `${offer.discountValue}% Off`
                          : `${formatMoney(offer.discountValue, currency, exchangeRate.ugxPerUsd)} Off`}
                      </span>
                    </div>

                    <h2 className="mt-4 font-serif text-2xl sm:text-[26px] font-semibold text-heading leading-snug">
                      {offer.title}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-body">
                      {offer.description}
                    </p>
                    {offer.minOrderUgx > 0 && (
                      <p className="mt-4 pt-3 border-t border-[#F0F2F5] text-xs text-muted tabular-nums">
                        Minimum order:{' '}
                        <span className="font-medium text-heading">
                          {formatMoney(offer.minOrderUgx, currency, exchangeRate.ugxPerUsd)}
                        </span>
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-label={`${copied === offer.code ? 'Copied' : 'Copy'} promotional code ${offer.code}`}
                    onClick={() => handleCopy(offer.code)}
                    className="mt-7 w-full inline-flex items-center justify-center gap-2.5 rounded-sm border border-dashed border-brand-primary/45 bg-[#F7F8FA] px-4 py-3 font-mono text-xs sm:text-sm font-semibold tracking-[0.06em] text-heading hover:border-solid hover:border-brand-primary hover:bg-brand-primary hover:text-on-dark transition-colors cursor-pointer"
                  >
                    {copied === offer.code ? (
                      <>
                        <Check className="h-4 w-4 text-brand-accent-light" />
                        <span>Copied {offer.code}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy {offer.code}</span>
                      </>
                    )}
                  </button>
                  {copyError === offer.code && (
                    <p role="status" className="mt-2 text-center text-xs text-muted">
                      The offer was selected, but automatic copying is unavailable. You can enter {offer.code} manually in your shopping bag.
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Discounted Titles */}
        {discountedBooks.length > 0 ? (
          <section className="pt-4 border-t border-[#DCE1E8]">
            <div className="mb-8 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-accent-dark">
                  Limited Savings
                </p>
                <h2 className="mt-1.5 font-serif text-3xl sm:text-4xl font-semibold text-heading">
                  Marked-Down Editions
                </h2>
              </div>
            </div>
            <div
              className={`grid grid-cols-1 gap-8 lg:gap-10 ${
                discountedBooks.length <= 2
                  ? 'sm:grid-cols-2 max-w-4xl'
                  : 'sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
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
        ) : (
          onBrowseCatalog && (
            <section className="border-t border-[#DCE1E8] pt-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-heading">
                  Apply any voucher code above in your shopping bag
                </h2>
                <p className="mt-1 text-sm text-body">
                  Discounts are verified automatically on our server before you complete payment.
                </p>
              </div>
              <button
                type="button"
                onClick={onBrowseCatalog}
                className="inline-flex items-center gap-2 rounded-sm bg-brand-primary px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-on-dark hover:bg-brand-primary-hover transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
              >
                Explore All Books
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>
          )
        )}
      </div>
    </div>
  );
}

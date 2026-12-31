import { Search, X } from 'lucide-react';
import { hasHardCopyOption, isHardCopyInStock } from '../lib/edition.ts';
import {
  type Book,
  type BookCategory,
  type CurrencyCode,
  type ExchangeRateState,
  type SiteContent,
} from '../types.ts';
import { BookCard } from './BookCard.tsx';

export type FormatFilter = 'all' | 'hard_copy' | 'digital_only';
export type CatalogSort = 'featured' | 'newest' | 'price_asc' | 'price_desc' | 'top_rated';

interface CatalogPageProps {
  books: Book[];
  categories: string[];
  siteContent: SiteContent;
  searchQuery: string;
  selectedCategory: BookCategory | 'All';
  sourceFilter: 'all' | 'original' | 'curated';
  formatFilter: FormatFilter;
  sortBy: CatalogSort;
  currency: CurrencyCode;
  exchangeRate: ExchangeRateState;
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: BookCategory | 'All') => void;
  onSourceChange: (s: 'all' | 'original' | 'curated') => void;
  onFormatChange: (f: FormatFilter) => void;
  onSortChange: (sort: CatalogSort) => void;
  onCurrencyChange: (code: CurrencyCode) => void;
  onSelectBook: (book: Book) => void;
  onAddToCart: (book: Book) => void;
}

export function CatalogPage({
  books,
  categories,
  siteContent,
  searchQuery,
  selectedCategory,
  sourceFilter,
  formatFilter,
  sortBy,
  currency,
  exchangeRate,
  onSearchChange,
  onCategoryChange,
  onSourceChange,
  onFormatChange,
  onSortChange,
  onCurrencyChange,
  onSelectBook,
  onAddToCart,
}: CatalogPageProps) {
  const q = searchQuery.trim().toLowerCase();

  const hardCopyCount = books.filter(
    (b) => hasHardCopyOption(b) && isHardCopyInStock(b, 1)
  ).length;
  const digitalOnlyCount = books.filter((b) => !hasHardCopyOption(b)).length;

  const filtered = books
    .filter((b) => {
      if (selectedCategory !== 'All' && b.category !== selectedCategory) return false;
      if (sourceFilter === 'original' && !b.isOwnPublication) return false;
      if (sourceFilter === 'curated' && b.isOwnPublication) return false;
      if (formatFilter === 'hard_copy' && (!hasHardCopyOption(b) || !isHardCopyInStock(b, 1))) return false;
      if (formatFilter === 'digital_only' && hasHardCopyOption(b)) return false;
      if (q) {
        const hay = `${b.title} ${b.subtitle || ''} ${b.author} ${b.category} ${b.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'price_asc') return a.priceUgx - b.priceUgx;
      if (sortBy === 'price_desc') return b.priceUgx - a.priceUgx;
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      if (sortBy === 'top_rated') return b.rating - a.rating || b.reviewCount - a.reviewCount;
      return Number(b.featured) - Number(a.featured) || b.downloadCount - a.downloadCount;
    });

  const gridClasses =
    filtered.length <= 2
      ? 'sm:grid-cols-2 max-w-4xl mx-auto gap-8 lg:gap-10'
      : filtered.length === 3
        ? 'sm:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8'
        : 'sm:grid-cols-2 lg:grid-cols-4 gap-6';

  return (
    <div className="catalog-page bg-[#F7F8FA] min-h-[70vh]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        {/* Editorial Header */}
        <div className="catalog-page__intro flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#DCE1E8] pb-9">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-accent-dark">
              <span className="h-px w-8 bg-brand-accent" aria-hidden="true" />
              <span>{siteContent.catalogEyebrow}</span>
            </div>
            <h1 className="mt-3 font-serif text-4xl sm:text-5xl font-semibold text-heading leading-[1.08] tracking-[-0.015em] text-balance">
              {selectedCategory === 'All' ? siteContent.catalogTitle : selectedCategory}
            </h1>
            <p className="mt-3 text-sm text-muted tabular-nums" aria-live="polite" aria-atomic="true">
              Showing {filtered.length} of {books.length}{' '}
              {books.length === 1 ? 'edition' : 'editions'} · {hardCopyCount} hard copy in stock · 1 USD ≈ UGX{' '}
              {exchangeRate.ugxPerUsd.toLocaleString()}
            </p>
          </div>

          <div
            className="inline-flex rounded-sm border border-[#DCE1E8] bg-white p-0.5 self-start md:self-auto"
            role="group"
            aria-label="Currency selector"
          >
            {(['UGX', 'USD'] as CurrencyCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onCurrencyChange(code)}
                aria-pressed={currency === code}
                className={`px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] rounded-[2px] transition-colors cursor-pointer ${
                  currency === code
                    ? 'bg-brand-primary text-on-dark'
                    : 'text-body hover:text-heading'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="catalog-page__toolbar mt-7 flex flex-col lg:flex-row gap-3.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <label className="sr-only" htmlFor="catalog-book-search">
              Search books by title, author, topic, or keyword
            </label>
            <input
              id="catalog-book-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by title, author, topic, or keyword..."
              className="w-full rounded-sm border border-[#DCE1E8] bg-white pl-10 pr-9 py-2.5 text-sm text-heading placeholder:text-muted/70 focus:outline-none focus:border-brand-primary transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted/70 hover:text-heading cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <label className="sr-only" htmlFor="catalog-publisher-filter">
              Filter by publisher
            </label>
            <select
              id="catalog-publisher-filter"
              value={sourceFilter}
              onChange={(e) => onSourceChange(e.target.value as 'all' | 'original' | 'curated')}
              className="rounded-sm border border-[#DCE1E8] bg-white px-3.5 py-2.5 text-sm text-heading focus:outline-none focus:border-brand-primary transition-colors"
            >
              <option value="all">All Publishers</option>
              <option value="original">Wisdom Originals</option>
              <option value="curated">Guest Authors</option>
            </select>

            <label className="sr-only" htmlFor="catalog-sort">
              Sort book catalogue
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as CatalogSort)}
              className="rounded-sm border border-[#DCE1E8] bg-white px-3.5 py-2.5 text-sm text-heading focus:outline-none focus:border-brand-primary transition-colors"
            >
              <option value="featured">Sort: Featured</option>
              <option value="top_rated">Sort: Top Rated</option>
              <option value="newest">Sort: Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Interactive Format / Hard Copy Availability Segmented Filter */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-md bg-[#EBEEF3] p-1"
            role="group"
            aria-label="Filter by format and hard copy availability"
          >
            {(
              [
                { id: 'all', label: `All Formats (${books.length})` },
                { id: 'hard_copy', label: `Hard Copy Available (${hardCopyCount})` },
                { id: 'digital_only', label: `Digital PDF Only (${digitalOnlyCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onFormatChange(opt.id)}
                aria-pressed={formatFilter === opt.id}
                className={`px-3 py-1.5 text-xs font-medium rounded-[5px] whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  formatFilter === opt.id
                    ? 'bg-white text-heading font-semibold shadow-xs'
                    : 'text-body hover:text-heading'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {(searchQuery || selectedCategory !== 'All' || sourceFilter !== 'all' || formatFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onCategoryChange('All');
                onSourceChange('all');
                onFormatChange('all');
              }}
              className="text-xs font-semibold text-brand-accent-dark hover:text-heading underline underline-offset-4 cursor-pointer"
            >
              Clear all filters
            </button>
          )}
        </div>

        {/* Minimal Underline Category Tabs */}
        <div
          className="catalog-page__categories mt-6 flex flex-nowrap gap-x-6 gap-y-2 border-b border-[#E6E9EF]"
          role="group"
          aria-label="Filter by book category"
        >
          {(['All', ...categories] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => onCategoryChange(cat)}
                className={`relative pb-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'text-heading font-semibold'
                    : 'text-muted hover:text-heading'
                }`}
              >
                {cat}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-[-1px] h-[2px] bg-brand-accent transition-transform duration-300 ease-editorial origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Book Grid */}
        {filtered.length === 0 ? (
          <div
            className="mt-14 rounded-sm border border-[#E6E9EF] bg-white py-20 text-center px-6"
            role="status"
            aria-live="polite"
          >
            <p className="font-serif text-3xl text-heading">
              {formatFilter === 'hard_copy' && books.length > 0 && hardCopyCount === 0
                ? 'No printed hard copies in stock yet'
                : 'No editions matched your filters'}
            </p>
            <p className="mt-2.5 text-sm text-muted max-w-md mx-auto">
              {formatFilter === 'hard_copy' && books.length > 0 && hardCopyCount === 0
                ? 'All current titles are available for instant Digital PDF download while print editions are being prepared.'
                : 'Try clearing your search query or choosing a different department above.'}
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onCategoryChange('All');
                onSourceChange('all');
                onFormatChange('all');
              }}
              className="mt-7 rounded-sm bg-brand-primary px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-on-dark hover:bg-brand-primary-hover transition-colors cursor-pointer"
            >
              View All Editions
            </button>
          </div>
        ) : (
          <div className={`mt-10 grid grid-cols-1 ${gridClasses}`} aria-label="Book editions">
            {filtered.map((book) => (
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
      </div>
    </div>
  );
}

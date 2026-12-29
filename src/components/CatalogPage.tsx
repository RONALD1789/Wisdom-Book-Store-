import { Search, X } from 'lucide-react';
import {
  type Book,
  type BookCategory,
  type CurrencyCode,
  type ExchangeRateState,
  type SiteContent,
} from '../types.ts';
import { BookCard } from './BookCard.tsx';

interface CatalogPageProps {
  books: Book[];
  categories: string[];
  siteContent: SiteContent;
  searchQuery: string;
  selectedCategory: BookCategory | 'All';
  sourceFilter: 'all' | 'original' | 'curated';
  sortBy: 'featured' | 'newest' | 'price_asc' | 'price_desc';
  currency: CurrencyCode;
  exchangeRate: ExchangeRateState;
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: BookCategory | 'All') => void;
  onSourceChange: (s: 'all' | 'original' | 'curated') => void;
  onSortChange: (sort: 'featured' | 'newest' | 'price_asc' | 'price_desc') => void;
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
  sortBy,
  currency,
  exchangeRate,
  onSearchChange,
  onCategoryChange,
  onSourceChange,
  onSortChange,
  onCurrencyChange,
  onSelectBook,
  onAddToCart,
}: CatalogPageProps) {
  const q = searchQuery.trim().toLowerCase();

  const filtered = books
    .filter((b) => {
      if (selectedCategory !== 'All' && b.category !== selectedCategory) return false;
      if (sourceFilter === 'original' && !b.isOwnPublication) return false;
      if (sourceFilter === 'curated' && b.isOwnPublication) return false;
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
      return Number(b.featured) - Number(a.featured) || b.downloadCount - a.downloadCount;
    });

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E6E9EF] pb-8">
        <div>
          <p className="text-xs font-semibold text-[#9E7426] tracking-wide">
            {siteContent.catalogEyebrow}
          </p>
          <h1 className="mt-1 font-serif text-4xl font-semibold text-[#0B1F3A]">
            {selectedCategory === 'All' ? siteContent.catalogTitle : selectedCategory}
          </h1>
          <p className="mt-2 text-sm text-[#526074] tabular-nums">
            Showing {filtered.length} of {books.length} titles · Automatic conversion at 1 USD ≈ UGX{' '}
            {exchangeRate.ugxPerUsd.toLocaleString()}
          </p>
        </div>

        <div className="inline-flex rounded-md border border-[#DCE1E8] bg-white p-0.5 self-start md:self-auto">
          {(['UGX', 'USD'] as CurrencyCode[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onCurrencyChange(code)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-[5px] transition-colors cursor-pointer ${
                currency === code
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-[#526074] hover:text-[#0B1F3A]'
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="mt-6 flex flex-col lg:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter by title, author, topic, or keyword..."
            className="w-full rounded-md border border-[#DCE1E8] bg-white pl-10 pr-9 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0B1F3A] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <select
            value={sourceFilter}
            onChange={(e) => onSourceChange(e.target.value as 'all' | 'original' | 'curated')}
            className="rounded-md border border-[#DCE1E8] bg-white px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
          >
            <option value="all">All Publishers</option>
            <option value="original">Wisdom Originals</option>
            <option value="curated">Guest Authors</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              onSortChange(e.target.value as 'featured' | 'newest' | 'price_asc' | 'price_desc')
            }
            className="rounded-md border border-[#DCE1E8] bg-white px-3.5 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
          >
            <option value="featured">Sort: Featured</option>
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Book categories">
        {(['All', ...categories] as const).map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onCategoryChange(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-white border border-[#E2E6EC] text-[#526074] hover:border-[#0B1F3A] hover:text-[#0B1F3A]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Book Grid */}
      {filtered.length === 0 ? (
        <div className="mt-16 rounded-md border border-[#E6E9EF] bg-white py-16 text-center px-6">
          <p className="font-serif text-2xl text-[#0B1F3A]">No books matched your filters</p>
          <p className="mt-2 text-sm text-[#64748B]">
            Try clearing your search or selecting another category.
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onCategoryChange('All');
              onSourceChange('all');
            }}
            className="mt-5 rounded-md bg-[#0B1F3A] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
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
  );
}

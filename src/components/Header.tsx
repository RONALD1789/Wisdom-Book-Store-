import { useState } from 'react';
import { Menu, Search, ShoppingCart, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo.tsx';

export type AppPage = 'home' | 'catalog' | 'offers' | 'account' | 'admin';

interface HeaderProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  cartCount: number;
  onOpenCart: () => void;
  onSearchSubmit?: (query: string) => void;
  storeName?: string;
  accentColor?: string;
  logoUrl?: string;
}

const NAV_ITEMS: { id: AppPage; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'offers', label: 'Offers' },
  { id: 'account', label: 'Account' },
  { id: 'admin', label: 'Admin' },
];

export function Header({
  activePage,
  onNavigate,
  cartCount,
  onOpenCart,
  onSearchSubmit,
  storeName = 'Wisdom Book Store',
  accentColor,
  logoUrl = '',
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState('');

  const handleNav = (page: AppPage) => {
    onNavigate(page);
    setMobileOpen(false);
    setSearchOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E8EE] bg-white/95 backdrop-blur-lg">
      <div className="mx-auto flex h-[68px] sm:h-[74px] max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark / official logo */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2 rounded-sm shrink-0"
          aria-label={`${storeName} home`}
        >
          <BrandLogo
            variant="dark"
            compact
            storeName={storeName}
            accentColor={accentColor}
            logoUrl={logoUrl}
          />
        </button>

        {/* Zone 2: Clean single-line editorial nav links */}
        <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`group relative py-1 text-[13.5px] font-medium tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:text-heading ${
                  active
                    ? 'text-heading font-semibold'
                    : 'text-body hover:text-heading'
                }`}
              >
                {item.label}
                <span
                  className={`absolute inset-x-0 -bottom-[24px] h-[2px] bg-brand-accent transition-transform duration-200 ease-editorial origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100 opacity-40'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick search trigger + trolley cart action */}
        <div className="flex items-center gap-2 shrink-0">
          {onSearchSubmit && (
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                setMobileOpen(false);
              }}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                searchOpen
                  ? 'border-brand-primary bg-[#F7F8FA] text-heading'
                  : 'border-[#E2E6EC] text-body hover:text-heading hover:bg-[#F7F8FA]'
              }`}
              aria-label={searchOpen ? 'Close book search' : 'Open book search'}
              aria-expanded={searchOpen}
              aria-controls="store-header-search"
            >
              {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-brand-primary text-on-dark shrink-0 transition-all duration-150 hover:bg-brand-primary-hover active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2"
            aria-label={`Open cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`}
          >
            <span className="relative inline-flex">
              <ShoppingCart className="h-5 w-5 text-brand-accent-light" />
              {cartCount > 0 && (
                <span
                  className="absolute -right-2.5 -top-2.5 inline-flex min-w-[1.2rem] h-[1.2rem] items-center justify-center rounded-full border-2 border-brand-primary bg-brand-accent-light px-1 text-[10px] font-bold leading-none text-brand-primary tabular-nums"
                  aria-hidden="true"
                >
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileOpen((v) => !v);
              setSearchOpen(false);
            }}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-md border border-[#E2E6EC] text-heading hover:bg-[#F7F8FA] transition-colors cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="store-mobile-navigation"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {searchOpen && onSearchSubmit && (
        <div id="store-header-search" className="border-t border-[#E5E8EE] bg-[#F7F8FA]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit(headerQuery.trim());
              setSearchOpen(false);
            }}
            className="mx-auto flex max-w-3xl items-center gap-2.5 px-4 sm:px-6 py-3"
          >
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <label className="sr-only" htmlFor="store-header-search-input">
                Search books by title, author, or topic
              </label>
              <input
                id="store-header-search-input"
                type="search"
                autoFocus
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder="Search titles, authors, or topics..."
                className="w-full rounded-md border border-[#DCE1E8] bg-white pl-10 pr-3 py-2 text-sm text-heading placeholder:text-muted/70 focus:outline-none focus:border-brand-primary"
              />
            </div>
            <button
              type="submit"
              className="rounded-md bg-brand-primary px-5 py-2 text-xs font-semibold text-on-dark hover:bg-brand-primary-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>
      )}

      {mobileOpen && (
        <nav
          id="store-mobile-navigation"
          className="md:hidden border-t border-[#E5E8EE] bg-white px-4 py-3 flex flex-col gap-1 shadow-lg"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full text-left px-4 py-3 rounded-md text-sm font-medium transition-colors ${
                  active
                    ? 'bg-brand-accent-soft text-heading font-semibold'
                    : 'text-body hover:bg-[#F7F8FA] hover:text-heading'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}

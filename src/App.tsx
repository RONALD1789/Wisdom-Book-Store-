import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { AccountPage } from './components/AccountPage.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { BookDetailModal } from './components/BookDetailModal.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CatalogPage, type CatalogSort, type FormatFilter } from './components/CatalogPage.tsx';
import { CheckoutModal } from './components/CheckoutModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type AppPage } from './components/Header.tsx';
import { HomePage } from './components/HomePage.tsx';
import { OffersPage } from './components/OffersPage.tsx';
import { apiFetch } from './lib/api.ts';
import {
  detectPreferredCurrency,
  savePreferredCurrency,
} from './lib/currency.ts';
import { auth, testConnection } from './lib/firebase.ts';
import { getCartItemEdition, getEditionLabel } from './lib/edition.ts';
import { applyBrandTheme, DEFAULT_BRAND_THEME } from './lib/theme.ts';
import {
  BOOK_CATEGORIES,
  type Book,
  type BookCategory,
  type CartItem,
  type Coupon,
  type CurrencyCode,
  type ExchangeRateState,
  type Order,
  type OrderEdition,
  type PaymentConfigStatus,
  type SiteContent,
  type StoreSettings,
  type Testimonial,
} from './types.ts';

interface CatalogResponse {
  books: Book[];
  categories: string[];
  offers: Omit<Coupon, 'maxUses' | 'usedCount' | 'active'>[];
  testimonials: Testimonial[];
  siteContent: SiteContent;
  settings: StoreSettings;
  exchangeRate: ExchangeRateState;
  paymentConfig: PaymentConfigStatus;
}

const DEFAULT_RATE: ExchangeRateState = {
  ugxPerUsd: 3700,
  source: 'fallback',
  updatedAt: new Date().toISOString(),
};

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Wisdom Book Store',
  mtnPhone: '0792335383',
  airtelPhone: '0759140389',
  supportEmail: 'wandyakaronald0@gmail.com',
  location: 'Kampala, Uganda',
  linkExpiryHours: 72,
  maxDownloadsPerPurchase: 5,
  fallbackUgxPerUsd: 3700,
};

const DEFAULT_SITE_CONTENT: SiteContent = {
  announcementEnabled: false,
  announcementText: 'New release discount — use code WISDOM15 to save 15% on orders above UGX 50,000.',
  announcementCta: 'View Offers',
  heroEyebrow: 'Kampala, Uganda · Serving Readers Worldwide',
  heroTitle: 'Timeless Books for Faith, Growth, and Purpose',
  heroSubtitle:
    'Discover original publications and carefully chosen classics in Christian living, business, family, academics, and children’s storytelling — delivered instantly as protected PDFs.',
  heroPrimaryCta: 'Shop Now',
  heroSecondaryCta: 'Explore Books',
  heroSearchPlaceholder: 'Search titles, authors, or topics...',
  heroImageUrl: '/src/assets/images/hero_library_wisdom_1798473980321.jpg',
  logoUrl: '',
  trustItems: [
    { title: 'Instant PDF Delivery', subtitle: 'Secure expiring link after payment' },
    { title: 'MTN & Airtel Money', subtitle: 'Fast checkout across Uganda' },
    { title: 'Visa & Mastercard', subtitle: 'Live UGX & USD conversion' },
    { title: 'Verified Authors', subtitle: 'Original & curated editions' },
  ],
  featuredEyebrow: 'Featured & Bestsellers',
  featuredTitle: 'Readers’ Most Trusted Editions',
  categoriesEyebrow: 'Browse by Topic',
  categoriesTitle: 'Explore Our Book Categories',
  specialOfferEyebrow: 'Special Offer',
  newArrivalsEyebrow: 'Freshly Released',
  newArrivalsTitle: 'New Arrivals',
  testimonialsEyebrow: 'Reader Voices',
  testimonialsTitle: 'Trusted by Readers Across Uganda and the Diaspora',
  catalogEyebrow: 'Book Catalog',
  catalogTitle: 'All Books & Digital Editions',
  offersEyebrow: 'Special Offers',
  offersTitle: 'Current Discounts & Promotional Codes',
  offersSubtitle:
    'Apply any active promo code in your shopping bag — discounts are validated automatically on our server at checkout.',
  footerDescription:
    'Original publications and thoughtfully curated books for readers across Uganda and worldwide — with secure checkout and instant protected PDF delivery.',
  footerPaymentLine: 'MTN Mobile Money · Airtel Money · Visa · Mastercard · Powered by Flutterwave',
  footerCopyright: 'All rights reserved. Kampala, Uganda.',
  whatsappUrl: 'https://wa.me/256792335383',
  facebookUrl: '',
  instagramUrl: '',
  primaryColor: DEFAULT_BRAND_THEME.primaryColor,
  accentColor: DEFAULT_BRAND_THEME.accentColor,
  headingTextColor: DEFAULT_BRAND_THEME.headingTextColor,
  bodyTextColor: DEFAULT_BRAND_THEME.bodyTextColor,
  mutedTextColor: DEFAULT_BRAND_THEME.mutedTextColor,
  heroTextColor: DEFAULT_BRAND_THEME.heroTextColor,
};

const DEFAULT_PAYMENT_CONFIG: PaymentConfigStatus = {
  flutterwaveConfigured: false,
  webhookConfigured: false,
  smtpConfigured: false,
  adminEmail: 'wandyakaronald0@gmail.com',
  allowTestMode: true,
};

export default function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<string[]>(BOOK_CATEGORIES);
  const [offers, setOffers] = useState<Omit<Coupon, 'maxUses' | 'usedCount' | 'active'>[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [siteContent, setSiteContent] = useState<SiteContent>(DEFAULT_SITE_CONTENT);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [exchangeRate, setExchangeRate] = useState<ExchangeRateState>(DEFAULT_RATE);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigStatus>(DEFAULT_PAYMENT_CONFIG);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const [currency, setCurrency] = useState<CurrencyCode>(detectPreferredCurrency);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BookCategory | 'All'>('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'original' | 'curated'>('all');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [sortBy, setSortBy] = useState<CatalogSort>('featured');

  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('wbs_cart');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountUgx: number;
    message: string;
  } | null>(null);
  const [verifiedCallbackOrder, setVerifiedCallbackOrder] = useState<Order | null>(null);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    try {
      localStorage.setItem('wbs_cart', JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    testConnection().catch(() => {});
    const unsubscribe = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadCatalog = useCallback(async () => {
    try {
      setCatalogError('');
      const res = await apiFetch<CatalogResponse>('/api/catalog');
      setBooks(res.books || []);
      if (Array.isArray(res.categories) && res.categories.length > 0) {
        setCategories(res.categories);
      }
      setOffers(res.offers || []);
      setTestimonials(res.testimonials || []);
      if (res.siteContent) {
        setSiteContent(res.siteContent);
      }
      if (res.settings) {
        setSettings(res.settings);
        document.title = `${res.settings.storeName} — Curated Books & Instant Digital Editions`;
      }
      if (res.exchangeRate) setExchangeRate(res.exchangeRate);
      if (res.paymentConfig) setPaymentConfig(res.paymentConfig);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to load bookstore catalog.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    applyBrandTheme(siteContent);
  }, [siteContent]);

  useEffect(() => {
    loadCatalog().catch(() => {});
  }, [loadCatalog]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') !== 'callback') return;
    const txRef = params.get('tx_ref') || '';
    const transactionId = params.get('transaction_id') || '';
    if (!txRef) return;

    window.history.replaceState({}, document.title, window.location.pathname);

    apiFetch<{ verified: boolean; order?: Order }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ txRef, transactionId }),
    })
      .then((res) => {
        if (res.verified && res.order) {
          setVerifiedCallbackOrder(res.order);
          setCart([]);
          setAppliedCoupon(null);
          setCheckoutOpen(true);
        }
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Payment verification failed.');
      });
  }, []);

  const handleCurrencyChange = (code: CurrencyCode) => {
    setCurrency(code);
    savePreferredCurrency(code);
  };

  const handleAddToCart = (book: Book, edition: OrderEdition = 'digital', qty = 1) => {
    const safeAdd = Math.max(1, Math.min(20, Math.floor(qty)));
    setCart((prev) => {
      const existing = prev.find(
        (it) => it.book.id === book.id && getCartItemEdition(it) === edition
      );
      const maxStock =
        edition === 'hard_copy' &&
        typeof book.hardCopyStock === 'number' &&
        Number.isFinite(book.hardCopyStock)
          ? Math.min(20, Math.max(0, book.hardCopyStock))
          : 20;
      if (maxStock <= 0) return prev;
      if (existing) {
        return prev.map((it) =>
          it.book.id === book.id && getCartItemEdition(it) === edition
            ? { ...it, quantity: Math.min(maxStock, it.quantity + safeAdd) }
            : it
        );
      }
      return [...prev, { book, quantity: Math.min(maxStock, safeAdd), edition }];
    });
    const label = safeAdd > 1 ? `${safeAdd}× "${book.title}"` : `"${book.title}"`;
    showToast(`Added ${label} (${getEditionLabel(edition)}) to your bag`);
  };

  const handleBuyNow = (book: Book, edition: OrderEdition = 'digital', qty = 1) => {
    const maxStock =
      edition === 'hard_copy' &&
      typeof book.hardCopyStock === 'number' &&
      Number.isFinite(book.hardCopyStock)
        ? Math.min(20, Math.max(1, book.hardCopyStock))
        : 20;
    const safeQty = Math.max(1, Math.min(maxStock, Math.floor(qty)));
    setCart([{ book, quantity: safeQty, edition }]);
    setSelectedBook(null);
    setVerifiedCallbackOrder(null);
    setCheckoutOpen(true);
  };

  const handleUpdateQty = (bookId: string, qty: number, edition: OrderEdition = 'digital') => {
    if (qty <= 0) {
      setCart((prev) =>
        prev.filter((it) => !(it.book.id === bookId && getCartItemEdition(it) === edition))
      );
      return;
    }
    setCart((prev) =>
      prev.map((it) => {
        if (it.book.id !== bookId || getCartItemEdition(it) !== edition) return it;
        const maxStock =
          edition === 'hard_copy' &&
          typeof it.book.hardCopyStock === 'number' &&
          Number.isFinite(it.book.hardCopyStock)
            ? Math.min(20, Math.max(1, it.book.hardCopyStock))
            : 20;
        return { ...it, quantity: Math.min(maxStock, qty) };
      })
    );
  };

  const handleRemoveFromCart = (bookId: string, edition: OrderEdition = 'digital') => {
    setCart((prev) =>
      prev.filter((it) => !(it.book.id === bookId && getCartItemEdition(it) === edition))
    );
  };

  const handleApplyOfferCode = (code: string) => {
    showToast(`Promo code ${code} copied — apply it in your bag`);
  };

  const handleSearchFromHero = (query: string) => {
    setSearchQuery(query);
    setSelectedCategory('All');
    setFormatFilter('all');
    setPage('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (cat: BookCategory) => {
    setSelectedCategory(cat);
    setFormatFilter('all');
    setPage('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBrowseFormat = (fmt: FormatFilter) => {
    setFormatFilter(fmt);
    setSelectedCategory('All');
    setSearchQuery('');
    setPage('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderCompleted = (order: Order) => {
    setCart([]);
    setAppliedCoupon(null);
    setVerifiedCallbackOrder(order);
    loadCatalog().catch(() => {});
  };

  const cartCount = cart.reduce((sum, it) => sum + it.quantity, 0);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-body">
        {!announcementDismissed && siteContent.announcementEnabled && siteContent.announcementText && (
          <div className="relative bg-brand-primary text-on-dark text-[11px] sm:text-xs py-2 px-10 text-center flex items-center justify-center gap-3 min-h-[34px]">
            <span className="tracking-[0.01em] text-on-dark/90">{siteContent.announcementText}</span>
            {siteContent.announcementCta && (
              <button
                type="button"
                onClick={() => setPage('offers')}
                className="font-semibold text-brand-accent-light underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-80"
              >
                {siteContent.announcementCta}
              </button>
            )}
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              aria-label="Dismiss announcement"
              className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-sm text-on-dark/70 hover:text-on-dark transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <Header
          activePage={page}
          onNavigate={setPage}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          onSearchSubmit={handleSearchFromHero}
          storeName={settings.storeName}
          accentColor={siteContent.accentColor}
          logoUrl={siteContent.logoUrl}
        />

        <main className="flex-1">
          {catalogLoading ? (
            <div className="flex flex-col items-center justify-center py-32 text-sm text-muted">
              <Loader2 className="h-7 w-7 animate-spin text-brand-primary mb-3" />
              Loading {settings.storeName}...
            </div>
          ) : catalogError ? (
            <div className="mx-auto max-w-lg px-4 py-24 text-center">
              <p className="font-serif text-2xl text-heading">{catalogError}</p>
              <button
                type="button"
                onClick={() => loadCatalog()}
                className="mt-4 rounded-md bg-brand-primary px-5 py-2.5 text-xs font-semibold text-on-dark hover:bg-brand-primary-hover cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : page === 'home' ? (
            <HomePage
              books={books}
              categories={categories}
              offers={offers}
              testimonials={testimonials}
              siteContent={siteContent}
              currency={currency}
              exchangeRate={exchangeRate}
              onCurrencyChange={handleCurrencyChange}
              onSearchSubmit={handleSearchFromHero}
              onSelectCategory={handleSelectCategory}
              onBrowseFormat={handleBrowseFormat}
              onSelectBook={setSelectedBook}
              onAddToCart={handleAddToCart}
              onNavigate={setPage}
              onApplyOfferCode={handleApplyOfferCode}
            />
          ) : page === 'catalog' ? (
            <CatalogPage
              books={books}
              categories={categories}
              siteContent={siteContent}
              searchQuery={searchQuery}
              selectedCategory={selectedCategory}
              sourceFilter={sourceFilter}
              formatFilter={formatFilter}
              sortBy={sortBy}
              currency={currency}
              exchangeRate={exchangeRate}
              onSearchChange={setSearchQuery}
              onCategoryChange={setSelectedCategory}
              onSourceChange={setSourceFilter}
              onFormatChange={setFormatFilter}
              onSortChange={setSortBy}
              onCurrencyChange={handleCurrencyChange}
              onSelectBook={setSelectedBook}
              onAddToCart={handleAddToCart}
            />
          ) : page === 'offers' ? (
            <OffersPage
              books={books}
              offers={offers}
              siteContent={siteContent}
              currency={currency}
              exchangeRate={exchangeRate}
              onSelectBook={setSelectedBook}
              onAddToCart={handleAddToCart}
              onApplyOfferCode={handleApplyOfferCode}
              onBrowseCatalog={() => {
                setPage('catalog');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : page === 'account' ? (
            <AccountPage user={user} authReady={authReady} />
          ) : (
            <AdminDashboard
              user={user}
              authReady={authReady}
              onCatalogMutated={() => loadCatalog()}
              onThemePreview={(draft) => applyBrandTheme(draft ?? siteContent)}
            />
          )}
        </main>

        <Footer
          settings={settings}
          categories={categories}
          siteContent={siteContent}
          onNavigate={setPage}
          onSelectCategory={handleSelectCategory}
        />

        <BookDetailModal
          book={selectedBook}
          allBooks={books}
          currency={currency}
          ugxPerUsd={exchangeRate.ugxPerUsd}
          linkExpiryHours={settings.linkExpiryHours}
          hardCopyDeliveryFeeUgx={settings.hardCopyDeliveryFeeUgx || 0}
          onClose={() => setSelectedBook(null)}
          onSelectBook={(next) => setSelectedBook(next)}
          onCategoryClick={handleSelectCategory}
          onAuthorClick={(author) => handleSearchFromHero(author)}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
        />

        <CartDrawer
          open={cartOpen}
          items={cart}
          currency={currency}
          ugxPerUsd={exchangeRate.ugxPerUsd}
          hardCopyDeliveryFeeUgx={settings.hardCopyDeliveryFeeUgx || 0}
          appliedCoupon={appliedCoupon}
          onApplyCoupon={setAppliedCoupon}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateQty}
          onRemove={handleRemoveFromCart}
          onCheckout={() => {
            setCartOpen(false);
            setVerifiedCallbackOrder(null);
            setCheckoutOpen(true);
          }}
        />

        <CheckoutModal
          open={checkoutOpen}
          items={cart}
          currency={currency}
          ugxPerUsd={exchangeRate.ugxPerUsd}
          hardCopyDeliveryFeeUgx={settings.hardCopyDeliveryFeeUgx || 0}
          appliedCoupon={appliedCoupon}
          userName={user?.displayName}
          userEmail={user?.email}
          paymentConfig={paymentConfig}
          onCurrencyChange={handleCurrencyChange}
          onClose={() => {
            setCheckoutOpen(false);
            setVerifiedCallbackOrder(null);
          }}
          onOrderCompleted={handleOrderCompleted}
          initialCompletedOrder={verifiedCallbackOrder}
        />

        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 rounded-sm bg-brand-primary px-5 py-3 text-xs font-medium text-on-dark shadow-xl border border-brand-accent/45 tracking-[0.01em]">
            <CheckCircle2 className="h-4 w-4 text-brand-accent-light shrink-0" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}

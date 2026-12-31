import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOK_CATEGORIES,
  type Book,
  type Coupon,
  type PaymentConfigStatus,
  type SiteContent,
  type StoreSettings,
  type Testimonial,
} from '../types.ts';
import { FALLBACK_SETTINGS, FALLBACK_SITE_CONTENT } from './catalogFallback.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { resolveStaticMediaUrl } from './mediaUrl.ts';

export interface FirestoreSyncPayload {
  books: Book[];
  categories: string[];
  coupons: Coupon[];
  testimonials: Testimonial[];
  siteContent: SiteContent;
  settings: StoreSettings;
}

export interface CollectionStatusSummary {
  books: number;
  categories: number;
  coupons: number;
  testimonials: number;
  siteContent: boolean;
  settings: boolean;
}

function isVerifiedAdmin(user: User | null): boolean {
  return Boolean(user && user.emailVerified);
}

export function safeDocId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return cleaned || 'item';
}

function toBookDoc(book: Book) {
  return {
    id: safeDocId(book.id),
    title: String(book.title || '').trim().slice(0, 180) || 'Untitled Book',
    subtitle: String(book.subtitle || '').trim().slice(0, 200),
    author: String(book.author || '').trim().slice(0, 120) || 'Wisdom Press',
    isOwnPublication: Boolean(book.isOwnPublication),
    category: String(book.category || '').trim().slice(0, 80) || 'Digital E-books',
    description: String(book.description || '').trim().slice(0, 2500),
    summary: String(book.summary || '').trim().slice(0, 500),
    previewExcerpt: String(book.previewExcerpt || '').trim().slice(0, 3000),
    priceUgx: Math.min(100_000_000, Math.max(0, Number(book.priceUgx) || 0)),
    compareAtPriceUgx:
      typeof book.compareAtPriceUgx === 'number' && Number.isFinite(book.compareAtPriceUgx)
        ? Math.min(100_000_000, Math.max(0, book.compareAtPriceUgx))
        : null,
    format: book.format === 'Print & PDF' ? 'Print & PDF' : 'Digital PDF',
    pages: Math.min(10_000, Math.max(1, Math.round(Number(book.pages) || 1))),
    language: String(book.language || 'English').trim().slice(0, 60) || 'English',
    isbn: String(book.isbn || '').trim().slice(0, 40),
    publishedYear: Math.min(2035, Math.max(1900, Math.round(Number(book.publishedYear) || 2026))),
    coverUrl: String(book.coverUrl || '').trim().slice(0, 500),
    featured: Boolean(book.featured),
    bestseller: Boolean(book.bestseller),
    newArrival: Boolean(book.newArrival),
    hasPdf: Boolean(book.hasPdf),
    downloadCount: Math.max(0, Math.round(Number(book.downloadCount) || 0)),
    rating: Math.min(5, Math.max(0, Number(book.rating) || 0)),
    reviewCount: Math.max(0, Math.round(Number(book.reviewCount) || 0)),
    hardCopyEnabled: Boolean(book.hardCopyEnabled),
    hardCopyPriceUgx:
      typeof book.hardCopyPriceUgx === 'number' && Number.isFinite(book.hardCopyPriceUgx)
        ? Math.min(100_000_000, Math.max(0, Math.round(book.hardCopyPriceUgx)))
        : null,
    hardCopyStock:
      typeof book.hardCopyStock === 'number' && Number.isFinite(book.hardCopyStock)
        ? Math.min(1_000_000, Math.max(0, Math.round(book.hardCopyStock)))
        : null,
    updatedAt: serverTimestamp(),
  };
}

function toCategoryDoc(name: string, order: number) {
  const id = `cat-${safeDocId(name)}`;
  return {
    id,
    name: String(name).trim().slice(0, 80),
    order: Math.min(500, Math.max(0, order)),
    updatedAt: serverTimestamp(),
  };
}

function toCouponDoc(coupon: Coupon) {
  return {
    id: safeDocId(coupon.id),
    code: String(coupon.code || '').trim().toUpperCase().slice(0, 32) || 'PROMO',
    title: String(coupon.title || '').trim().slice(0, 120) || 'Offer',
    description: String(coupon.description || '').trim().slice(0, 300),
    discountType: coupon.discountType === 'fixed_ugx' ? 'fixed_ugx' : 'percent',
    discountValue: Math.min(10_000_000, Math.max(1, Number(coupon.discountValue) || 1)),
    minOrderUgx: Math.min(100_000_000, Math.max(0, Number(coupon.minOrderUgx) || 0)),
    maxUses: Math.min(1_000_000, Math.max(1, Math.round(Number(coupon.maxUses) || 100))),
    usedCount: Math.max(0, Math.round(Number(coupon.usedCount) || 0)),
    active: Boolean(coupon.active),
    expiresAt: String(coupon.expiresAt || '2027-12-31T23:59:59.000Z').slice(0, 40),
    updatedAt: serverTimestamp(),
  };
}

function toTestimonialDoc(t: Testimonial) {
  return {
    id: safeDocId(t.id),
    name: String(t.name || '').trim().slice(0, 100) || 'Reader',
    role: String(t.role || '').trim().slice(0, 100),
    location: String(t.location || '').trim().slice(0, 100),
    quote: String(t.quote || '').trim().slice(0, 600) || 'Great book.',
    rating: Math.min(5, Math.max(1, Math.round(Number(t.rating) || 5))),
    bookTitle: String(t.bookTitle || '').trim().slice(0, 180),
    updatedAt: serverTimestamp(),
  };
}

function toSiteContentDoc(sc: SiteContent) {
  return {
    announcementEnabled: Boolean(sc.announcementEnabled),
    announcementText: String(sc.announcementText || '').trim().slice(0, 600),
    announcementCta: String(sc.announcementCta || '').trim().slice(0, 120),
    heroEyebrow: String(sc.heroEyebrow || '').trim().slice(0, 200),
    heroTitle: String(sc.heroTitle || 'Wisdom Book Store').trim().slice(0, 200),
    heroSubtitle: String(sc.heroSubtitle || '').trim().slice(0, 600),
    heroPrimaryCta: String(sc.heroPrimaryCta || '').trim().slice(0, 80),
    heroSecondaryCta: String(sc.heroSecondaryCta || '').trim().slice(0, 80),
    heroSearchPlaceholder: String(sc.heroSearchPlaceholder || '').trim().slice(0, 120),
    heroImageUrl: String(sc.heroImageUrl || '').trim().slice(0, 500),
    heroVideoUrl: String(sc.heroVideoUrl || '').trim().slice(0, 500),
    heroVideoFit:
      sc.heroVideoFit === 'cover' || sc.heroVideoFit === 'contain' ? sc.heroVideoFit : 'auto',
    logoUrl: String(sc.logoUrl || '').trim().slice(0, 500),
    primaryColor: String(sc.primaryColor || '#0B1F3A').trim().slice(0, 20),
    accentColor: String(sc.accentColor || '#C6973F').trim().slice(0, 20),
    headingTextColor: String(sc.headingTextColor || '#0B1F3A').trim().slice(0, 20),
    bodyTextColor: String(sc.bodyTextColor || '#334155').trim().slice(0, 20),
    mutedTextColor: String(sc.mutedTextColor || '#64748B').trim().slice(0, 20),
    heroTextColor: String(sc.heroTextColor || '#FFFFFF').trim().slice(0, 20),
    whatsappUrl: String(sc.whatsappUrl || '').trim().slice(0, 300),
    facebookUrl: String(sc.facebookUrl || '').trim().slice(0, 300),
    instagramUrl: String(sc.instagramUrl || '').trim().slice(0, 300),
    footerDescription: String(sc.footerDescription || '').trim().slice(0, 600),
    footerPaymentLine: String(sc.footerPaymentLine || '').trim().slice(0, 300),
    footerCopyright: String(sc.footerCopyright || '').trim().slice(0, 200),
    updatedAt: serverTimestamp(),
  };
}

function toSettingsDoc(s: StoreSettings) {
  return {
    storeName: String(s.storeName || 'Wisdom Book Store').trim().slice(0, 120),
    mtnPhone: String(s.mtnPhone || '').trim().slice(0, 30),
    airtelPhone: String(s.airtelPhone || '').trim().slice(0, 30),
    supportEmail: String(s.supportEmail || '').trim().slice(0, 160),
    location: String(s.location || 'Kampala, Uganda').trim().slice(0, 120),
    linkExpiryHours: Math.min(8760, Math.max(1, Math.round(Number(s.linkExpiryHours) || 72))),
    maxDownloadsPerPurchase: Math.min(50, Math.max(1, Math.round(Number(s.maxDownloadsPerPurchase) || 5))),
    fallbackUgxPerUsd: Math.min(15000, Math.max(1000, Math.round(Number(s.fallbackUgxPerUsd) || 3700))),
    hardCopyDeliveryFeeUgx: Math.min(5_000_000, Math.max(0, Math.round(Number(s.hardCopyDeliveryFeeUgx) || 0))),
    updatedAt: serverTimestamp(),
  };
}

export async function syncAllCollectionsToFirestore(
  user: User | null,
  payload: FirestoreSyncPayload
): Promise<CollectionStatusSummary> {
  if (!isVerifiedAdmin(user)) {
    throw new Error('Verified administrator sign-in is required to sync Firestore collections.');
  }
  try {
    const existingBooksSnap = await getDocs(query(collection(db, 'books')));
    const keepBookIds = new Set(payload.books.map((b) => safeDocId(b.id)));
    const batch = writeBatch(db);
    existingBooksSnap.forEach((snap) => {
      if (!keepBookIds.has(snap.id)) {
        batch.delete(snap.ref);
      }
    });
    for (const book of payload.books) {
      const bDoc = toBookDoc(book);
      batch.set(doc(db, 'books', bDoc.id), bDoc);
    }
    payload.categories.forEach((name, idx) => {
      const cDoc = toCategoryDoc(name, idx);
      batch.set(doc(db, 'categories', cDoc.id), cDoc);
    });
    for (const coupon of payload.coupons) {
      const cpDoc = toCouponDoc(coupon);
      batch.set(doc(db, 'coupons', cpDoc.id), cpDoc);
    }
    for (const testimonial of payload.testimonials) {
      const tDoc = toTestimonialDoc(testimonial);
      batch.set(doc(db, 'testimonials', tDoc.id), tDoc);
    }
    batch.set(doc(db, 'siteContent', 'main'), toSiteContentDoc(payload.siteContent));
    batch.set(doc(db, 'settings', 'store'), toSettingsDoc(payload.settings));
    await batch.commit();

    return {
      books: payload.books.length,
      categories: payload.categories.length,
      coupons: payload.coupons.length,
      testimonials: payload.testimonials.length,
      siteContent: true,
      settings: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch-sync-collections');
  }
}

let autoInitAttemptedForUid = '';

/**
 * Automatically creates and populates any missing Firestore collections once
 * per verified admin session without wasting writes when already initialized.
 */
export async function ensureFirestoreCollectionsSynced(
  user: User | null,
  payload: FirestoreSyncPayload
): Promise<{ initialized: boolean; summary: CollectionStatusSummary | null }> {
  if (!isVerifiedAdmin(user) || !user) {
    return { initialized: false, summary: null };
  }
  if (autoInitAttemptedForUid === user.uid) {
    return { initialized: false, summary: null };
  }
  autoInitAttemptedForUid = user.uid;

  try {
    const [settingsSnap, contentSnap, booksProbe, categoriesProbe, couponsProbe, testimonialsProbe] =
      await Promise.all([
        getDoc(doc(db, 'settings', 'store')),
        getDoc(doc(db, 'siteContent', 'main')),
        getDocs(query(collection(db, 'books'), limit(1))),
        getDocs(query(collection(db, 'categories'), limit(1))),
        getDocs(query(collection(db, 'coupons'), limit(1))),
        getDocs(query(collection(db, 'testimonials'), limit(1))),
      ]);

    const needsSync =
      !settingsSnap.exists() ||
      !contentSnap.exists() ||
      booksProbe.empty ||
      categoriesProbe.empty ||
      couponsProbe.empty ||
      testimonialsProbe.empty;

    if (!needsSync) {
      return { initialized: false, summary: null };
    }

    const batch = writeBatch(db);
    if (booksProbe.empty) {
      for (const book of payload.books) {
        const bDoc = toBookDoc(book);
        batch.set(doc(db, 'books', bDoc.id), bDoc);
      }
    }
    if (categoriesProbe.empty) {
      payload.categories.forEach((name, idx) => {
        const cDoc = toCategoryDoc(name, idx);
        batch.set(doc(db, 'categories', cDoc.id), cDoc);
      });
    }
    if (couponsProbe.empty) {
      for (const coupon of payload.coupons) {
        const cpDoc = toCouponDoc(coupon);
        batch.set(doc(db, 'coupons', cpDoc.id), cpDoc);
      }
    }
    if (testimonialsProbe.empty) {
      for (const testimonial of payload.testimonials) {
        const tDoc = toTestimonialDoc(testimonial);
        batch.set(doc(db, 'testimonials', tDoc.id), tDoc);
      }
    }
    if (!contentSnap.exists()) {
      batch.set(doc(db, 'siteContent', 'main'), toSiteContentDoc(payload.siteContent));
    }
    if (!settingsSnap.exists()) {
      batch.set(doc(db, 'settings', 'store'), toSettingsDoc(payload.settings));
    }
    await batch.commit();

    return {
      initialized: true,
      summary: {
        books: payload.books.length,
        categories: payload.categories.length,
        coupons: payload.coupons.length,
        testimonials: payload.testimonials.length,
        siteContent: true,
        settings: true,
      },
    };
  } catch {
    // Allow retry on next load if offline/transient error
    autoInitAttemptedForUid = '';
    return { initialized: false, summary: null };
  }
}

export async function syncSiteContentDoc(user: User | null, sc: SiteContent): Promise<void> {
  if (!isVerifiedAdmin(user)) return;
  try {
    await setDoc(doc(db, 'siteContent', 'main'), toSiteContentDoc(sc));
  } catch {
    // Non-blocking mirror write; server store remains authoritative
  }
}

export async function syncSettingsDoc(user: User | null, s: StoreSettings): Promise<void> {
  if (!isVerifiedAdmin(user)) return;
  try {
    await setDoc(doc(db, 'settings', 'store'), toSettingsDoc(s));
  } catch {
    // Non-blocking mirror write
  }
}

export async function syncBookDoc(user: User | null, book: Book): Promise<void> {
  if (!isVerifiedAdmin(user)) return;
  try {
    const bDoc = toBookDoc(book);
    await setDoc(doc(db, 'books', bDoc.id), bDoc);
  } catch {
    // Non-blocking mirror write
  }
}

export async function deleteBookDoc(user: User | null, bookId: string): Promise<void> {
  if (!isVerifiedAdmin(user)) return;
  try {
    await deleteDoc(doc(db, 'books', safeDocId(bookId)));
  } catch {
    // Non-blocking mirror write
  }
}

export interface AdminCloudOverviewData {
  stats: {
    totalRevenueUgx: number;
    paidOrdersCount: number;
    totalOrdersCount: number;
    totalBooks: number;
    totalCustomers: number;
    totalDownloads: number;
    activeCoupons: number;
    pendingReviews?: number;
    totalReviews?: number;
  };
  revenueSeries: { date: string; revenueUgx: number; orders: number }[];
  revenueByCategory: { category: string; revenueUgx: number }[];
  books: Book[];
  categories: string[];
  testimonials: Testimonial[];
  reviews?: [];
  siteContent: SiteContent;
  orders: [];
  coupons: Coupon[];
  customers: [];
  downloadLogs: [];
  settings: StoreSettings;
  googleSheet?: null;
  paymentConfig: PaymentConfigStatus;
}

function toTimestampIso(val: unknown): string {
  if (typeof val === 'string' && val.trim()) return val;
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

function toFriendlyFirestoreError(err: unknown, fallback: string): Error {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  if (code === 'permission-denied') {
    return new Error(
      'Firestore rejected this action. Make sure you are signed in with your verified administrator account.'
    );
  }
  if (code === 'unavailable') {
    return new Error('Could not reach Cloud Firestore right now. Check your connection and try again.');
  }
  if (err instanceof Error && err.message) {
    return new Error(err.message);
  }
  return new Error(fallback);
}

function assertVerifiedAdmin(user: User | null): asserts user is User {
  if (!isVerifiedAdmin(user)) {
    throw new Error('Verified administrator sign-in is required to save changes in Cloud Mode.');
  }
}

/**
 * Loads catalog and store configuration directly from Firestore when the Express
 * store server (`/api/admin/overview`) is unreachable (e.g., static Vercel hosting).
 */
export async function loadAdminCatalogFromFirestore(
  user: User | null
): Promise<AdminCloudOverviewData> {
  assertVerifiedAdmin(user);
  try {
    const [settingsSnap, contentSnap, booksSnap, categoriesSnap, couponsSnap, testimonialsSnap] =
      await Promise.all([
        getDoc(doc(db, 'settings', 'store')),
        getDoc(doc(db, 'siteContent', 'main')),
        getDocs(query(collection(db, 'books'), limit(200))),
        getDocs(query(collection(db, 'categories'), limit(200))),
        getDocs(query(collection(db, 'coupons'), limit(100))),
        getDocs(query(collection(db, 'testimonials'), limit(100))),
      ]);

    let settings: StoreSettings = { ...FALLBACK_SETTINGS };
    if (settingsSnap.exists()) {
      const raw = settingsSnap.data();
      settings = {
        ...FALLBACK_SETTINGS,
        storeName:
          typeof raw.storeName === 'string' && raw.storeName.trim()
            ? raw.storeName
            : FALLBACK_SETTINGS.storeName,
        mtnPhone: typeof raw.mtnPhone === 'string' ? raw.mtnPhone : FALLBACK_SETTINGS.mtnPhone,
        airtelPhone:
          typeof raw.airtelPhone === 'string' ? raw.airtelPhone : FALLBACK_SETTINGS.airtelPhone,
        supportEmail: typeof raw.supportEmail === 'string' ? raw.supportEmail : '',
        location: typeof raw.location === 'string' ? raw.location : FALLBACK_SETTINGS.location,
        linkExpiryHours:
          typeof raw.linkExpiryHours === 'number'
            ? raw.linkExpiryHours
            : FALLBACK_SETTINGS.linkExpiryHours,
        maxDownloadsPerPurchase:
          typeof raw.maxDownloadsPerPurchase === 'number'
            ? raw.maxDownloadsPerPurchase
            : FALLBACK_SETTINGS.maxDownloadsPerPurchase,
        fallbackUgxPerUsd:
          typeof raw.fallbackUgxPerUsd === 'number'
            ? raw.fallbackUgxPerUsd
            : FALLBACK_SETTINGS.fallbackUgxPerUsd,
        hardCopyDeliveryFeeUgx:
          typeof raw.hardCopyDeliveryFeeUgx === 'number' ? raw.hardCopyDeliveryFeeUgx : 0,
      };
    }

    let siteContent: SiteContent = {
      ...FALLBACK_SITE_CONTENT,
      trustItems: FALLBACK_SITE_CONTENT.trustItems.map((it) => ({ ...it })),
    };
    if (contentSnap.exists()) {
      const raw = contentSnap.data();
      siteContent = {
        ...FALLBACK_SITE_CONTENT,
        ...(raw as Partial<SiteContent>),
        trustItems:
          Array.isArray(raw.trustItems) && raw.trustItems.length === 4
            ? (raw.trustItems as SiteContent['trustItems'])
            : FALLBACK_SITE_CONTENT.trustItems.map((it) => ({ ...it })),
        logoUrl: resolveStaticMediaUrl(
          typeof raw.logoUrl === 'string' ? raw.logoUrl : FALLBACK_SITE_CONTENT.logoUrl,
          true
        ),
        heroVideoUrl: resolveStaticMediaUrl(
          typeof raw.heroVideoUrl === 'string' ? raw.heroVideoUrl : '',
          true
        ),
        heroImageUrl:
          typeof raw.heroImageUrl === 'string' && raw.heroImageUrl.trim()
            ? raw.heroImageUrl
            : FALLBACK_SITE_CONTENT.heroImageUrl,
      };
    }

    const books: Book[] = booksSnap.docs.map((snap) => {
      const raw = snap.data();
      const updatedAt = toTimestampIso(raw.updatedAt);
      return {
        id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : snap.id,
        title: String(raw.title || 'Untitled Book'),
        subtitle: typeof raw.subtitle === 'string' && raw.subtitle ? raw.subtitle : undefined,
        author: String(raw.author || 'Wisdom Press'),
        isOwnPublication: Boolean(raw.isOwnPublication),
        category: String(raw.category || "Children's Books"),
        description: String(raw.description || ''),
        summary: String(raw.summary || ''),
        previewExcerpt: String(raw.previewExcerpt || ''),
        priceUgx: Number(raw.priceUgx) || 0,
        compareAtPriceUgx:
          typeof raw.compareAtPriceUgx === 'number' ? raw.compareAtPriceUgx : undefined,
        format: raw.format === 'Print & PDF' ? 'Print & PDF' : 'Digital PDF',
        pages: Number(raw.pages) || 1,
        language: String(raw.language || 'English'),
        isbn: typeof raw.isbn === 'string' && raw.isbn ? raw.isbn : undefined,
        publishedYear: Number(raw.publishedYear) || 2026,
        coverUrl: resolveStaticMediaUrl(
          typeof raw.coverUrl === 'string' ? raw.coverUrl : undefined,
          true
        ),
        featured: Boolean(raw.featured),
        bestseller: Boolean(raw.bestseller),
        newArrival: Boolean(raw.newArrival),
        hasPdf: Boolean(raw.hasPdf),
        downloadCount: Number(raw.downloadCount) || 0,
        rating: Number(raw.rating) || 0,
        reviewCount: Number(raw.reviewCount) || 0,
        hardCopyEnabled: Boolean(raw.hardCopyEnabled),
        hardCopyPriceUgx:
          typeof raw.hardCopyPriceUgx === 'number' ? raw.hardCopyPriceUgx : null,
        hardCopyStock: typeof raw.hardCopyStock === 'number' ? raw.hardCopyStock : null,
        createdAt: updatedAt,
        updatedAt,
      };
    });

    const sortedCategories = categoriesSnap.docs
      .map((snap) => {
        const raw = snap.data();
        return {
          name: typeof raw.name === 'string' ? raw.name.trim() : '',
          order: typeof raw.order === 'number' ? raw.order : 999,
        };
      })
      .filter((c) => Boolean(c.name))
      .sort((a, b) => a.order - b.order)
      .map((c) => c.name);
    const categories = sortedCategories.length > 0 ? sortedCategories : [...BOOK_CATEGORIES];

    const coupons: Coupon[] = couponsSnap.docs.map((snap) => {
      const raw = snap.data();
      return {
        id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : snap.id,
        code: String(raw.code || '').toUpperCase(),
        title: String(raw.title || 'Special Offer'),
        description: String(raw.description || ''),
        discountType:
          raw.discountType === 'fixed_ugx' ? 'fixed_ugx' : 'percent',
        discountValue: Number(raw.discountValue) || 1,
        minOrderUgx: Number(raw.minOrderUgx) || 0,
        maxUses: Number(raw.maxUses) || 100,
        usedCount: Number(raw.usedCount) || 0,
        active: Boolean(raw.active),
        expiresAt: String(raw.expiresAt || '2027-12-31T23:59:59.000Z'),
      };
    });

    const testimonials: Testimonial[] = testimonialsSnap.docs.map((snap) => {
      const raw = snap.data();
      return {
        id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : snap.id,
        name: String(raw.name || 'Reader'),
        role: String(raw.role || ''),
        location: String(raw.location || ''),
        quote: String(raw.quote || ''),
        rating: Math.min(5, Math.max(1, Number(raw.rating) || 5)),
        bookTitle: typeof raw.bookTitle === 'string' ? raw.bookTitle : undefined,
      };
    });

    const totalDownloads = books.reduce((sum, b) => sum + (Number(b.downloadCount) || 0), 0);
    const activeCoupons = coupons.filter((c) => c.active).length;

    return {
      stats: {
        totalRevenueUgx: 0,
        paidOrdersCount: 0,
        totalOrdersCount: 0,
        totalBooks: books.length,
        totalCustomers: 0,
        totalDownloads,
        activeCoupons,
        pendingReviews: 0,
        totalReviews: 0,
      },
      revenueSeries: [],
      revenueByCategory: [],
      books,
      categories,
      testimonials,
      reviews: [],
      siteContent,
      orders: [],
      coupons,
      customers: [],
      downloadLogs: [],
      settings,
      googleSheet: null,
      paymentConfig: {
        flutterwaveConfigured: false,
        webhookConfigured: false,
        smtpConfigured: false,
        allowTestMode: false,
      },
    };
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to load store data from Cloud Firestore.');
  }
}

export async function saveSiteContentDocStrict(
  user: User | null,
  sc: SiteContent
): Promise<void> {
  assertVerifiedAdmin(user);
  try {
    await setDoc(doc(db, 'siteContent', 'main'), toSiteContentDoc(sc));
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to save site content to Cloud Firestore.');
  }
}

export async function saveSettingsDocStrict(
  user: User | null,
  s: StoreSettings
): Promise<void> {
  assertVerifiedAdmin(user);
  try {
    await setDoc(doc(db, 'settings', 'store'), toSettingsDoc(s));
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to save store settings to Cloud Firestore.');
  }
}

export async function saveBookDocStrict(user: User | null, book: Book): Promise<void> {
  assertVerifiedAdmin(user);
  try {
    const bDoc = toBookDoc(book);
    await setDoc(doc(db, 'books', bDoc.id), bDoc);
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to save book to Cloud Firestore.');
  }
}

export async function deleteBookDocStrict(user: User | null, bookId: string): Promise<void> {
  assertVerifiedAdmin(user);
  try {
    await deleteDoc(doc(db, 'books', safeDocId(bookId)));
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to delete book from Cloud Firestore.');
  }
}

export async function saveCategoryDocStrict(
  user: User | null,
  name: string,
  order: number
): Promise<void> {
  assertVerifiedAdmin(user);
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    throw new Error('Category name must be between 2 and 80 characters.');
  }
  try {
    const cDoc = toCategoryDoc(trimmed, order);
    await setDoc(doc(db, 'categories', cDoc.id), cDoc);
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to save category to Cloud Firestore.');
  }
}

export async function deleteCategoryDocStrict(user: User | null, name: string): Promise<void> {
  assertVerifiedAdmin(user);
  try {
    await deleteDoc(doc(db, 'categories', `cat-${safeDocId(name)}`));
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to delete category from Cloud Firestore.');
  }
}

export async function renameCategoryDocStrict(
  user: User | null,
  oldName: string,
  newName: string,
  order: number,
  affectedBooks: Book[]
): Promise<void> {
  assertVerifiedAdmin(user);
  const trimmed = newName.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    throw new Error('Category name must be between 2 and 80 characters.');
  }
  try {
    const batch = writeBatch(db);
    const oldId = `cat-${safeDocId(oldName)}`;
    const nextDoc = toCategoryDoc(trimmed, order);
    if (oldId !== nextDoc.id) {
      batch.delete(doc(db, 'categories', oldId));
    }
    batch.set(doc(db, 'categories', nextDoc.id), nextDoc);
    for (const book of affectedBooks) {
      const updated = toBookDoc({ ...book, category: trimmed });
      batch.set(doc(db, 'books', updated.id), updated);
    }
    await batch.commit();
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to rename category in Cloud Firestore.');
  }
}

export async function saveCouponDocStrict(user: User | null, coupon: Coupon): Promise<void> {
  assertVerifiedAdmin(user);
  const code = String(coupon.code || '').trim().toUpperCase();
  if (code.length < 2 || code.length > 32) {
    throw new Error('Promo code must be between 2 and 32 characters.');
  }
  try {
    const cpDoc = toCouponDoc({ ...coupon, code });
    await setDoc(doc(db, 'coupons', cpDoc.id), cpDoc);
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to save promo code to Cloud Firestore.');
  }
}

export async function deleteCouponDocStrict(user: User | null, couponId: string): Promise<void> {
  assertVerifiedAdmin(user);
  try {
    await deleteDoc(doc(db, 'coupons', safeDocId(couponId)));
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to delete promo code from Cloud Firestore.');
  }
}

export async function saveTestimonialDocStrict(
  user: User | null,
  testimonial: Testimonial
): Promise<void> {
  assertVerifiedAdmin(user);
  if (!testimonial.name.trim() || !testimonial.quote.trim()) {
    throw new Error('Name and quote are required.');
  }
  try {
    const tDoc = toTestimonialDoc(testimonial);
    await setDoc(doc(db, 'testimonials', tDoc.id), tDoc);
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to save testimonial to Cloud Firestore.');
  }
}

export async function deleteTestimonialDocStrict(
  user: User | null,
  testimonialId: string
): Promise<void> {
  assertVerifiedAdmin(user);
  try {
    await deleteDoc(doc(db, 'testimonials', safeDocId(testimonialId)));
  } catch (err) {
    throw toFriendlyFirestoreError(err, 'Failed to delete testimonial from Cloud Firestore.');
  }
}

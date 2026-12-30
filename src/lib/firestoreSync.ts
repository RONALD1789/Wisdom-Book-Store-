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
import type {
  Book,
  Coupon,
  SiteContent,
  StoreSettings,
  Testimonial,
} from '../types.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

const ADMIN_EMAIL = 'wandyakaronald0@gmail.com';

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
  return Boolean(
    user &&
      user.emailVerified &&
      (user.email || '').toLowerCase() === ADMIN_EMAIL
  );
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
    supportEmail: String(s.supportEmail || ADMIN_EMAIL).trim().slice(0, 160),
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

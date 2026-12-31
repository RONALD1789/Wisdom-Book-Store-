import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  Book,
  Coupon,
  DownloadLog,
  GoogleSheetConfig,
  Order,
  Review,
  SiteContent,
  StoreSettings,
  Testimonial,
} from '../src/types.ts';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  DEFAULT_SITE_CONTENT,
  INITIAL_BOOKS,
  INITIAL_COUPONS,
  INITIAL_TESTIMONIALS,
} from './seedData.ts';
import { ensurePrivateDirs, generateBookPdf, getBookPdfPath, PRIVATE_STORAGE_DIR } from './pdfGenerator.ts';

export interface StoredDownloadToken {
  token: string;
  orderId: string;
  bookId: string;
  bookTitle: string;
  customerEmail: string;
  createdAt: string;
  expiresAt: string;
  maxDownloads: number;
  downloadCount: number;
  revoked?: boolean;
}

export interface ServerDatabase {
  books: Book[];
  categories: string[];
  coupons: Coupon[];
  orders: Order[];
  downloadTokens: StoredDownloadToken[];
  downloadLogs: DownloadLog[];
  testimonials: Testimonial[];
  reviews: Review[];
  settings: StoreSettings;
  siteContent: SiteContent;
  googleSheet?: GoogleSheetConfig | null;
}

const STORE_FILE = path.resolve(PRIVATE_STORAGE_DIR, 'store.json');

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

export function getSigningSecret(): string {
  return process.env.DOWNLOAD_SIGNING_SECRET?.trim() || EPHEMERAL_SECRET;
}

let dbCache: ServerDatabase | null = null;

function persistStore(db: ServerDatabase): void {
  ensurePrivateDirs();
  const tmpPath = `${STORE_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_FILE);
}

function buildFreshDatabase(): ServerDatabase {
  return {
    books: [...INITIAL_BOOKS],
    categories: [...DEFAULT_CATEGORIES],
    coupons: [...INITIAL_COUPONS],
    orders: [],
    downloadTokens: [],
    downloadLogs: [],
    testimonials: [...INITIAL_TESTIMONIALS],
    reviews: [],
    settings: { ...DEFAULT_SETTINGS },
    siteContent: {
      ...DEFAULT_SITE_CONTENT,
      trustItems: DEFAULT_SITE_CONTENT.trustItems.map((it) => ({ ...it })),
    },
  };
}

export async function initServerStore(): Promise<ServerDatabase> {
  ensurePrivateDirs();
  if (dbCache) return dbCache;

  let changed = false;
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ServerDatabase>;
      if (
        !Array.isArray(parsed.books) ||
        !Array.isArray(parsed.categories) ||
        parsed.categories.length === 0 ||
        !Array.isArray(parsed.coupons) ||
        !Array.isArray(parsed.orders) ||
        !Array.isArray(parsed.downloadTokens) ||
        !Array.isArray(parsed.downloadLogs) ||
        !Array.isArray(parsed.testimonials) ||
        !parsed.settings ||
        !parsed.siteContent ||
        typeof parsed.siteContent.logoUrl !== 'string' ||
        !Array.isArray(parsed.siteContent.trustItems) ||
        parsed.siteContent.trustItems.length !== 4
      ) {
        changed = true;
      }
      dbCache = {
        books: Array.isArray(parsed.books) ? parsed.books : [...INITIAL_BOOKS],
        categories:
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : [...DEFAULT_CATEGORIES],
        coupons: Array.isArray(parsed.coupons) ? parsed.coupons : [...INITIAL_COUPONS],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        downloadTokens: Array.isArray(parsed.downloadTokens) ? parsed.downloadTokens : [],
        downloadLogs: Array.isArray(parsed.downloadLogs) ? parsed.downloadLogs : [],
        testimonials: Array.isArray(parsed.testimonials)
          ? parsed.testimonials
          : [...INITIAL_TESTIMONIALS],
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        siteContent: {
          ...DEFAULT_SITE_CONTENT,
          ...(parsed.siteContent || {}),
          logoUrl: typeof parsed.siteContent?.logoUrl === 'string' ? parsed.siteContent.logoUrl : '',
          heroVideoUrl:
            typeof parsed.siteContent?.heroVideoUrl === 'string' ? parsed.siteContent.heroVideoUrl : '',
          heroVideoFit:
            parsed.siteContent?.heroVideoFit === 'cover' ||
            parsed.siteContent?.heroVideoFit === 'contain'
              ? parsed.siteContent.heroVideoFit
              : 'auto',
          trustItems:
            Array.isArray(parsed.siteContent?.trustItems) && parsed.siteContent.trustItems.length === 4
              ? parsed.siteContent.trustItems
              : DEFAULT_SITE_CONTENT.trustItems.map((it) => ({ ...it })),
        },
        googleSheet:
          parsed.googleSheet &&
          typeof parsed.googleSheet.spreadsheetId === 'string' &&
          parsed.googleSheet.spreadsheetId.trim()
            ? parsed.googleSheet
            : null,
      };
    } catch {
      dbCache = buildFreshDatabase();
      changed = true;
    }
  } else {
    dbCache = buildFreshDatabase();
    changed = true;
  }

  // Ensure every book marked hasPdf has a real PDF inside private_storage/pdfs/
  for (const book of dbCache.books) {
    if (book.hasPdf) {
      const pdfPath = getBookPdfPath(book.id);
      if (!fs.existsSync(pdfPath)) {
        try {
          const size = await generateBookPdf(book, pdfPath);
          book.pdfSizeBytes = size;
          changed = true;
        } catch (err) {
          console.error(`Failed generating initial PDF for ${book.id}:`, err);
        }
      } else if (!book.pdfSizeBytes) {
        book.pdfSizeBytes = fs.statSync(pdfPath).size;
        changed = true;
      }
    }
  }

  if (changed || !fs.existsSync(STORE_FILE)) {
    persistStore(dbCache);
  }

  return dbCache;
}

export function getStore(): ServerDatabase {
  if (!dbCache) {
    throw new Error('Server store not initialized');
  }
  return dbCache;
}

export function saveStore(): void {
  if (!dbCache) return;
  persistStore(dbCache);
}

export function createSignedDownloadToken(payload: {
  orderId: string;
  bookId: string;
  bookTitle: string;
  customerEmail: string;
  expiryHours: number;
  maxDownloads: number;
}): StoredDownloadToken {
  const nonce = crypto.randomBytes(18).toString('base64url');
  const expiresMs = Date.now() + Math.max(1, expiryHoursToSafeNumber(payload.expiryHours)) * 3600 * 1000;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${payload.orderId}.${payload.bookId}.${expiresMs}.${nonce}`)
    .digest('base64url')
    .slice(0, 24);
  const token = `${nonce}.${sig}`;
  const nowIso = new Date().toISOString();
  const record: StoredDownloadToken = {
    token,
    orderId: payload.orderId,
    bookId: payload.bookId,
    bookTitle: payload.bookTitle,
    customerEmail: payload.customerEmail.toLowerCase(),
    createdAt: nowIso,
    expiresAt: new Date(expiresMs).toISOString(),
    maxDownloads: Math.max(1, payload.maxDownloads),
    downloadCount: 0,
  };
  const db = getStore();
  db.downloadTokens.push(record);
  saveStore();
  return record;
}

function expiryHoursToSafeNumber(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) return 72;
  return Math.min(hours, 24 * 365);
}

export function verifyTokenSignature(token: string, record: StoredDownloadToken): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, providedSig] = parts;
  const expiresMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expiresMs)) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${record.orderId}.${record.bookId}.${expiresMs}.${nonce}`)
    .digest('base64url')
    .slice(0, 24);

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

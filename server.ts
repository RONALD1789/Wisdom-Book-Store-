import { execFile } from 'child_process';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);
import {
  getAdminEmail,
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthedRequest,
} from './server/auth.ts';
import { isSmtpConfigured, sendOrderConfirmationEmail } from './server/email.ts';
import {
  REVIEW_STATUSES,
  applyReviewStats,
  createReviewId,
  findVerifiedPurchase,
  isSubmissionAllowed,
  isValidRating,
  normalizeComment,
  normalizeName,
  normalizeTitle,
  sortReviewsNewestFirst,
  summarizeReviews,
  toAdminReview,
  toPublicReview,
  validateReviewContent,
} from './server/reviews.ts';
import {
  ensurePrivateDirs,
  generateBookPdf,
  getBookPdfPath,
  PRIVATE_PDF_DIR,
  PRIVATE_STORAGE_DIR,
  PRIVATE_UPLOADS_COVERS_DIR,
} from './server/pdfGenerator.ts';
import {
  createSignedDownloadToken,
  getStore,
  initServerStore,
  saveStore,
  verifyTokenSignature,
} from './server/store.ts';
import {
  type Book,
  type BookCategory,
  type BookFormat,
  type Coupon,
  type CurrencyCode,
  type CustomerSummary,
  type DownloadLinkInfo,
  type ExchangeRateState,
  type Order,
  type OrderEdition,
  type OrderItem,
  type Review,
  type ReviewStatus,
  type SiteContent,
  type Testimonial,
} from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

let cachedExchangeRate: ExchangeRateState = {
  ugxPerUsd: 3700,
  source: 'fallback',
  updatedAt: new Date(0).toISOString(),
};

async function fetchLiveExchangeRate(force = false): Promise<ExchangeRateState> {
  const db = getStore();
  const fallback = db.settings.fallbackUgxPerUsd > 1000 ? db.settings.fallbackUgxPerUsd : 3700;
  const ageMs = Date.now() - Date.parse(cachedExchangeRate.updatedAt);

  if (!force && ageMs < 6 * 3600 * 1000 && cachedExchangeRate.source !== 'fallback') {
    return { ...cachedExchangeRate, source: 'cached' };
  }

  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const apiUrl = process.env.EXCHANGE_RATE_API_URL?.trim() || 'https://open.er-api.com/v6/latest/UGX';
    const parsedUrl = new URL(apiUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('Invalid exchange rate API URL');
    }
    const controller = new AbortController();
    timeout = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(parsedUrl.toString(), { signal: controller.signal });
    if (resp.ok) {
      const json = (await resp.json()) as { rates?: { USD?: number } };
      const usdPerUgx = json?.rates?.USD;
      if (typeof usdPerUgx === 'number' && usdPerUgx > 0 && usdPerUgx < 0.01) {
        const ugxPerUsd = Math.round(1 / usdPerUgx);
        cachedExchangeRate = {
          ugxPerUsd,
          source: 'live',
          updatedAt: new Date().toISOString(),
        };
        return cachedExchangeRate;
      }
    }
  } catch {
    // fallback gracefully
  } finally {
    if (timeout) clearTimeout(timeout);
  }

  cachedExchangeRate = {
    ugxPerUsd: fallback,
    source: 'fallback',
    updatedAt: new Date().toISOString(),
  };
  return cachedExchangeRate;
}

function getAppBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) return envUrl.replace(/\/$/, '');
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function isFlutterwaveConfigured(): boolean {
  return Boolean(process.env.FLW_SECRET_KEY?.trim());
}

function isWebhookConfigured(): boolean {
  return Boolean(process.env.FLW_WEBHOOK_HASH?.trim());
}

function allowSandboxTestMode(): boolean {
  return !isFlutterwaveConfigured() && process.env.NODE_ENV !== 'production';
}

function buildPublicBook(b: Book): Book {
  return {
    id: b.id,
    title: b.title,
    subtitle: b.subtitle,
    author: b.author,
    isOwnPublication: b.isOwnPublication,
    category: b.category,
    description: b.description,
    summary: b.summary,
    previewExcerpt: b.previewExcerpt,
    priceUgx: b.priceUgx,
    compareAtPriceUgx: b.compareAtPriceUgx,
    format: b.format,
    pages: b.pages,
    language: b.language,
    isbn: b.isbn,
    publishedYear: b.publishedYear,
    coverUrl: b.coverUrl,
    coverPalette: b.coverPalette,
    featured: b.featured,
    bestseller: b.bestseller,
    newArrival: b.newArrival,
    hasPdf: b.hasPdf,
    pdfSizeBytes: b.pdfSizeBytes,
    downloadCount: b.downloadCount,
    rating: b.rating,
    reviewCount: b.reviewCount,
    hardCopyEnabled: Boolean(b.hardCopyEnabled && typeof b.hardCopyPriceUgx === 'number' && b.hardCopyPriceUgx >= 1000),
    hardCopyPriceUgx:
      typeof b.hardCopyPriceUgx === 'number' && b.hardCopyPriceUgx >= 1000
        ? b.hardCopyPriceUgx
        : null,
    hardCopyStock:
      typeof b.hardCopyStock === 'number' && Number.isFinite(b.hardCopyStock)
        ? Math.max(0, Math.round(b.hardCopyStock))
        : null,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

function computeCouponDiscount(
  coupon: Coupon | undefined,
  subtotalUgx: number
): { valid: boolean; discountUgx: number; message: string } {
  if (!coupon || !coupon.active) {
    return { valid: false, discountUgx: 0, message: 'Promo code not found or inactive.' };
  }
  if (Date.parse(coupon.expiresAt) < Date.now()) {
    return { valid: false, discountUgx: 0, message: 'This promo code has expired.' };
  }
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    return { valid: false, discountUgx: 0, message: 'This promo code has reached its usage limit.' };
  }
  if (subtotalUgx < coupon.minOrderUgx) {
    return {
      valid: false,
      discountUgx: 0,
      message: `Minimum order of UGX ${coupon.minOrderUgx.toLocaleString()} required for ${coupon.code}.`,
    };
  }
  let discountUgx = 0;
  if (coupon.discountType === 'percent') {
    discountUgx = Math.round((subtotalUgx * Math.min(90, Math.max(1, coupon.discountValue))) / 100);
  } else {
    discountUgx = Math.min(subtotalUgx - 1000, Math.max(0, Math.round(coupon.discountValue)));
  }
  if (discountUgx < 0) discountUgx = 0;
  return {
    valid: true,
    discountUgx,
    message: `${coupon.title} applied (-UGX ${discountUgx.toLocaleString()}).`,
  };
}

function getOrderDownloadLinks(orderId: string): DownloadLinkInfo[] {
  const db = getStore();
  return db.downloadTokens
    .filter((t) => t.orderId === orderId && !t.revoked)
    .map((t) => ({
      bookId: t.bookId,
      title: t.bookTitle,
      token: t.token,
      downloadUrl: `/api/downloads/${encodeURIComponent(t.token)}`,
      expiresAt: t.expiresAt,
      maxDownloads: t.maxDownloads,
      downloadCount: t.downloadCount,
    }));
}

async function fulfillPaidOrder(
  order: Order,
  req: Request,
  flwTransactionId?: string
): Promise<Order> {
  const db = getStore();
  if (order.status === 'paid') {
    return { ...order, downloadLinks: getOrderDownloadLinks(order.id) };
  }

  order.status = 'paid';
  order.paidAt = new Date().toISOString();
  if (flwTransactionId) {
    order.flwTransactionId = String(flwTransactionId);
  }

  if (order.couponCode) {
    const coupon = db.coupons.find(
      (c) => c.code.toUpperCase() === order.couponCode?.toUpperCase()
    );
    if (coupon) {
      coupon.usedCount += 1;
    }
  }

  const hasHardCopy = order.items.some((it) => it.edition === 'hard_copy');
  order.hasHardCopy = hasHardCopy;
  if (hasHardCopy) {
    if (!order.fulfillmentStatus || order.fulfillmentStatus === 'not_required') {
      order.fulfillmentStatus = 'pending';
    }
  } else {
    order.fulfillmentStatus = 'not_required';
  }

  const links: DownloadLinkInfo[] = [];
  for (const item of order.items) {
    const book = db.books.find((b) => b.id === item.bookId);
    if (!book) continue;
    if (item.edition === 'hard_copy') {
      if (typeof book.hardCopyStock === 'number' && Number.isFinite(book.hardCopyStock)) {
        book.hardCopyStock = Math.max(0, Math.round(book.hardCopyStock) - item.quantity);
      }
      continue;
    }
    if (book.hasPdf) {
      const tokenRecord = createSignedDownloadToken({
        orderId: order.id,
        bookId: book.id,
        bookTitle: book.title,
        customerEmail: order.customerEmail,
        expiryHours: db.settings.linkExpiryHours,
        maxDownloads: db.settings.maxDownloadsPerPurchase,
      });
      links.push({
        bookId: tokenRecord.bookId,
        title: tokenRecord.bookTitle,
        token: tokenRecord.token,
        downloadUrl: `/api/downloads/${encodeURIComponent(tokenRecord.token)}`,
        expiresAt: tokenRecord.expiresAt,
        maxDownloads: tokenRecord.maxDownloads,
        downloadCount: tokenRecord.downloadCount,
      });
    }
  }

  order.emailStatus = 'pending';
  saveStore();

  const emailStatus = await sendOrderConfirmationEmail(order, links, getAppBaseUrl(req));
  order.emailStatus = emailStatus;
  saveStore();

  return {
    ...order,
    downloadLinks: links,
  };
}

function safeDownloadFilename(title: string): string {
  const cleaned = title.replace(/[^a-zA-Z0-9 _-]+/g, '').trim().replace(/\s+/g, '_');
  return `${cleaned || 'wisdom_book'}.pdf`;
}

// Configure multer for admin PDF & cover uploads
ensurePrivateDirs();
const MAX_SINGLE_UPLOAD_BYTES = 50 * 1024 * 1024; // 50MB max single upload
const MAX_PDF_UPLOAD_BYTES = 100 * 1024 * 1024; // 100MB max PDF via chunked upload
const PRIVATE_TMP_UPLOADS_DIR = path.resolve(PRIVATE_STORAGE_DIR, 'tmp_uploads');

function ensureTmpUploadDir(uploadId?: string): string {
  fs.mkdirSync(PRIVATE_TMP_UPLOADS_DIR, { recursive: true });
  if (!uploadId) return PRIVATE_TMP_UPLOADS_DIR;
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(uploadId)) {
    throw new Error('Invalid upload session ID.');
  }
  const resolved = path.resolve(PRIVATE_TMP_UPLOADS_DIR, uploadId);
  if (!resolved.startsWith(PRIVATE_TMP_UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

function cleanupTmpUploadDir(uploadId: string): void {
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(uploadId)) return;
  const resolved = path.resolve(PRIVATE_TMP_UPLOADS_DIR, uploadId);
  if (resolved.startsWith(PRIVATE_TMP_UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.rmSync(resolved, { recursive: true, force: true });
    } catch {
      // ignore cleanup failures
    }
  }
}

function sweepStaleTmpUploads(): void {
  try {
    if (!fs.existsSync(PRIVATE_TMP_UPLOADS_DIR)) return;
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const entry of fs.readdirSync(PRIVATE_TMP_UPLOADS_DIR)) {
      const full = path.resolve(PRIVATE_TMP_UPLOADS_DIR, entry);
      if (!full.startsWith(PRIVATE_TMP_UPLOADS_DIR + path.sep)) continue;
      const st = fs.statSync(full);
      if (st.isDirectory() && st.mtimeMs < cutoff) {
        fs.rmSync(full, { recursive: true, force: true });
      }
    }
  } catch {
    // ignore sweep failures
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SINGLE_UPLOAD_BYTES,
  },
});

const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function isValidPdfBuffer(buf: Buffer | undefined): boolean {
  if (!buf || buf.length < 5) return false;
  // Per PDF spec, %PDF- header may appear anywhere in the first 1024 bytes
  const head = buf.subarray(0, Math.min(buf.length, 1024));
  return head.indexOf('%PDF-') !== -1;
}

function resolveSafeImageExt(file: Express.Multer.File): string | null {
  const buf = file.buffer;
  if (!buf || buf.length < 12) return null;
  // Check magic bytes first so renamed/extensionless PNG, JPG, and WebP files work reliably
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return '.png';
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return '.webp';
  }
  // Explicitly reject SVG or non-image content (XSS safety)
  const head = buf.subarray(0, 128).toString('utf8').toLowerCase();
  if (head.includes('<svg') || head.includes('<?xml')) {
    return null;
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ALLOWED_IMAGE_EXT.has(ext) && /^image\/(jpeg|jpg|png|webp)$/i.test(file.mimetype || '')) {
    return ext === '.jpeg' ? '.jpg' : ext;
  }
  return null;
}

function safeDeleteStoredLogo(logoUrl: string): void {
  if (!logoUrl || !logoUrl.startsWith('/api/covers/logo-')) return;
  const name = logoUrl.slice('/api/covers/'.length);
  if (!/^logo-[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(name)) return;
  const target = path.resolve(PRIVATE_UPLOADS_COVERS_DIR, name);
  if (target.startsWith(PRIVATE_UPLOADS_COVERS_DIR + path.sep) && fs.existsSync(target)) {
    try {
      fs.unlinkSync(target);
    } catch {
      // ignore cleanup failures
    }
  }
}

const PRIVATE_VIDEOS_DIR = path.resolve(PRIVATE_STORAGE_DIR, 'videos');
const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024; // 100MB max banner video

function ensureVideosDir(): void {
  fs.mkdirSync(PRIVATE_VIDEOS_DIR, { recursive: true });
}

const SUPPORTED_VIDEO_EXTS = new Set(['.mp4', '.m4v', '.webm', '.mov', '.mkv', '.avi', '.ogv']);
const HERO_VIDEO_FILENAME_REGEX = /^hero-[a-zA-Z0-9_-]+\.(mp4|m4v|webm|mov|mkv|avi|ogv)$/i;

function resolveSafeVideoExt(
  buf: Buffer | undefined,
  originalname = '',
  mimetype = ''
): '.mp4' | '.m4v' | '.webm' | '.mov' | '.mkv' | '.avi' | '.ogv' | null {
  if (!buf || buf.length < 12) return null;
  const ext = path.extname(originalname).toLowerCase();
  const mime = (mimetype || '').toLowerCase();

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    if (ext === '.mkv' || mime.includes('matroska')) {
      return '.mkv';
    }
    return '.webm';
  }
  // AVI: 'RIFF'....'AVI '
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'AVI '
  ) {
    return '.avi';
  }
  // Ogg Video: 'OggS'
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') {
    return '.ogv';
  }
  // ISO BMFF (MP4 / M4V / QuickTime MOV): 'ftyp' at bytes 4..7
  const box = buf.subarray(4, 8).toString('ascii');
  if (box === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'qt  ' || ext === '.mov' || mime === 'video/quicktime') {
      return '.mov';
    }
    if (brand === 'm4v ' || ext === '.m4v' || mime === 'video/x-m4v') {
      return '.m4v';
    }
    return '.mp4';
  }
  return null;
}

function getVideoMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.m4v') return 'video/mp4';
  if (ext === '.mkv') return 'video/x-matroska';
  if (ext === '.avi') return 'video/x-msvideo';
  if (ext === '.ogv') return 'video/ogg';
  return 'video/mp4';
}

interface VideoProbeInfo {
  codec: string;
  pixFmt: string;
  width?: number;
  height?: number;
  rotated90: boolean;
}

async function probeVideoWithFfmpeg(filePath: string): Promise<VideoProbeInfo | null> {
  let stderr = '';
  try {
    await execFileAsync('ffmpeg', ['-hide_banner', '-i', filePath], { timeout: 15000 });
  } catch (err: unknown) {
    stderr =
      err && typeof err === 'object' && 'stderr' in err
        ? String((err as { stderr?: unknown }).stderr || '')
        : '';
  }
  if (!stderr) return null;
  const videoLineMatch = /Stream\s+#\d+:\d+.*?Video:\s*([^\r\n]+)/i.exec(stderr);
  if (!videoLineMatch) return null;
  const line = videoLineMatch[1];
  const codec = (line.split(/[\s,]/)[0] || '').toLowerCase();
  const dimMatch = /\b(\d{2,5})x(\d{2,5})\b/.exec(line);
  const rawWidth = dimMatch ? Number(dimMatch[1]) : undefined;
  const rawHeight = dimMatch ? Number(dimMatch[2]) : undefined;
  const pixMatch = /\b(yuv\w+|nv\d+|rgb\w*|bgr\w*|gray\w*)\b/i.exec(line);
  const pixFmt = pixMatch ? pixMatch[1].toLowerCase() : '';
  const rotated90 =
    /rotate\s*:\s*(90|270|-90|-270)\b/i.test(stderr) ||
    /rotation\s+of\s+(-?90|-?270)(?:\.\d+)?\s+degrees/i.test(stderr);

  const width = rotated90 ? rawHeight : rawWidth;
  const height = rotated90 ? rawWidth : rawHeight;
  return { codec, pixFmt, width, height, rotated90 };
}

async function optimizeHeroVideoForWeb(
  srcPath: string,
  originalExt: string
): Promise<{
  finalPath: string;
  finalName: string;
  optimized: boolean;
  width?: number;
  height?: number;
}> {
  const dir = path.dirname(srcPath);
  const baseNoExt = path.basename(srcPath, originalExt);
  const targetName = `${baseNoExt}.mp4`;
  const targetPath = path.resolve(dir, targetName);
  const tmpOutPath = path.resolve(dir, `${baseNoExt}.opt.tmp.mp4`);

  const probe = await probeVideoWithFfmpeg(srcPath).catch(() => null);
  const isAlreadyFastWebMp4 =
    probe?.codec === 'h264' &&
    probe?.pixFmt === 'yuv420p' &&
    originalExt.toLowerCase() === '.mp4' &&
    !probe?.rotated90;

  const args = isAlreadyFastWebMp4
    ? [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        srcPath,
        '-map',
        '0:v:0',
        '-c:v',
        'copy',
        '-an',
        '-movflags',
        '+faststart',
        tmpOutPath,
      ]
    : [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        srcPath,
        '-map',
        '0:v:0',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '24',
        '-pix_fmt',
        'yuv420p',
        '-vf',
        "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        '-an',
        '-movflags',
        '+faststart',
        tmpOutPath,
      ];

  try {
    await execFileAsync('ffmpeg', args, { timeout: isAlreadyFastWebMp4 ? 30000 : 120000 });
    const stat = fs.existsSync(tmpOutPath) ? fs.statSync(tmpOutPath) : null;
    if (stat && stat.size > 0) {
      if (srcPath !== targetPath && fs.existsSync(srcPath)) {
        try {
          fs.unlinkSync(srcPath);
        } catch {
          // ignore
        }
      }
      fs.renameSync(tmpOutPath, targetPath);
      const afterProbe = await probeVideoWithFfmpeg(targetPath).catch(() => null);
      return {
        finalPath: targetPath,
        finalName: targetName,
        optimized: true,
        width: afterProbe?.width ?? probe?.width,
        height: afterProbe?.height ?? probe?.height,
      };
    }
  } catch (err) {
    console.warn('Hero video optimization skipped; keeping original upload:', err instanceof Error ? err.message : err);
  } finally {
    if (fs.existsSync(tmpOutPath)) {
      try {
        fs.unlinkSync(tmpOutPath);
      } catch {
        // ignore
      }
    }
  }

  return {
    finalPath: srcPath,
    finalName: path.basename(srcPath),
    optimized: false,
    width: probe?.width,
    height: probe?.height,
  };
}

function safeDeleteStoredHeroVideo(videoUrl?: string): void {
  if (!videoUrl || !videoUrl.startsWith('/api/media/hero/hero-')) return;
  const name = videoUrl.slice('/api/media/hero/'.length);
  if (!HERO_VIDEO_FILENAME_REGEX.test(name)) return;
  const target = path.resolve(PRIVATE_VIDEOS_DIR, name);
  if (target.startsWith(PRIVATE_VIDEOS_DIR + path.sep) && fs.existsSync(target)) {
    try {
      fs.unlinkSync(target);
    } catch {
      // ignore cleanup failures
    }
  }
}

function runUploadMiddleware(
  mw: (req: Request, res: Response, cb: (err?: unknown) => void) => void
) {
  return (req: Request, res: Response, next: (err?: unknown) => void): void => {
    mw(req, res, (err?: unknown) => {
      if (err) {
        const message =
          err instanceof multer.MulterError
            ? err.code === 'LIMIT_FILE_SIZE'
              ? 'Uploaded file is too large (maximum 50MB per request).'
              : `Upload error: ${err.message}`
            : err instanceof Error
            ? err.message
            : 'Invalid file upload.';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  };
}

async function startServer(): Promise<void> {
  await initServerStore();

  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Allowlist-based CORS for optional split-origin frontend hosting (e.g., Vercel + external API).
  // Never uses wildcard "*" so authenticated Bearer requests stay restricted to trusted origins.
  const allowedOrigins = new Set<string>();
  const addAllowedOrigin = (raw: string | undefined) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  };
  addAllowedOrigin(process.env.APP_URL);
  for (const item of String(process.env.CORS_ALLOWED_ORIGINS || '').split(',')) {
    addAllowedOrigin(item);
  }
  app.use('/api', (req, res, next) => {
    const origin = String(req.headers.origin || '').trim();
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Cache-Control');
      res.setHeader('Access-Control-Max-Age', '600');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  // Serve admin-uploaded cover images safely (ONLY covers, never PDFs)
  app.get('/api/covers/:filename', (req: Request, res: Response) => {
    const raw = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(raw)) {
      res.status(400).json({ error: 'Invalid cover filename' });
      return;
    }
    const resolved = path.resolve(PRIVATE_UPLOADS_COVERS_DIR, raw);
    if (!resolved.startsWith(PRIVATE_UPLOADS_COVERS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Cover not found' });
      return;
    }
    res.sendFile(resolved);
  });

  // Stream admin-uploaded hero banner videos with HTTP 206 byte-range support (ONLY hero videos, never PDFs)
  app.get('/api/media/hero/:filename', (req: Request, res: Response) => {
    const raw = String(req.params.filename || '');
    if (!HERO_VIDEO_FILENAME_REGEX.test(raw)) {
      res.status(400).json({ error: 'Invalid video filename' });
      return;
    }
    ensureVideosDir();
    const resolved = path.resolve(PRIVATE_VIDEOS_DIR, raw);
    if (!resolved.startsWith(PRIVATE_VIDEOS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Banner video not found' });
      return;
    }

    const stat = fs.statSync(resolved);
    const total = stat.size;
    const contentType = getVideoMimeType(raw);
    const range = req.headers.range;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = parseInt(match[1], 10);
      const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', end - start + 1);
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', total);
    fs.createReadStream(resolved).pipe(res);
  });

  // Public catalog, offers, testimonials, settings, exchange rate
  app.get('/api/catalog', async (_req: Request, res: Response) => {
    const db = getStore();
    const rate = await fetchLiveExchangeRate(false);
    const activeOffers = db.coupons
      .filter((c) => c.active && Date.parse(c.expiresAt) > Date.now())
      .map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        description: c.description,
        discountType: c.discountType,
        discountValue: c.discountValue,
        minOrderUgx: c.minOrderUgx,
        expiresAt: c.expiresAt,
      }));

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      books: db.books.map(buildPublicBook),
      categories: db.categories,
      offers: activeOffers,
      testimonials: db.testimonials,
      siteContent: db.siteContent,
      settings: {
        storeName: db.settings.storeName,
        mtnPhone: db.settings.mtnPhone,
        airtelPhone: db.settings.airtelPhone,
        supportEmail:
          db.settings.supportEmail?.trim().toLowerCase() === getAdminEmail()
            ? ''
            : db.settings.supportEmail,
        location: db.settings.location,
        linkExpiryHours: db.settings.linkExpiryHours,
        maxDownloadsPerPurchase: db.settings.maxDownloadsPerPurchase,
        fallbackUgxPerUsd:
          db.settings.fallbackUgxPerUsd > 1000 ? db.settings.fallbackUgxPerUsd : 3700,
        hardCopyDeliveryFeeUgx: Math.max(0, Math.round(Number(db.settings.hardCopyDeliveryFeeUgx) || 0)),
      },
      exchangeRate: rate,
      paymentConfig: {
        flutterwaveConfigured: isFlutterwaveConfigured(),
        webhookConfigured: isWebhookConfigured(),
        smtpConfigured: isSmtpConfigured(),
        allowTestMode: allowSandboxTestMode(),
      },
    });
  });

  app.get('/api/exchange-rate', async (req: Request, res: Response) => {
    const force = req.query.refresh === '1';
    const rate = await fetchLiveExchangeRate(force);
    res.json(rate);
  });

  // Validate coupon code server-side
  app.post('/api/coupons/validate', (req: Request, res: Response) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const itemsInput = Array.isArray(req.body?.items) ? req.body.items : [];
    const db = getStore();

    if (!code) {
      res.status(400).json({ valid: false, message: 'Enter a promo code.' });
      return;
    }

    let subtotalUgx = 0;
    for (const raw of itemsInput) {
      const book = db.books.find((b) => b.id === String(raw?.bookId || ''));
      const qty = Math.min(20, Math.max(1, Math.floor(Number(raw?.quantity || 1))));
      const edition: OrderEdition = raw?.edition === 'hard_copy' ? 'hard_copy' : 'digital';
      if (book && Number.isFinite(qty)) {
        if (edition === 'hard_copy' && book.hardCopyEnabled && typeof book.hardCopyPriceUgx === 'number' && book.hardCopyPriceUgx >= 1000) {
          subtotalUgx += book.hardCopyPriceUgx * qty;
        } else {
          subtotalUgx += book.priceUgx * qty;
        }
      }
    }

    const coupon = db.coupons.find((c) => c.code.toUpperCase() === code);
    const result = computeCouponDiscount(coupon, subtotalUgx);
    res.json({
      ...result,
      code,
      subtotalUgx,
      totalUgx: Math.max(0, subtotalUgx - result.discountUgx),
    });
  });

  // Initialize Payment (Server computes authoritative total — never trusts client prices!)
  app.post('/api/payments/initialize', optionalAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const db = getStore();
      const customerName = String(req.body?.customerName || '').trim();
      const customerEmail = String(req.body?.customerEmail || '').trim().toLowerCase();
      const customerPhone = String(req.body?.customerPhone || '').trim();
      const currencyRaw = String(req.body?.currency || 'UGX').toUpperCase();
      const currency: CurrencyCode = currencyRaw === 'USD' ? 'USD' : 'UGX';
      const paymentMethodRaw = String(req.body?.paymentMethod || 'mtn_momo');
      const allowedMethods = new Set(['mtn_momo', 'airtel_money', 'card', 'international']);
      const paymentMethod = allowedMethods.has(paymentMethodRaw)
        ? (paymentMethodRaw as Order['paymentMethod'])
        : 'mtn_momo';
      const couponCodeRaw = String(req.body?.couponCode || '').trim().toUpperCase();
      const itemsInput = Array.isArray(req.body?.items) ? req.body.items : [];

      if (customerName.length < 2 || customerName.length > 100) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!EMAIL_REGEX.test(customerEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address for PDF delivery.' });
        return;
      }
      if (itemsInput.length === 0) {
        res.status(400).json({ error: 'Your shopping cart is empty.' });
        return;
      }

      const orderItems: OrderItem[] = [];
      let subtotalUgx = 0;
      let hasHardCopy = false;

      for (const raw of itemsInput) {
        const bookId = String(raw?.bookId || '');
        const qty = Math.min(20, Math.max(1, Math.floor(Number(raw?.quantity || 1))));
        const edition: OrderEdition = raw?.edition === 'hard_copy' ? 'hard_copy' : 'digital';
        const book = db.books.find((b) => b.id === bookId);
        if (!book) {
          res.status(400).json({ error: 'One of the books in your cart is no longer available.' });
          return;
        }

        let unitPriceUgx = book.priceUgx;
        let itemHasPdf = Boolean(book.hasPdf);

        if (edition === 'hard_copy') {
          if (
            !book.hardCopyEnabled ||
            typeof book.hardCopyPriceUgx !== 'number' ||
            book.hardCopyPriceUgx < 1000
          ) {
            res.status(400).json({
              error: `Hard copy edition is currently not available for "${book.title}".`,
            });
            return;
          }
          if (
            typeof book.hardCopyStock === 'number' &&
            Number.isFinite(book.hardCopyStock) &&
            book.hardCopyStock < qty
          ) {
            res.status(400).json({
              error:
                book.hardCopyStock <= 0
                  ? `Sorry, hard copies of "${book.title}" are currently out of stock.`
                  : `Only ${book.hardCopyStock} hard copy unit(s) of "${book.title}" left in stock.`,
            });
            return;
          }
          unitPriceUgx = book.hardCopyPriceUgx;
          itemHasPdf = false;
          hasHardCopy = true;
        }

        const lineTotalUgx = unitPriceUgx * qty;
        subtotalUgx += lineTotalUgx;
        orderItems.push({
          bookId: book.id,
          title: book.title,
          author: book.author,
          quantity: qty,
          unitPriceUgx,
          lineTotalUgx,
          hasPdf: itemHasPdf,
          edition,
          coverUrl: book.coverUrl,
        });
      }

      // Hard copy delivery/pickup validation
      let deliveryMethod: 'delivery' | 'pickup' | undefined;
      let deliveryAddress: string | undefined;
      let deliveryCity: string | undefined;
      let deliveryNotes: string | undefined;
      let deliveryFeeUgx = 0;

      if (hasHardCopy) {
        if (customerPhone.replace(/\D/g, '').length < 7) {
          res.status(400).json({
            error: 'Please enter a valid phone number so we can coordinate your hard copy delivery or pickup.',
          });
          return;
        }
        deliveryMethod = req.body?.deliveryMethod === 'pickup' ? 'pickup' : 'delivery';
        if (deliveryMethod === 'delivery') {
          const addr = String(req.body?.deliveryAddress || '').trim().slice(0, 300);
          const city = String(req.body?.deliveryCity || '').trim().slice(0, 100);
          const notes = String(req.body?.deliveryNotes || '').trim().slice(0, 400);
          if (addr.length < 5) {
            res.status(400).json({
              error: 'Please provide your delivery address or landmark for hard copy shipping.',
            });
            return;
          }
          deliveryAddress = addr;
          deliveryCity = city || 'Kampala';
          deliveryNotes = notes || undefined;
          deliveryFeeUgx = Math.max(0, Math.round(Number(db.settings.hardCopyDeliveryFeeUgx) || 0));
        } else {
          deliveryNotes = String(req.body?.deliveryNotes || '').trim().slice(0, 400) || undefined;
        }
      }

      let discountUgx = 0;
      let appliedCouponCode: string | null = null;
      if (couponCodeRaw) {
        const coupon = db.coupons.find((c) => c.code.toUpperCase() === couponCodeRaw);
        const discountResult = computeCouponDiscount(coupon, subtotalUgx);
        if (discountResult.valid) {
          discountUgx = discountResult.discountUgx;
          appliedCouponCode = coupon!.code;
        }
      }

      const totalUgx = Math.max(1000, subtotalUgx - discountUgx) + deliveryFeeUgx;
      const rate = await fetchLiveExchangeRate(false);
      const chargedAmount =
        currency === 'USD'
          ? Math.max(0.5, Number((totalUgx / rate.ugxPerUsd).toFixed(2)))
          : totalUgx;

      const orderId = `ord-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const txRef = `WBS-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const order: Order = {
        id: orderId,
        txRef,
        customerName,
        customerEmail,
        customerPhone: customerPhone.slice(0, 30),
        customerUid: req.user?.uid || null,
        paymentMethod: isFlutterwaveConfigured() ? paymentMethod : 'sandbox_test',
        currency,
        exchangeRateUsed: rate.ugxPerUsd,
        subtotalUgx,
        discountUgx,
        couponCode: appliedCouponCode,
        totalUgx,
        chargedAmount,
        status: 'pending',
        emailStatus: 'pending',
        isTestOrder: !isFlutterwaveConfigured(),
        hasHardCopy,
        deliveryMethod,
        deliveryAddress,
        deliveryCity,
        deliveryNotes,
        deliveryFeeUgx,
        fulfillmentStatus: hasHardCopy ? 'pending' : 'not_required',
        items: orderItems,
        createdAt: new Date().toISOString(),
      };

      db.orders.unshift(order);
      saveStore();

      // LIVE Flutterwave Hosted Payment Flow
      if (isFlutterwaveConfigured()) {
        const flwSecret = process.env.FLW_SECRET_KEY!.trim();
        const redirectUrl = `${getAppBaseUrl(req)}/?payment=callback&tx_ref=${encodeURIComponent(txRef)}`;
        const paymentOptions =
          currency === 'UGX'
            ? paymentMethod === 'card'
              ? 'card'
              : 'mobilemoneyuganda,card'
            : 'card,account,ussd';

        const flwResp = await fetch('https://api.flutterwave.com/v3/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${flwSecret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: txRef,
            amount: chargedAmount,
            currency,
            redirect_url: redirectUrl,
            payment_options: paymentOptions,
            customer: {
              email: customerEmail,
              name: customerName,
              phonenumber: customerPhone || undefined,
            },
            customizations: {
              title: 'Wisdom Book Store',
              description: `Purchase of ${orderItems.length} book(s) — ${txRef}`,
            },
            meta: {
              orderId: order.id,
            },
          }),
        });

        const flwJson = (await flwResp.json()) as {
          status?: string;
          message?: string;
          data?: { link?: string };
        };

        if (!flwResp.ok || flwJson.status !== 'success' || !flwJson.data?.link) {
          order.status = 'failed';
          saveStore();
          res.status(502).json({
            error: flwJson.message || 'Unable to start Flutterwave checkout right now.',
          });
          return;
        }

        res.json({
          mode: 'flutterwave_live',
          orderId: order.id,
          txRef: order.txRef,
          checkoutUrl: flwJson.data.link,
          currency,
          chargedAmount,
          totalUgx,
          discountUgx,
        });
        return;
      }

      // Sandbox Preview Mode (strictly gated when FLW_SECRET_KEY is not set and NODE_ENV !== 'production')
      if (!allowSandboxTestMode()) {
        res.status(503).json({
          error:
            'Online payments are not yet configured. Please set FLW_SECRET_KEY in your server environment.',
        });
        return;
      }

      res.json({
        mode: 'sandbox_preview',
        orderId: order.id,
        txRef: order.txRef,
        currency,
        chargedAmount,
        totalUgx,
        discountUgx,
        message:
          'Flutterwave API keys are not configured yet. You can run a server-verified sandbox test order to preview automatic PDF delivery.',
      });
    } catch (err) {
      console.error('Payment initialize error:', err);
      res.status(500).json({ error: 'Unable to initialize checkout. Please try again.' });
    }
  });

  // Verify Payment Server-Side (NEVER trusts browser success flag alone!)
  app.post('/api/payments/verify', async (req: Request, res: Response) => {
    try {
      const txRef = String(req.body?.txRef || '').trim();
      const transactionId = String(req.body?.transactionId || '').trim();
      const sandboxConfirm = Boolean(req.body?.sandboxConfirm);

      if (!txRef) {
        res.status(400).json({ error: 'Missing transaction reference.' });
        return;
      }

      const db = getStore();
      const order = db.orders.find((o) => o.txRef === txRef);
      if (!order) {
        res.status(404).json({ error: 'Order reference not found.' });
        return;
      }

      if (order.status === 'paid') {
        res.json({
          verified: true,
          order: { ...order, downloadLinks: getOrderDownloadLinks(order.id) },
        });
        return;
      }

      if (isFlutterwaveConfigured()) {
        if (!transactionId) {
          res.status(400).json({ error: 'Missing Flutterwave transaction ID for verification.' });
          return;
        }
        const verifyResp = await fetch(
          `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${process.env.FLW_SECRET_KEY!.trim()}`,
              'Content-Type': 'application/json',
            },
          }
        );
        const verifyJson = (await verifyResp.json()) as {
          status?: string;
          data?: {
            id?: number;
            tx_ref?: string;
            status?: string;
            currency?: string;
            amount?: number;
          };
        };

        const d = verifyJson?.data;
        if (
          !verifyResp.ok ||
          verifyJson.status !== 'success' ||
          !d ||
          d.status !== 'successful' ||
          d.tx_ref !== order.txRef ||
          String(d.currency || '').toUpperCase() !== order.currency ||
          Number(d.amount || 0) < order.chargedAmount - 0.01
        ) {
          order.status = 'failed';
          saveStore();
          res.status(400).json({
            verified: false,
            error:
              'Payment verification failed. No PDF download links were released. If funds were deducted, contact support with your reference.',
          });
          return;
        }

        const fulfilled = await fulfillPaidOrder(order, req, String(d.id || transactionId));
        res.json({ verified: true, order: fulfilled });
        return;
      }

      // Preview-only sandbox verification when FLW_SECRET_KEY is absent & not production
      if (allowSandboxTestMode() && sandboxConfirm && order.isTestOrder) {
        const fulfilled = await fulfillPaidOrder(order, req, `TEST-${Date.now()}`);
        res.json({ verified: true, testMode: true, order: fulfilled });
        return;
      }

      res.status(403).json({
        verified: false,
        error: 'Live payment verification requires FLW_SECRET_KEY to be configured on the server.',
      });
    } catch (err) {
      console.error('Payment verify error:', err);
      res.status(500).json({ error: 'Server verification failed. Please retry shortly.' });
    }
  });

  // Flutterwave Webhook Handler with constant-time signature check
  app.post('/api/webhooks/flutterwave', async (req: Request, res: Response) => {
    try {
      const configuredHash = process.env.FLW_WEBHOOK_HASH?.trim();
      const signature = String(req.headers['verif-hash'] || '');
      if (!configuredHash || !signature) {
        res.status(401).send('Unauthorized webhook');
        return;
      }

      const a = Buffer.from(signature, 'utf8');
      const b = Buffer.from(configuredHash, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).send('Invalid webhook signature');
        return;
      }

      const event = req.body as {
        event?: string;
        data?: { id?: number; tx_ref?: string; status?: string };
      };
      if (event?.event !== 'charge.completed' || !event.data?.id || !event.data?.tx_ref) {
        res.status(200).send('Ignored');
        return;
      }

      const db = getStore();
      const order = db.orders.find((o) => o.txRef === event.data!.tx_ref);
      if (!order) {
        res.status(200).send('Order not found');
        return;
      }

      if (isFlutterwaveConfigured() && order.status !== 'paid') {
        const verifyResp = await fetch(
          `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(event.data.id))}/verify`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${process.env.FLW_SECRET_KEY!.trim()}`,
            },
          }
        );
        const verifyJson = (await verifyResp.json()) as {
          status?: string;
          data?: { status?: string; tx_ref?: string; currency?: string; amount?: number; id?: number };
        };
        const d = verifyJson?.data;
        if (
          verifyResp.ok &&
          verifyJson.status === 'success' &&
          d &&
          d.status === 'successful' &&
          d.tx_ref === order.txRef &&
          String(d.currency || '').toUpperCase() === order.currency &&
          Number(d.amount || 0) >= order.chargedAmount - 0.01
        ) {
          await fulfillPaidOrder(order, req, String(d.id || event.data.id));
        }
      }

      res.status(200).send('OK');
    } catch (err) {
      console.error('Webhook error:', err);
      res.status(500).send('Webhook processing error');
    }
  });

  // Protected PDF Download Route (never exposes file paths or public URLs!)
  app.get('/api/downloads/:token', (req: Request, res: Response) => {
    const rawToken = String(req.params.token || '').trim();
    if (!rawToken || rawToken.length > 160) {
      res.status(400).json({ error: 'Invalid download link.' });
      return;
    }

    const db = getStore();
    const record = db.downloadTokens.find((t) => t.token === rawToken);
    if (!record || record.revoked) {
      res.status(404).json({ error: 'Download link not found or has been revoked.' });
      return;
    }

    if (!verifyTokenSignature(rawToken, record)) {
      res.status(403).json({ error: 'Download link signature verification failed.' });
      return;
    }

    const order = db.orders.find((o) => o.id === record.orderId);
    if (!order || order.status !== 'paid') {
      res.status(403).json({ error: 'Payment has not been verified for this order.' });
      return;
    }

    if (Date.parse(record.expiresAt) < Date.now()) {
      res.status(410).json({
        error: 'This download link has expired. Visit your Order History to generate a fresh link.',
      });
      return;
    }

    if (record.downloadCount >= record.maxDownloads) {
      res.status(429).json({
        error: `Download limit (${record.maxDownloads}) reached for this link. Request a fresh link from Order History or support.`,
      });
      return;
    }

    const pdfPath = getBookPdfPath(record.bookId);
    if (!pdfPath.startsWith(PRIVATE_PDF_DIR + path.sep) || !fs.existsSync(pdfPath)) {
      res.status(404).json({ error: 'Digital edition file is temporarily unavailable.' });
      return;
    }

    record.downloadCount += 1;
    const book = db.books.find((b) => b.id === record.bookId);
    if (book) {
      book.downloadCount += 1;
    }

    const ipRaw = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown');
    const ipHint = ipRaw.split(',')[0].trim().replace(/\.\d+$/, '.x');

    db.downloadLogs.unshift({
      id: `dl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderId: record.orderId,
      bookId: record.bookId,
      bookTitle: record.bookTitle,
      customerEmail: record.customerEmail,
      downloadedAt: new Date().toISOString(),
      ipHint,
      tokenLast4: rawToken.slice(-4),
    });
    if (db.downloadLogs.length > 500) {
      db.downloadLogs = db.downloadLogs.slice(0, 500);
    }
    saveStore();

    const filename = safeDownloadFilename(record.bookTitle);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store, private');
    res.sendFile(pdfPath);
  });

  // Authenticated Customer Order History
  app.get('/api/orders/my', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const user = req.user!;
    const email = user.email.toLowerCase();

    const myOrders = db.orders
      .filter(
        (o) =>
          o.customerUid === user.uid ||
          (user.emailVerified && o.customerEmail.toLowerCase() === email)
      )
      .map((o) => ({
        ...o,
        downloadLinks: o.status === 'paid' ? getOrderDownloadLinks(o.id) : [],
      }));

    res.json({ orders: myOrders });
  });

  // Guest Order Lookup (requires exact txRef + matching email)
  app.post('/api/orders/lookup', (req: Request, res: Response) => {
    const txRef = String(req.body?.txRef || '').trim().toUpperCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!txRef || !EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Enter both your order reference and purchase email.' });
      return;
    }
    const db = getStore();
    const order = db.orders.find(
      (o) => o.txRef.toUpperCase() === txRef && o.customerEmail.toLowerCase() === email
    );
    if (!order) {
      res.status(404).json({ error: 'No matching order found for that reference and email.' });
      return;
    }
    res.json({
      order: {
        ...order,
        downloadLinks: order.status === 'paid' ? getOrderDownloadLinks(order.id) : [],
      },
    });
  });

  // Regenerate expired download link for a verified paid order
  app.post('/api/orders/:orderId/refresh-link', optionalAuth, (req: AuthedRequest, res: Response) => {
    const orderId = String(req.params.orderId || '');
    const bookId = String(req.body?.bookId || '');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const txRef = String(req.body?.txRef || '').trim().toUpperCase();

    const db = getStore();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'paid') {
      res.status(404).json({ error: 'Paid order not found.' });
      return;
    }

    const isAuthedOwner =
      req.user &&
      (order.customerUid === req.user.uid ||
        (req.user.emailVerified && order.customerEmail.toLowerCase() === req.user.email));
    const isGuestOwner =
      email && txRef && order.customerEmail.toLowerCase() === email && order.txRef.toUpperCase() === txRef;

    if (!isAuthedOwner && !isGuestOwner) {
      res.status(403).json({ error: 'You are not authorized to refresh links for this order.' });
      return;
    }

    const item = order.items.find((it) => it.bookId === bookId && it.edition !== 'hard_copy');
    if (!item || !item.hasPdf) {
      res.status(400).json({ error: 'No downloadable PDF edition found for this book on your order.' });
      return;
    }

    // Revoke previous expired tokens for this order+book
    for (const t of db.downloadTokens) {
      if (t.orderId === order.id && t.bookId === bookId) {
        t.revoked = true;
      }
    }

    const fresh = createSignedDownloadToken({
      orderId: order.id,
      bookId: item.bookId,
      bookTitle: item.title,
      customerEmail: order.customerEmail,
      expiryHours: db.settings.linkExpiryHours,
      maxDownloads: db.settings.maxDownloadsPerPurchase,
    });

    res.json({
      link: {
        bookId: fresh.bookId,
        title: fresh.bookTitle,
        token: fresh.token,
        downloadUrl: `/api/downloads/${encodeURIComponent(fresh.token)}`,
        expiresAt: fresh.expiresAt,
        maxDownloads: fresh.maxDownloads,
        downloadCount: fresh.downloadCount,
      },
    });
  });


  // ---------------- Reader Reviews (public) ----------------
  app.get('/api/reviews', (req: Request, res: Response) => {
    const db = getStore();
    const bookId = String(req.query.bookId || '').trim();
    if (!bookId) {
      res.status(400).json({ error: 'A bookId is required.' });
      return;
    }
    const book = db.books.find((b) => b.id === bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const bookReviews = db.reviews.filter((r) => r.bookId === bookId);
    const published = sortReviewsNewestFirst(bookReviews.filter((r) => r.status === 'published'));

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      bookId,
      summary: summarizeReviews(bookReviews),
      reviews: published.map(toPublicReview),
    });
  });

  app.post('/api/reviews', optionalAuth, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const bookId = String(req.body?.bookId || '').trim();
    const book = db.books.find((b) => b.id === bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    if (!isSubmissionAllowed(req.ip || 'unknown')) {
      res.status(429).json({ error: 'Too many reviews from this connection. Please try again later.' });
      return;
    }

    const authedEmail = (req.user?.email || '').trim().toLowerCase();
    const email = String(req.body?.email || authedEmail).trim().toLowerCase();
    const name = normalizeName(req.body?.name);
    const rating = Math.round(Number(req.body?.rating));
    const title = normalizeTitle(req.body?.title);
    const comment = normalizeComment(req.body?.comment);
    const txRef = String(req.body?.txRef || '').trim();

    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Enter the email address you used at checkout.' });
      return;
    }
    const problem = validateReviewContent({ name, comment, rating });
    if (problem) {
      res.status(400).json({ error: problem });
      return;
    }

    const purchase = findVerifiedPurchase(db.orders, {
      email,
      bookId,
      txRef: txRef || undefined,
    });
    if (txRef && !purchase.verified && purchase.reason) {
      res.status(400).json({ error: purchase.reason });
      return;
    }

    const now = new Date().toISOString();
    const existing = db.reviews.find(
      (r) => r.bookId === bookId && r.customerEmail === email
    );

    let review: Review;
    let updated = false;

    if (existing) {
      existing.customerName = name;
      existing.rating = rating;
      existing.title = title;
      existing.comment = comment;
      existing.updatedAt = now;
      if (purchase.verified) {
        existing.verifiedPurchase = true;
        existing.orderId = purchase.orderId;
        if (existing.status !== 'published') existing.status = 'published';
      }
      review = existing;
      updated = true;
    } else {
      review = {
        id: createReviewId(),
        bookId,
        bookTitle: book.title,
        customerName: name,
        customerEmail: email,
        rating,
        title,
        comment,
        verifiedPurchase: purchase.verified,
        orderId: purchase.orderId,
        status: purchase.verified ? 'published' : 'pending',
        createdAt: now,
      };
      db.reviews.push(review);
    }

    applyReviewStats(book, db.reviews.filter((r) => r.bookId === bookId));
    saveStore();

    res.status(updated ? 200 : 201).json({
      review: toPublicReview(review),
      status: review.status,
      verifiedPurchase: review.verifiedPurchase,
      message:
        review.status === 'published'
          ? 'Thank you! Your review is now live on this book.'
          : 'Thank you! Your review has been received and will appear once it is approved.',
    });
  });

  // ---------------- ADMIN API (All protected by verified Firebase ID Token + Admin Email) ----------------

  app.get('/api/admin/overview', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const db = getStore();
    const paidOrders = db.orders.filter((o) => o.status === 'paid');
    const totalRevenueUgx = paidOrders.reduce((sum, o) => sum + o.totalUgx, 0);
    const totalDownloads = db.books.reduce((sum, b) => sum + b.downloadCount, 0);

    // Revenue by category
    const categoryTotals = new Map<string, number>();
    for (const order of paidOrders) {
      for (const item of order.items) {
        const book = db.books.find((b) => b.id === item.bookId);
        const cat = book?.category || 'Other';
        categoryTotals.set(cat, (categoryTotals.get(cat) || 0) + item.lineTotalUgx);
      }
    }
    const revenueByCategory = Array.from(categoryTotals.entries()).map(([category, revenueUgx]) => ({
      category,
      revenueUgx,
    }));

    // Daily revenue (last 7 days)
    const dailyMap = new Map<string, { date: string; revenueUgx: number; orders: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, {
        date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        revenueUgx: 0,
        orders: 0,
      });
    }
    for (const order of paidOrders) {
      const key = (order.paidAt || order.createdAt).slice(0, 10);
      if (dailyMap.has(key)) {
        const entry = dailyMap.get(key)!;
        entry.revenueUgx += order.totalUgx;
        entry.orders += 1;
      }
    }

    // Aggregate customers
    const customerMap = new Map<string, CustomerSummary>();
    for (const order of db.orders) {
      const key = order.customerEmail.toLowerCase();
      const existing = customerMap.get(key);
      if (existing) {
        existing.ordersCount += 1;
        if (order.status === 'paid') existing.totalSpentUgx += order.totalUgx;
        if (order.createdAt > existing.lastOrderAt) existing.lastOrderAt = order.createdAt;
      } else {
        customerMap.set(key, {
          email: key,
          name: order.customerName,
          phone: order.customerPhone,
          uid: order.customerUid,
          ordersCount: 1,
          totalSpentUgx: order.status === 'paid' ? order.totalUgx : 0,
          lastOrderAt: order.createdAt,
        });
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      stats: {
        totalRevenueUgx,
        paidOrdersCount: paidOrders.length,
        totalOrdersCount: db.orders.length,
        totalBooks: db.books.length,
        totalCustomers: customerMap.size,
        totalDownloads,
        activeCoupons: db.coupons.filter((c) => c.active).length,
        pendingReviews: db.reviews.filter((r) => r.status === 'pending').length,
        totalReviews: db.reviews.length,
      },
      revenueSeries: Array.from(dailyMap.values()),
      revenueByCategory,
      books: db.books,
      categories: db.categories,
      testimonials: db.testimonials,
      reviews: [...db.reviews]
        .sort((a, b) => {
          const rank: Record<ReviewStatus, number> = { pending: 0, published: 1, hidden: 2 };
          const byStatus = rank[a.status] - rank[b.status];
          return byStatus !== 0 ? byStatus : Date.parse(b.createdAt) - Date.parse(a.createdAt);
        })
        .map(toAdminReview),
      siteContent: db.siteContent,
      orders: db.orders.map((o) => ({
        ...o,
        downloadLinks: o.status === 'paid' ? getOrderDownloadLinks(o.id) : [],
      })),
      coupons: db.coupons,
      customers: Array.from(customerMap.values()),
      downloadLogs: db.downloadLogs.slice(0, 100),
      settings: db.settings,
      googleSheet: db.googleSheet || null,
      paymentConfig: {
        flutterwaveConfigured: isFlutterwaveConfigured(),
        webhookConfigured: isWebhookConfigured(),
        smtpConfigured: isSmtpConfigured(),
        adminEmail: getAdminEmail(),
        allowTestMode: allowSandboxTestMode(),
      },
    });
  });


  // ---------------- Admin Review Moderation ----------------
  app.get('/api/admin/reviews', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const db = getStore();
    const statusRank: Record<ReviewStatus, number> = { pending: 0, published: 1, hidden: 2 };
    const reviews = [...db.reviews]
      .sort((a, b) => {
        const rank = statusRank[a.status] - statusRank[b.status];
        if (rank !== 0) return rank;
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      })
      .map(toAdminReview);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      reviews,
      pendingCount: db.reviews.filter((r) => r.status === 'pending').length,
    });
  });

  app.post('/api/admin/reviews', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const bookId = String(req.body?.bookId || '').trim();
    const book = db.books.find((b) => b.id === bookId);
    if (!book) {
      res.status(404).json({ error: 'Select a book for this review.' });
      return;
    }

    const name = normalizeName(req.body?.name);
    const rating = Math.round(Number(req.body?.rating));
    const title = normalizeTitle(req.body?.title);
    const comment = normalizeComment(req.body?.comment);
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!email || !EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'A valid reviewer email is required.' });
      return;
    }
    const problem = validateReviewContent({ name, comment, rating });
    if (problem) {
      res.status(400).json({ error: problem });
      return;
    }

    const now = new Date().toISOString();
    const review: Review = {
      id: createReviewId(),
      bookId,
      bookTitle: book.title,
      customerName: name,
      customerEmail: email,
      rating,
      title,
      comment,
      verifiedPurchase: Boolean(req.body?.verifiedPurchase),
      orderId: null,
      status: 'published',
      createdAt: now,
    };
    db.reviews.push(review);
    applyReviewStats(book, db.reviews.filter((r) => r.bookId === bookId));
    saveStore();
    res.status(201).json({ review: toAdminReview(review) });
  });

  app.put('/api/admin/reviews/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const review = db.reviews.find((r) => r.id === String(req.params.id || ''));
    if (!review) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }

    const status = String(req.body?.status || '').trim() as ReviewStatus;
    if (!REVIEW_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Unknown review status.' });
      return;
    }

    review.status = status;
    review.updatedAt = new Date().toISOString();

    const book = db.books.find((b) => b.id === review.bookId);
    if (book) applyReviewStats(book, db.reviews.filter((r) => r.bookId === review.bookId));
    saveStore();
    res.json({ review: toAdminReview(review) });
  });

  app.delete('/api/admin/reviews/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const index = db.reviews.findIndex((r) => r.id === String(req.params.id || ''));
    if (index === -1) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    const [removed] = db.reviews.splice(index, 1);
    const book = db.books.find((b) => b.id === removed.bookId);
    if (book) applyReviewStats(book, db.reviews.filter((r) => r.bookId === removed.bookId));
    saveStore();
    res.json({ ok: true });
  });

  // Admin Google Sheets Catalog Link & Batch Sync
  app.put('/api/admin/google-sheet', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || body.googleSheet === null) {
      db.googleSheet = null;
      saveStore();
      res.json({ googleSheet: null });
      return;
    }

    const spreadsheetId = String(body.spreadsheetId || '').trim();
    if (!/^[a-zA-Z0-9_-]{10,120}$/.test(spreadsheetId)) {
      res.status(400).json({ error: 'Invalid Google Spreadsheet ID.' });
      return;
    }
    const title = String(body.title || 'Wisdom Book Store - Books Catalog').trim().slice(0, 180);
    const sheetName = String(body.sheetName || 'Books').trim().slice(0, 100);
    const rawUrl = String(body.url || '').trim();
    const safeUrl = rawUrl.startsWith('https://docs.google.com/spreadsheets/')
      ? rawUrl.slice(0, 500)
      : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
    const lastDirection =
      body.lastDirection === 'push' ||
      body.lastDirection === 'pull' ||
      body.lastDirection === 'create'
        ? body.lastDirection
        : undefined;
    const lastSyncedAt =
      typeof body.lastSyncedAt === 'string' && !Number.isNaN(Date.parse(body.lastSyncedAt))
        ? body.lastSyncedAt
        : new Date().toISOString();

    db.googleSheet = {
      spreadsheetId,
      title,
      sheetName,
      url: safeUrl,
      lastSyncedAt,
      lastDirection,
    };
    saveStore();
    res.json({ googleSheet: db.googleSheet });
  });

  app.post('/api/admin/books/sync-from-sheet', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const db = getStore();
      const rawUpdates = Array.isArray(req.body?.updates) ? req.body.updates : [];
      const rawCreates = Array.isArray(req.body?.creates) ? req.body.creates : [];
      const updatedBooks: Book[] = [];
      const createdBooks: Book[] = [];
      const skipped: string[] = [];
      const nowIso = new Date().toISOString();

      for (const item of rawUpdates.slice(0, 200)) {
        if (!item || typeof item !== 'object') continue;
        const u = item as Record<string, unknown>;
        const id = String(u.id || '').trim();
        const book = db.books.find((b) => b.id === id);
        if (!book) {
          skipped.push(`Book ID "${id}" was not found.`);
          continue;
        }
        let changed = false;

        if (u.title !== undefined) {
          const t = String(u.title).trim().slice(0, 140);
          if (t && t !== book.title) {
            book.title = t;
            changed = true;
          }
        }
        if (u.subtitle !== undefined) {
          const s = String(u.subtitle).trim().slice(0, 200) || undefined;
          if (s !== book.subtitle) {
            book.subtitle = s;
            changed = true;
          }
        }
        if (u.author !== undefined) {
          const a = String(u.author).trim().slice(0, 120);
          if (a && a !== book.author) {
            book.author = a;
            changed = true;
          }
        }
        if (u.category !== undefined) {
          const c = String(u.category).trim();
          const matchedCat = db.categories.find((cat) => cat.toLowerCase() === c.toLowerCase());
          if (matchedCat && matchedCat !== book.category) {
            book.category = matchedCat as BookCategory;
            changed = true;
          }
        }
        if (u.priceUgx !== undefined) {
          const p = Math.round(Number(u.priceUgx));
          if (Number.isFinite(p) && p >= 1000 && p <= 100_000_000 && p !== book.priceUgx) {
            book.priceUgx = p;
            changed = true;
          }
        }
        if (u.compareAtPriceUgx !== undefined) {
          const nextCompare =
            u.compareAtPriceUgx === null || u.compareAtPriceUgx === ''
              ? null
              : Math.round(Number(u.compareAtPriceUgx));
          if (nextCompare === null) {
            if ((book.compareAtPriceUgx ?? null) !== null) {
              book.compareAtPriceUgx = null;
              changed = true;
            }
          } else if (
            Number.isFinite(nextCompare) &&
            nextCompare > 0 &&
            nextCompare <= 100_000_000 &&
            nextCompare !== book.compareAtPriceUgx
          ) {
            book.compareAtPriceUgx = nextCompare;
            changed = true;
          }
        }
        if (u.format === 'Digital PDF' || u.format === 'Print & PDF') {
          if (u.format !== book.format) {
            book.format = u.format;
            changed = true;
          }
        }
        if (u.pages !== undefined) {
          const pg = Math.round(Number(u.pages));
          if (Number.isFinite(pg) && pg >= 1 && pg <= 10_000 && pg !== book.pages) {
            book.pages = pg;
            changed = true;
          }
        }
        if (u.language !== undefined) {
          const lang = String(u.language).trim().slice(0, 40);
          if (lang && lang !== book.language) {
            book.language = lang;
            changed = true;
          }
        }
        if (u.isbn !== undefined) {
          const isbn = String(u.isbn).trim().slice(0, 40) || undefined;
          if (isbn !== book.isbn) {
            book.isbn = isbn;
            changed = true;
          }
        }
        if (u.publishedYear !== undefined) {
          const yr = Math.round(Number(u.publishedYear));
          if (Number.isFinite(yr) && yr >= 1900 && yr <= 2035 && yr !== book.publishedYear) {
            book.publishedYear = yr;
            changed = true;
          }
        }
        for (const flag of ['featured', 'bestseller', 'newArrival', 'isOwnPublication'] as const) {
          if (typeof u[flag] === 'boolean' && u[flag] !== book[flag]) {
            book[flag] = u[flag] as boolean;
            changed = true;
          }
        }
        if (u.summary !== undefined) {
          const sm = String(u.summary).trim().slice(0, 800);
          if (sm !== book.summary) {
            book.summary = sm;
            changed = true;
          }
        }
        if (u.description !== undefined) {
          const desc = String(u.description).trim().slice(0, 3000);
          if (desc !== book.description) {
            book.description = desc;
            changed = true;
          }
        }
        if (u.previewExcerpt !== undefined) {
          const ex = String(u.previewExcerpt).trim().slice(0, 3000);
          if (ex !== book.previewExcerpt) {
            book.previewExcerpt = ex;
            changed = true;
          }
        }
        if (typeof u.hardCopyEnabled === 'boolean' && u.hardCopyEnabled !== Boolean(book.hardCopyEnabled)) {
          book.hardCopyEnabled = u.hardCopyEnabled;
          if (u.hardCopyEnabled && book.format === 'Digital PDF') {
            book.format = 'Print & PDF';
          }
          changed = true;
        }
        if (u.hardCopyPriceUgx !== undefined) {
          const nextHp =
            u.hardCopyPriceUgx === null || u.hardCopyPriceUgx === ''
              ? null
              : Math.round(Number(u.hardCopyPriceUgx));
          if (nextHp === null) {
            if ((book.hardCopyPriceUgx ?? null) !== null) {
              book.hardCopyPriceUgx = null;
              changed = true;
            }
          } else if (
            Number.isFinite(nextHp) &&
            nextHp >= 1000 &&
            nextHp <= 100_000_000 &&
            nextHp !== book.hardCopyPriceUgx
          ) {
            book.hardCopyPriceUgx = nextHp;
            changed = true;
          }
        }
        if (u.hardCopyStock !== undefined) {
          const nextStock =
            u.hardCopyStock === null || u.hardCopyStock === ''
              ? null
              : Math.round(Number(u.hardCopyStock));
          if (nextStock === null) {
            if ((book.hardCopyStock ?? null) !== null) {
              book.hardCopyStock = null;
              changed = true;
            }
          } else if (
            Number.isFinite(nextStock) &&
            nextStock >= 0 &&
            nextStock <= 1_000_000 &&
            nextStock !== book.hardCopyStock
          ) {
            book.hardCopyStock = nextStock;
            changed = true;
          }
        }

        if (changed) {
          book.updatedAt = nowIso;
          updatedBooks.push(book);
        }
      }

      for (const item of rawCreates.slice(0, 50)) {
        if (!item || typeof item !== 'object') continue;
        const c = item as Record<string, unknown>;
        const title = String(c.title || '').trim().slice(0, 140);
        const author = String(c.author || '').trim().slice(0, 120);
        const priceUgx = Math.round(Number(c.priceUgx));
        if (!title || !author || !Number.isFinite(priceUgx) || priceUgx < 1000) {
          skipped.push(`Skipped invalid new book row "${title || 'Untitled'}".`);
          continue;
        }
        const rawCat = String(c.category || '').trim();
        const category = (db.categories.find((cat) => cat.toLowerCase() === rawCat.toLowerCase()) ||
          db.categories[0] ||
          'Digital E-books') as BookCategory;
        const slugBase = title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40);
        let id = `bk-${slugBase || 'book'}`;
        if (db.books.some((b) => b.id === id)) {
          id = `${id}-${crypto.randomBytes(2).toString('hex')}`;
        }
        const rawCompare =
          c.compareAtPriceUgx === null || c.compareAtPriceUgx === '' || c.compareAtPriceUgx === undefined
            ? null
            : Math.round(Number(c.compareAtPriceUgx));
        const newBook: Book = {
          id,
          title,
          subtitle: c.subtitle ? String(c.subtitle).trim().slice(0, 200) || undefined : undefined,
          author,
          isOwnPublication: Boolean(c.isOwnPublication),
          category,
          description: String(c.description || c.summary || `${title} by ${author}.`).trim().slice(0, 3000),
          summary: String(c.summary || `${title} by ${author}.`).trim().slice(0, 800),
          previewExcerpt: String(c.previewExcerpt || '').trim().slice(0, 3000),
          priceUgx,
          compareAtPriceUgx:
            rawCompare !== null && Number.isFinite(rawCompare) && rawCompare > 0 ? rawCompare : null,
          format: c.format === 'Print & PDF' ? 'Print & PDF' : 'Digital PDF',
          pages: Math.min(10_000, Math.max(1, Math.round(Number(c.pages) || 100))),
          language: String(c.language || 'English').trim().slice(0, 40) || 'English',
          isbn: c.isbn ? String(c.isbn).trim().slice(0, 40) || undefined : undefined,
          publishedYear: Math.min(
            2035,
            Math.max(1900, Math.round(Number(c.publishedYear) || new Date().getFullYear()))
          ),
          coverUrl: '',
          coverPalette: {
            bg: '#0B1F3A',
            accent: '#C6973F',
            text: '#FFFFFF',
            motif: 'book',
          },
          featured: Boolean(c.featured),
          bestseller: Boolean(c.bestseller),
          newArrival: c.newArrival !== undefined ? Boolean(c.newArrival) : true,
          hasPdf: false,
          downloadCount: 0,
          rating: 0,
          reviewCount: 0,
          hardCopyEnabled: Boolean(c.hardCopyEnabled && Number(c.hardCopyPriceUgx) >= 1000),
          hardCopyPriceUgx:
            c.hardCopyPriceUgx !== undefined &&
            c.hardCopyPriceUgx !== null &&
            c.hardCopyPriceUgx !== '' &&
            Number(c.hardCopyPriceUgx) >= 1000
              ? Math.round(Number(c.hardCopyPriceUgx))
              : null,
          hardCopyStock:
            c.hardCopyStock !== undefined &&
            c.hardCopyStock !== null &&
            c.hardCopyStock !== '' &&
            Number(c.hardCopyStock) >= 0
              ? Math.round(Number(c.hardCopyStock))
              : null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        db.books.push(newBook);
        createdBooks.push(newBook);
      }

      if (db.googleSheet) {
        db.googleSheet.lastSyncedAt = nowIso;
        db.googleSheet.lastDirection = 'pull';
      }

      saveStore();
      res.json({
        updatedBooks,
        createdBooks,
        skipped,
        books: db.books,
        googleSheet: db.googleSheet || null,
      });
    } catch (err) {
      console.error('Sync books from Google Sheet error:', err);
      res.status(500).json({ error: 'Failed to apply spreadsheet changes.' });
    }
  });

  // Create new book (with optional PDF & cover upload)
  app.post(
    '/api/admin/books',
    requireAdmin,
    runUploadMiddleware(
      upload.fields([
        { name: 'pdf', maxCount: 1 },
        { name: 'cover', maxCount: 1 },
      ])
    ),
    async (req: AuthedRequest, res: Response) => {
      try {
        ensurePrivateDirs();
        const db = getStore();
        const title = String(req.body?.title || '').trim();
        const author = String(req.body?.author || '').trim();
        const category = String(req.body?.category || db.categories[0] || 'Digital E-books') as BookCategory;
        const priceUgx = Math.max(1000, Math.round(Number(req.body?.priceUgx || 0)));

        if (!title || !author || !Number.isFinite(priceUgx)) {
          res.status(400).json({ error: 'Title, author, and valid UGX price are required.' });
          return;
        }
        if (!db.categories.includes(category)) {
          res.status(400).json({ error: 'Invalid book category.' });
          return;
        }

        const id = `bk-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
        const files = req.files as Record<string, Express.Multer.File[]> | undefined;

        let coverUrl = String(req.body?.coverUrl || '').trim();
        const coverFile = files?.cover?.[0];
        if (coverFile) {
          const ext = resolveSafeImageExt(coverFile);
          if (!ext || coverFile.size > 5 * 1024 * 1024) {
            res.status(400).json({ error: 'Cover must be a valid JPG, PNG, or WebP image under 5MB.' });
            return;
          }
          const safeCoverName = `${id}-${Date.now()}${ext}`;
          const targetCover = path.resolve(PRIVATE_UPLOADS_COVERS_DIR, safeCoverName);
          if (!targetCover.startsWith(PRIVATE_UPLOADS_COVERS_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid cover path.' });
            return;
          }
          fs.writeFileSync(targetCover, coverFile.buffer);
          coverUrl = `/api/covers/${safeCoverName}`;
        }

        const pdfFile = files?.pdf?.[0];
        if (pdfFile && !isValidPdfBuffer(pdfFile.buffer)) {
          res.status(400).json({ error: 'The selected file is not a valid PDF document (.pdf).' });
          return;
        }

        const now = new Date().toISOString();
        const skipStarterPdf =
          req.body?.skipStarterPdf === 'true' || req.body?.skipStarterPdf === true;
        const hardCopyEnabled =
          req.body?.hardCopyEnabled === 'true' || req.body?.hardCopyEnabled === true;
        const rawHardCopyPrice = String(req.body?.hardCopyPriceUgx ?? '').trim();
        const parsedHardCopyPrice = rawHardCopyPrice ? Math.round(Number(rawHardCopyPrice)) : null;
        if (
          hardCopyEnabled &&
          (parsedHardCopyPrice === null || !Number.isFinite(parsedHardCopyPrice) || parsedHardCopyPrice < 1000)
        ) {
          res.status(400).json({
            error: 'Please set a valid hard copy price of at least UGX 1,000 when hard copy sales are enabled.',
          });
          return;
        }
        const rawHardCopyStock = String(req.body?.hardCopyStock ?? '').trim();
        const parsedHardCopyStock =
          rawHardCopyStock !== '' && Number.isFinite(Number(rawHardCopyStock))
            ? Math.min(1_000_000, Math.max(0, Math.round(Number(rawHardCopyStock))))
            : null;
        const resolvedFormat: BookFormat =
          hardCopyEnabled || String(req.body?.format || 'Digital PDF') === 'Print & PDF'
            ? 'Print & PDF'
            : 'Digital PDF';

        const book: Book = {
          id,
          title: title.slice(0, 140),
          subtitle: String(req.body?.subtitle || '').trim().slice(0, 200) || undefined,
          author: author.slice(0, 120),
          isOwnPublication: req.body?.isOwnPublication === 'true' || req.body?.isOwnPublication === true,
          category,
          description: String(req.body?.description || '').trim().slice(0, 3000),
          summary: String(req.body?.summary || '').trim().slice(0, 800) || String(req.body?.description || '').trim().slice(0, 240),
          previewExcerpt:
            String(req.body?.previewExcerpt || '').trim().slice(0, 3000) ||
            'Preview chapter coming soon.',
          priceUgx,
          compareAtPriceUgx: req.body?.compareAtPriceUgx
            ? Math.max(0, Math.round(Number(req.body.compareAtPriceUgx))) || null
            : null,
          format: resolvedFormat,
          pages: Math.max(1, Math.round(Number(req.body?.pages || 120))),
          language: String(req.body?.language || 'English').trim().slice(0, 40),
          isbn: String(req.body?.isbn || '').trim().slice(0, 40) || undefined,
          publishedYear: Math.min(2035, Math.max(1950, Number(req.body?.publishedYear || 2026))),
          coverUrl,
          coverPalette: !coverUrl
            ? {
                bg: '#0B1F3A',
                accent: '#C6973F',
                text: '#FFFFFF',
                motif: 'book',
              }
            : undefined,
          featured: req.body?.featured === 'true' || req.body?.featured === true,
          bestseller: req.body?.bestseller === 'true' || req.body?.bestseller === true,
          newArrival: req.body?.newArrival === 'true' || req.body?.newArrival === true,
          hasPdf: true,
          downloadCount: 0,
          rating: 5.0,
          reviewCount: 0,
          hardCopyEnabled,
          hardCopyPriceUgx:
            parsedHardCopyPrice !== null && Number.isFinite(parsedHardCopyPrice) && parsedHardCopyPrice >= 1000
              ? parsedHardCopyPrice
              : null,
          hardCopyStock: parsedHardCopyStock,
          createdAt: now,
          updatedAt: now,
        };

        const pdfPath = getBookPdfPath(id);
        if (pdfFile) {
          fs.writeFileSync(pdfPath, pdfFile.buffer);
          const stat = fs.statSync(pdfPath);
          if (stat.size <= 0) {
            res.status(500).json({ error: 'Uploaded PDF file could not be saved.' });
            return;
          }
          book.hasPdf = true;
          book.pdfSizeBytes = stat.size;
        } else if (skipStarterPdf) {
          book.hasPdf = false;
          book.pdfSizeBytes = 0;
        } else {
          // Generate a branded Wisdom Book Store starter PDF if admin didn't attach one yet
          book.pdfSizeBytes = await generateBookPdf(book, pdfPath);
        }

        db.books.unshift(book);
        saveStore();
        res.status(201).json({ book });
      } catch (err) {
        console.error('Admin create book error:', err);
        res.status(500).json({ error: 'Failed to save book.' });
      }
    }
  );

  // Update book
  app.put(
    '/api/admin/books/:id',
    requireAdmin,
    runUploadMiddleware(
      upload.fields([
        { name: 'pdf', maxCount: 1 },
        { name: 'cover', maxCount: 1 },
      ])
    ),
    async (req: AuthedRequest, res: Response) => {
      try {
        ensurePrivateDirs();
        const db = getStore();
        const book = db.books.find((b) => b.id === req.params.id);
        if (!book) {
          res.status(404).json({ error: 'Book not found.' });
          return;
        }

        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const coverFile = files?.cover?.[0];
        if (coverFile) {
          const ext = resolveSafeImageExt(coverFile);
          if (!ext || coverFile.size > 5 * 1024 * 1024) {
            res.status(400).json({ error: 'Cover must be a valid JPG, PNG, or WebP image under 5MB.' });
            return;
          }
          const safeCoverName = `${book.id}-${Date.now()}${ext}`;
          const targetCover = path.resolve(PRIVATE_UPLOADS_COVERS_DIR, safeCoverName);
          if (!targetCover.startsWith(PRIVATE_UPLOADS_COVERS_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid cover path.' });
            return;
          }
          fs.writeFileSync(targetCover, coverFile.buffer);
          book.coverUrl = `/api/covers/${safeCoverName}`;
        }

        const pdfFile = files?.pdf?.[0];
        if (pdfFile) {
          if (!isValidPdfBuffer(pdfFile.buffer)) {
            res.status(400).json({ error: 'The selected file is not a valid PDF document (.pdf).' });
            return;
          }
          const pdfPath = getBookPdfPath(book.id);
          fs.writeFileSync(pdfPath, pdfFile.buffer);
          const stat = fs.statSync(pdfPath);
          if (stat.size <= 0) {
            res.status(500).json({ error: 'Uploaded PDF file could not be saved.' });
            return;
          }
          book.hasPdf = true;
          book.pdfSizeBytes = stat.size;
        }

        if (req.body?.title) book.title = String(req.body.title).trim().slice(0, 140);
        if (req.body?.subtitle !== undefined)
          book.subtitle = String(req.body.subtitle).trim().slice(0, 200) || undefined;
        if (req.body?.author) book.author = String(req.body.author).trim().slice(0, 120);
        if (req.body?.category && db.categories.includes(String(req.body.category))) {
          book.category = String(req.body.category) as BookCategory;
        }
        if (req.body?.description !== undefined)
          book.description = String(req.body.description).trim().slice(0, 3000);
        if (req.body?.summary !== undefined)
          book.summary = String(req.body.summary).trim().slice(0, 800);
        if (req.body?.previewExcerpt !== undefined)
          book.previewExcerpt = String(req.body.previewExcerpt).trim().slice(0, 3000);
        if (req.body?.priceUgx !== undefined) {
          const p = Math.round(Number(req.body.priceUgx));
          if (Number.isFinite(p) && p >= 1000) book.priceUgx = p;
        }
        if (req.body?.compareAtPriceUgx !== undefined) {
          const cp = Math.round(Number(req.body.compareAtPriceUgx));
          book.compareAtPriceUgx = Number.isFinite(cp) && cp > 0 ? cp : null;
        }
        if (req.body?.featured !== undefined)
          book.featured = req.body.featured === 'true' || req.body.featured === true;
        if (req.body?.bestseller !== undefined)
          book.bestseller = req.body.bestseller === 'true' || req.body.bestseller === true;
        if (req.body?.newArrival !== undefined)
          book.newArrival = req.body.newArrival === 'true' || req.body.newArrival === true;
        if (req.body?.isOwnPublication !== undefined)
          book.isOwnPublication =
            req.body.isOwnPublication === 'true' || req.body.isOwnPublication === true;
        if (req.body?.format === 'Print & PDF' || req.body?.format === 'Digital PDF') {
          book.format = req.body.format;
        }
        if (req.body?.pages !== undefined) {
          const pg = Math.round(Number(req.body.pages));
          if (Number.isFinite(pg) && pg > 0) book.pages = pg;
        }
        if (req.body?.language !== undefined) {
          const lang = String(req.body.language).trim().slice(0, 40);
          if (lang) book.language = lang;
        }
        if (req.body?.isbn !== undefined) {
          book.isbn = String(req.body.isbn).trim().slice(0, 40) || undefined;
        }
        if (req.body?.publishedYear !== undefined) {
          const yr = Math.round(Number(req.body.publishedYear));
          if (Number.isFinite(yr) && yr >= 1900 && yr <= 2035) book.publishedYear = yr;
        }
        if (req.body?.hardCopyEnabled !== undefined) {
          book.hardCopyEnabled =
            req.body.hardCopyEnabled === 'true' || req.body.hardCopyEnabled === true;
        }
        if (req.body?.hardCopyPriceUgx !== undefined) {
          const rawHp = String(req.body.hardCopyPriceUgx ?? '').trim();
          if (!rawHp) {
            book.hardCopyPriceUgx = null;
          } else {
            const hp = Math.round(Number(rawHp));
            if (Number.isFinite(hp) && hp >= 1000 && hp <= 100_000_000) {
              book.hardCopyPriceUgx = hp;
            }
          }
        }
        if (req.body?.hardCopyStock !== undefined) {
          const rawStock = String(req.body.hardCopyStock ?? '').trim();
          if (!rawStock) {
            book.hardCopyStock = null;
          } else {
            const st = Math.round(Number(rawStock));
            if (Number.isFinite(st) && st >= 0 && st <= 1_000_000) {
              book.hardCopyStock = st;
            }
          }
        }
        if (
          book.hardCopyEnabled &&
          (typeof book.hardCopyPriceUgx !== 'number' || book.hardCopyPriceUgx < 1000)
        ) {
          res.status(400).json({
            error: 'Please set a valid hard copy price of at least UGX 1,000 when hard copy sales are enabled.',
          });
          return;
        }
        if (book.hardCopyEnabled && book.format === 'Digital PDF') {
          book.format = 'Print & PDF';
        }

        book.updatedAt = new Date().toISOString();
        saveStore();
        res.json({ book });
      } catch (err) {
        console.error('Admin update book error:', err);
        res.status(500).json({ error: 'Failed to update book.' });
      }
    }
  );

  // Chunked PDF upload endpoints (ensures large PDFs save reliably & bypass single-request proxy limits)
  app.post('/api/admin/books/:id/pdf-upload/init', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      ensurePrivateDirs();
      sweepStaleTmpUploads();
      const db = getStore();
      const book = db.books.find((b) => b.id === req.params.id);
      if (!book) {
        res.status(404).json({ error: 'Book not found.' });
        return;
      }
      const fileSize = Math.round(Number(req.body?.fileSize || 0));
      const totalChunks = Math.round(Number(req.body?.totalChunks || 0));
      if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_PDF_UPLOAD_BYTES) {
        res.status(400).json({ error: 'PDF size must be between 1 byte and 100MB.' });
        return;
      }
      if (!Number.isFinite(totalChunks) || totalChunks < 1 || totalChunks > 200) {
        res.status(400).json({ error: 'Invalid chunk count for PDF upload.' });
        return;
      }
      const uploadId = `pdfup_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
      const dir = ensureTmpUploadDir(uploadId);
      fs.writeFileSync(
        path.join(dir, 'meta.json'),
        JSON.stringify({ bookId: book.id, fileSize, totalChunks, createdAt: Date.now() })
      );
      res.status(201).json({ uploadId });
    } catch (err) {
      console.error('PDF upload init error:', err);
      res.status(500).json({ error: 'Could not start PDF upload session.' });
    }
  });

  app.post(
    '/api/admin/books/:id/pdf-upload/chunk',
    requireAdmin,
    runUploadMiddleware(upload.single('chunk')),
    (req: AuthedRequest, res: Response) => {
      try {
        const uploadId = String(req.body?.uploadId || '');
        const chunkIndex = Math.round(Number(req.body?.chunkIndex));
        const chunkFile = req.file;
        if (!chunkFile || !chunkFile.buffer || chunkFile.buffer.length === 0) {
          res.status(400).json({ error: 'Missing PDF chunk data.' });
          return;
        }
        const dir = ensureTmpUploadDir(uploadId);
        const metaPath = path.join(dir, 'meta.json');
        if (!fs.existsSync(metaPath)) {
          res.status(404).json({ error: 'Upload session expired. Please try again.' });
          return;
        }
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
          bookId: string;
          fileSize: number;
          totalChunks: number;
        };
        if (meta.bookId !== req.params.id) {
          res.status(400).json({ error: 'Upload session does not match this book.' });
          return;
        }
        if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
          res.status(400).json({ error: 'Invalid PDF chunk index.' });
          return;
        }
        if (chunkIndex === 0 && !isValidPdfBuffer(chunkFile.buffer)) {
          cleanupTmpUploadDir(uploadId);
          res.status(400).json({ error: 'The selected file is not a valid PDF document (.pdf).' });
          return;
        }
        fs.writeFileSync(path.join(dir, `chunk_${chunkIndex}`), chunkFile.buffer);
        res.json({ received: true, chunkIndex, size: chunkFile.buffer.length });
      } catch (err) {
        console.error('PDF upload chunk error:', err);
        res.status(500).json({ error: 'Failed to save PDF chunk.' });
      }
    }
  );

  app.post('/api/admin/books/:id/pdf-upload/complete', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const uploadId = String(req.body?.uploadId || '');
    try {
      ensurePrivateDirs();
      const db = getStore();
      const book = db.books.find((b) => b.id === req.params.id);
      if (!book) {
        cleanupTmpUploadDir(uploadId);
        res.status(404).json({ error: 'Book not found.' });
        return;
      }
      const dir = ensureTmpUploadDir(uploadId);
      const metaPath = path.join(dir, 'meta.json');
      if (!fs.existsSync(metaPath)) {
        res.status(404).json({ error: 'Upload session expired. Please try again.' });
        return;
      }
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        bookId: string;
        fileSize: number;
        totalChunks: number;
      };
      if (meta.bookId !== book.id) {
        res.status(400).json({ error: 'Upload session does not match this book.' });
        return;
      }

      for (let i = 0; i < meta.totalChunks; i++) {
        if (!fs.existsSync(path.join(dir, `chunk_${i}`))) {
          res.status(400).json({ error: `Missing PDF upload part ${i + 1} of ${meta.totalChunks}.` });
          return;
        }
      }

      const finalPath = getBookPdfPath(book.id);
      const tempMergedPath = `${finalPath}.${uploadId}.tmp`;
      const out = fs.createWriteStream(tempMergedPath);
      await new Promise<void>((resolve, reject) => {
        out.on('error', reject);
        (async () => {
          try {
            for (let i = 0; i < meta.totalChunks; i++) {
              const part = fs.readFileSync(path.join(dir, `chunk_${i}`));
              if (!out.write(part)) {
                await new Promise<void>((r) => out.once('drain', r));
              }
            }
            out.end(() => resolve());
          } catch (e) {
            reject(e);
          }
        })();
      });

      const stat = fs.statSync(tempMergedPath);
      if (stat.size <= 0) {
        try {
          fs.unlinkSync(tempMergedPath);
        } catch {
          // ignore
        }
        cleanupTmpUploadDir(uploadId);
        res.status(500).json({ error: 'Assembled PDF file was empty.' });
        return;
      }

      fs.renameSync(tempMergedPath, finalPath);
      cleanupTmpUploadDir(uploadId);

      book.hasPdf = true;
      book.pdfSizeBytes = stat.size;
      book.updatedAt = new Date().toISOString();
      saveStore();
      res.json({ book });
    } catch (err) {
      cleanupTmpUploadDir(uploadId);
      console.error('PDF upload complete error:', err);
      res.status(500).json({ error: 'Failed to finalize PDF upload.' });
    }
  });

  app.delete('/api/admin/books/:id/pdf-upload/:uploadId', requireAdmin, (req: AuthedRequest, res: Response) => {
    cleanupTmpUploadDir(String(req.params.uploadId || ''));
    res.json({ cleaned: true });
  });

  // Delete book
  app.delete('/api/admin/books/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const id = String(req.params.id || '');
    const idx = db.books.findIndex((b) => b.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    db.books.splice(idx, 1);
    try {
      const pdfPath = getBookPdfPath(id);
      if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
    } catch {
      // ignore missing file
    }
    saveStore();
    res.json({ deleted: true });
  });

  // Admin Coupon CRUD
  app.post('/api/admin/coupons', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const title = String(req.body?.title || '').trim();
    const discountType = req.body?.discountType === 'fixed_ugx' ? 'fixed_ugx' : 'percent';
    const discountValue = Number(req.body?.discountValue || 0);

    if (!code || code.length < 3 || !title || !Number.isFinite(discountValue) || discountValue <= 0) {
      res.status(400).json({ error: 'Valid code, title, and discount value are required.' });
      return;
    }
    if (db.coupons.some((c) => c.code.toUpperCase() === code)) {
      res.status(400).json({ error: 'A promo code with that name already exists.' });
      return;
    }

    const coupon: Coupon = {
      id: `cp-${Date.now().toString(36)}`,
      code,
      title: title.slice(0, 80),
      description: String(req.body?.description || '').trim().slice(0, 200),
      discountType,
      discountValue: discountType === 'percent' ? Math.min(90, Math.round(discountValue)) : Math.round(discountValue),
      minOrderUgx: Math.max(0, Math.round(Number(req.body?.minOrderUgx || 0))),
      maxUses: Math.max(1, Math.round(Number(req.body?.maxUses || 500))),
      usedCount: 0,
      active: req.body?.active !== false,
      expiresAt: req.body?.expiresAt
        ? new Date(String(req.body.expiresAt)).toISOString()
        : new Date(Date.now() + 90 * 86400 * 1000).toISOString(),
    };
    db.coupons.unshift(coupon);
    saveStore();
    res.status(201).json({ coupon });
  });

  app.put('/api/admin/coupons/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const coupon = db.coupons.find((c) => c.id === req.params.id);
    if (!coupon) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') coupon.active = req.body.active;
    if (req.body?.title) coupon.title = String(req.body.title).trim().slice(0, 80);
    if (req.body?.description !== undefined)
      coupon.description = String(req.body.description).trim().slice(0, 200);
    saveStore();
    res.json({ coupon });
  });

  app.delete('/api/admin/coupons/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const idx = db.coupons.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    db.coupons.splice(idx, 1);
    saveStore();
    res.json({ deleted: true });
  });

  // Admin Store Settings
  app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const s = db.settings;
    if (req.body?.storeName && String(req.body.storeName).trim().length >= 2) {
      s.storeName = String(req.body.storeName).trim().slice(0, 80);
    }
    if (req.body?.mtnPhone) s.mtnPhone = String(req.body.mtnPhone).trim().slice(0, 25);
    if (req.body?.airtelPhone) s.airtelPhone = String(req.body.airtelPhone).trim().slice(0, 25);
    if (req.body?.supportEmail !== undefined) {
      const nextEmail = String(req.body.supportEmail).trim().toLowerCase();
      if (!nextEmail) {
        s.supportEmail = '';
      } else if (EMAIL_REGEX.test(nextEmail)) {
        s.supportEmail = nextEmail;
      }
    }
    if (req.body?.location) s.location = String(req.body.location).trim().slice(0, 80);
    if (req.body?.linkExpiryHours !== undefined) {
      const h = Number(req.body.linkExpiryHours);
      if (Number.isFinite(h) && h >= 1 && h <= 8760) s.linkExpiryHours = Math.round(h);
    }
    if (req.body?.maxDownloadsPerPurchase !== undefined) {
      const m = Number(req.body.maxDownloadsPerPurchase);
      if (Number.isFinite(m) && m >= 1 && m <= 50) s.maxDownloadsPerPurchase = Math.round(m);
    }
    if (req.body?.fallbackUgxPerUsd !== undefined) {
      const r = Number(req.body.fallbackUgxPerUsd);
      if (Number.isFinite(r) && r >= 1000 && r <= 15000) s.fallbackUgxPerUsd = Math.round(r);
    }
    if (req.body?.hardCopyDeliveryFeeUgx !== undefined) {
      const fee = Math.round(Number(req.body.hardCopyDeliveryFeeUgx));
      if (Number.isFinite(fee) && fee >= 0 && fee <= 5_000_000) {
        s.hardCopyDeliveryFeeUgx = fee;
      }
    }
    saveStore();
    res.json({ settings: s });
  });

  // Dedicated Admin Website Logo upload & reset (isolated from full site-content form validation)
  app.post(
    '/api/admin/logo',
    requireAdmin,
    runUploadMiddleware(upload.single('logoImage')),
    (req: AuthedRequest, res: Response) => {
      try {
        const logoFile = req.file;
        if (!logoFile) {
          res.status(400).json({ error: 'Please select a PNG, JPG, or WebP logo image to upload.' });
          return;
        }
        if (logoFile.size > 5 * 1024 * 1024) {
          res.status(400).json({ error: 'Logo image must be under 5MB.' });
          return;
        }
        const ext = resolveSafeImageExt(logoFile);
        if (!ext) {
          res.status(400).json({
            error: 'Website logo must be a valid JPG, PNG, or WebP image (SVG is not supported).',
          });
          return;
        }
        ensurePrivateDirs();
        const safeLogoName = `logo-${Date.now()}${ext}`;
        const targetLogo = path.resolve(PRIVATE_UPLOADS_COVERS_DIR, safeLogoName);
        if (!targetLogo.startsWith(PRIVATE_UPLOADS_COVERS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid logo upload path.' });
          return;
        }
        fs.writeFileSync(targetLogo, logoFile.buffer);

        const db = getStore();
        const previousLogoUrl = db.siteContent.logoUrl;
        db.siteContent.logoUrl = `/api/covers/${safeLogoName}`;
        saveStore();

        if (previousLogoUrl && previousLogoUrl !== db.siteContent.logoUrl) {
          safeDeleteStoredLogo(previousLogoUrl);
        }

        res.json({ logoUrl: db.siteContent.logoUrl, siteContent: db.siteContent });
      } catch (err) {
        console.error('Admin logo upload error:', err);
        res.status(500).json({ error: 'Failed to save website logo.' });
      }
    }
  );

  app.delete('/api/admin/logo', requireAdmin, (_req: AuthedRequest, res: Response) => {
    try {
      const db = getStore();
      const previousLogoUrl = db.siteContent.logoUrl;
      db.siteContent.logoUrl = '';
      saveStore();
      safeDeleteStoredLogo(previousLogoUrl);
      res.json({ logoUrl: '', siteContent: db.siteContent });
    } catch (err) {
      console.error('Admin logo reset error:', err);
      res.status(500).json({ error: 'Failed to reset website logo.' });
    }
  });

  // Dedicated Admin Hero Banner Video upload (single request <= 50MB, chunked <= 100MB) & delete
  app.post(
    '/api/admin/hero-video',
    requireAdmin,
    runUploadMiddleware(upload.single('heroVideo')),
    async (req: AuthedRequest, res: Response) => {
      try {
        const videoFile = req.file;
        if (!videoFile || !videoFile.buffer || videoFile.buffer.length === 0) {
          res.status(400).json({
            error: 'Please select a valid video file (.mp4, .m4v, .webm, .mov, .mkv, .avi, or .ogv).',
          });
          return;
        }
        const ext = resolveSafeVideoExt(videoFile.buffer, videoFile.originalname, videoFile.mimetype);
        if (!ext) {
          res.status(400).json({
            error: 'Unsupported banner video format. Please upload MP4, M4V, WebM, MOV, MKV, AVI, or OGV.',
          });
          return;
        }
        ensureVideosDir();
        const safeName = `hero-${Date.now()}${ext}`;
        const target = path.resolve(PRIVATE_VIDEOS_DIR, safeName);
        if (!target.startsWith(PRIVATE_VIDEOS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid video upload path.' });
          return;
        }
        fs.writeFileSync(target, videoFile.buffer);

        const result = await optimizeHeroVideoForWeb(target, ext);
        const db = getStore();
        const previousUrl = db.siteContent.heroVideoUrl;
        db.siteContent.heroVideoUrl = `/api/media/hero/${result.finalName}`;
        saveStore();
        if (previousUrl && previousUrl !== db.siteContent.heroVideoUrl) {
          safeDeleteStoredHeroVideo(previousUrl);
        }
        res.json({
          heroVideoUrl: db.siteContent.heroVideoUrl,
          siteContent: db.siteContent,
          videoMeta: {
            optimized: result.optimized,
            width: result.width,
            height: result.height,
          },
        });
      } catch (err) {
        console.error('Admin hero video upload error:', err);
        res.status(500).json({ error: 'Failed to save banner video.' });
      }
    }
  );

  app.post('/api/admin/hero-video/init', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      ensureVideosDir();
      sweepStaleTmpUploads();
      const fileSize = Math.round(Number(req.body?.fileSize || 0));
      const totalChunks = Math.round(Number(req.body?.totalChunks || 0));
      const originalName = String(req.body?.fileName || '').slice(0, 200);
      const mimeType = String(req.body?.mimeType || '').slice(0, 100);
      if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_VIDEO_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Banner video must be between 1 byte and 100MB.' });
        return;
      }
      if (!Number.isFinite(totalChunks) || totalChunks < 1 || totalChunks > 200) {
        res.status(400).json({ error: 'Invalid chunk count for banner video upload.' });
        return;
      }
      const uploadId = `vidup_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
      const dir = ensureTmpUploadDir(uploadId);
      fs.writeFileSync(
        path.join(dir, 'meta.json'),
        JSON.stringify({ kind: 'hero_video', fileSize, totalChunks, originalName, mimeType, createdAt: Date.now() })
      );
      res.status(201).json({ uploadId });
    } catch (err) {
      console.error('Hero video init error:', err);
      res.status(500).json({ error: 'Could not start banner video upload.' });
    }
  });

  app.post(
    '/api/admin/hero-video/chunk',
    requireAdmin,
    runUploadMiddleware(upload.single('chunk')),
    (req: AuthedRequest, res: Response) => {
      try {
        const uploadId = String(req.body?.uploadId || '');
        const chunkIndex = Math.round(Number(req.body?.chunkIndex));
        const chunkFile = req.file;
        if (!chunkFile || !chunkFile.buffer || chunkFile.buffer.length === 0) {
          res.status(400).json({ error: 'Missing video chunk data.' });
          return;
        }
        const dir = ensureTmpUploadDir(uploadId);
        const metaPath = path.join(dir, 'meta.json');
        if (!fs.existsSync(metaPath)) {
          res.status(404).json({ error: 'Upload session expired. Please try again.' });
          return;
        }
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
          kind?: string;
          totalChunks: number;
          originalName?: string;
          mimeType?: string;
        };
        if (meta.kind !== 'hero_video') {
          res.status(400).json({ error: 'Invalid upload session.' });
          return;
        }
        if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
          res.status(400).json({ error: 'Invalid video chunk index.' });
          return;
        }
        if (chunkIndex === 0) {
          const ext = resolveSafeVideoExt(chunkFile.buffer, meta.originalName, meta.mimeType);
          if (!ext) {
            cleanupTmpUploadDir(uploadId);
            res.status(400).json({
              error: 'Unsupported banner video format. Please upload MP4, M4V, WebM, MOV, MKV, AVI, or OGV.',
            });
            return;
          }
          fs.writeFileSync(path.join(dir, 'ext.txt'), ext);
        }
        fs.writeFileSync(path.join(dir, `chunk_${chunkIndex}`), chunkFile.buffer);
        res.json({ received: true, chunkIndex, size: chunkFile.buffer.length });
      } catch (err) {
        console.error('Hero video chunk error:', err);
        res.status(500).json({ error: 'Failed to save video chunk.' });
      }
    }
  );

  app.post('/api/admin/hero-video/complete', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const uploadId = String(req.body?.uploadId || '');
    try {
      ensureVideosDir();
      const dir = ensureTmpUploadDir(uploadId);
      const metaPath = path.join(dir, 'meta.json');
      const extPath = path.join(dir, 'ext.txt');
      if (!fs.existsSync(metaPath) || !fs.existsSync(extPath)) {
        res.status(404).json({ error: 'Upload session expired. Please try again.' });
        return;
      }
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        kind?: string;
        totalChunks: number;
      };
      if (meta.kind !== 'hero_video') {
        res.status(400).json({ error: 'Invalid upload session.' });
        return;
      }
      const ext = fs.readFileSync(extPath, 'utf8').trim().toLowerCase();
      if (!SUPPORTED_VIDEO_EXTS.has(ext)) {
        cleanupTmpUploadDir(uploadId);
        res.status(400).json({ error: 'Unsupported video format.' });
        return;
      }
      for (let i = 0; i < meta.totalChunks; i++) {
        if (!fs.existsSync(path.join(dir, `chunk_${i}`))) {
          res.status(400).json({ error: `Missing video upload part ${i + 1} of ${meta.totalChunks}.` });
          return;
        }
      }

      const safeName = `hero-${Date.now()}${ext}`;
      const finalPath = path.resolve(PRIVATE_VIDEOS_DIR, safeName);
      if (!finalPath.startsWith(PRIVATE_VIDEOS_DIR + path.sep)) {
        cleanupTmpUploadDir(uploadId);
        res.status(400).json({ error: 'Invalid video destination path.' });
        return;
      }
      const tempMergedPath = `${finalPath}.${uploadId}.tmp`;
      const out = fs.createWriteStream(tempMergedPath);
      await new Promise<void>((resolve, reject) => {
        out.on('error', reject);
        (async () => {
          try {
            for (let i = 0; i < meta.totalChunks; i++) {
              const part = fs.readFileSync(path.join(dir, `chunk_${i}`));
              if (!out.write(part)) {
                await new Promise<void>((r) => out.once('drain', r));
              }
            }
            out.end(() => resolve());
          } catch (e) {
            reject(e);
          }
        })();
      });

      const stat = fs.statSync(tempMergedPath);
      if (stat.size <= 0) {
        try {
          fs.unlinkSync(tempMergedPath);
        } catch {
          // ignore
        }
        cleanupTmpUploadDir(uploadId);
        res.status(500).json({ error: 'Assembled video file was empty.' });
        return;
      }

      fs.renameSync(tempMergedPath, finalPath);
      cleanupTmpUploadDir(uploadId);

      const result = await optimizeHeroVideoForWeb(finalPath, ext);
      const db = getStore();
      const previousUrl = db.siteContent.heroVideoUrl;
      db.siteContent.heroVideoUrl = `/api/media/hero/${result.finalName}`;
      saveStore();
      if (previousUrl && previousUrl !== db.siteContent.heroVideoUrl) {
        safeDeleteStoredHeroVideo(previousUrl);
      }

      res.json({
        heroVideoUrl: db.siteContent.heroVideoUrl,
        siteContent: db.siteContent,
        videoMeta: {
          optimized: result.optimized,
          width: result.width,
          height: result.height,
        },
      });
    } catch (err) {
      cleanupTmpUploadDir(uploadId);
      console.error('Hero video complete error:', err);
      res.status(500).json({ error: 'Failed to finalize banner video upload.' });
    }
  });

  app.delete('/api/admin/hero-video/upload/:uploadId', requireAdmin, (req: AuthedRequest, res: Response) => {
    cleanupTmpUploadDir(String(req.params.uploadId || ''));
    res.json({ cleaned: true });
  });

  app.delete('/api/admin/hero-video', requireAdmin, (_req: AuthedRequest, res: Response) => {
    try {
      const db = getStore();
      const previousUrl = db.siteContent.heroVideoUrl;
      db.siteContent.heroVideoUrl = '';
      saveStore();
      safeDeleteStoredHeroVideo(previousUrl);
      res.json({ heroVideoUrl: '', siteContent: db.siteContent });
    } catch (err) {
      console.error('Admin hero video delete error:', err);
      res.status(500).json({ error: 'Failed to remove banner video.' });
    }
  });

  // Admin Site Content (Hero, Announcement, Trust Strip, Headings, Footer, Theme Colors, Social Links)
  app.put(
    '/api/admin/site-content',
    requireAdmin,
    runUploadMiddleware(
      upload.fields([
        { name: 'heroImage', maxCount: 1 },
        { name: 'logoImage', maxCount: 1 },
      ])
    ),
    (req: AuthedRequest, res: Response) => {
      try {
        const db = getStore();
        const sc = db.siteContent;

        const isSafeUrl = (val: string): boolean => {
          if (!val) return true;
          if (val.startsWith('/')) return true;
          try {
            const parsed = new URL(val);
            return parsed.protocol === 'https:' || parsed.protocol === 'http:';
          } catch {
            return false;
          }
        };

        const isHexColor = (val: string): boolean => /^#[0-9a-fA-F]{6}$/.test(val);

        const body = req.body as Record<string, unknown>;
        const strFields: (keyof SiteContent)[] = [
          'announcementText',
          'announcementCta',
          'heroEyebrow',
          'heroTitle',
          'heroSubtitle',
          'heroPrimaryCta',
          'heroSecondaryCta',
          'heroSearchPlaceholder',
          'featuredEyebrow',
          'featuredTitle',
          'categoriesEyebrow',
          'categoriesTitle',
          'specialOfferEyebrow',
          'newArrivalsEyebrow',
          'newArrivalsTitle',
          'testimonialsEyebrow',
          'testimonialsTitle',
          'catalogEyebrow',
          'catalogTitle',
          'offersEyebrow',
          'offersTitle',
          'offersSubtitle',
          'footerDescription',
          'footerPaymentLine',
          'footerCopyright',
        ];

        for (const field of strFields) {
          if (body[field] !== undefined) {
            (sc as unknown as Record<string, unknown>)[field] = String(body[field]).trim().slice(0, 600);
          }
        }

        if (body.announcementEnabled !== undefined) {
          sc.announcementEnabled =
            body.announcementEnabled === true || body.announcementEnabled === 'true';
        }

        if (body.trustItems !== undefined) {
          let parsedItems: unknown = body.trustItems;
          if (typeof parsedItems === 'string') {
            try {
              parsedItems = JSON.parse(parsedItems);
            } catch {
              parsedItems = null;
            }
          }
          if (Array.isArray(parsedItems) && parsedItems.length > 0) {
            sc.trustItems = parsedItems.slice(0, 4).map((it) => ({
              title: String((it as { title?: string })?.title || '').trim().slice(0, 80),
              subtitle: String((it as { subtitle?: string })?.subtitle || '').trim().slice(0, 120),
            }));
          }
        }

        for (const urlField of ['whatsappUrl', 'facebookUrl', 'instagramUrl'] as const) {
          if (body[urlField] !== undefined) {
            const cleaned = String(body[urlField]).trim().slice(0, 300);
            if (!isSafeUrl(cleaned)) {
              res.status(400).json({ error: `Invalid URL provided for ${urlField}.` });
              return;
            }
            sc[urlField] = cleaned;
          }
        }

        for (const colorField of [
          'primaryColor',
          'accentColor',
          'headingTextColor',
          'bodyTextColor',
          'mutedTextColor',
          'heroTextColor',
        ] as const) {
          if (body[colorField] !== undefined) {
            const c = String(body[colorField]).trim();
            if (isHexColor(c)) {
              sc[colorField] = c.toUpperCase();
            }
          }
        }

        if (body.heroVideoFit !== undefined) {
          const fit = String(body.heroVideoFit).trim();
          if (fit === 'auto' || fit === 'contain' || fit === 'cover') {
            sc.heroVideoFit = fit;
          } else {
            res.status(400).json({ error: 'Invalid banner video display fit option.' });
            return;
          }
        }

        if (body.resetHeroImage === 'true') {
          sc.heroImageUrl = '/src/assets/images/hero_library_wisdom_1798473980321.jpg';
        }
        if (body.resetLogoImage === 'true') {
          const prev = sc.logoUrl;
          sc.logoUrl = '';
          safeDeleteStoredLogo(prev);
        }

        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const heroFile = files?.heroImage?.[0];
        if (heroFile) {
          const ext = resolveSafeImageExt(heroFile);
          if (!ext || heroFile.size > 5 * 1024 * 1024) {
            res.status(400).json({ error: 'Hero image must be a JPG, PNG, or WebP file under 5MB.' });
            return;
          }
          ensurePrivateDirs();
          const safeName = `hero-${Date.now()}${ext}`;
          const target = path.resolve(PRIVATE_UPLOADS_COVERS_DIR, safeName);
          if (!target.startsWith(PRIVATE_UPLOADS_COVERS_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid upload path.' });
            return;
          }
          fs.writeFileSync(target, heroFile.buffer);
          sc.heroImageUrl = `/api/covers/${safeName}`;
        }

        const logoFile = files?.logoImage?.[0];
        if (logoFile) {
          const ext = resolveSafeImageExt(logoFile);
          if (!ext || logoFile.size > 5 * 1024 * 1024) {
            res.status(400).json({
              error: 'Website logo must be a valid JPG, PNG, or WebP image under 5MB (SVG is not supported).',
            });
            return;
          }
          ensurePrivateDirs();
          const safeLogoName = `logo-${Date.now()}${ext}`;
          const targetLogo = path.resolve(PRIVATE_UPLOADS_COVERS_DIR, safeLogoName);
          if (!targetLogo.startsWith(PRIVATE_UPLOADS_COVERS_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid logo upload path.' });
            return;
          }
          fs.writeFileSync(targetLogo, logoFile.buffer);
          const prev = sc.logoUrl;
          sc.logoUrl = `/api/covers/${safeLogoName}`;
          if (prev && prev !== sc.logoUrl) safeDeleteStoredLogo(prev);
        }

        saveStore();
        res.json({ siteContent: sc });
      } catch (err) {
        console.error('Admin site-content update error:', err);
        res.status(500).json({ error: 'Failed to update website content.' });
      }
    }
  );

  // Admin Categories CRUD (add, rename across books, delete)
  app.post('/api/admin/categories', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const name = String(req.body?.name || '').trim().slice(0, 60);
    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Category name must be at least 2 characters.' });
      return;
    }
    if (db.categories.some((c) => c.toLowerCase() === name.toLowerCase())) {
      res.status(400).json({ error: 'That category already exists.' });
      return;
    }
    db.categories.push(name);
    saveStore();
    res.status(201).json({ categories: db.categories });
  });

  app.put('/api/admin/categories', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const oldName = String(req.body?.oldName || '').trim();
    const newName = String(req.body?.newName || '').trim().slice(0, 60);
    const idx = db.categories.findIndex((c) => c === oldName);
    if (idx === -1) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    if (!newName || newName.length < 2) {
      res.status(400).json({ error: 'New category name must be at least 2 characters.' });
      return;
    }
    if (db.categories.some((c, i) => i !== idx && c.toLowerCase() === newName.toLowerCase())) {
      res.status(400).json({ error: 'Another category already uses that name.' });
      return;
    }
    db.categories[idx] = newName;
    for (const book of db.books) {
      if (book.category === oldName) {
        book.category = newName;
      }
    }
    saveStore();
    res.json({ categories: db.categories });
  });

  app.delete('/api/admin/categories/:name', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const target = decodeURIComponent(String(req.params.name || '')).trim();
    if (db.categories.length <= 1) {
      res.status(400).json({ error: 'At least one category must remain in the bookstore.' });
      return;
    }
    const idx = db.categories.findIndex((c) => c === target);
    if (idx === -1) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const usedByBooks = db.books.some((b) => b.category === target);
    if (usedByBooks) {
      res.status(400).json({
        error: 'Move or delete books in this category before removing it.',
      });
      return;
    }
    db.categories.splice(idx, 1);
    saveStore();
    res.json({ categories: db.categories });
  });

  // Admin Testimonials CRUD
  app.post('/api/admin/testimonials', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const quote = String(req.body?.quote || '').trim().slice(0, 600);
    if (!name || !quote) {
      res.status(400).json({ error: 'Reader name and quote are required.' });
      return;
    }
    const item: Testimonial = {
      id: `tm-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      role: String(req.body?.role || '').trim().slice(0, 80),
      location: String(req.body?.location || '').trim().slice(0, 80),
      quote,
      rating: Math.min(5, Math.max(1, Math.round(Number(req.body?.rating || 5)))),
      bookTitle: String(req.body?.bookTitle || '').trim().slice(0, 120) || undefined,
    };
    db.testimonials.unshift(item);
    saveStore();
    res.status(201).json({ testimonial: item });
  });

  app.put('/api/admin/testimonials/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const item = db.testimonials.find((t) => t.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Testimonial not found.' });
      return;
    }
    if (req.body?.name) item.name = String(req.body.name).trim().slice(0, 80);
    if (req.body?.role !== undefined) item.role = String(req.body.role).trim().slice(0, 80);
    if (req.body?.location !== undefined) item.location = String(req.body.location).trim().slice(0, 80);
    if (req.body?.quote) item.quote = String(req.body.quote).trim().slice(0, 600);
    if (req.body?.rating !== undefined) {
      item.rating = Math.min(5, Math.max(1, Math.round(Number(req.body.rating))));
    }
    if (req.body?.bookTitle !== undefined) {
      item.bookTitle = String(req.body.bookTitle).trim().slice(0, 120) || undefined;
    }
    saveStore();
    res.json({ testimonial: item });
  });

  app.delete('/api/admin/testimonials/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const idx = db.testimonials.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Testimonial not found.' });
      return;
    }
    db.testimonials.splice(idx, 1);
    saveStore();
    res.json({ deleted: true });
  });

  // Admin Update Order Status (automatically issues PDF links when marked paid)
  app.put('/api/admin/orders/:id/status', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const nextStatus = String(req.body?.status || '') as Order['status'];
    if (!['pending', 'paid', 'failed', 'refunded'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    if (nextStatus === 'paid' && order.status !== 'paid') {
      const fulfilled = await fulfillPaidOrder(order, req, `ADMIN-${Date.now()}`);
      res.json({ order: fulfilled });
      return;
    }
    if (nextStatus === 'refunded' || nextStatus === 'failed') {
      for (const t of db.downloadTokens) {
        if (t.orderId === order.id) {
          t.revoked = true;
        }
      }
    }
    order.status = nextStatus;
    saveStore();
    res.json({
      order: {
        ...order,
        downloadLinks: order.status === 'paid' ? getOrderDownloadLinks(order.id) : [],
      },
    });
  });

  // Admin Update Hard Copy Fulfillment Status
  app.put('/api/admin/orders/:id/fulfillment', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!order.hasHardCopy && !order.items.some((it) => it.edition === 'hard_copy')) {
      res.status(400).json({ error: 'This order does not contain any hard copy items.' });
      return;
    }
    const nextFulfillment = String(req.body?.fulfillmentStatus || '');
    if (!['pending', 'ready_for_pickup', 'shipped', 'delivered'].includes(nextFulfillment)) {
      res.status(400).json({ error: 'Invalid fulfillment status.' });
      return;
    }
    order.fulfillmentStatus = nextFulfillment as Order['fulfillmentStatus'];
    saveStore();
    res.json({
      order: {
        ...order,
        downloadLinks: order.status === 'paid' ? getOrderDownloadLinks(order.id) : [],
      },
    });
  });

  // Admin resend order email / revoke links
  app.post('/api/admin/orders/:id/resend', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getStore();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order || order.status !== 'paid') {
      res.status(404).json({ error: 'Paid order not found.' });
      return;
    }
    const links = getOrderDownloadLinks(order.id);
    const emailStatus = await sendOrderConfirmationEmail(order, links, getAppBaseUrl(req));
    order.emailStatus = emailStatus;
    saveStore();
    res.json({ emailStatus });
  });

  // Always return JSON for unknown /api/* endpoints instead of falling through to SPA HTML
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Always return JSON for unexpected errors on /api/* routes
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    if (res.headersSent) {
      next(err);
      return;
    }
    const errObj = err && typeof err === 'object' ? (err as { status?: number; statusCode?: number; type?: string; message?: string; code?: string }) : {};
    if (errObj.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (errObj.code === 'LIMIT_FILE_SIZE' || errObj.status === 413 || errObj.statusCode === 413) {
      res.status(413).json({ error: 'Uploaded file exceeds the maximum allowed size.' });
      return;
    }
    console.error('[api-error]', req.method, req.path, err);
    const status =
      typeof errObj.status === 'number' && errObj.status >= 400 && errObj.status < 600
        ? errObj.status
        : typeof errObj.statusCode === 'number' && errObj.statusCode >= 400 && errObj.statusCode < 600
        ? errObj.statusCode
        : 500;
    res.status(status).json({
      error: status >= 500 ? 'An unexpected server error occurred. Please try again.' : errObj.message || 'Request failed.',
    });
  });

  // Mount Vite middlewares in development, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Wisdom Book Store server listening on http://localhost:${PORT}`);
    // Warm up live UGX/USD rate in the background so port 3000 binds immediately
    void fetchLiveExchangeRate(true).catch(() => {});
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

import crypto from 'crypto';
import type {
  AdminReview,
  Book,
  Order,
  PublicReview,
  Review,
  ReviewSummary,
  ReviewStatus,
} from '../src/types.ts';

export const REVIEW_STATUSES: ReviewStatus[] = ['published', 'pending', 'hidden'];

const MIN_COMMENT = 10;
const MAX_COMMENT = 1500;
const MAX_TITLE = 90;
const MAX_NAME = 60;

export function createReviewId(): string {
  return `rev_${crypto.randomBytes(8).toString('hex')}`;
}

export function isValidRating(value: unknown): boolean {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5;
}

export function normalizeName(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME);
}

export function normalizeTitle(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TITLE);
}

export function normalizeComment(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_COMMENT);
}

export function validateReviewContent(input: {
  name: string;
  comment: string;
  rating: number;
}): string | null {
  if (input.name.length < 2) return 'Please enter your name (at least 2 characters).';
  if (!isValidRating(input.rating)) return 'Choose a star rating from 1 to 5.';
  if (input.comment.length < MIN_COMMENT) {
    return `Please write at least ${MIN_COMMENT} characters so the review is useful.`;
  }
  return null;
}

/**
 * Only the first name and last initial are shown publicly, so a reviewer's
 * surname and email never appear on the storefront.
 */
export function publicAuthorName(name: string): string {
  const parts = normalizeName(name).split(' ').filter(Boolean);
  if (parts.length === 0) return 'Verified reader';
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  return `${parts[0]} ${last.charAt(0).toUpperCase()}.`;
}

export function maskEmail(email: string): string {
  const clean = String(email || '').trim().toLowerCase();
  const at = clean.indexOf('@');
  if (at <= 0) return '—';
  const user = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const visible = user.slice(0, Math.min(2, user.length));
  return `${visible}${'*'.repeat(Math.max(1, user.length - visible.length))}@${domain}`;
}

export function toPublicReview(review: Review): PublicReview {
  return {
    id: review.id,
    bookId: review.bookId,
    authorName: publicAuthorName(review.customerName),
    rating: review.rating,
    title: review.title || undefined,
    comment: review.comment,
    verifiedPurchase: Boolean(review.verifiedPurchase),
    createdAt: review.createdAt,
  };
}

export function toAdminReview(review: Review): AdminReview {
  return { ...review, customerEmailMasked: maskEmail(review.customerEmail) };
}

export function sortReviewsNewestFirst(reviews: Review[]): Review[] {
  return [...reviews].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function summarizeReviews(reviews: Review[]): ReviewSummary {
  const published = reviews.filter((r) => r.status === 'published');
  const distribution: ReviewSummary['distribution'] = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  let sum = 0;
  for (const review of published) {
    const key = String(Math.min(5, Math.max(1, Math.round(review.rating)))) as
      | '1'
      | '2'
      | '3'
      | '4'
      | '5';
    distribution[key] += 1;
    sum += review.rating;
  }
  const total = published.length;
  return {
    averageRating: total > 0 ? Math.round((sum / total) * 10) / 10 : 0,
    total,
    distribution,
  };
}

/**
 * Recomputes a book's rating/reviewCount from its published reviews.
 *
 * Books that still carry seeded marketing numbers keep them until the first
 * real review arrives, at which point real data takes over permanently.
 */
export function applyReviewStats(book: Book, reviews: Review[]): boolean {
  const summary = summarizeReviews(reviews);
  if (summary.total === 0) return false;
  const nextRating = summary.averageRating;
  const nextCount = summary.total;
  if (book.rating === nextRating && book.reviewCount === nextCount) return false;
  book.rating = nextRating;
  book.reviewCount = nextCount;
  book.updatedAt = new Date().toISOString();
  return true;
}

export interface PurchaseMatch {
  verified: boolean;
  orderId: string | null;
  reason?: string;
}

/**
 * A review counts as a verified purchase when a paid order for that email
 * (optionally confirmed with its order reference) contains the book.
 */
export function findVerifiedPurchase(
  orders: Order[],
  params: { email: string; bookId: string; txRef?: string }
): PurchaseMatch {
  const email = params.email.trim().toLowerCase();
  const txRef = String(params.txRef || '').trim().toUpperCase();

  const paidForEmail = orders.filter(
    (o) => o.status === 'paid' && o.customerEmail.trim().toLowerCase() === email
  );
  if (paidForEmail.length === 0) return { verified: false, orderId: null };

  const matching = paidForEmail.filter((o) => o.items.some((it) => it.bookId === params.bookId));
  if (matching.length === 0) return { verified: false, orderId: null };

  if (!txRef) {
    return { verified: true, orderId: matching[0].id };
  }

  const byRef = matching.find((o) => o.txRef.toUpperCase() === txRef);
  if (!byRef) {
    return {
      verified: false,
      orderId: null,
      reason: 'That order reference is not linked to this book and email.',
    };
  }
  return { verified: true, orderId: byRef.id };
}

// --- Lightweight in-memory throttling for public review submissions ---

const submissionLog = new Map<string, number[]>();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 6;

export function isSubmissionAllowed(ip: string): boolean {
  const now = Date.now();
  const key = ip || 'unknown';
  const recent = (submissionLog.get(key) || []).filter((ts) => now - ts < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    submissionLog.set(key, recent);
    return false;
  }
  recent.push(now);
  submissionLog.set(key, recent);
  return true;
}

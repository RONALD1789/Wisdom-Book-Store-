import { apiFetch } from './api.ts';
import type { PublicReview, ReviewSummary } from '../types.ts';

export interface BookReviewsResponse {
  bookId: string;
  summary: ReviewSummary;
  reviews: PublicReview[];
}

export interface SubmitReviewInput {
  bookId: string;
  name: string;
  email: string;
  rating: number;
  title?: string;
  comment: string;
  txRef?: string;
}

export interface SubmitReviewResponse {
  review: PublicReview;
  status: 'published' | 'pending' | 'hidden';
  verifiedPurchase: boolean;
  message: string;
}

const emptyDistribution = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 } as ReviewSummary['distribution'];

export function emptyReviewSummary(): ReviewSummary {
  return { averageRating: 0, total: 0, distribution: { ...emptyDistribution } };
}

export async function fetchBookReviews(bookId: string): Promise<BookReviewsResponse> {
  const data = await apiFetch<BookReviewsResponse>(`/api/reviews?bookId=${encodeURIComponent(bookId)}`);
  return {
    bookId: data?.bookId || bookId,
    summary: data?.summary || emptyReviewSummary(),
    reviews: Array.isArray(data?.reviews) ? data.reviews : [],
  };
}

export async function submitBookReview(input: SubmitReviewInput): Promise<SubmitReviewResponse> {
  return apiFetch<SubmitReviewResponse>('/api/reviews', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function formatReviewDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '';
  return new Date(parsed).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

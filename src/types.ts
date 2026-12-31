export type CurrencyCode = 'UGX' | 'USD';

export type BookCategory = string;

export const BOOK_CATEGORIES: string[] = [
  "Children's Books",
  "Christian and Religious Books",
  "Educational Books",
  "Storybooks and Novels",
  "Business and Entrepreneurship",
  "Personal Development",
  "Marriage and Family",
  "Academic Books",
  "Digital E-books",
];

export type BookFormat = 'Digital PDF' | 'Print & PDF';

export type OrderEdition = 'digital' | 'hard_copy';

export interface Book {
  id: string;
  title: string;
  subtitle?: string;
  author: string;
  isOwnPublication: boolean;
  category: BookCategory;
  description: string;
  summary: string;
  previewExcerpt: string;
  priceUgx: number;
  compareAtPriceUgx?: number | null;
  format: BookFormat;
  pages: number;
  language: string;
  isbn?: string;
  publishedYear: number;
  coverUrl: string;
  coverPalette?: {
    bg: string;
    accent: string;
    text: string;
    motif: 'sun' | 'compass' | 'quill' | 'laurel' | 'arch' | 'crown' | 'leaf' | 'book' | 'wave';
  };
  featured: boolean;
  bestseller: boolean;
  newArrival: boolean;
  hasPdf: boolean;
  pdfSizeBytes?: number;
  downloadCount: number;
  rating: number;
  reviewCount: number;
  hardCopyEnabled?: boolean;
  hardCopyPriceUgx?: number | null;
  hardCopyStock?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  book: Book;
  quantity: number;
  edition?: OrderEdition;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'fixed_ugx';
  discountValue: number;
  minOrderUgx: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  expiresAt: string;
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  location: string;
  quote: string;
  rating: number;
  bookTitle?: string;
}

export type ReviewStatus = 'published' | 'pending' | 'hidden';

export interface Review {
  id: string;
  bookId: string;
  bookTitle: string;
  customerName: string;
  customerEmail: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase: boolean;
  orderId?: string | null;
  status: ReviewStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface PublicReview {
  id: string;
  bookId: string;
  authorName: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ReviewSummary {
  averageRating: number;
  total: number;
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
}

export interface AdminReview extends Review {
  customerEmailMasked: string;
}

export interface OrderItem {
  bookId: string;
  title: string;
  author: string;
  quantity: number;
  unitPriceUgx: number;
  lineTotalUgx: number;
  hasPdf: boolean;
  edition?: OrderEdition;
  coverUrl?: string;
}

export interface DownloadLinkInfo {
  bookId: string;
  title: string;
  token: string;
  downloadUrl: string;
  expiresAt: string;
  maxDownloads: number;
  downloadCount: number;
}

export interface Order {
  id: string;
  txRef: string;
  flwTransactionId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  customerUid?: string | null;
  paymentMethod: 'mtn_momo' | 'airtel_money' | 'card' | 'international' | 'sandbox_test';
  currency: CurrencyCode;
  exchangeRateUsed: number;
  subtotalUgx: number;
  discountUgx: number;
  couponCode?: string | null;
  totalUgx: number;
  chargedAmount: number;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  emailStatus: 'sent' | 'queued_no_smtp' | 'failed' | 'pending';
  isTestOrder?: boolean;
  hasHardCopy?: boolean;
  deliveryMethod?: 'delivery' | 'pickup';
  deliveryAddress?: string;
  deliveryCity?: string;
  deliveryNotes?: string;
  deliveryFeeUgx?: number;
  fulfillmentStatus?: 'not_required' | 'pending' | 'ready_for_pickup' | 'shipped' | 'delivered';
  items: OrderItem[];
  downloadLinks?: DownloadLinkInfo[];
  createdAt: string;
  paidAt?: string;
}

export interface DownloadLog {
  id: string;
  orderId: string;
  bookId: string;
  bookTitle: string;
  customerEmail: string;
  downloadedAt: string;
  ipHint: string;
  tokenLast4: string;
}

export interface CustomerSummary {
  email: string;
  name: string;
  phone?: string;
  uid?: string | null;
  ordersCount: number;
  totalSpentUgx: number;
  lastOrderAt: string;
  joinedAt?: string;
}

export interface StoreSettings {
  storeName: string;
  mtnPhone: string;
  airtelPhone: string;
  supportEmail: string;
  location: string;
  linkExpiryHours: number;
  maxDownloadsPerPurchase: number;
  fallbackUgxPerUsd: number;
  hardCopyDeliveryFeeUgx?: number;
}

export interface ExchangeRateState {
  ugxPerUsd: number;
  source: 'live' | 'cached' | 'fallback';
  updatedAt: string;
}

export interface PaymentConfigStatus {
  flutterwaveConfigured: boolean;
  webhookConfigured: boolean;
  smtpConfigured: boolean;
  adminEmail?: string;
  allowTestMode: boolean;
}

export interface TrustItem {
  title: string;
  subtitle: string;
}

export interface SiteContent {
  announcementEnabled: boolean;
  announcementText: string;
  announcementCta: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroSearchPlaceholder: string;
  heroImageUrl: string;
  heroVideoUrl?: string;
  heroVideoFit?: 'auto' | 'contain' | 'cover';
  logoUrl: string;
  trustItems: TrustItem[];
  featuredEyebrow: string;
  featuredTitle: string;
  categoriesEyebrow: string;
  categoriesTitle: string;
  specialOfferEyebrow: string;
  newArrivalsEyebrow: string;
  newArrivalsTitle: string;
  testimonialsEyebrow: string;
  testimonialsTitle: string;
  catalogEyebrow: string;
  catalogTitle: string;
  offersEyebrow: string;
  offersTitle: string;
  offersSubtitle: string;
  footerDescription: string;
  footerPaymentLine: string;
  footerCopyright: string;
  whatsappUrl: string;
  facebookUrl: string;
  instagramUrl: string;
  primaryColor: string;
  accentColor: string;
  headingTextColor?: string;
  bodyTextColor?: string;
  mutedTextColor?: string;
  heroTextColor?: string;
}

export interface GoogleSheetConfig {
  spreadsheetId: string;
  title: string;
  sheetName: string;
  url: string;
  lastSyncedAt?: string;
  lastDirection?: 'push' | 'pull' | 'create';
}


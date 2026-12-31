import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
} from 'firebase/firestore';
import {
  BOOK_CATEGORIES,
  type Book,
  type Coupon,
  type ExchangeRateState,
  type PaymentConfigStatus,
  type SiteContent,
  type StoreSettings,
  type Testimonial,
} from '../types.ts';
import { db } from './firebase.ts';
import { resolveStaticMediaUrl } from './mediaUrl.ts';
import { DEFAULT_BRAND_THEME } from './theme.ts';

export interface PublicCatalogPayload {
  books: Book[];
  categories: string[];
  offers: Omit<Coupon, 'maxUses' | 'usedCount' | 'active'>[];
  testimonials: Testimonial[];
  siteContent: SiteContent;
  settings: StoreSettings;
  exchangeRate: ExchangeRateState;
  paymentConfig: PaymentConfigStatus;
}

export const FALLBACK_SETTINGS: StoreSettings = {
  storeName: 'Wisdom Book Store',
  mtnPhone: '0792335383',
  airtelPhone: '0759140389',
  supportEmail: '',
  location: 'Kampala, Uganda',
  linkExpiryHours: 72,
  maxDownloadsPerPurchase: 5,
  fallbackUgxPerUsd: 3700,
  hardCopyDeliveryFeeUgx: 0,
};

export const FALLBACK_SITE_CONTENT: SiteContent = {
  announcementEnabled: false,
  announcementText:
    'New release discount — use code WISDOM15 to save 15% when you buy both books together!',
  announcementCta: 'View Offers',
  heroEyebrow: 'Kampala, Uganda · Serving Readers Worldwide',
  heroTitle: 'Timeless Books for Faith, Growth, and Purpose',
  heroSubtitle:
    'Discover original publications and carefully chosen classics in Christian living, business, family, academics, and children’s storytelling — delivered instantly as protected PDFs.',
  heroPrimaryCta: 'Shop Now',
  heroSecondaryCta: 'Explore Books',
  heroSearchPlaceholder: 'Search titles, authors, or topics...',
  heroImageUrl: '/src/assets/images/hero_library_wisdom_1798473980321.jpg',
  heroVideoUrl: '/media/hero/hero-1798666484289.mp4',
  heroVideoFit: 'contain',
  logoUrl: '/covers/logo-official.png',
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

export const FALLBACK_BOOKS: Book[] = [
  {
    id: 'bk-camel-ten-commandments',
    title: 'The Camel Who Forgot the Ten Commandments',
    subtitle: 'A Fun and Inspiring Bible Story for Children',
    author: 'Wandyaka Ronald',
    isOwnPublication: true,
    category: "Children's Books",
    description:
      'Kimo the camel wakes up one sunny morning knowing he has forgotten something VERY important. With help from a wise old tortoise and a tiny scroll, Kimo journeys across the desert rediscovering all Ten Commandments—from putting God first and honoring parents to telling the truth, returning what is not his, and choosing contentment. Bursting with bright, playful illustrations across 38 full-color pages, this book makes God’s rules joyful and unforgettable for young readers.',
    summary:
      'A colorful, laugh-out-loud 38-page illustrated Bible adventure helping children remember and love all Ten Commandments.',
    previewExcerpt:
      'Kimo the camel woke up one sunny morning... and he felt like he had forgotten something VERY important.\n\nHe scratched his head. "Did I forget my water? My hat? My snack?" But no... it was something bigger.\n\nA wise old tortoise crawled by and said, "Kimo, you forgot the Ten Commandments again!"\n\nKimo gasped. "ALL TEN?! Oh no! Not again!"\n\nThe tortoise handed him a tiny scroll. "Here, Kimo. Let’s remember God’s rules together."',
    priceUgx: 20000,
    compareAtPriceUgx: 28000,
    format: 'Digital PDF',
    pages: 38,
    language: 'English',
    publishedYear: 2026,
    coverUrl: '/covers/cover-camel-ten-commandments.jpg',
    featured: true,
    bestseller: true,
    newArrival: true,
    hasPdf: true,
    pdfSizeBytes: 15968567,
    downloadCount: 0,
    rating: 5,
    reviewCount: 12,
    hardCopyEnabled: false,
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
  },
  {
    id: 'bk-unfaithful-hare',
    title: 'The Unfaithful Hare',
    subtitle: 'A Ugandan Forest Tale About Friendship, Honesty and the Courage to Tell the Truth',
    author: 'Wandyaka Ronald',
    isOwnPublication: true,
    category: "Children's Books",
    description:
      'Deep in a green Ugandan forest where banana leaves wave and mango trees grow tall, four friends—clever Hare, gentle Tortoise, lively Monkey, and wise elephant Bwana Tembo—must share their harvest when the rains forget to come. Wanting everyone to cheer his name, Hare makes a secret choice that tests the trust of his closest friends. Richly illustrated across 28 beautifully designed pages, this heartwarming tale teaches children that a friend’s trust is worth more than a thousand cheers.',
    summary:
      'A richly illustrated 28-page Ugandan forest fable teaching children about honesty, true friendship, forgiveness, and the courage to tell the truth.',
    previewExcerpt:
      'Deep in a green Ugandan forest, where banana leaves waved and mango trees grew tall, there lived four good friends.\n\nThere was Hare, quick and clever, always the first to laugh. He wore a smart blue waistcoat and thought himself the cleverest animal in the forest.\n\nThere was Tortoise, slow and gentle, with a brown patterned shell and a red scarf she had knitted herself.\n\nThere was Monkey, who could climb higher than anyone, and who never stopped talking while he did it.\n\nAnd there was Bwana Tembo, the wise old grey elephant, who wore a purple cloth around his neck and spoke only when it mattered.',
    priceUgx: 20000,
    compareAtPriceUgx: 28000,
    format: 'Digital PDF',
    pages: 28,
    language: 'English',
    publishedYear: 2026,
    coverUrl: '/covers/cover-unfaithful-hare.jpg',
    featured: true,
    bestseller: true,
    newArrival: true,
    hasPdf: true,
    pdfSizeBytes: 26053147,
    downloadCount: 0,
    rating: 5,
    reviewCount: 15,
    hardCopyEnabled: false,
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
  },
  {
    id: 'bk-art-of-being-a-babe',
    title: 'The Art of Being a Babe',
    subtitle: "Understanding Heaven's Language of Humility, Surrender, and Childlike Faith",
    author: 'Wandyaka Ronald',
    isOwnPublication: true,
    category: 'Christian and Religious Books',
    description:
      'The world celebrates power, influence, titles, and self-reliance—yet throughout Scripture, God ordains strength through humble, teachable, surrendered hearts. In The Art of Being a Babe, Wandyaka Ronald explores what it means to remain childlike before God without being childish. Across ten chapters grounded in Scripture (Psalms 8:2, NKJV), readers walk through the lives of biblical figures like David, Joseph, Hannah, Daniel, Esther, Mary, and Timothy, alongside enduring testimonies from Hudson Taylor, Corrie ten Boom, George Müller, Brother Lawrence, William Carey, and Billy Graham. Each chapter closes with thoughtful reflection questions and a guided prayer.',
    summary:
      'A 10-chapter Christian book exploring humility, surrender, purity, and childlike faith—with biblical portraits, historical testimonies, reflection questions, and prayers.',
    previewExcerpt:
      'The world celebrates power, influence, titles, wealth, and visible greatness. Society teaches people to become louder, stronger, more aggressive, and more independent. Yet throughout Scripture, God repeatedly chooses the opposite.\n\nGod chooses shepherds over kings.\nGod chooses fishermen over scholars.\nGod chooses servants over celebrities.\nGod chooses babes.\n\nMany people misunderstand what it means to be a babe in the Kingdom of God. Spiritual babes are not weak in the way the world defines weakness. They are not foolish, passive, or irrelevant. A babe before God is someone who is teachable, dependent, humble, pure-hearted, trusting, and surrendered.\n\nThis is the kind of person heaven trusts.\n\nDavid was a babe before he became a king. Joseph was a babe before he ruled Egypt. Jeremiah was a babe before he became a prophet. Timothy was a babe before he became a leader. Jesus Himself entered the world as a child.\n\nThe world may ignore babes. But heaven announces them.',
    priceUgx: 25000,
    compareAtPriceUgx: 35000,
    format: 'Digital PDF',
    hardCopyEnabled: false,
    pages: 132,
    language: 'English',
    publishedYear: 2026,
    coverUrl: '/covers/cover-art-of-being-a-babe.jpg',
    featured: true,
    bestseller: true,
    newArrival: true,
    hasPdf: true,
    pdfSizeBytes: 2492621,
    downloadCount: 0,
    rating: 5,
    reviewCount: 18,
    createdAt: '2026-12-30T18:59:42.099Z',
    updatedAt: '2026-12-30T18:59:42.099Z',
  },
  {
    id: 'bk-ron-obedient-tortoise',
    title: 'Ron the Obedient Tortoise',
    subtitle: 'A Heartwarming Story About Listening, Patience, and Kindness',
    author: 'Wandyaka Ronald',
    isOwnPublication: true,
    category: "Children's Books",
    description:
      "Ron the tortoise wakes up every morning with a happy heart and a ready mind. Reminded by his mother to always listen when someone teaches him, Ron walks through the forest and meets wise old Bowi, who shows him how to find water, stay calm, and help others. Along the way, Ron gently guides a lost baby chameleon home, waits patiently for fruit instead of rushing, and shares with a hungry squirrel. A gentle, beautifully illustrated 12-page children's storybook celebrating obedience, kindness, patience, and peace.",
    summary:
      'Follow Ron, a cheerful little tortoise who learns from his mama and wise old Bowi how listening, patience, and sharing bring peace and joy.',
    previewExcerpt:
      'Ron the tortoise woke up early every morning. He loved starting his day with a happy heart and a ready mind.\n\n“Ron, always listen when someone teaches you,” his mother reminded him. And Ron always nodded, “Yes, Mama.”\n\nAs Ron walked through the forest, he always listened carefully. He knew that being obedient kept him safe.\n\nOne day, Ron met old Bowi. “Hello, young one,” Bowi said. “Always follow good instructions, and you’ll grow wise.”',
    priceUgx: 20000,
    compareAtPriceUgx: 28000,
    format: 'Digital PDF',
    hardCopyEnabled: false,
    pages: 12,
    language: 'English',
    publishedYear: 2025,
    coverUrl: '/covers/cover-ron-obedient-tortoise.jpg',
    featured: true,
    bestseller: false,
    newArrival: true,
    hasPdf: true,
    pdfSizeBytes: 4620944,
    downloadCount: 0,
    rating: 5,
    reviewCount: 9,
    createdAt: '2026-12-30T18:59:42.099Z',
    updatedAt: '2026-12-30T18:59:42.099Z',
  },
];

export const FALLBACK_OFFERS: Omit<Coupon, 'maxUses' | 'usedCount' | 'active'>[] = [
  {
    id: 'cp-wisdom15',
    code: 'WISDOM15',
    title: 'Reader Launch Offer',
    description: 'Save 15% on orders above UGX 35,000 across digital and printed editions.',
    discountType: 'percent',
    discountValue: 15,
    minOrderUgx: 35000,
    expiresAt: '2027-12-31T23:59:59.000Z',
  },
  {
    id: 'cp-welcome10',
    code: 'WELCOME10',
    title: 'First Purchase Welcome',
    description: '10% off your first book purchase in UGX or USD.',
    discountType: 'percent',
    discountValue: 10,
    minOrderUgx: 0,
    expiresAt: '2027-12-31T23:59:59.000Z',
  },
];

export const FALLBACK_TESTIMONIALS: Testimonial[] = [
  {
    id: 'tm-1',
    name: 'Sarah Nantume',
    role: 'Primary School Teacher & Parent',
    location: 'Kampala, Uganda',
    quote:
      'My children laughed from start to finish reading The Camel Who Forgot the Ten Commandments and can now recite every single commandment by heart.',
    rating: 5,
    bookTitle: 'The Camel Who Forgot the Ten Commandments',
  },
  {
    id: 'tm-2',
    name: 'Grace Namazzi',
    role: 'Mother of Two',
    location: 'Entebbe, Uganda',
    quote:
      'The Unfaithful Hare is stunning! The illustrations of the Ugandan forest feel so warm and familiar, and the lesson on honesty stayed with our kids all week.',
    rating: 5,
    bookTitle: 'The Unfaithful Hare',
  },
  {
    id: 'tm-3',
    name: 'Beatrice Akello',
    role: 'Reader & Educator',
    location: 'London, UK',
    quote:
      'Paying in USD and downloading both full-color PDFs instantly made sharing Ugandan stories with my nieces in London completely effortless.',
    rating: 5,
    bookTitle: 'The Unfaithful Hare',
  },
  {
    id: 'tm-4',
    name: 'Pastor Daniel Ssemwogerere',
    role: 'Children’s Ministry Leader',
    location: 'Wakiso, Uganda',
    quote:
      'We use The Camel Who Forgot the Ten Commandments during Sunday school. Kids stay glued to every page and truly remember what they learn.',
    rating: 5,
    bookTitle: 'The Camel Who Forgot the Ten Commandments',
  },
];

function timestampToIso(val: unknown): string {
  if (typeof val === 'string' && val.trim()) return val;
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

const PRIVATE_ADMIN_EMAIL_SHA256 =
  'b8337494074dedb42f5da0c8685dcaa81d779965f962851c9abd3f4cbcd321be';

export async function isPrivateAdminEmail(email: string): Promise<boolean> {
  try {
    if (!globalThis.crypto?.subtle) return false;
    const normalized = email.trim().toLowerCase();
    const buf = await globalThis.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(normalized)
    );
    const hex = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return hex === PRIVATE_ADMIN_EMAIL_SHA256;
  } catch {
    return false;
  }
}

async function fetchPublicExchangeRate(fallbackUgxPerUsd: number): Promise<ExchangeRateState> {
  const safeFallback = fallbackUgxPerUsd > 1000 ? fallbackUgxPerUsd : 3700;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const resp = await fetch('https://open.er-api.com/v6/latest/UGX', {
        signal: controller.signal,
      });
      if (resp.ok) {
        const json = (await resp.json()) as { rates?: { USD?: number } };
        const usdPerUgx = json?.rates?.USD;
        if (typeof usdPerUgx === 'number' && usdPerUgx > 0 && usdPerUgx < 0.01) {
          return {
            ugxPerUsd: Math.round(1 / usdPerUgx),
            source: 'live',
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Use fallback rate
  }
  return {
    ugxPerUsd: safeFallback,
    source: 'fallback',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Loads the public storefront catalog directly from Firestore when the Express
 * backend (`/api/catalog`) is unavailable (for example, static hosting on Vercel).
 * Falls back cleanly per-collection to bundled public snapshot data so the
 * storefront never renders empty or broken.
 */
export async function loadCatalogFromFirestoreOrFallback(): Promise<PublicCatalogPayload> {
  const [
    settingsRes,
    contentRes,
    booksRes,
    categoriesRes,
    couponsRes,
    testimonialsRes,
    exchangeRateRes,
  ] = await Promise.allSettled([
    getDoc(doc(db, 'settings', 'store')),
    getDoc(doc(db, 'siteContent', 'main')),
    getDocs(query(collection(db, 'books'), limit(100))),
    getDocs(query(collection(db, 'categories'), limit(100))),
    getDocs(query(collection(db, 'coupons'), limit(50))),
    getDocs(query(collection(db, 'testimonials'), limit(50))),
    fetchPublicExchangeRate(FALLBACK_SETTINGS.fallbackUgxPerUsd),
  ]);

  let settings: StoreSettings = { ...FALLBACK_SETTINGS };
  if (settingsRes.status === 'fulfilled' && settingsRes.value.exists()) {
    const raw = settingsRes.value.data();
    let publicSupportEmail =
      typeof raw.supportEmail === 'string' ? raw.supportEmail.trim() : '';
    if (publicSupportEmail && (await isPrivateAdminEmail(publicSupportEmail))) {
      publicSupportEmail = '';
    }
    settings = {
      ...FALLBACK_SETTINGS,
      storeName: typeof raw.storeName === 'string' && raw.storeName.trim() ? raw.storeName : FALLBACK_SETTINGS.storeName,
      mtnPhone: typeof raw.mtnPhone === 'string' ? raw.mtnPhone : FALLBACK_SETTINGS.mtnPhone,
      airtelPhone: typeof raw.airtelPhone === 'string' ? raw.airtelPhone : FALLBACK_SETTINGS.airtelPhone,
      supportEmail: publicSupportEmail,
      location: typeof raw.location === 'string' ? raw.location : FALLBACK_SETTINGS.location,
      linkExpiryHours: typeof raw.linkExpiryHours === 'number' ? raw.linkExpiryHours : FALLBACK_SETTINGS.linkExpiryHours,
      maxDownloadsPerPurchase: typeof raw.maxDownloadsPerPurchase === 'number' ? raw.maxDownloadsPerPurchase : FALLBACK_SETTINGS.maxDownloadsPerPurchase,
      fallbackUgxPerUsd: typeof raw.fallbackUgxPerUsd === 'number' ? raw.fallbackUgxPerUsd : FALLBACK_SETTINGS.fallbackUgxPerUsd,
      hardCopyDeliveryFeeUgx: typeof raw.hardCopyDeliveryFeeUgx === 'number' ? raw.hardCopyDeliveryFeeUgx : 0,
    };
  }

  let siteContent: SiteContent = {
    ...FALLBACK_SITE_CONTENT,
    trustItems: FALLBACK_SITE_CONTENT.trustItems.map((it) => ({ ...it })),
  };
  if (contentRes.status === 'fulfilled' && contentRes.value.exists()) {
    const raw = contentRes.value.data();
    siteContent = {
      ...FALLBACK_SITE_CONTENT,
      ...(raw as Partial<SiteContent>),
      trustItems:
        Array.isArray(raw.trustItems) && raw.trustItems.length === 4
          ? (raw.trustItems as SiteContent['trustItems'])
          : FALLBACK_SITE_CONTENT.trustItems.map((it) => ({ ...it })),
      logoUrl: resolveStaticMediaUrl(typeof raw.logoUrl === 'string' ? raw.logoUrl : FALLBACK_SITE_CONTENT.logoUrl, true),
      heroVideoUrl: resolveStaticMediaUrl(
        typeof raw.heroVideoUrl === 'string' && raw.heroVideoUrl.trim()
          ? raw.heroVideoUrl
          : FALLBACK_SITE_CONTENT.heroVideoUrl,
        true
      ),
      heroImageUrl:
        typeof raw.heroImageUrl === 'string' && raw.heroImageUrl.trim()
          ? raw.heroImageUrl
          : FALLBACK_SITE_CONTENT.heroImageUrl,
    };
  }

  let books: Book[] = FALLBACK_BOOKS.map((b) => ({ ...b }));
  if (booksRes.status === 'fulfilled' && !booksRes.value.empty) {
    books = booksRes.value.docs.map((snap) => {
      const raw = snap.data();
      const updatedAt = timestampToIso(raw.updatedAt);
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
        rating: Number(raw.rating) || 5,
        reviewCount: Number(raw.reviewCount) || 0,
        hardCopyEnabled: Boolean(raw.hardCopyEnabled),
        hardCopyPriceUgx:
          typeof raw.hardCopyPriceUgx === 'number' ? raw.hardCopyPriceUgx : null,
        hardCopyStock:
          typeof raw.hardCopyStock === 'number' ? raw.hardCopyStock : null,
        createdAt: updatedAt,
        updatedAt,
      };
    });
  }

  let categories: string[] = [...BOOK_CATEGORIES];
  if (categoriesRes.status === 'fulfilled' && !categoriesRes.value.empty) {
    const sorted = categoriesRes.value.docs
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
    if (sorted.length > 0) {
      categories = sorted;
    }
  }

  let offers: Omit<Coupon, 'maxUses' | 'usedCount' | 'active'>[] = FALLBACK_OFFERS.map((o) => ({ ...o }));
  if (couponsRes.status === 'fulfilled' && !couponsRes.value.empty) {
    const now = Date.now();
    offers = couponsRes.value.docs
      .map((snap) => snap.data())
      .filter((raw) => Boolean(raw.active) && Date.parse(String(raw.expiresAt || '')) > now)
      .map((raw) => ({
        id: typeof raw.id === 'string' && raw.id ? raw.id : 'cp',
        code: String(raw.code || '').toUpperCase(),
        title: String(raw.title || 'Special Offer'),
        description: String(raw.description || ''),
        discountType: (raw.discountType === 'fixed_ugx' ? 'fixed_ugx' : 'percent') as Coupon['discountType'],
        discountValue: Number(raw.discountValue) || 0,
        minOrderUgx: Number(raw.minOrderUgx) || 0,
        expiresAt: String(raw.expiresAt || '2027-12-31T23:59:59.000Z'),
      }))
      .filter((o) => Boolean(o.code));
  }

  let testimonials: Testimonial[] = FALLBACK_TESTIMONIALS.map((t) => ({ ...t }));
  if (testimonialsRes.status === 'fulfilled' && !testimonialsRes.value.empty) {
    testimonials = testimonialsRes.value.docs.map((snap) => {
      const raw = snap.data();
      return {
        id: typeof raw.id === 'string' && raw.id ? raw.id : snap.id,
        name: String(raw.name || 'Reader'),
        role: String(raw.role || ''),
        location: String(raw.location || ''),
        quote: String(raw.quote || ''),
        rating: Math.min(5, Math.max(1, Number(raw.rating) || 5)),
        bookTitle: typeof raw.bookTitle === 'string' ? raw.bookTitle : undefined,
      };
    });
  }

  const exchangeRate: ExchangeRateState =
    exchangeRateRes.status === 'fulfilled'
      ? exchangeRateRes.value
      : {
          ugxPerUsd: settings.fallbackUgxPerUsd > 1000 ? settings.fallbackUgxPerUsd : 3700,
          source: 'fallback',
          updatedAt: new Date().toISOString(),
        };

  return {
    books,
    categories,
    offers,
    testimonials,
    siteContent,
    settings,
    exchangeRate,
    paymentConfig: {
      flutterwaveConfigured: false,
      webhookConfigured: false,
      smtpConfigured: false,
      allowTestMode: false,
    },
  };
}

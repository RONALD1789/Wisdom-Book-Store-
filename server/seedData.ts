import {
  BOOK_CATEGORIES,
  type Book,
  type Coupon,
  type SiteContent,
  type StoreSettings,
  type Testimonial,
} from '../src/types.ts';

export const DEFAULT_CATEGORIES: string[] = [...BOOK_CATEGORIES];

export const DEFAULT_SITE_CONTENT: SiteContent = {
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
  heroVideoUrl: '',
  heroVideoFit: 'auto',
  logoUrl: '/api/covers/logo-official.png',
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
  primaryColor: '#0B1F3A',
  accentColor: '#C6973F',
  headingTextColor: '#0B1F3A',
  bodyTextColor: '#334155',
  mutedTextColor: '#64748B',
  heroTextColor: '#FFFFFF',
};

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Wisdom Book Store',
  mtnPhone: '0792335383',
  airtelPhone: '0759140389',
  supportEmail: 'wandyakaronald0@gmail.com',
  location: 'Kampala, Uganda',
  linkExpiryHours: 72,
  maxDownloadsPerPurchase: 5,
  fallbackUgxPerUsd: 3700,
};

export const INITIAL_BOOKS: Book[] = [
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
    coverUrl: '/api/covers/cover-camel-ten-commandments.jpg',
    featured: true,
    bestseller: true,
    newArrival: true,
    hasPdf: true,
    pdfSizeBytes: 15968567,
    downloadCount: 0,
    rating: 5.0,
    reviewCount: 12,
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
    coverUrl: '/api/covers/cover-unfaithful-hare.jpg',
    featured: true,
    bestseller: true,
    newArrival: true,
    hasPdf: true,
    pdfSizeBytes: 26053147,
    downloadCount: 0,
    rating: 5.0,
    reviewCount: 15,
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
  },
];

export const INITIAL_COUPONS: Coupon[] = [
  {
    id: 'cp-wisdom15',
    code: 'WISDOM15',
    title: 'Reader Launch Offer',
    description: 'Save 15% on orders above UGX 35,000 when you buy both digital editions together.',
    discountType: 'percent',
    discountValue: 15,
    minOrderUgx: 35000,
    maxUses: 500,
    usedCount: 0,
    active: true,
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
    maxUses: 1000,
    usedCount: 0,
    active: true,
    expiresAt: '2027-12-31T23:59:59.000Z',
  },
];

export const INITIAL_TESTIMONIALS: Testimonial[] = [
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

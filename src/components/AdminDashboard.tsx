import { useCallback, useEffect, useRef, useState } from 'react';
import {
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  FolderKanban,
  LayoutTemplate,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageSquareQuote,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Star,
  Settings,
  Tag,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch, apiUploadWithProgress, isBackendUnavailable } from '../lib/api.ts';
import { isPrivateAdminEmail } from '../lib/catalogFallback.ts';
import { formatUgx } from '../lib/currency.ts';
import { auth, googleProvider } from '../lib/firebase.ts';
import {
  deleteBookDoc,
  deleteBookDocStrict,
  deleteCategoryDocStrict,
  deleteCouponDocStrict,
  deleteTestimonialDocStrict,
  ensureFirestoreCollectionsSynced,
  loadAdminCatalogFromFirestore,
  renameCategoryDocStrict,
  safeDocId,
  saveBookDocStrict,
  saveCategoryDocStrict,
  saveCouponDocStrict,
  saveSettingsDocStrict,
  saveSiteContentDocStrict,
  saveTestimonialDocStrict,
  syncAllCollectionsToFirestore,
  syncBookDoc,
  syncSettingsDoc,
  syncSiteContentDoc,
} from '../lib/firestoreSync.ts';
import { getStaticFallbackMediaUrl, resolveStaticMediaUrl } from '../lib/mediaUrl.ts';
import {
  DEFAULT_BRAND_THEME,
  getContrastRatio,
  resolveBrandTheme,
  sanitizeHexColor,
} from '../lib/theme.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { GoogleSheetsSyncPanel } from './GoogleSheetsSyncPanel.tsx';
import {
  type AdminReview,
  type Book,
  type BookCategory,
  type BookFormat,
  type Coupon,
  type CustomerSummary,
  type DownloadLog,
  type GoogleSheetConfig,
  type Order,
  type PaymentConfigStatus,
  type SiteContent,
  type StoreSettings,
  type Testimonial,
} from '../types.ts';

interface AdminOverviewData {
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
  reviews?: AdminReview[];
  siteContent: SiteContent;
  orders: Order[];
  coupons: Coupon[];
  customers: CustomerSummary[];
  downloadLogs: DownloadLog[];
  settings: StoreSettings;
  googleSheet?: GoogleSheetConfig | null;
  paymentConfig: PaymentConfigStatus;
}

type AdminTab =
  | 'overview'
  | 'site'
  | 'books'
  | 'categories'
  | 'testimonials'
  | 'reviews'
  | 'orders'
  | 'coupons'
  | 'customers'
  | 'downloads'
  | 'settings';

const COLOR_PRESETS = [
  {
    label: 'Classic Navy & Gold',
    primary: '#0B1F3A',
    accent: '#C6973F',
    headingText: '#0B1F3A',
    bodyText: '#334155',
    mutedText: '#64748B',
    heroText: '#FFFFFF',
  },
  {
    label: 'Royal Midnight & Amber',
    primary: '#0F172A',
    accent: '#D97706',
    headingText: '#0F172A',
    bodyText: '#334155',
    mutedText: '#64748B',
    heroText: '#FFFFFF',
  },
  {
    label: 'Deep Forest & Gold',
    primary: '#0E2A22',
    accent: '#C6973F',
    headingText: '#0E2A22',
    bodyText: '#2F3E38',
    mutedText: '#5F7169',
    heroText: '#FFFFFF',
  },
  {
    label: 'Charcoal & Bronze',
    primary: '#1C1F26',
    accent: '#B88B4A',
    headingText: '#1C1F26',
    bodyText: '#374151',
    mutedText: '#6B7280',
    heroText: '#FFFFFF',
  },
];

interface ThemeColorFieldProps {
  label: string;
  description: string;
  value: string;
  fallback: string;
  onChange: (hex: string) => void;
}

function ThemeColorField({ label, description, value, fallback, onChange }: ThemeColorFieldProps) {
  const safeValue = sanitizeHexColor(value, fallback);
  const [hexInput, setHexInput] = useState(safeValue);

  useEffect(() => {
    setHexInput(safeValue);
  }, [safeValue]);

  const handleTextChange = (raw: string) => {
    const cleaned = raw.trim();
    const normalized = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    setHexInput(raw);
    if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
      onChange(normalized.toUpperCase());
    }
  };

  const handleBlur = () => {
    const cleaned = hexInput.trim();
    const normalized = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
      const upper = normalized.toUpperCase();
      setHexInput(upper);
      onChange(upper);
    } else {
      setHexInput(safeValue);
    }
  };

  return (
    <div className="rounded-md border border-[#E2E6EC] bg-[#FAFBFC] p-3 space-y-2">
      <div>
        <div className="text-xs font-semibold text-[#0F172A]">{label}</div>
        <div className="text-[11px] text-[#64748B]">{description}</div>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={safeValue}
          onChange={(e) => {
            const upper = e.target.value.toUpperCase();
            setHexInput(upper);
            onChange(upper);
          }}
          className="h-9 w-11 shrink-0 rounded border border-[#CBD5E1] bg-white p-0.5 cursor-pointer"
        />
        <input
          type="text"
          aria-label={`${label} hex value`}
          value={hexInput}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={fallback}
          className="w-full min-w-0 rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs uppercase text-[#0F172A] focus:border-[#475569] focus:outline-none"
        />
      </div>
    </div>
  );
}

const PDF_CHUNK_SIZE = 4 * 1024 * 1024; // 4MB chunks for large PDFs
const MAX_PDF_UPLOAD_BYTES = 100 * 1024 * 1024; // 100MB max PDF

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function hasPdfSignature(file: File): Promise<boolean> {
  try {
    const slice = await file.slice(0, 1024).arrayBuffer();
    const bytes = new Uint8Array(slice);
    // Search for ASCII "%PDF-" (0x25, 0x50, 0x44, 0x46, 0x2D)
    for (let i = 0; i <= bytes.length - 5; i++) {
      if (
        bytes[i] === 0x25 &&
        bytes[i + 1] === 0x50 &&
        bytes[i + 2] === 0x44 &&
        bytes[i + 3] === 0x46 &&
        bytes[i + 4] === 0x2d
      ) {
        return true;
      }
    }
    return false;
  } catch {
    return true; // fall back to server-side validation if browser blocks slicing
  }
}

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  onCatalogMutated: () => void;
  onThemePreview?: (draft: SiteContent | null) => void;
}

export function AdminDashboard({
  user,
  authReady,
  onCatalogMutated,
  onThemePreview,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [backendConnected, setBackendConnected] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [authActionBusy, setAuthActionBusy] = useState<
    'google' | 'credentials' | 'reset' | 'verify' | 'refresh' | 'signout' | null
  >(null);

  // Site Content editor state
  const [contentDraft, setContentDraft] = useState<SiteContent | null>(null);
  const [heroImageFile, setHeroImageFile] = useState<File | null>(null);
  const [logoImageFile, setLogoImageFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string>('');
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoStatus, setLogoStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const heroVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [heroVideoUploading, setHeroVideoUploading] = useState(false);
  const [heroVideoProgress, setHeroVideoProgress] = useState<{
    percent: number;
    loaded: number;
    total: number;
    stage: 'idle' | 'uploading' | 'processing' | 'done';
    label: string;
  }>({ percent: 0, loaded: 0, total: 0, stage: 'idle', label: '' });
  const [heroVideoStatus, setHeroVideoStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [heroVideoInfo, setHeroVideoInfo] = useState<{ width: number; height: number } | null>(null);
  const [heroVideoFitSaving, setHeroVideoFitSaving] = useState(false);
  const [contentSaving, setContentSaving] = useState(false);

  // Categories editor state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState<{ oldName: string; newName: string } | null>(null);

  // Testimonials editor state
  const [testimonialForm, setTestimonialForm] = useState({
    id: '',
    name: '',
    role: '',
    location: '',
    quote: '',
    rating: 5,
    bookTitle: '',
  });

  // Reader review moderation state
  const [reviewDraft, setReviewDraft] = useState({
    bookId: '',
    name: '',
    email: '',
    rating: 5,
    title: '',
    comment: '',
    verifiedPurchase: true,
  });
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'pending' | 'published' | 'hidden'>('all');

  // Book editor modal state
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [bookSaving, setBookSaving] = useState(false);
  const [deletingBookId, setDeletingBookId] = useState<string | null>(null);
  const [confirmDeleteBookId, setConfirmDeleteBookId] = useState<string | null>(null);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(false);
  const [bookForm, setBookForm] = useState({
    title: '',
    subtitle: '',
    author: '',
    category: 'Digital E-books' as BookCategory,
    description: '',
    summary: '',
    previewExcerpt: '',
    priceUgx: '35000',
    compareAtPriceUgx: '',
    format: 'Digital PDF' as BookFormat,
    pages: '180',
    language: 'English',
    isbn: '',
    publishedYear: String(new Date().getFullYear()),
    isOwnPublication: false,
    featured: false,
    bestseller: false,
    newArrival: true,
    hardCopyEnabled: false,
    hardCopyPriceUgx: '',
    hardCopyStock: '',
  });
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [bookModalError, setBookModalError] = useState('');
  const [uploadProgress, setUploadProgress] = useState<{
    percent: number;
    loaded: number;
    total: number;
    stage: 'idle' | 'uploading' | 'processing' | 'done';
    label: string;
  }>({ percent: 0, loaded: 0, total: 0, stage: 'idle', label: '' });
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Coupon form state
  const [couponForm, setCouponForm] = useState({
    code: '',
    title: '',
    description: '',
    discountType: 'percent' as 'percent' | 'fixed_ugx',
    discountValue: '15',
    minOrderUgx: '0',
    maxUses: '250',
  });

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings | null>(null);
  const [syncingCollections, setSyncingCollections] = useState(false);
  const [collectionSyncNote, setCollectionSyncNote] = useState('');

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3200);
  };

  const loadOverview = useCallback(async () => {
    if (!authReady || !user) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<AdminOverviewData>('/api/admin/overview', {}, true);
      setBackendConnected(true);
      setData(res);
      setSettingsDraft(res.settings);
      setContentDraft(res.siteContent);
      // Automatically create and seed any missing Firestore collections once per verified admin session
      ensureFirestoreCollectionsSynced(user, res)
        .then(({ initialized }) => {
          if (initialized) {
            setCollectionSyncNote('All Firestore collections initialized automatically.');
            showNotice('All bookstore collections are initialized and synced.');
          }
        })
        .catch(() => {});
    } catch (err) {
      if (isBackendUnavailable(err)) {
        if (!user.emailVerified) {
          setBackendConnected(false);
          setData(null);
          setError(
            'Please verify your email address before opening the administrator dashboard.'
          );
        } else {
          const allowedAdmin = await isPrivateAdminEmail(user.email || '');
          if (!allowedAdmin) {
            setBackendConnected(false);
            setData(null);
            setError(
              'Access denied. This account is not authorized as a store administrator.'
            );
          } else {
            try {
              const cloudData = await loadAdminCatalogFromFirestore(user);
              setBackendConnected(false);
              setData(cloudData);
              setSettingsDraft(cloudData.settings);
              setContentDraft(cloudData.siteContent);
              setError('');
            } catch (cloudErr) {
              setBackendConnected(false);
              setData(null);
              setError(
                cloudErr instanceof Error
                  ? cloudErr.message
                  : 'Could not reach the store server or Cloud Firestore.'
              );
            }
          }
        }
      } else {
        setBackendConnected(true);
        setError(err instanceof Error ? err.message : 'Unable to load admin dashboard.');
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    loadOverview().catch(() => {});
  }, [loadOverview]);

  const onThemePreviewRef = useRef(onThemePreview);
  useEffect(() => {
    onThemePreviewRef.current = onThemePreview;
  }, [onThemePreview]);

  useEffect(() => {
    if (!contentDraft) return;
    onThemePreviewRef.current?.(contentDraft);
  }, [
    contentDraft?.primaryColor,
    contentDraft?.accentColor,
    contentDraft?.headingTextColor,
    contentDraft?.bodyTextColor,
    contentDraft?.mutedTextColor,
    contentDraft?.heroTextColor,
  ]);

  useEffect(() => {
    return () => {
      onThemePreviewRef.current?.(null);
    };
  }, []);

  const mapAdminAuthError = (err: unknown): string => {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
        ? err.code
        : '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email or password. Please check your credentials and try again.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'auth/operation-not-allowed':
        return 'Email and password sign-in is not enabled yet in Firebase Console. Enable Email/Password under Authentication → Sign-in method, or continue with Google.';
      case 'auth/user-disabled':
        return 'This account has been disabled.';
      case 'auth/popup-closed-by-user':
        return 'Google sign-in was closed before completing.';
      case 'auth/popup-blocked':
        return 'Your browser blocked the sign-in popup. Please allow popups and try again.';
      case 'auth/network-request-failed':
        return 'Network error while signing in. Check your connection and try again.';
      default:
        return err instanceof Error && err.message && !code
          ? err.message
          : 'Sign-in failed. Please try again.';
    }
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthActionBusy('google');
    setError('');
    setAuthNotice('');
    try {
      await signInWithPopup(auth, googleProvider);
      setAdminPasswordInput('');
    } catch (err) {
      setError(mapAdminAuthError(err));
    } finally {
      setSigningIn(false);
      setAuthActionBusy(null);
    }
  };

  const handleCredentialsSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = adminEmailInput.trim();
    if (!email || !adminPasswordInput) {
      setError('Please enter both your email address and password.');
      return;
    }
    setSigningIn(true);
    setAuthActionBusy('credentials');
    setError('');
    setAuthNotice('');
    try {
      const cred = await signInWithEmailAndPassword(auth, email, adminPasswordInput);
      setAdminPasswordInput('');
      if (!cred.user.emailVerified) {
        setAuthNotice(
          'Your email address is not verified yet. Send a verification email below before opening the dashboard.'
        );
      }
    } catch (err) {
      setError(mapAdminAuthError(err));
    } finally {
      setSigningIn(false);
      setAuthActionBusy(null);
    }
  };

  const handlePasswordReset = async () => {
    const email = adminEmailInput.trim();
    if (!email) {
      setError('Enter your administrator email address above to receive a password reset link.');
      return;
    }
    setSigningIn(true);
    setAuthActionBusy('reset');
    setError('');
    setAuthNotice('');
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(
        'If an account exists for that email, a password reset link has been sent to your inbox.'
      );
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
          ? err.code
          : '';
      if (code === 'auth/user-not-found') {
        setAuthNotice(
          'If an account exists for that email, a password reset link has been sent to your inbox.'
        );
      } else {
        setError(mapAdminAuthError(err));
      }
    } finally {
      setSigningIn(false);
      setAuthActionBusy(null);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setSigningIn(true);
    setAuthActionBusy('verify');
    setError('');
    setAuthNotice('');
    try {
      await sendEmailVerification(user);
      setAuthNotice(`Verification email sent to ${user.email}. Open the link, then click Check again.`);
    } catch (err) {
      setError(mapAdminAuthError(err));
    } finally {
      setSigningIn(false);
      setAuthActionBusy(null);
    }
  };

  const handleRefreshVerification = async () => {
    if (!user) return;
    setSigningIn(true);
    setAuthActionBusy('refresh');
    setError('');
    setAuthNotice('');
    try {
      await reload(user);
      await user.getIdToken(true);
      await loadOverview();
    } catch (err) {
      setError(mapAdminAuthError(err));
    } finally {
      setSigningIn(false);
      setAuthActionBusy(null);
    }
  };

  const handleAdminSignOut = async () => {
    setSigningIn(true);
    setAuthActionBusy('signout');
    setError('');
    setAuthNotice('');
    try {
      await signOut(auth);
      setData(null);
      setBackendConnected(true);
      setAdminPasswordInput('');
    } catch (err) {
      setError(mapAdminAuthError(err));
    } finally {
      setSigningIn(false);
      setAuthActionBusy(null);
    }
  };

  useEffect(() => {
    if (!logoImageFile) {
      setLogoPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(logoImageFile);
    setLogoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [logoImageFile]);

  const prepareLogoFile = async (file: File): Promise<File> => {
    const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
    if (isSvg) {
      throw new Error('SVG files are not supported. Please upload a PNG, JPG, or WebP logo.');
    }
    const isSupportedMime = /^image\/(png|jpeg|jpg|webp|gif|bmp)$/i.test(file.type || '');
    const isSupportedExt = /\.(png|jpe?g|webp|gif|jfif|bmp)$/i.test(file.name || '');
    if (!isSupportedMime && !isSupportedExt) {
      throw new Error('Please choose a PNG, JPG, or WebP image file.');
    }

    // Keep standard PNG/JPG/WebP under 2.5MB untouched to preserve exact transparency & crispness
    const isNativeSafe = /^image\/(png|jpeg|webp)$/i.test(file.type || '');
    if (isNativeSafe && file.size <= 2.5 * 1024 * 1024) {
      return file;
    }

    // Re-encode oversized or alternate raster formats (e.g. GIF/BMP/5MB+ Canva exports) to PNG/WebP
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not read the selected image file.'));
        el.src = objectUrl;
      });
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.width || 256) * scale));
      canvas.height = Math.max(1, Math.round((img.height || 256) * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Image processing is not available in this browser.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png', 0.92)
      );
      if (!blob) throw new Error('Failed to prepare logo image.');
      const baseName = (file.name || 'logo').replace(/\.[^.]+$/, '') || 'logo';
      return new File([blob], `${baseName}.png`, { type: 'image/png' });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const uploadLogoImmediately = async (rawFile: File) => {
    if (!backendConnected) {
      const msg = 'Logo uploads require the store server connection.';
      setLogoStatus({ type: 'error', message: msg });
      setError(msg);
      if (logoInputRef.current) logoInputRef.current.value = '';
      return;
    }
    setLogoUploading(true);
    setLogoStatus(null);
    setError('');
    try {
      const readyFile = await prepareLogoFile(rawFile);
      setLogoImageFile(readyFile);
      const fd = new FormData();
      fd.append('logoImage', readyFile);

      const res = await apiFetch<{ logoUrl: string; siteContent: SiteContent }>(
        '/api/admin/logo',
        { method: 'POST', body: fd },
        true
      );
      setContentDraft(res.siteContent);
      setData((prev) => (prev ? { ...prev, siteContent: res.siteContent } : prev));
      setLogoImageFile(null);
      if (logoInputRef.current) logoInputRef.current.value = '';
      setLogoStatus({
        type: 'success',
        message: 'Logo saved! It is now live in your header and footer.',
      });
      showNotice('Website logo saved live.');
      syncSiteContentDoc(user, res.siteContent).catch(() => {});
      onCatalogMutated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload logo.';
      setLogoStatus({ type: 'error', message: msg });
      setError(msg);
    } finally {
      setLogoUploading(false);
    }
  };

  const handleResetLogo = async () => {
    if (!backendConnected) {
      const msg = 'Resetting the uploaded logo requires the store server connection.';
      setLogoStatus({ type: 'error', message: msg });
      setError(msg);
      return;
    }
    setLogoUploading(true);
    setLogoStatus(null);
    setError('');
    try {
      const res = await apiFetch<{ logoUrl: string; siteContent: SiteContent }>(
        '/api/admin/logo',
        { method: 'DELETE' },
        true
      );
      setContentDraft(res.siteContent);
      setData((prev) => (prev ? { ...prev, siteContent: res.siteContent } : prev));
      setLogoImageFile(null);
      if (logoInputRef.current) logoInputRef.current.value = '';
      setLogoStatus({
        type: 'success',
        message: 'Reset to the default Wisdom Book Store emblem.',
      });
      showNotice('Website logo reset to default.');
      syncSiteContentDoc(user, res.siteContent).catch(() => {});
      onCatalogMutated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset logo.';
      setLogoStatus({ type: 'error', message: msg });
      setError(msg);
    } finally {
      setLogoUploading(false);
    }
  };

  // --- Site Content Save ---
  const handleSaveSiteContent = async (e: React.FormEvent, resetField?: 'hero' | 'logo') => {
    e.preventDefault();
    if (!contentDraft) return;
    if (resetField === 'logo') {
      await handleResetLogo();
      return;
    }
    setContentSaving(true);
    setError('');
    try {
      if (!backendConnected) {
        if (resetField === 'hero') {
          throw new Error('Resetting the hero banner image requires the store server connection.');
        }
        if (heroImageFile || logoImageFile) {
          throw new Error(
            'Uploading new hero or logo images requires the store server. Remove the selected file to save text and color changes in Cloud Mode.'
          );
        }
        await saveSiteContentDocStrict(user, contentDraft);
        showNotice('Website content and colors saved to Cloud Firestore.');
        await loadOverview();
        onCatalogMutated();
        return;
      }

      const fd = new FormData();
      Object.entries(contentDraft).forEach(([k, v]) => {
        if (v === undefined || v === null) return;
        if (k === 'trustItems') {
          fd.append(k, JSON.stringify(v));
        } else if (k !== 'heroImageUrl' && k !== 'heroVideoUrl' && k !== 'logoUrl') {
          fd.append(k, String(v));
        }
      });
      if (resetField === 'hero') {
        fd.append('resetHeroImage', 'true');
      } else if (heroImageFile) {
        fd.append('heroImage', heroImageFile);
      }

      if (logoImageFile) {
        fd.append('logoImage', logoImageFile);
      }

      const saved = await apiFetch<{ siteContent: SiteContent }>(
        '/api/admin/site-content',
        { method: 'PUT', body: fd },
        true
      );
      if (saved?.siteContent) {
        syncSiteContentDoc(user, saved.siteContent).catch(() => {});
      }
      setHeroImageFile(null);
      setLogoImageFile(null);
      showNotice(
        resetField === 'hero'
          ? 'Hero banner reset to the default image.'
          : 'Website content and appearance saved live.'
      );
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save site content.');
    } finally {
      setContentSaving(false);
    }
  };

  // --- Hero Banner Video Upload & Remove (looping autoplay video) ---
  const handleHeroVideoUpload = async (file: File | null) => {
    if (!file) return;
    setHeroVideoStatus(null);
    if (!backendConnected) {
      setHeroVideoStatus({
        type: 'error',
        message: 'Uploading hero banner videos requires the store server connection.',
      });
      if (heroVideoInputRef.current) heroVideoInputRef.current.value = '';
      return;
    }
    if (file.size <= 0) {
      setHeroVideoStatus({ type: 'error', message: 'The selected video file is empty.' });
      if (heroVideoInputRef.current) heroVideoInputRef.current.value = '';
      return;
    }
    if (file.size > MAX_PDF_UPLOAD_BYTES) {
      setHeroVideoStatus({
        type: 'error',
        message: `This video is ${formatFileSize(file.size)}. Maximum allowed size is 100 MB.`,
      });
      if (heroVideoInputRef.current) heroVideoInputRef.current.value = '';
      return;
    }
    const ext = file.name.toLowerCase();
    const validType =
      /^video\/(mp4|x-m4v|webm|quicktime|x-matroska|x-msvideo|avi|ogg)$/i.test(file.type || '') ||
      /\.(mp4|m4v|webm|mov|mkv|avi|ogv)$/i.test(ext);
    if (!validType) {
      setHeroVideoStatus({
        type: 'error',
        message: 'Please select a valid video file (.mp4, .m4v, .webm, .mov, .mkv, .avi, or .ogv).',
      });
      if (heroVideoInputRef.current) heroVideoInputRef.current.value = '';
      return;
    }

    setHeroVideoUploading(true);
    try {
      let updatedSiteContent: SiteContent | undefined;

      if (file.size > PDF_CHUNK_SIZE) {
        const totalChunks = Math.ceil(file.size / PDF_CHUNK_SIZE);
        setHeroVideoProgress({
          percent: 0,
          loaded: 0,
          total: file.size,
          stage: 'uploading',
          label: `Preparing banner video (${formatFileSize(file.size)})...`,
        });

        const { uploadId } = await apiFetch<{ uploadId: string }>(
          '/api/admin/hero-video/init',
          {
            method: 'POST',
            body: JSON.stringify({
              fileSize: file.size,
              totalChunks,
              fileName: file.name,
              mimeType: file.type,
            }),
          },
          true
        );

        try {
          for (let i = 0; i < totalChunks; i++) {
            const start = i * PDF_CHUNK_SIZE;
            const end = Math.min(file.size, start + PDF_CHUNK_SIZE);
            const chunkFd = new FormData();
            chunkFd.append('uploadId', uploadId);
            chunkFd.append('chunkIndex', String(i));
            chunkFd.append('chunk', file.slice(start, end), `part-${i}`);

            await apiUploadWithProgress(
              '/api/admin/hero-video/chunk',
              chunkFd,
              'POST',
              (p) => {
                const loaded = Math.min(file.size, start + p.loaded);
                const percent = Math.min(99, Math.round((loaded / file.size) * 100));
                setHeroVideoProgress({
                  percent,
                  loaded,
                  total: file.size,
                  stage: 'uploading',
                  label: `Uploading banner video (part ${i + 1} of ${totalChunks})...`,
                });
              },
              true
            );
          }

          setHeroVideoProgress({
            percent: 99,
            loaded: file.size,
            total: file.size,
            stage: 'processing',
            label: 'Optimizing video for all browsers...',
          });

          const done = await apiFetch<{
            heroVideoUrl: string;
            siteContent: SiteContent;
            videoMeta?: { optimized?: boolean; width?: number; height?: number };
          }>(
            '/api/admin/hero-video/complete',
            {
              method: 'POST',
              body: JSON.stringify({ uploadId }),
            },
            true
          );
          updatedSiteContent = done.siteContent;
          if (done.videoMeta?.width && done.videoMeta?.height) {
            setHeroVideoInfo({ width: done.videoMeta.width, height: done.videoMeta.height });
          }
        } catch (err) {
          apiFetch(`/api/admin/hero-video/upload/${encodeURIComponent(uploadId)}`, {
            method: 'DELETE',
          }, true).catch(() => {});
          throw err;
        }
      } else {
        const fd = new FormData();
        fd.append('heroVideo', file);
        setHeroVideoProgress({
          percent: 0,
          loaded: 0,
          total: file.size,
          stage: 'uploading',
          label: 'Uploading banner video...',
        });

        const done = await apiUploadWithProgress<{
          heroVideoUrl: string;
          siteContent: SiteContent;
          videoMeta?: { optimized?: boolean; width?: number; height?: number };
        }>(
          '/api/admin/hero-video',
          fd,
          'POST',
          (p) => {
            setHeroVideoProgress({
              percent: p.percent,
              loaded: p.loaded,
              total: p.total,
              stage: p.percent >= 100 ? 'processing' : 'uploading',
              label:
                p.percent >= 100
                  ? 'Optimizing video for all browsers...'
                  : 'Uploading banner video...',
            });
          },
          true
        );
        updatedSiteContent = done.siteContent;
        if (done.videoMeta?.width && done.videoMeta?.height) {
          setHeroVideoInfo({ width: done.videoMeta.width, height: done.videoMeta.height });
        }
      }

      if (updatedSiteContent) {
        setContentDraft(updatedSiteContent);
        syncSiteContentDoc(user, updatedSiteContent).catch(() => {});
      }
      setHeroVideoProgress({
        percent: 100,
        loaded: file.size,
        total: file.size,
        stage: 'done',
        label: 'Banner video live & looping!',
      });
      setHeroVideoStatus({
        type: 'success',
        message: 'Banner video optimized and saved! Visitors will see it playing automatically on a continuous loop.',
      });
      onCatalogMutated();
      await loadOverview();
    } catch (err) {
      setHeroVideoProgress({ percent: 0, loaded: 0, total: 0, stage: 'idle', label: '' });
      setHeroVideoStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to upload banner video.',
      });
    } finally {
      setHeroVideoUploading(false);
      if (heroVideoInputRef.current) heroVideoInputRef.current.value = '';
    }
  };

  const handleHeroVideoFitChange = async (fit: 'auto' | 'contain' | 'cover') => {
    if (!contentDraft || heroVideoFitSaving) return;
    setHeroVideoFitSaving(true);
    setHeroVideoStatus(null);
    const previousFit = contentDraft.heroVideoFit || 'auto';
    setContentDraft({ ...contentDraft, heroVideoFit: fit });
    try {
      if (!backendConnected) {
        await saveSiteContentDocStrict(user, { ...contentDraft, heroVideoFit: fit });
      } else {
        const res = await apiFetch<{ siteContent: SiteContent }>(
          '/api/admin/site-content',
          {
            method: 'PUT',
            body: JSON.stringify({ heroVideoFit: fit }),
          },
          true
        );
        if (res?.siteContent) {
          setContentDraft(res.siteContent);
          syncSiteContentDoc(user, res.siteContent).catch(() => {});
        }
      }
      setHeroVideoStatus({
        type: 'success',
        message:
          fit === 'auto'
            ? 'Display fit set to Auto Fit — portrait, square, and widescreen videos adjust cleanly.'
            : fit === 'contain'
            ? 'Display fit set to Show Full Video — the entire video frame stays visible with no cropping.'
            : 'Display fit set to Fill Frame — the video fills the entire banner edge to edge.',
      });
      onCatalogMutated();
    } catch (err) {
      setContentDraft((prev) => (prev ? { ...prev, heroVideoFit: previousFit } : prev));
      setHeroVideoStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update video display fit.',
      });
    } finally {
      setHeroVideoFitSaving(false);
    }
  };

  const handleRemoveHeroVideo = async () => {
    if (!backendConnected) {
      setHeroVideoStatus({
        type: 'error',
        message: 'Removing the banner video requires the store server connection.',
      });
      return;
    }
    setHeroVideoUploading(true);
    setHeroVideoStatus(null);
    try {
      const done = await apiFetch<{ heroVideoUrl: string; siteContent: SiteContent }>(
        '/api/admin/hero-video',
        { method: 'DELETE' },
        true
      );
      if (done?.siteContent) {
        setContentDraft(done.siteContent);
        syncSiteContentDoc(user, done.siteContent).catch(() => {});
      }
      setHeroVideoInfo(null);
      setHeroVideoProgress({ percent: 0, loaded: 0, total: 0, stage: 'idle', label: '' });
      setHeroVideoStatus({
        type: 'success',
        message: 'Banner video removed. Showing the banner image instead.',
      });
      onCatalogMutated();
      await loadOverview();
    } catch (err) {
      setHeroVideoStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to remove banner video.',
      });
    } finally {
      setHeroVideoUploading(false);
    }
  };

  // --- Categories CRUD ---
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setError('');
    try {
      if (!backendConnected) {
        const nextOrder = data?.categories.length ?? 0;
        await saveCategoryDocStrict(user, newCategoryName.trim(), nextOrder);
      } else {
        await apiFetch(
          '/api/admin/categories',
          { method: 'POST', body: JSON.stringify({ name: newCategoryName.trim() }) },
          true
        );
      }
      setNewCategoryName('');
      showNotice('Category added.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add category.');
    }
  };

  const handleRenameCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setError('');
    try {
      if (!backendConnected) {
        const idx = data?.categories.indexOf(editingCategory.oldName) ?? 0;
        const affectedBooks = (data?.books || []).filter(
          (b) => b.category === editingCategory.oldName
        );
        await renameCategoryDocStrict(
          user,
          editingCategory.oldName,
          editingCategory.newName,
          idx >= 0 ? idx : 0,
          affectedBooks
        );
      } else {
        await apiFetch(
          '/api/admin/categories',
          { method: 'PUT', body: JSON.stringify(editingCategory) },
          true
        );
      }
      setEditingCategory(null);
      showNotice('Category renamed and synced to existing books.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename category.');
    }
  };

  const handleDeleteCategory = async (name: string) => {
    setError('');
    try {
      if (!backendConnected) {
        await deleteCategoryDocStrict(user, name);
      } else {
        await apiFetch(
          `/api/admin/categories/${encodeURIComponent(name)}`,
          { method: 'DELETE' },
          true
        );
      }
      showNotice(`Deleted category "${name}".`);
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete category.');
    }
  };

  // --- Testimonials CRUD ---
  const handleSaveTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        name: testimonialForm.name,
        role: testimonialForm.role,
        location: testimonialForm.location,
        quote: testimonialForm.quote,
        rating: Number(testimonialForm.rating),
        bookTitle: testimonialForm.bookTitle,
      };
      if (!backendConnected) {
        const id = testimonialForm.id || `tm-${Date.now().toString(36)}`;
        await saveTestimonialDocStrict(user, { id, ...payload });
        showNotice(testimonialForm.id ? 'Testimonial updated.' : 'Testimonial published.');
      } else if (testimonialForm.id) {
        await apiFetch(
          `/api/admin/testimonials/${encodeURIComponent(testimonialForm.id)}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          true
        );
        showNotice('Testimonial updated.');
      } else {
        await apiFetch('/api/admin/testimonials', { method: 'POST', body: JSON.stringify(payload) }, true);
        showNotice('Testimonial published.');
      }
      setTestimonialForm({ id: '', name: '', role: '', location: '', quote: '', rating: 5, bookTitle: '' });
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save testimonial.');
    }
  };

  const handleDeleteTestimonial = async (id: string) => {
    try {
      if (!backendConnected) {
        await deleteTestimonialDocStrict(user, id);
      } else {
        await apiFetch(`/api/admin/testimonials/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
      }
      showNotice('Testimonial removed.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete testimonial.');
    }
  };

  // --- Reader review moderation ---
  const handleSetReviewStatus = async (id: string, status: 'published' | 'pending' | 'hidden') => {
    if (!backendConnected) {
      setError('Review moderation requires the store server connection.');
      return;
    }
    setError('');
    setReviewBusyId(id);
    try {
      await apiFetch(
        `/api/admin/reviews/${encodeURIComponent(id)}`,
        { method: 'PUT', body: JSON.stringify({ status }) },
        true
      );
      showNotice(status === 'published' ? 'Review published.' : 'Review updated.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update review.');
    } finally {
      setReviewBusyId(null);
    }
  };

  const handleDeleteReview = async (id: string) => {
    if (!backendConnected) {
      setError('Review moderation requires the store server connection.');
      return;
    }
    setError('');
    setReviewBusyId(id);
    try {
      await apiFetch(`/api/admin/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
      showNotice('Review deleted.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete review.');
    } finally {
      setReviewBusyId(null);
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backendConnected) {
      setError('Managing reader reviews requires the store server connection.');
      return;
    }
    setError('');
    try {
      await apiFetch(
        '/api/admin/reviews',
        { method: 'POST', body: JSON.stringify(reviewDraft) },
        true
      );
      showNotice('Review published.');
      setReviewDraft({ bookId: '', name: '', email: '', rating: 5, title: '', comment: '', verifiedPurchase: true });
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save review.');
    }
  };

  // --- Books CRUD ---

  const resetBookUploadState = () => {
    setPdfFile(null);
    setCoverFile(null);
    setBookModalError('');
    setUploadProgress({ percent: 0, loaded: 0, total: 0, stage: 'idle', label: '' });
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  };

  const openCreateBook = () => {
    setEditingBook(null);
    setConfirmDeleteModal(false);
    setBookForm({
      title: '',
      subtitle: '',
      author: '',
      category: data?.categories?.[0] || 'Digital E-books',
      description: '',
      summary: '',
      previewExcerpt: '',
      priceUgx: '35000',
      compareAtPriceUgx: '',
      format: 'Digital PDF',
      pages: '180',
      language: 'English',
      isbn: '',
      publishedYear: String(new Date().getFullYear()),
      isOwnPublication: true,
      featured: false,
      bestseller: false,
      newArrival: true,
      hardCopyEnabled: false,
      hardCopyPriceUgx: '',
      hardCopyStock: '',
    });
    resetBookUploadState();
    setBookModalOpen(true);
  };

  const openEditBook = (book: Book) => {
    setEditingBook(book);
    setConfirmDeleteModal(false);
    setBookForm({
      title: book.title,
      subtitle: book.subtitle || '',
      author: book.author,
      category: book.category,
      description: book.description,
      summary: book.summary,
      previewExcerpt: book.previewExcerpt,
      priceUgx: String(book.priceUgx),
      compareAtPriceUgx: book.compareAtPriceUgx ? String(book.compareAtPriceUgx) : '',
      format: book.format,
      pages: String(book.pages),
      language: book.language || 'English',
      isbn: book.isbn || '',
      publishedYear: String(book.publishedYear || new Date().getFullYear()),
      isOwnPublication: book.isOwnPublication,
      featured: book.featured,
      bestseller: book.bestseller,
      newArrival: book.newArrival,
      hardCopyEnabled: Boolean(book.hardCopyEnabled),
      hardCopyPriceUgx: book.hardCopyPriceUgx ? String(book.hardCopyPriceUgx) : '',
      hardCopyStock:
        typeof book.hardCopyStock === 'number' && Number.isFinite(book.hardCopyStock)
          ? String(book.hardCopyStock)
          : '',
    });
    resetBookUploadState();
    setBookModalOpen(true);
  };

  const handlePdfFileChange = async (file: File | null) => {
    setBookModalError('');
    setUploadProgress({ percent: 0, loaded: 0, total: 0, stage: 'idle', label: '' });
    if (!file) {
      setPdfFile(null);
      return;
    }
    if (file.size <= 0) {
      setPdfFile(null);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      setBookModalError('The selected PDF file appears to be empty.');
      return;
    }
    if (file.size > MAX_PDF_UPLOAD_BYTES) {
      setPdfFile(null);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      setBookModalError(
        `This PDF is ${formatFileSize(file.size)}. Maximum allowed size is 100 MB.`
      );
      return;
    }
    const validSig = await hasPdfSignature(file);
    if (!validSig) {
      setPdfFile(null);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      setBookModalError('Please choose a valid PDF document (.pdf).');
      return;
    }
    setPdfFile(file);
  };

  const uploadPdfInChunks = async (bookId: string, file: File): Promise<Book> => {
    const totalChunks = Math.ceil(file.size / PDF_CHUNK_SIZE);
    setUploadProgress({
      percent: 0,
      loaded: 0,
      total: file.size,
      stage: 'uploading',
      label: `Preparing PDF upload (${formatFileSize(file.size)})...`,
    });

    const { uploadId } = await apiFetch<{ uploadId: string }>(
      `/api/admin/books/${encodeURIComponent(bookId)}/pdf-upload/init`,
      {
        method: 'POST',
        body: JSON.stringify({ fileSize: file.size, totalChunks }),
      },
      true
    );

    try {
      for (let i = 0; i < totalChunks; i++) {
        const start = i * PDF_CHUNK_SIZE;
        const end = Math.min(file.size, start + PDF_CHUNK_SIZE);
        const chunkBlob = file.slice(start, end);
        const chunkFd = new FormData();
        chunkFd.append('uploadId', uploadId);
        chunkFd.append('chunkIndex', String(i));
        chunkFd.append('chunk', chunkBlob, `part-${i}.pdf`);

        await apiUploadWithProgress(
          `/api/admin/books/${encodeURIComponent(bookId)}/pdf-upload/chunk`,
          chunkFd,
          'POST',
          (p) => {
            const loaded = Math.min(file.size, start + p.loaded);
            const rawPercent = file.size > 0 ? Math.round((loaded / file.size) * 100) : 0;
            const percent = Math.min(99, rawPercent);
            setUploadProgress({
              percent,
              loaded,
              total: file.size,
              stage: 'uploading',
              label: `Uploading PDF (part ${i + 1} of ${totalChunks})...`,
            });
          },
          true
        );
      }

      setUploadProgress({
        percent: 99,
        loaded: file.size,
        total: file.size,
        stage: 'processing',
        label: 'Finalizing & securing PDF...',
      });

      const finished = await apiFetch<{ book: Book }>(
        `/api/admin/books/${encodeURIComponent(bookId)}/pdf-upload/complete`,
        {
          method: 'POST',
          body: JSON.stringify({ uploadId }),
        },
        true
      );
      return finished.book;
    } catch (err) {
      apiFetch(
        `/api/admin/books/${encodeURIComponent(bookId)}/pdf-upload/${encodeURIComponent(uploadId)}`,
        { method: 'DELETE' },
        true
      ).catch(() => {});
      throw err;
    }
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookSaving(true);
    setBookModalError('');
    setError('');

    const useChunkedPdf = Boolean(pdfFile && pdfFile.size > PDF_CHUNK_SIZE);
    let activeBook = editingBook;
    let isNewlyCreated = !editingBook;

    try {
      if (!backendConnected) {
        if (pdfFile || coverFile) {
          throw new Error(
            'Uploading PDF or cover image files requires the store server. Remove the attached file(s) to save book details in Cloud Mode.'
          );
        }
        const nowIso = new Date().toISOString();
        const bookId =
          activeBook?.id || `bk-${safeDocId(bookForm.title)}-${Date.now().toString(36)}`;
        const nextBook: Book = {
          id: bookId,
          title: bookForm.title.trim(),
          subtitle: bookForm.subtitle.trim() || undefined,
          author: bookForm.author.trim() || 'Wisdom Press',
          isOwnPublication: bookForm.isOwnPublication,
          category: bookForm.category,
          description: bookForm.description.trim(),
          summary: bookForm.summary.trim(),
          previewExcerpt: bookForm.previewExcerpt.trim(),
          priceUgx: Number(bookForm.priceUgx) || 0,
          compareAtPriceUgx: bookForm.compareAtPriceUgx
            ? Number(bookForm.compareAtPriceUgx)
            : undefined,
          format: bookForm.format,
          pages: Math.max(1, Number(bookForm.pages) || 1),
          language: bookForm.language.trim() || 'English',
          isbn: bookForm.isbn.trim() || undefined,
          publishedYear: Number(bookForm.publishedYear) || new Date().getFullYear(),
          coverUrl: activeBook?.coverUrl || '',
          featured: bookForm.featured,
          bestseller: bookForm.bestseller,
          newArrival: bookForm.newArrival,
          hasPdf: activeBook?.hasPdf || false,
          downloadCount: activeBook?.downloadCount || 0,
          rating: activeBook?.rating ?? 5,
          reviewCount: activeBook?.reviewCount || 0,
          hardCopyEnabled: bookForm.hardCopyEnabled,
          hardCopyPriceUgx: bookForm.hardCopyPriceUgx
            ? Number(bookForm.hardCopyPriceUgx)
            : null,
          hardCopyStock: bookForm.hardCopyStock ? Number(bookForm.hardCopyStock) : null,
          createdAt: activeBook?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        await saveBookDocStrict(user, nextBook);
        showNotice(
          isNewlyCreated
            ? `Added "${bookForm.title}" to Cloud Firestore.`
            : `Updated "${bookForm.title}" in Cloud Firestore.`
        );
        setBookModalOpen(false);
        resetBookUploadState();
        await loadOverview();
        onCatalogMutated();
        return;
      }

      const fd = new FormData();
      Object.entries(bookForm).forEach(([k, v]) => fd.append(k, String(v)));
      if (coverFile) fd.append('cover', coverFile);

      if (useChunkedPdf) {
        if (!activeBook) {
          fd.append('skipStarterPdf', 'true');
        }
        setUploadProgress({
          percent: 0,
          loaded: 0,
          total: pdfFile ? pdfFile.size : 0,
          stage: 'processing',
          label: 'Saving book details...',
        });

        const savedMeta = activeBook
          ? await apiUploadWithProgress<{ book: Book }>(
              `/api/admin/books/${encodeURIComponent(activeBook.id)}`,
              fd,
              'PUT',
              undefined,
              true
            )
          : await apiUploadWithProgress<{ book: Book }>(
              '/api/admin/books',
              fd,
              'POST',
              undefined,
              true
            );

        activeBook = savedMeta.book;
        // Keep editingBook pointing to the saved record so retry won't duplicate it
        setEditingBook(activeBook);

        const finalBook = await uploadPdfInChunks(activeBook.id, pdfFile!);
        setUploadProgress({
          percent: 100,
          loaded: pdfFile!.size,
          total: pdfFile!.size,
          stage: 'done',
          label: 'Book & PDF saved!',
        });
        syncBookDoc(user, finalBook).catch(() => {});
        showNotice(
          isNewlyCreated
            ? `Added "${bookForm.title}" with PDF (${formatFileSize(finalBook.pdfSizeBytes || pdfFile!.size)}).`
            : `Updated "${bookForm.title}" and saved new PDF (${formatFileSize(finalBook.pdfSizeBytes || pdfFile!.size)}).`
        );
      } else {
        if (pdfFile) fd.append('pdf', pdfFile);
        const totalEstimate = (pdfFile?.size || 0) + (coverFile?.size || 0);
        if (pdfFile || coverFile) {
          setUploadProgress({
            percent: 0,
            loaded: 0,
            total: totalEstimate,
            stage: 'uploading',
            label: pdfFile ? 'Uploading PDF...' : 'Uploading book cover...',
          });
        } else {
          setUploadProgress({
            percent: 100,
            loaded: 0,
            total: 0,
            stage: 'processing',
            label: 'Saving book details...',
          });
        }

        const saved = await apiUploadWithProgress<{ book: Book }>(
          activeBook
            ? `/api/admin/books/${encodeURIComponent(activeBook.id)}`
            : '/api/admin/books',
          fd,
          activeBook ? 'PUT' : 'POST',
          (pdfFile || coverFile)
            ? (p) => {
                if (p.percent >= 100) {
                  setUploadProgress({
                    percent: 100,
                    loaded: p.total,
                    total: p.total,
                    stage: 'processing',
                    label: 'Processing & saving book...',
                  });
                } else {
                  setUploadProgress({
                    percent: p.percent,
                    loaded: p.loaded,
                    total: p.total,
                    stage: 'uploading',
                    label: pdfFile ? 'Uploading PDF...' : 'Uploading book cover...',
                  });
                }
              }
            : undefined,
          true
        );

        setUploadProgress({
          percent: 100,
          loaded: totalEstimate,
          total: totalEstimate,
          stage: 'done',
          label: 'Saved successfully!',
        });
        if (saved?.book) syncBookDoc(user, saved.book).catch(() => {});
        showNotice(
          isNewlyCreated
            ? `Added "${bookForm.title}" to the bookstore.`
            : `Updated "${bookForm.title}".`
        );
      }

      await new Promise((r) => setTimeout(r, 350));
      setBookModalOpen(false);
      resetBookUploadState();
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save book.';
      setBookModalError(msg);
      setUploadProgress({ percent: 0, loaded: 0, total: 0, stage: 'idle', label: '' });
      if (isNewlyCreated && activeBook) {
        setBookModalError(
          `Book details were saved, but the PDF upload failed: ${msg} Click "Save Changes" to retry uploading the PDF.`
        );
      }
    } finally {
      setBookSaving(false);
    }
  };

  const handleDeleteBook = async (book: Book) => {
    setDeletingBookId(book.id);
    setError('');
    try {
      if (!backendConnected) {
        await deleteBookDocStrict(user, book.id);
      } else {
        await apiFetch(`/api/admin/books/${encodeURIComponent(book.id)}`, { method: 'DELETE' }, true);
        deleteBookDoc(user, book.id).catch(() => {});
      }
      setConfirmDeleteBookId(null);
      setConfirmDeleteModal(false);
      if (editingBook?.id === book.id) {
        setBookModalOpen(false);
        setEditingBook(null);
      }
      showNotice(`Removed "${book.title}".`);
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete book.');
    } finally {
      setDeletingBookId(null);
    }
  };

  // --- Orders ---
  const handleUpdateOrderStatus = async (orderId: string, status: Order['status']) => {
    if (!backendConnected) {
      setError('Managing orders requires the store server connection.');
      return;
    }
    setError('');
    try {
      await apiFetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/status`,
        { method: 'PUT', body: JSON.stringify({ status }) },
        true
      );
      showNotice(
        status === 'paid'
          ? 'Order marked paid — digital links issued and hard copy stock updated.'
          : `Order status updated to ${status}.`
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order status.');
    }
  };

  const handleUpdateFulfillment = async (
    orderId: string,
    fulfillmentStatus: NonNullable<Order['fulfillmentStatus']>
  ) => {
    if (!backendConnected) {
      setError('Updating fulfillment status requires the store server connection.');
      return;
    }
    setError('');
    try {
      await apiFetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/fulfillment`,
        { method: 'PUT', body: JSON.stringify({ fulfillmentStatus }) },
        true
      );
      showNotice(`Hard copy status updated to ${fulfillmentStatus.replace(/_/g, ' ')}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update fulfillment status.');
    }
  };

  const handleResendReceipt = async (orderId: string) => {
    if (!backendConnected) {
      setError('Resending receipt emails requires the store server connection.');
      return;
    }
    try {
      const res = await apiFetch<{ emailStatus: string }>(
        `/api/admin/orders/${encodeURIComponent(orderId)}/resend`,
        { method: 'POST' },
        true
      );
      showNotice(
        res.emailStatus === 'sent'
          ? 'Receipt email resent successfully.'
          : 'SMTP is not configured yet — configure SMTP env vars to send outbound emails.'
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend receipt.');
    }
  };

  // --- Coupons ---
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (!backendConnected) {
        const code = couponForm.code.trim().toUpperCase();
        await saveCouponDocStrict(user, {
          id: `cp-${safeDocId(code)}-${Date.now().toString(36)}`,
          code,
          title: couponForm.title.trim() || code,
          description: couponForm.description.trim(),
          discountType: couponForm.discountType,
          discountValue: Number(couponForm.discountValue),
          minOrderUgx: Number(couponForm.minOrderUgx),
          maxUses: Number(couponForm.maxUses),
          usedCount: 0,
          active: true,
          expiresAt: '2027-12-31T23:59:59.000Z',
        });
      } else {
        await apiFetch(
          '/api/admin/coupons',
          {
            method: 'POST',
            body: JSON.stringify({
              ...couponForm,
              discountValue: Number(couponForm.discountValue),
              minOrderUgx: Number(couponForm.minOrderUgx),
              maxUses: Number(couponForm.maxUses),
            }),
          },
          true
        );
      }
      setCouponForm({
        code: '',
        title: '',
        description: '',
        discountType: 'percent',
        discountValue: '15',
        minOrderUgx: '0',
        maxUses: '250',
      });
      showNotice('Promo code created.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create promo code.');
    }
  };

  const handleToggleCoupon = async (c: Coupon) => {
    try {
      if (!backendConnected) {
        await saveCouponDocStrict(user, { ...c, active: !c.active });
      } else {
        await apiFetch(
          `/api/admin/coupons/${encodeURIComponent(c.id)}`,
          { method: 'PUT', body: JSON.stringify({ active: !c.active }) },
          true
        );
      }
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update coupon.');
    }
  };

  const handleDeleteCoupon = async (c: Coupon) => {
    try {
      if (!backendConnected) {
        await deleteCouponDocStrict(user, c.id);
      } else {
        await apiFetch(`/api/admin/coupons/${encodeURIComponent(c.id)}`, { method: 'DELETE' }, true);
      }
      showNotice(`Deleted promo code ${c.code}.`);
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete coupon.');
    }
  };

  // --- Settings ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    try {
      if (!backendConnected) {
        await saveSettingsDocStrict(user, settingsDraft);
      } else {
        const saved = await apiFetch<{ settings: StoreSettings }>(
          '/api/admin/settings',
          { method: 'PUT', body: JSON.stringify(settingsDraft) },
          true
        );
        if (saved?.settings) syncSettingsDoc(user, saved.settings).catch(() => {});
      }
      showNotice('Store identity and delivery settings saved.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleManualCollectionSync = async () => {
    if (!data) return;
    setSyncingCollections(true);
    setCollectionSyncNote('');
    setError('');
    try {
      const summary = await syncAllCollectionsToFirestore(user, data);
      setCollectionSyncNote(
        `Synced ${summary.books} books, ${summary.categories} categories, ${summary.coupons} promotions, ${summary.testimonials} testimonials, siteContent, and settings.`
      );
      showNotice('All Firestore collections synced successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync Firestore collections.');
    } finally {
      setSyncingCollections(false);
    }
  };

  if (!user || (!data && !loading)) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
        <div className="rounded-lg border border-[#E6E9EF] bg-white p-7 sm:p-9 shadow-sm space-y-5">
          <div className="text-center space-y-2">
            <Lock className="h-9 w-9 text-brand-accent-dark mx-auto" />
            <h1 className="font-serif text-3xl font-semibold text-heading">
              Store Administrator Access
            </h1>
            <p className="text-sm text-body leading-relaxed">
              Sign in with your administrator email and password or your Google account.
            </p>
          </div>

          {user && (
            <div className="rounded-md border border-[#DCE1E8] bg-[#F7F8FA] p-3.5 text-xs text-body space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-heading">Currently signed in</p>
                  <p className="truncate text-muted">{user.email || 'Authenticated account'}</p>
                </div>
                <button
                  type="button"
                  onClick={handleAdminSignOut}
                  disabled={signingIn}
                  className="inline-flex items-center gap-1 rounded-sm border border-[#DCE1E8] bg-white px-2.5 py-1 text-[11px] font-semibold text-heading hover:bg-[#F0F2F5] disabled:opacity-60 cursor-pointer shrink-0"
                >
                  <LogOut className="h-3 w-3" />
                  Sign out
                </button>
              </div>
              {!user.emailVerified && (
                <div className="space-y-2 pt-1 border-t border-[#E6E9EF]">
                  <p className="text-amber-800">
                    This email address is not verified yet. Verify it to unlock administrator access.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={signingIn}
                      className="inline-flex items-center gap-1.5 rounded-sm bg-brand-primary px-3 py-1.5 text-[11px] font-semibold text-on-dark hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                    >
                      {authActionBusy === 'verify' && <Loader2 className="h-3 w-3 animate-spin" />}
                      Send verification email
                    </button>
                    <button
                      type="button"
                      onClick={handleRefreshVerification}
                      disabled={signingIn}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-[#DCE1E8] bg-white px-3 py-1.5 text-[11px] font-semibold text-heading hover:bg-[#F0F2F5] disabled:opacity-60 cursor-pointer"
                    >
                      {authActionBusy === 'refresh' && <Loader2 className="h-3 w-3 animate-spin" />}
                      Check again
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {authNotice && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </div>
          )}

          <form onSubmit={handleCredentialsSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-login-email"
                className="block text-xs font-semibold text-heading"
              >
                Email address
              </label>
              <input
                id="admin-login-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={adminEmailInput}
                onChange={(e) => setAdminEmailInput(e.target.value)}
                placeholder="admin@wisdombookstore.com"
                disabled={signingIn}
                className="w-full rounded-md border border-[#DCE1E8] bg-white px-3.5 py-2.5 text-sm text-heading placeholder:text-muted/70 focus:border-brand-primary focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-login-password"
                  className="block text-xs font-semibold text-heading"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={signingIn}
                  className="text-xs font-medium text-brand-accent-dark hover:underline disabled:opacity-60 cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="admin-login-password"
                  name="password"
                  type={showAdminPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={adminPasswordInput}
                  onChange={(e) => setAdminPasswordInput(e.target.value)}
                  placeholder="Enter your password"
                  disabled={signingIn}
                  className="w-full rounded-md border border-[#DCE1E8] bg-white pl-3.5 pr-10 py-2.5 text-sm text-heading placeholder:text-muted/70 focus:border-brand-primary focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword((prev) => !prev)}
                  aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-muted hover:text-heading cursor-pointer"
                >
                  {showAdminPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-brand-primary px-5 py-3 text-sm font-semibold text-on-dark hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer transition-colors"
            >
              {authActionBusy === 'credentials' && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In with Email &amp; Password
            </button>
          </form>

          <div className="relative flex items-center gap-3 py-0.5">
            <span className="h-px flex-1 bg-[#E6E9EF]" aria-hidden="true" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
              or
            </span>
            <span className="h-px flex-1 bg-[#E6E9EF]" aria-hidden="true" />
          </div>

          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-md border border-[#DCE1E8] bg-white px-5 py-3 text-sm font-semibold text-heading hover:bg-[#F7F8FA] disabled:opacity-60 cursor-pointer transition-colors"
          >
            {authActionBusy === 'google' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            )}
            {user ? 'Switch Google Account' : 'Continue with Google'}
          </button>
        </div>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center text-sm text-[#64748B]">
        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-3 text-[#0B1F3A]" />
        Loading administrator dashboard...
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Reports', icon: BarChart3 },
    { id: 'site', label: 'Site Content', icon: LayoutTemplate },
    { id: 'books', label: 'Books & PDFs', icon: BookOpen },
    { id: 'categories', label: 'Categories', icon: FolderKanban },
    { id: 'testimonials', label: 'Testimonials', icon: MessageSquareQuote },
    { id: 'reviews', label: 'Reviews', icon: Star },
    { id: 'orders', label: 'Orders', icon: Receipt },
    { id: 'coupons', label: 'Promotions', icon: Tag },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'downloads', label: 'Downloads', icon: Download },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="admin-dashboard mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="admin-dashboard__header flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E9EF] pb-6">
        <div>
          <p className="text-xs font-semibold text-[#9E7426] tracking-wide">Admin Dashboard</p>
          <h1 className="mt-1 font-serif text-4xl font-semibold text-[#0B1F3A]">
            {data?.settings.storeName || 'Wisdom Book Store'} Manager
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreateBook}
          className="inline-flex items-center gap-2 rounded-md bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] cursor-pointer"
        >
          <Plus className="h-4 w-4 text-[#D8AF5E]" />
          Add New Book
        </button>
      </div>

      {!backendConnected && (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Cloud className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
            <div className="space-y-0.5">
              <p className="font-semibold">Cloud Mode active (store server unreachable)</p>
              <p className="text-amber-900/90 leading-relaxed">
                Changes to site content, brand colors, settings, books, categories, promotions, and
                testimonials save directly to Cloud Firestore. Orders, customer lists, download
                logs, PDF/video/logo uploads, review moderation, and Google Sheets sync require the
                store server.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-sm border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100/60 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Retry Server
            </button>
            <button
              type="button"
              onClick={handleAdminSignOut}
              disabled={signingIn}
              className="inline-flex items-center gap-1 rounded-sm border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100/60 disabled:opacity-60 cursor-pointer"
            >
              <LogOut className="h-3 w-3" />
              Sign out
            </button>
          </div>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-md border border-[#CCFBF1] bg-[#F0FDF9] px-4 py-2.5 text-xs font-medium text-[#0F766E]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="admin-dashboard__tabs flex flex-wrap gap-1.5 border-b border-[#E6E9EF] pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-white border border-[#E2E6EC] text-[#526074] hover:text-[#0B1F3A]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Overview & Reports */}
      {tab === 'overview' && data && (
        <div className="space-y-6">
          <div className="admin-dashboard__stats grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Revenue', value: formatUgx(data.stats.totalRevenueUgx) },
              { label: 'Paid Orders', value: `${data.stats.paidOrdersCount} / ${data.stats.totalOrdersCount}` },
              { label: 'Total Books', value: String(data.stats.totalBooks) },
              { label: 'PDF Downloads', value: String(data.stats.totalDownloads) },
            ].map((kpi) => (
              <div key={kpi.label} className="admin-dashboard__stat rounded-md border border-[#E6E9EF] bg-white p-5">
                <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
                <p className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-[#0B1F3A] tabular-nums">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="admin-dashboard__panel lg:col-span-8 rounded-md border border-[#E6E9EF] bg-white p-6">
              <h2 className="font-serif text-xl font-semibold text-[#0B1F3A] mb-4">
                7-Day Revenue Trend (UGX)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.revenueSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                    <Tooltip formatter={(val: unknown) => [formatUgx(Number(val || 0)), 'Revenue']} />
                    <Area
                      type="monotone"
                      dataKey="revenueUgx"
                      stroke="#0B1F3A"
                      strokeWidth={2}
                      fill="#C6973F"
                      fillOpacity={0.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="admin-dashboard__panel lg:col-span-4 rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
              <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                Revenue by Category
              </h2>
              {data.revenueByCategory.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  Sales breakdown will populate automatically as orders are verified.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.revenueByCategory.map((row) => (
                    <div key={row.category} className="flex justify-between text-sm border-b border-[#F0F2F5] pb-2">
                      <span className="text-[#334155] truncate pr-3">{row.category}</span>
                      <span className="font-semibold text-[#0B1F3A] tabular-nums shrink-0">
                        {formatUgx(row.revenueUgx)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Site Content CMS Editor (EDIT EVERYTHING) */}
      {tab === 'site' && contentDraft && (
        <form onSubmit={(e) => handleSaveSiteContent(e)} className="space-y-6">
          {/* Website Logo Upload */}
          <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
                  Website Logo
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Choose a PNG, JPG, or WebP logo — it uploads and saves automatically to your header and footer.
                </p>
              </div>
              {(contentDraft.logoUrl || logoImageFile) && (
                <button
                  type="button"
                  disabled={logoUploading || contentSaving}
                  onClick={handleResetLogo}
                  className="text-xs font-medium text-[#526074] underline hover:text-[#0B1F3A] disabled:opacity-60 cursor-pointer"
                >
                  Reset to default logo
                </button>
              )}
            </div>

            {logoStatus && (
              <div
                className={`flex items-center gap-2 rounded-md border px-3.5 py-2.5 text-xs font-medium ${
                  logoStatus.type === 'success'
                    ? 'border-[#CCFBF1] bg-[#F0FDF9] text-[#0F766E]'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {logoStatus.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{logoStatus.message}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-4 rounded-md border border-[#E2E6EC] bg-white px-4 py-4 flex flex-col gap-1.5 items-start justify-center">
                <span className="text-[11px] font-medium text-[#64748B]">Header preview (light)</span>
                <BrandLogo
                  variant="dark"
                  storeName={data?.settings.storeName || 'Wisdom Book Store'}
                  accentColor={contentDraft.accentColor}
                  logoUrl={logoPreviewUrl || contentDraft.logoUrl}
                />
              </div>
              <div
                className="md:col-span-4 rounded-md border border-[#0B1F3A]/20 px-4 py-4 flex flex-col gap-1.5 items-start justify-center"
                style={{ backgroundColor: contentDraft.primaryColor || '#0B1F3A' }}
              >
                <span className="text-[11px] font-medium text-white/70">Footer preview (dark)</span>
                <BrandLogo
                  variant="light"
                  storeName={data?.settings.storeName || 'Wisdom Book Store'}
                  accentColor={contentDraft.accentColor}
                  logoUrl={logoPreviewUrl || contentDraft.logoUrl}
                />
              </div>
              <div className="md:col-span-4 space-y-2">
                <label
                  className={`flex flex-col gap-1.5 rounded-md border border-dashed border-[#94A3B8] p-3 text-xs hover:bg-[#F8F9FB] ${
                    logoUploading ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                    {logoUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9E7426]" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-[#9E7426]" />
                    )}
                    {logoUploading ? 'Uploading & Saving Logo...' : 'Choose Logo Image'}
                  </span>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={logoUploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        uploadLogoImmediately(file).catch(() => {});
                      }
                    }}
                    className="text-[11px]"
                  />
                  {contentDraft.logoUrl && !logoUploading && (
                    <span className="text-[#0F766E] truncate">Custom logo active</span>
                  )}
                </label>
                {logoImageFile && !logoUploading && logoStatus?.type === 'error' && (
                  <button
                    type="button"
                    onClick={() => uploadLogoImmediately(logoImageFile)}
                    className="w-full rounded-md bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132D52] cursor-pointer"
                  >
                    Retry Upload
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Announcement Bar */}
          <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-serif text-2xl font-semibold text-[#0F172A]">
                Announcement Banner
              </h2>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={contentDraft.announcementEnabled}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, announcementEnabled: e.target.checked })
                  }
                />
                Show top bar
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Banner Message</label>
                <input
                  value={contentDraft.announcementText}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, announcementText: e.target.value })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Banner Link Text</label>
                <input
                  value={contentDraft.announcementCta}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, announcementCta: e.target.value })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-[#0F172A]"
                />
              </div>
            </div>
          </div>

          {/* Brand & Text Color Theme */}
          {(() => {
            const theme = resolveBrandTheme(contentDraft);
            const heroContrast = getContrastRatio(theme.heroTextColor, theme.primaryColor);
            const headingContrast = getContrastRatio(theme.headingTextColor, '#FFFFFF');
            const bodyContrast = getContrastRatio(theme.bodyTextColor, '#FFFFFF');
            const hasLowContrast = heroContrast < 3.5 || headingContrast < 3.5 || bodyContrast < 3.5;

            return (
              <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-[#0F172A]">
                      Brand &amp; Text Color Theme
                    </h2>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Every button, banner, footer, border, and storefront text color follows your exact choices live. Click Save Website Changes to publish.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setContentDraft({
                        ...contentDraft,
                        primaryColor: DEFAULT_BRAND_THEME.primaryColor,
                        accentColor: DEFAULT_BRAND_THEME.accentColor,
                        headingTextColor: DEFAULT_BRAND_THEME.headingTextColor,
                        bodyTextColor: DEFAULT_BRAND_THEME.bodyTextColor,
                        mutedTextColor: DEFAULT_BRAND_THEME.mutedTextColor,
                        heroTextColor: DEFAULT_BRAND_THEME.heroTextColor,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Colors to Default
                  </button>
                </div>

                {/* Theme Presets */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Quick Presets
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {COLOR_PRESETS.map((p) => {
                      const selected =
                        theme.primaryColor === p.primary.toUpperCase() &&
                        theme.accentColor === p.accent.toUpperCase() &&
                        theme.headingTextColor === p.headingText.toUpperCase() &&
                        theme.bodyTextColor === p.bodyText.toUpperCase() &&
                        theme.mutedTextColor === p.mutedText.toUpperCase() &&
                        theme.heroTextColor === p.heroText.toUpperCase();
                      return (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() =>
                            setContentDraft({
                              ...contentDraft,
                              primaryColor: p.primary,
                              accentColor: p.accent,
                              headingTextColor: p.headingText,
                              bodyTextColor: p.bodyText,
                              mutedTextColor: p.mutedText,
                              heroTextColor: p.heroText,
                            })
                          }
                          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left text-xs text-[#0F172A] transition cursor-pointer ${
                            selected
                              ? 'border-[#0F172A] bg-[#F1F5F9] font-semibold'
                              : 'border-[#E2E6EC] bg-white hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span
                            className="h-4 w-4 rounded-sm shrink-0 border border-black/15"
                            style={{
                              background: `linear-gradient(135deg, ${p.primary} 55%, ${p.accent} 55%)`,
                            }}
                          />
                          <span className="truncate">{p.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Brand Surface Colors */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-8 space-y-4">
                    <div>
                      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        Brand Colors
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ThemeColorField
                          label="Primary Brand Color"
                          description="Header buttons, announcement bar, hero & footer"
                          value={theme.primaryColor}
                          fallback={DEFAULT_BRAND_THEME.primaryColor}
                          onChange={(hex) => setContentDraft({ ...contentDraft, primaryColor: hex })}
                        />
                        <ThemeColorField
                          label="Accent Brand Color"
                          description="Highlights, CTAs, underlines, stars & borders"
                          value={theme.accentColor}
                          fallback={DEFAULT_BRAND_THEME.accentColor}
                          onChange={(hex) => setContentDraft({ ...contentDraft, accentColor: hex })}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        Text / Word Colors
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ThemeColorField
                          label="Heading & Title Text"
                          description="Page headings, book titles & navigation links"
                          value={theme.headingTextColor}
                          fallback={DEFAULT_BRAND_THEME.headingTextColor}
                          onChange={(hex) =>
                            setContentDraft({ ...contentDraft, headingTextColor: hex })
                          }
                        />
                        <ThemeColorField
                          label="Body Text"
                          description="Descriptions, paragraphs & main copy"
                          value={theme.bodyTextColor}
                          fallback={DEFAULT_BRAND_THEME.bodyTextColor}
                          onChange={(hex) => setContentDraft({ ...contentDraft, bodyTextColor: hex })}
                        />
                        <ThemeColorField
                          label="Muted / Secondary Text"
                          description="Subtitles, author lines, captions & labels"
                          value={theme.mutedTextColor}
                          fallback={DEFAULT_BRAND_THEME.mutedTextColor}
                          onChange={(hex) =>
                            setContentDraft({ ...contentDraft, mutedTextColor: hex })
                          }
                        />
                        <ThemeColorField
                          label="Text on Dark Backgrounds"
                          description="Text on hero banner, footer & dark buttons"
                          value={theme.heroTextColor}
                          fallback={DEFAULT_BRAND_THEME.heroTextColor}
                          onChange={(hex) => setContentDraft({ ...contentDraft, heroTextColor: hex })}
                        />
                      </div>
                    </div>

                    {hasLowContrast && (
                      <div className="flex items-start gap-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                          Low contrast detected:{' '}
                          {heroContrast < 3.5 &&
                            `dark-background text (${heroContrast.toFixed(1)}:1 vs primary) may be hard to read`}
                          {heroContrast < 3.5 && (headingContrast < 3.5 || bodyContrast < 3.5) && '; '}
                          {headingContrast < 3.5 &&
                            `heading text (${headingContrast.toFixed(1)}:1 vs white) is quite light`}
                          {headingContrast < 3.5 && bodyContrast < 3.5 && '; '}
                          {bodyContrast < 3.5 &&
                            `body text (${bodyContrast.toFixed(1)}:1 vs white) is quite light`}
                          . Aim for at least 4.5:1 for comfortable reading.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Live Storefront Preview Card */}
                  <div className="lg:col-span-4 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Live Preview
                    </div>
                    <div className="overflow-hidden rounded-md border border-[#DCE1E8]">
                      {/* Light storefront sample */}
                      <div className="bg-white p-4 space-y-2">
                        <div
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: theme.accentColor }}
                        >
                          Featured Collection
                        </div>
                        <div
                          className="font-serif text-lg font-bold leading-tight"
                          style={{ color: theme.headingTextColor }}
                        >
                          The Art of Being a Babe
                        </div>
                        <p className="text-xs leading-relaxed" style={{ color: theme.bodyTextColor }}>
                          Inspiring stories and wisdom crafted for families and young readers.
                        </p>
                        <div className="text-[11px]" style={{ color: theme.mutedTextColor }}>
                          By Wandyaka Ronald · Digital PDF &amp; Hard Copy
                        </div>
                        <div className="pt-1 flex flex-wrap gap-2">
                          <span
                            className="inline-block rounded px-2.5 py-1 text-[11px] font-semibold"
                            style={{
                              backgroundColor: theme.primaryColor,
                              color: theme.heroTextColor,
                            }}
                          >
                            Primary Button
                          </span>
                          <span
                            className="inline-block rounded px-2.5 py-1 text-[11px] font-semibold text-white"
                            style={{ backgroundColor: theme.accentColor }}
                          >
                            Accent Button
                          </span>
                        </div>
                      </div>
                      {/* Dark hero/footer sample */}
                      <div
                        className="p-4 space-y-1.5 border-t"
                        style={{
                          backgroundColor: theme.primaryColor,
                          borderColor: `${theme.accentColor}66`,
                        }}
                      >
                        <div
                          className="text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: theme.accentColor }}
                        >
                          Hero &amp; Footer Sample
                        </div>
                        <div
                          className="font-serif text-base font-semibold leading-snug"
                          style={{ color: theme.heroTextColor }}
                        >
                          Wisdom Book Store
                        </div>
                        <p
                          className="text-[11px] leading-relaxed"
                          style={{ color: theme.heroTextColor, opacity: 0.82 }}
                        >
                          Your text on dark banners, announcement bar, and footer updates live.
                        </p>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      Stock status colors (green, amber, red) stay fixed so buyers always see clear availability.
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Hero Section Editor */}
          <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Homepage Hero Section
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Eyebrow Line</label>
                <input
                  value={contentDraft.heroEyebrow}
                  onChange={(e) => setContentDraft({ ...contentDraft, heroEyebrow: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Search Placeholder</label>
                <input
                  value={contentDraft.heroSearchPlaceholder}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, heroSearchPlaceholder: e.target.value })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">Main Headline</label>
              <input
                value={contentDraft.heroTitle}
                onChange={(e) => setContentDraft({ ...contentDraft, heroTitle: e.target.value })}
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">Subtitle</label>
              <textarea
                rows={2}
                value={contentDraft.heroSubtitle}
                onChange={(e) => setContentDraft({ ...contentDraft, heroSubtitle: e.target.value })}
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Primary Button</label>
                <input
                  value={contentDraft.heroPrimaryCta}
                  onChange={(e) => setContentDraft({ ...contentDraft, heroPrimaryCta: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Secondary Button</label>
                <input
                  value={contentDraft.heroSecondaryCta}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, heroSecondaryCta: e.target.value })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <label className="flex flex-col gap-1 rounded-md border border-dashed border-[#94A3B8] p-2.5 text-xs cursor-pointer hover:bg-[#F8F9FB]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                  <Upload className="h-3.5 w-3.5 text-[#9E7426]" />
                  Upload New Hero Banner
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setHeroImageFile(e.target.files?.[0] || null)}
                  className="text-[11px]"
                />
                {heroImageFile && <span className="text-[#0F766E]">{heroImageFile.name}</span>}
              </label>
            </div>
            <div className="flex items-center gap-4 pt-1">
              <img
                src={contentDraft.heroImageUrl}
                alt="Current hero banner"
                loading="lazy"
                decoding="async"
                className="h-16 w-28 object-cover rounded border border-[#E2E6EC]"
              />
              <button
                type="button"
                onClick={(e) => handleSaveSiteContent(e, 'hero')}
                className="text-xs font-medium text-[#526074] underline hover:text-[#0B1F3A] cursor-pointer"
              >
                Reset to default banner image
              </button>
            </div>

            {/* Looping Banner Video */}
            <div className="mt-4 rounded-md border border-[#E6E9EF] bg-[#F8F9FB] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                    <Video className="h-4 w-4 text-[#9E7426]" />
                    Hero Banner Video (Plays Repeatedly)
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Upload MP4, M4V, WebM, MOV, MKV, AVI, or OGV (up to 100 MB). Videos are automatically converted for every browser and adapt cleanly to portrait, square, and widescreen screens.
                  </p>
                </div>
                {contentDraft.heroVideoUrl && (
                  <button
                    type="button"
                    disabled={heroVideoUploading}
                    onClick={() => void handleRemoveHeroVideo()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Video
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                <div className="flex-1 space-y-3">
                  <label className="flex flex-col gap-1.5 rounded-md border border-dashed border-[#94A3B8] bg-white p-3 text-xs cursor-pointer hover:bg-[#F8F9FB]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                      <Upload className="h-3.5 w-3.5 text-[#9E7426]" />
                      {heroVideoUploading
                        ? 'Uploading & optimizing banner video...'
                        : 'Choose Banner Video (MP4, MOV, WebM, MKV, AVI, OGV)'}
                    </span>
                    <input
                      ref={heroVideoInputRef}
                      type="file"
                      accept="video/mp4,video/x-m4v,video/webm,video/quicktime,video/x-matroska,video/x-msvideo,video/ogg,.mp4,.m4v,.webm,.mov,.mkv,.avi,.ogv"
                      disabled={heroVideoUploading}
                      onChange={(e) => {
                        void handleHeroVideoUpload(e.target.files?.[0] || null);
                      }}
                      className="text-[11px] disabled:opacity-50"
                    />
                    <span className="text-[11px] text-[#64748B]">
                      Automatically optimized for fast muted looping playback on mobile & desktop.
                    </span>
                  </label>

                  <div className="rounded-md border border-[#E6E9EF] bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#0B1F3A]">Display Fit</p>
                        <p className="text-[11px] text-[#64748B]">
                          Choose how vertical, square, or widescreen videos fit inside the banner.
                        </p>
                      </div>
                      <div className="inline-flex rounded-md border border-[#DCE1E8] bg-[#F8F9FB] p-0.5">
                        {(
                          [
                            { id: 'auto', label: 'Auto Fit' },
                            { id: 'contain', label: 'Show Full Video' },
                            { id: 'cover', label: 'Fill Frame' },
                          ] as const
                        ).map((opt) => {
                          const active = (contentDraft.heroVideoFit || 'auto') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={heroVideoFitSaving || heroVideoUploading}
                              onClick={() => void handleHeroVideoFitChange(opt.id)}
                              className={`rounded-[4px] px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                                active
                                  ? 'bg-[#0B1F3A] text-white'
                                  : 'text-[#526074] hover:text-[#0B1F3A]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {contentDraft.heroVideoUrl && (
                  <div className="shrink-0 space-y-1.5">
                    <div
                      className="overflow-hidden rounded-md border border-[#DCE1E8] w-56 h-40 relative flex items-center justify-center"
                      style={{
                        background:
                          'radial-gradient(circle at 50% 45%, #1E3A5F 0%, #0B1F3A 80%)',
                      }}
                    >
                      <video
                        key={contentDraft.heroVideoUrl}
                        src={resolveStaticMediaUrl(contentDraft.heroVideoUrl, true)}
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                        preload="auto"
                        onLoadedMetadata={(e) => {
                          const v = e.currentTarget;
                          if (v.videoWidth > 0 && v.videoHeight > 0) {
                            setHeroVideoInfo({ width: v.videoWidth, height: v.videoHeight });
                          }
                          v.defaultMuted = true;
                          v.muted = true;
                          void v.play().catch(() => {});
                        }}
                        onError={(e) => {
                          const v = e.currentTarget;
                          const fallback = getStaticFallbackMediaUrl(contentDraft.heroVideoUrl);
                          if (fallback && v.getAttribute('src') !== fallback) {
                            v.src = fallback;
                            v.load();
                            void v.play().catch(() => {});
                          }
                        }}
                        className={
                          (contentDraft.heroVideoFit || 'auto') === 'cover'
                            ? 'h-full w-full object-cover'
                            : 'h-full w-full object-contain'
                        }
                      />
                      <span className="absolute bottom-1 right-1 rounded bg-[#0B1F3A]/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Looping
                      </span>
                    </div>
                    {heroVideoInfo && (
                      <p className="text-[11px] text-[#526074] tabular-nums text-center">
                        {heroVideoInfo.width}×{heroVideoInfo.height} ·{' '}
                        {heroVideoInfo.width / heroVideoInfo.height < 0.9
                          ? 'Vertical'
                          : heroVideoInfo.width / heroVideoInfo.height > 1.15
                          ? 'Widescreen'
                          : 'Square'}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {heroVideoProgress.stage !== 'idle' && (
                <div
                  className="rounded-md border border-[#DCE1E8] bg-white p-3 space-y-1.5"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#0B1F3A]">
                      {heroVideoProgress.stage === 'done' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Loader2 className="h-4 w-4 animate-spin text-[#9E7426]" />
                      )}
                      {heroVideoProgress.label}
                    </span>
                    <span className="font-bold tabular-nums text-[#0B1F3A]">
                      {heroVideoProgress.percent}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E6EC]">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        heroVideoProgress.stage === 'done'
                          ? 'bg-emerald-600'
                          : 'bg-gradient-to-r from-[#0B1F3A] to-[#C6973F]'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, heroVideoProgress.percent))}%` }}
                    />
                  </div>
                  {heroVideoProgress.total > 0 && (
                    <div className="flex items-center justify-between text-[11px] text-[#526074] tabular-nums">
                      <span>
                        {formatFileSize(heroVideoProgress.loaded)} of{' '}
                        {formatFileSize(heroVideoProgress.total)}
                      </span>
                      <span>
                        {heroVideoProgress.stage === 'done'
                          ? 'Saved'
                          : heroVideoProgress.stage === 'processing'
                          ? 'Saving on server...'
                          : 'Please keep this tab open'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {heroVideoStatus && (
                <div
                  role={heroVideoStatus.type === 'error' ? 'alert' : 'status'}
                  className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                    heroVideoStatus.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  {heroVideoStatus.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  )}
                  <span>{heroVideoStatus.message}</span>
                </div>
              )}
            </div>
          </div>

          {/* Trust Highlights */}
          <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Trust Highlights Strip (4 Columns)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {contentDraft.trustItems.map((item, idx) => (
                <div key={idx} className="space-y-2 rounded-md border border-[#E6E9EF] p-3 bg-[#F8F9FB]">
                  <input
                    value={item.title}
                    onChange={(e) => {
                      const next = [...contentDraft.trustItems];
                      next[idx] = { ...next[idx], title: e.target.value };
                      setContentDraft({ ...contentDraft, trustItems: next });
                    }}
                    placeholder="Title"
                    className="w-full rounded border border-[#DCE1E8] bg-white px-2.5 py-1.5 text-xs font-semibold"
                  />
                  <input
                    value={item.subtitle}
                    onChange={(e) => {
                      const next = [...contentDraft.trustItems];
                      next[idx] = { ...next[idx], subtitle: e.target.value };
                      setContentDraft({ ...contentDraft, trustItems: next });
                    }}
                    placeholder="Subtitle"
                    className="w-full rounded border border-[#DCE1E8] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Section Headings */}
          <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Page &amp; Section Headings
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { key: 'featuredEyebrow' as const, label: 'Featured Eyebrow' },
                { key: 'featuredTitle' as const, label: 'Featured Heading' },
                { key: 'categoriesEyebrow' as const, label: 'Categories Eyebrow' },
                { key: 'categoriesTitle' as const, label: 'Categories Heading' },
                { key: 'newArrivalsEyebrow' as const, label: 'New Arrivals Eyebrow' },
                { key: 'newArrivalsTitle' as const, label: 'New Arrivals Heading' },
                { key: 'testimonialsEyebrow' as const, label: 'Testimonials Eyebrow' },
                { key: 'testimonialsTitle' as const, label: 'Testimonials Heading' },
                { key: 'catalogEyebrow' as const, label: 'Catalog Page Eyebrow' },
                { key: 'catalogTitle' as const, label: 'Catalog Page Title' },
                { key: 'offersEyebrow' as const, label: 'Offers Page Eyebrow' },
                { key: 'offersTitle' as const, label: 'Offers Page Title' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">{f.label}</label>
                  <input
                    value={contentDraft[f.key]}
                    onChange={(e) => setContentDraft({ ...contentDraft, [f.key]: e.target.value })}
                    className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                  />
                </div>
              ))}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Offers Page Subtitle
              </label>
              <input
                value={contentDraft.offersSubtitle}
                onChange={(e) =>
                  setContentDraft({ ...contentDraft, offersSubtitle: e.target.value })
                }
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Footer & Social Links */}
          <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Footer Text &amp; Social Links
            </h2>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Footer Description
              </label>
              <textarea
                rows={2}
                value={contentDraft.footerDescription}
                onChange={(e) =>
                  setContentDraft({ ...contentDraft, footerDescription: e.target.value })
                }
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Accepted Payments Line
                </label>
                <input
                  value={contentDraft.footerPaymentLine}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, footerPaymentLine: e.target.value })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Copyright Text
                </label>
                <input
                  value={contentDraft.footerCopyright}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, footerCopyright: e.target.value })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">WhatsApp URL</label>
                <input
                  value={contentDraft.whatsappUrl}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, whatsappUrl: e.target.value })
                  }
                  placeholder="https://wa.me/256792335383"
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Facebook URL</label>
                <input
                  value={contentDraft.facebookUrl}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, facebookUrl: e.target.value })
                  }
                  placeholder="https://facebook.com/..."
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Instagram URL</label>
                <input
                  value={contentDraft.instagramUrl}
                  onChange={(e) =>
                    setContentDraft({ ...contentDraft, instagramUrl: e.target.value })
                  }
                  placeholder="https://instagram.com/..."
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={contentSaving}
              className="rounded-md bg-[#0B1F3A] px-6 py-3 text-sm font-semibold text-white hover:bg-[#132D52] disabled:opacity-60 cursor-pointer"
            >
              {contentSaving ? 'Saving Changes...' : 'Save All Website Content'}
            </button>
          </div>
        </form>
      )}

      {/* Categories Editor */}
      {tab === 'categories' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddCategory}
            className="lg:col-span-4 rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4 self-start"
          >
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Add Category</h2>
            <input
              required
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="e.g. Leadership & Biographies"
              className="w-full rounded-md border border-[#DCE1E8] px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-md bg-[#0B1F3A] py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] cursor-pointer"
            >
              Add Category
            </button>
          </form>

          <div className="lg:col-span-8 space-y-2.5">
            {data.categories.map((cat) => {
              const count = data.books.filter((b) => b.category === cat).length;
              const isEditing = editingCategory?.oldName === cat;
              return (
                <div
                  key={cat}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E6E9EF] bg-white px-5 py-3.5"
                >
                  {isEditing ? (
                    <form onSubmit={handleRenameCategory} className="flex flex-1 gap-2">
                      <input
                        autoFocus
                        value={editingCategory.newName}
                        onChange={(e) =>
                          setEditingCategory({ ...editingCategory, newName: e.target.value })
                        }
                        className="flex-1 rounded border border-[#0B1F3A] px-3 py-1.5 text-sm"
                      />
                      <button
                        type="submit"
                        className="rounded-md bg-[#0B1F3A] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCategory(null)}
                        className="rounded-md border border-[#DCE1E8] px-3 py-1.5 text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <div>
                        <p className="font-semibold text-[#0B1F3A]">{cat}</p>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          {count} {count === 1 ? 'book' : 'books'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingCategory({ oldName: cat, newName: cat })}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DCE1E8] text-[#0B1F3A] hover:bg-[#F8F9FB] cursor-pointer"
                          aria-label={`Rename ${cat}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DCE1E8] text-red-600 hover:bg-red-50 cursor-pointer"
                          aria-label={`Delete ${cat}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Testimonials Editor */}
      {tab === 'testimonials' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveTestimonial}
            className="lg:col-span-5 rounded-md border border-[#E6E9EF] bg-white p-6 space-y-3.5 self-start"
          >
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              {testimonialForm.id ? 'Edit Testimonial' : 'Add Reader Testimonial'}
            </h2>
            <input
              required
              placeholder="Reader Name"
              value={testimonialForm.name}
              onChange={(e) => setTestimonialForm({ ...testimonialForm, name: e.target.value })}
              className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Role / Title"
                value={testimonialForm.role}
                onChange={(e) => setTestimonialForm({ ...testimonialForm, role: e.target.value })}
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
              <input
                placeholder="Location"
                value={testimonialForm.location}
                onChange={(e) =>
                  setTestimonialForm({ ...testimonialForm, location: e.target.value })
                }
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Book Title (optional)"
                value={testimonialForm.bookTitle}
                onChange={(e) =>
                  setTestimonialForm({ ...testimonialForm, bookTitle: e.target.value })
                }
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
              <select
                value={testimonialForm.rating}
                onChange={(e) =>
                  setTestimonialForm({ ...testimonialForm, rating: Number(e.target.value) })
                }
                className="rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              >
                <option value={5}>5 Stars</option>
                <option value={4}>4 Stars</option>
                <option value={3}>3 Stars</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              placeholder="Reader quote..."
              value={testimonialForm.quote}
              onChange={(e) => setTestimonialForm({ ...testimonialForm, quote: e.target.value })}
              className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-md bg-[#0B1F3A] py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] cursor-pointer"
              >
                {testimonialForm.id ? 'Update Testimonial' : 'Publish Testimonial'}
              </button>
              {testimonialForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setTestimonialForm({
                      id: '',
                      name: '',
                      role: '',
                      location: '',
                      quote: '',
                      rating: 5,
                      bookTitle: '',
                    })
                  }
                  className="rounded-md border border-[#DCE1E8] px-3 py-2 text-xs cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {data.testimonials.map((t) => (
              <div
                key={t.id}
                className="rounded-md border border-[#E6E9EF] bg-white p-5 flex flex-col gap-3"
              >
                <p className="font-serif text-lg text-[#0B1F3A]">“{t.quote}”</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0F2F5] text-xs">
                  <span className="text-[#526074]">
                    <strong className="text-[#0B1F3A]">{t.name}</strong>
                    {t.role ? ` · ${t.role}` : ''}
                    {t.location ? ` · ${t.location}` : ''}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setTestimonialForm({
                          id: t.id,
                          name: t.name,
                          role: t.role,
                          location: t.location,
                          quote: t.quote,
                          rating: t.rating,
                          bookTitle: t.bookTitle || '',
                        })
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DCE1E8] text-[#0B1F3A] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTestimonial(t.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DCE1E8] text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Books & PDFs */}

      {tab === 'reviews' && data && (() => {
        const allReviews = data.reviews || [];
        const pendingCount = allReviews.filter((r) => r.status === 'pending').length;
        const visibleReviews =
          reviewFilter === 'all' ? allReviews : allReviews.filter((r) => r.status === reviewFilter);
        const statusStyles: Record<string, string> = {
          published: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
          pending: 'bg-[#FFFBEB] text-[#9A5B06] border-[#FDE68A]',
          hidden: 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]',
        };
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateReview}
              className="lg:col-span-5 rounded-md border border-[#E6E9EF] bg-white p-6 space-y-3.5 self-start"
            >
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Add a Review</h2>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Use this to publish a review on a reader&apos;s behalf, for example an in-store buyer
                who did not check out online.
              </p>
              <select
                required
                value={reviewDraft.bookId}
                onChange={(e) => setReviewDraft({ ...reviewDraft, bookId: e.target.value })}
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              >
                <option value="">Select a book...</option>
                {data.books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Reader name"
                  value={reviewDraft.name}
                  onChange={(e) => setReviewDraft({ ...reviewDraft, name: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Reader email"
                  value={reviewDraft.email}
                  onChange={(e) => setReviewDraft({ ...reviewDraft, email: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Headline (optional)"
                  value={reviewDraft.title}
                  onChange={(e) => setReviewDraft({ ...reviewDraft, title: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
                <select
                  value={reviewDraft.rating}
                  onChange={(e) => setReviewDraft({ ...reviewDraft, rating: Number(e.target.value) })}
                  className="rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Star' : 'Stars'}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                required
                rows={4}
                placeholder="Review text..."
                value={reviewDraft.comment}
                onChange={(e) => setReviewDraft({ ...reviewDraft, comment: e.target.value })}
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-[#334155]">
                <input
                  type="checkbox"
                  checked={reviewDraft.verifiedPurchase}
                  onChange={(e) => setReviewDraft({ ...reviewDraft, verifiedPurchase: e.target.checked })}
                />
                Mark as verified purchase
              </label>
              <button
                type="submit"
                className="w-full rounded-md bg-[#0B1F3A] py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] cursor-pointer"
              >
                Publish Review
              </button>
            </form>

            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-md border border-[#E6E9EF] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Reader Reviews</h2>
                    <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                      {allReviews.length} total · {pendingCount} awaiting approval
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['all', 'pending', 'published', 'hidden'] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setReviewFilter(option)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                          reviewFilter === option
                            ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                            : 'border-[#DCE1E8] text-[#475569] hover:border-[#0B1F3A]'
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {visibleReviews.length === 0 ? (
                <p className="rounded-md border border-dashed border-[#DCE1E8] bg-white px-4 py-10 text-center text-xs text-[#64748B]">
                  No reviews in this view yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {visibleReviews.map((review) => (
                    <div key={review.id} className="rounded-md border border-[#E6E9EF] bg-white p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B1F3A]">
                            {review.customerName}
                            {review.verifiedPurchase && (
                              <span className="ml-2 rounded-full bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-semibold text-[#166534]">
                                Verified
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#64748B]">
                            {review.customerEmailMasked} · {review.bookTitle}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="flex items-center gap-0.5 text-[#C6973F]">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`h-3 w-3 ${i < review.rating ? 'fill-current' : 'text-[#DCE1E8]'}`}
                              />
                            ))}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${statusStyles[review.status]}`}
                          >
                            {review.status}
                          </span>
                        </div>
                      </div>

                      {review.title && (
                        <p className="mt-2 font-serif text-[15px] font-semibold text-[#0B1F3A]">
                          {review.title}
                        </p>
                      )}
                      <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[#334155]">
                        {review.comment}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {review.status !== 'published' && (
                          <button
                            type="button"
                            disabled={reviewBusyId === review.id}
                            onClick={() => handleSetReviewStatus(review.id, 'published')}
                            className="rounded-md bg-[#0B1F3A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#132D52] disabled:opacity-50 cursor-pointer"
                          >
                            Publish
                          </button>
                        )}
                        {review.status !== 'hidden' && (
                          <button
                            type="button"
                            disabled={reviewBusyId === review.id}
                            onClick={() => handleSetReviewStatus(review.id, 'hidden')}
                            className="rounded-md border border-[#DCE1E8] px-3 py-1.5 text-[11px] font-semibold text-[#334155] hover:border-[#0B1F3A] disabled:opacity-50 cursor-pointer"
                          >
                            Hide
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={reviewBusyId === review.id}
                          onClick={() => handleDeleteReview(review.id)}
                          className="rounded-md border border-[#FECACA] px-3 py-1.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-50 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {tab === 'books' && data && (
        <div className="space-y-6">
          {backendConnected ? (
            <GoogleSheetsSyncPanel
              user={user}
              storeName={data.settings.storeName || 'Wisdom Book Store'}
              books={data.books}
              categories={data.categories}
              googleSheet={data.googleSheet || null}
              onSheetConfigChange={(nextSheet) => {
                setData((prev) => (prev ? { ...prev, googleSheet: nextSheet } : prev));
              }}
              onBooksUpdated={async () => {
                onCatalogMutated();
                await loadOverview();
              }}
            />
          ) : (
            <div className="rounded-md border border-[#E6E9EF] bg-[#F8F9FB] px-4 py-3 text-xs text-[#526074]">
              Google Sheets sync and PDF/cover uploads require the store server connection. Book
              details, prices, descriptions, and flags can still be edited directly in Cloud Mode.
            </div>
          )}

          <div className="rounded-md border border-[#E6E9EF] bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E6E9EF] bg-[#F8F9FB] text-xs font-semibold text-[#526074]">
              <tr>
                <th className="px-4 py-3">Book</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">PDF</th>
                <th className="px-4 py-3 text-right">Downloads</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F2F5]">
              {data.books.map((book) => {
                const isConfirming = confirmDeleteBookId === book.id;
                const isDeleting = deletingBookId === book.id;
                return (
                  <tr key={book.id} className="hover:bg-[#F8F9FB]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0B1F3A]">{book.title}</p>
                      <p className="text-xs text-[#64748B]">
                        {book.author} · {book.format} · {book.publishedYear}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#526074]">{book.category}</td>
                    <td className="px-4 py-3 font-medium tabular-nums text-[#0B1F3A]">
                      <p>{formatUgx(book.priceUgx)} <span className="text-[11px] font-normal text-[#64748B]">PDF</span></p>
                      {book.hardCopyEnabled && typeof book.hardCopyPriceUgx === 'number' && book.hardCopyPriceUgx >= 1000 && (
                        <p className="text-[11px] font-medium text-[#9E7426] mt-0.5">
                          {formatUgx(book.hardCopyPriceUgx)} Print
                          {typeof book.hardCopyStock === 'number' ? ` · ${book.hardCopyStock} left` : ''}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#526074] tabular-nums">
                      {book.hasPdf
                        ? `Protected (${Math.max(1, Math.round((book.pdfSizeBytes || 0) / 1024))} KB)`
                        : 'None'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#0B1F3A]">
                      {book.downloadCount}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDeleteBook(book)}
                            className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                          >
                            {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteBookId(null)}
                            className="inline-flex items-center rounded-md border border-[#DCE1E8] px-2.5 py-1.5 text-xs font-medium text-[#526074] hover:bg-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteBookId(null);
                              openEditBook(book);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[#DCE1E8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F4F6FA] cursor-pointer"
                            aria-label={`Edit ${book.title}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBookId(book.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                            aria-label={`Delete ${book.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Orders with live status control */}
      {tab === 'orders' && data && (
        <div className="rounded-md border border-[#E6E9EF] bg-white overflow-x-auto">
          {data.orders.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#64748B]">No orders recorded yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6E9EF] bg-[#F8F9FB] text-xs font-semibold text-[#526074]">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Customer &amp; Delivery</th>
                  <th className="px-4 py-3">Editions</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Fulfillment</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F5]">
                {data.orders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F8F9FB] align-top">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-[#0B1F3A]">{order.txRef}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {new Date(order.createdAt).toLocaleString()}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0B1F3A]">{order.customerName}</p>
                      <p className="text-xs text-[#64748B]">{order.customerEmail}</p>
                      {order.customerPhone && (
                        <p className="text-[11px] text-[#526074] font-mono">{order.customerPhone}</p>
                      )}
                      {order.hasHardCopy && (
                        <p className="mt-1 text-[11px] text-[#9E7426] max-w-[220px]">
                          {order.deliveryMethod === 'pickup'
                            ? 'Store Pickup (Kampala)'
                            : `Deliver: ${order.deliveryAddress || ''}${order.deliveryCity ? `, ${order.deliveryCity}` : ''}`}
                          {order.deliveryNotes ? ` · ${order.deliveryNotes}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#334155] space-y-1">
                      {order.items.map((it, idx) => (
                        <div key={`${it.bookId}-${it.edition || 'digital'}-${idx}`}>
                          <span className="font-medium text-[#0B1F3A]">{it.title}</span>{' '}
                          <span className="text-[#64748B]">
                            ({it.edition === 'hard_copy' ? 'Hard Copy' : 'PDF'} × {it.quantity})
                          </span>
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 tabular-nums font-semibold text-[#0B1F3A]">
                      {order.currency} {order.chargedAmount.toLocaleString()}
                      {order.deliveryFeeUgx && order.deliveryFeeUgx > 0 ? (
                        <span className="block text-[10px] font-normal text-[#64748B]">
                          incl. UGX {order.deliveryFeeUgx.toLocaleString()} delivery
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={order.status}
                        onChange={(e) =>
                          handleUpdateOrderStatus(order.id, e.target.value as Order['status'])
                        }
                        className="rounded border border-[#DCE1E8] bg-white px-2 py-1 text-xs font-semibold text-[#0B1F3A]"
                      >
                        <option value="pending">pending</option>
                        <option value="paid">paid</option>
                        <option value="failed">failed</option>
                        <option value="refunded">refunded</option>
                      </select>
                      <p className="mt-1 text-[10px] text-[#64748B]">{order.emailStatus}</p>
                    </td>
                    <td className="px-4 py-3">
                      {order.hasHardCopy ? (
                        <select
                          value={
                            order.fulfillmentStatus && order.fulfillmentStatus !== 'not_required'
                              ? order.fulfillmentStatus
                              : 'pending'
                          }
                          onChange={(e) =>
                            handleUpdateFulfillment(
                              order.id,
                              e.target.value as NonNullable<Order['fulfillmentStatus']>
                            )
                          }
                          className="rounded border border-[#DCE1E8] bg-white px-2 py-1 text-xs font-semibold text-[#0B1F3A]"
                        >
                          <option value="pending">Pending</option>
                          <option value="ready_for_pickup">Ready for pickup</option>
                          <option value="shipped">Shipped</option>
                          <option value="delivered">Delivered</option>
                        </select>
                      ) : (
                        <span className="text-xs text-[#94A3B8]">Digital only</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {order.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => handleResendReceipt(order.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DCE1E8] px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A] hover:bg-white cursor-pointer"
                        >
                          <Mail className="h-3 w-3" />
                          Resend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Coupons */}
      {tab === 'coupons' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateCoupon}
            className="lg:col-span-4 rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4 self-start"
          >
            <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">Create Promo Code</h2>
            <input
              required
              placeholder="Code (e.g. EASTER20)"
              value={couponForm.code}
              onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
              className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm font-mono"
            />
            <input
              required
              placeholder="Offer Title"
              value={couponForm.title}
              onChange={(e) => setCouponForm({ ...couponForm, title: e.target.value })}
              className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
            />
            <input
              placeholder="Short Description"
              value={couponForm.description}
              onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })}
              className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={couponForm.discountType}
                onChange={(e) =>
                  setCouponForm({ ...couponForm, discountType: e.target.value as 'percent' | 'fixed_ugx' })
                }
                className="rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              >
                <option value="percent">Percent (%)</option>
                <option value="fixed_ugx">Fixed (UGX)</option>
              </select>
              <input
                type="number"
                required
                min={1}
                placeholder="Value"
                value={couponForm.discountValue}
                onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })}
                className="rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={0}
                placeholder="Min UGX"
                value={couponForm.minOrderUgx}
                onChange={(e) => setCouponForm({ ...couponForm, minOrderUgx: e.target.value })}
                className="rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
              />
              <input
                type="number"
                min={1}
                placeholder="Max Uses"
                value={couponForm.maxUses}
                onChange={(e) => setCouponForm({ ...couponForm, maxUses: e.target.value })}
                className="rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-md bg-[#0B1F3A] py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] cursor-pointer"
            >
              Create Discount
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {data.coupons.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#E6E9EF] bg-white p-5"
              >
                <div>
                  <p className="font-mono text-sm font-bold text-[#0B1F3A]">
                    {c.code} · {c.title}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                    {c.discountType === 'percent'
                      ? `${c.discountValue}% off`
                      : `${formatUgx(c.discountValue)} off`}
                    {' · '}Min {formatUgx(c.minOrderUgx)} · Used {c.usedCount}/{c.maxUses}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleCoupon(c)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      c.active
                        ? 'border border-[#0B1F3A] text-[#0B1F3A]'
                        : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}
                  >
                    {c.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCoupon(c)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#DCE1E8] text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Customers */}
      {tab === 'customers' && data && (
        <div className="rounded-md border border-[#E6E9EF] bg-white overflow-x-auto">
          {data.customers.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#64748B]">
              Customers will appear here after their first order.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6E9EF] bg-[#F8F9FB] text-xs font-semibold text-[#526074]">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Total Spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F5]">
                {data.customers.map((c) => (
                  <tr key={c.email}>
                    <td className="px-4 py-3 font-medium text-[#0B1F3A]">{c.name}</td>
                    <td className="px-4 py-3 text-[#526074]">{c.email}</td>
                    <td className="px-4 py-3 text-[#526074] tabular-nums">{c.phone || '—'}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.ordersCount}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0B1F3A]">
                      {formatUgx(c.totalSpentUgx)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Downloads Log */}
      {tab === 'downloads' && data && (
        <div className="rounded-md border border-[#E6E9EF] bg-white overflow-x-auto">
          {data.downloadLogs.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#64748B]">
              No protected PDF downloads logged yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E6E9EF] bg-[#F8F9FB] text-xs font-semibold text-[#526074]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Book</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Token</th>
                  <th className="px-4 py-3">IP Hint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F5]">
                {data.downloadLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 text-xs text-[#64748B] tabular-nums">
                      {new Date(log.downloadedAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#0B1F3A]">{log.bookTitle}</td>
                    <td className="px-4 py-3 text-[#526074]">{log.customerEmail}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#64748B]">···{log.tokenLast4}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#64748B]">{log.ipHint}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Settings & Integration Checklist */}
      {tab === 'settings' && data && settingsDraft && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-7 rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4"
          >
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Store Identity &amp; Delivery Settings
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Store Name</label>
                <input
                  value={settingsDraft.storeName}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, storeName: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Location</label>
                <input
                  value={settingsDraft.location}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, location: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Public Support Email (optional)
              </label>
              <input
                type="email"
                value={settingsDraft.supportEmail}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })
                }
                placeholder="Leave blank to hide email from visitors"
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Shown in the website footer. Use a separate business email or leave blank to keep your personal email private.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">MTN Number</label>
                <input
                  value={settingsDraft.mtnPhone}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, mtnPhone: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Airtel Number</label>
                <input
                  value={settingsDraft.airtelPhone}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, airtelPhone: e.target.value })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Link Expiry (Hours)
                </label>
                <input
                  type="number"
                  min={1}
                  max={8760}
                  value={settingsDraft.linkExpiryHours}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, linkExpiryHours: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Max Downloads
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={settingsDraft.maxDownloadsPerPurchase}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      maxDownloadsPerPurchase: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Fallback UGX/USD
                </label>
                <input
                  type="number"
                  min={1000}
                  max={15000}
                  value={settingsDraft.fallbackUgxPerUsd}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, fallbackUgxPerUsd: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Hard Copy Delivery Fee (UGX)
              </label>
              <input
                type="number"
                min={0}
                max={5000000}
                value={settingsDraft.hardCopyDeliveryFeeUgx ?? 0}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    hardCopyDeliveryFeeUgx: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Applied automatically when a buyer chooses doorstep delivery for printed books. Set 0 for free pickup / arranged delivery.
              </p>
            </div>
            <button
              type="submit"
              className="rounded-md bg-[#0B1F3A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] cursor-pointer"
            >
              Save Settings
            </button>
          </form>

          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
                Live Integration Checklist
              </h2>
              <div className="space-y-3 text-sm">
                {[
                  {
                    label: 'Flutterwave Secret Key',
                    ok: data.paymentConfig.flutterwaveConfigured,
                    hint: 'Set FLW_SECRET_KEY in environment secrets',
                  },
                  {
                    label: 'Flutterwave Webhook Hash',
                    ok: data.paymentConfig.webhookConfigured,
                    hint: 'Set FLW_WEBHOOK_HASH & point webhook to /api/webhooks/flutterwave',
                  },
                  {
                    label: 'SMTP Outbound Email',
                    ok: data.paymentConfig.smtpConfigured,
                    hint: 'Set SMTP_HOST, SMTP_USER, SMTP_PASS for automatic receipts',
                  },
                ].map((item) => (
                  <div key={item.label} className="border-b border-[#F0F2F5] pb-3">
                    <p className="font-semibold text-[#0B1F3A]">
                      {item.label} ·{' '}
                      <span className={item.ok ? 'text-[#0F766E]' : 'text-[#9E7426]'}>
                        {item.ok ? 'Connected' : 'Pending'}
                      </span>
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">{item.hint}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
                  Store Collections &amp; Database
                </h2>
                <p className="text-xs text-[#64748B] mt-1">
                  All bookstore collections initialize automatically when the admin dashboard opens. Use the button below anytime to re-sync every collection to Firestore.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { name: 'books', count: `${data.books.length} docs` },
                  { name: 'categories', count: `${data.categories.length} docs` },
                  { name: 'coupons', count: `${data.coupons.length} docs` },
                  { name: 'testimonials', count: `${data.testimonials.length} docs` },
                  { name: 'siteContent', count: 'main' },
                  { name: 'settings', count: 'store' },
                ].map((col) => (
                  <div
                    key={col.name}
                    className="flex items-center justify-between rounded-md border border-[#E6E9EF] bg-[#F8F9FB] px-3 py-2"
                  >
                    <span className="font-mono font-semibold text-[#0B1F3A]">{col.name}</span>
                    <span className="text-[#64748B] tabular-nums">{col.count}</span>
                  </div>
                ))}
              </div>
              {collectionSyncNote && (
                <p className="text-xs font-medium text-[#0F766E]">{collectionSyncNote}</p>
              )}
              <button
                type="button"
                disabled={syncingCollections}
                onClick={handleManualCollectionSync}
                className="w-full rounded-md bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] disabled:opacity-60 cursor-pointer"
              >
                {syncingCollections ? 'Syncing Collections...' : 'Sync All Collections to Firestore'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Book Add/Edit Modal */}
      {bookModalOpen && data && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071528]/70 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveBook}
            className="relative w-full max-w-2xl rounded-lg bg-white p-6 sm:p-8 shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E6E9EF] pb-3">
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
                {editingBook ? 'Edit Book' : 'Add New Book'}
              </h2>
              <button
                type="button"
                disabled={bookSaving}
                onClick={() => setBookModalOpen(false)}
                className="p-1.5 text-[#526074] hover:text-[#0B1F3A] disabled:opacity-40 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Title</label>
                <input
                  required
                  value={bookForm.title}
                  onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Author</label>
                <input
                  required
                  value={bookForm.author}
                  onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Subtitle <span className="font-normal text-[#64748B]">(Optional)</span>
              </label>
              <input
                value={bookForm.subtitle}
                onChange={(e) => setBookForm({ ...bookForm, subtitle: e.target.value })}
                placeholder="Short editorial subtitle shown on the book page"
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Category</label>
                <select
                  value={bookForm.category}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, category: e.target.value as BookCategory })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                >
                  {data.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Format</label>
                <select
                  value={bookForm.format}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, format: e.target.value as BookFormat })
                  }
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                >
                  <option value="Digital PDF">Digital PDF</option>
                  <option value="Print & PDF">Print &amp; PDF</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Price (UGX)</label>
                <input
                  type="number"
                  required
                  min={1000}
                  value={bookForm.priceUgx}
                  onChange={(e) => setBookForm({ ...bookForm, priceUgx: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Compare-at UGX
                </label>
                <input
                  type="number"
                  value={bookForm.compareAtPriceUgx}
                  onChange={(e) => setBookForm({ ...bookForm, compareAtPriceUgx: e.target.value })}
                  placeholder="Optional"
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Pages</label>
                <input
                  type="number"
                  min={1}
                  value={bookForm.pages}
                  onChange={(e) => setBookForm({ ...bookForm, pages: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            {/* Hard Copy (Printed Edition) Settings */}
            <div className="rounded-md border border-[#DCE1E8] bg-[#F7F8FA] p-4 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-[#0B1F3A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookForm.hardCopyEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setBookForm((prev) => ({
                      ...prev,
                      hardCopyEnabled: checked,
                      format: checked ? 'Print & PDF' : prev.format,
                    }));
                  }}
                  className="h-4 w-4 accent-[#0B1F3A]"
                />
                <span>Also sell a printed Hard Copy of this book</span>
              </label>

              {bookForm.hardCopyEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Hard Copy Price (UGX) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1000}
                      value={bookForm.hardCopyPriceUgx}
                      onChange={(e) =>
                        setBookForm({ ...bookForm, hardCopyPriceUgx: e.target.value })
                      }
                      placeholder="e.g. 45000"
                      className="w-full rounded-md border border-[#DCE1E8] bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Stock Quantity <span className="font-normal text-[#64748B]">(Optional)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bookForm.hardCopyStock}
                      onChange={(e) =>
                        setBookForm({ ...bookForm, hardCopyStock: e.target.value })
                      }
                      placeholder="Leave blank if always available"
                      className="w-full rounded-md border border-[#DCE1E8] bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Language</label>
                <input
                  value={bookForm.language}
                  onChange={(e) => setBookForm({ ...bookForm, language: e.target.value })}
                  placeholder="English"
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Published Year
                </label>
                <input
                  type="number"
                  min={1900}
                  max={2035}
                  value={bookForm.publishedYear}
                  onChange={(e) => setBookForm({ ...bookForm, publishedYear: e.target.value })}
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  ISBN <span className="font-normal text-[#64748B]">(Optional)</span>
                </label>
                <input
                  value={bookForm.isbn}
                  onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })}
                  placeholder="978-..."
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Short Summary
              </label>
              <textarea
                rows={2}
                value={bookForm.summary}
                onChange={(e) => setBookForm({ ...bookForm, summary: e.target.value })}
                placeholder="One- or two-sentence overview for book cards and quick previews"
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Full Description
              </label>
              <textarea
                rows={3}
                value={bookForm.description}
                onChange={(e) => setBookForm({ ...bookForm, description: e.target.value })}
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Preview Chapter Excerpt
              </label>
              <textarea
                rows={3}
                value={bookForm.previewExcerpt}
                onChange={(e) => setBookForm({ ...bookForm, previewExcerpt: e.target.value })}
                className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="flex flex-col gap-1.5 rounded-md border border-dashed border-[#94A3B8] p-3 text-xs hover:bg-[#F8F9FB]">
                <label className="flex flex-col gap-1.5 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                    <Upload className="h-3.5 w-3.5 text-[#9E7426]" />
                    Upload Protected PDF (.pdf)
                  </span>
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={bookSaving}
                    onChange={(e) => {
                      void handlePdfFileChange(e.target.files?.[0] || null);
                    }}
                    className="text-[11px] disabled:opacity-50"
                  />
                </label>
                {pdfFile ? (
                  <div className="flex items-center justify-between gap-2 text-[#0F766E]">
                    <span className="truncate font-medium">
                      Ready: {pdfFile.name} ({formatFileSize(pdfFile.size)})
                    </span>
                    {!bookSaving && (
                      <button
                        type="button"
                        onClick={() => {
                          setPdfFile(null);
                          if (pdfInputRef.current) pdfInputRef.current.value = '';
                        }}
                        className="shrink-0 text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                ) : editingBook?.hasPdf ? (
                  <span className="text-[#64748B]">
                    Current PDF protected ({formatFileSize(editingBook.pdfSizeBytes || 0)})
                  </span>
                ) : (
                  <span className="text-[#64748B]">
                    Max 100 MB. Large PDFs upload safely in chunks.
                  </span>
                )}
              </div>

              <label className="flex flex-col gap-1.5 rounded-md border border-dashed border-[#94A3B8] p-3 text-xs cursor-pointer hover:bg-[#F8F9FB]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                  <Upload className="h-3.5 w-3.5 text-[#9E7426]" />
                  Upload Cover Image (JPG/PNG)
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                  className="text-[11px]"
                />
                {coverFile ? (
                  <span className="text-[#0F766E]">New cover: {coverFile.name}</span>
                ) : editingBook?.coverUrl ? (
                  <span className="inline-flex items-center gap-2 text-[#64748B]">
                    <img
                      src={editingBook.coverUrl}
                      alt={editingBook.title}
                      loading="lazy"
                      decoding="async"
                      className="h-8 w-6 object-cover rounded-sm border border-[#E2E6EC]"
                    />
                    Current cover in use
                  </span>
                ) : null}
              </label>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-[#334155]">
              {[
                { key: 'isOwnPublication' as const, label: 'Wisdom Original' },
                { key: 'featured' as const, label: 'Featured' },
                { key: 'bestseller' as const, label: 'Bestseller' },
                { key: 'newArrival' as const, label: 'New Arrival' },
              ].map((flag) => (
                <label key={flag.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bookForm[flag.key]}
                    onChange={(e) => setBookForm({ ...bookForm, [flag.key]: e.target.checked })}
                  />
                  {flag.label}
                </label>
              ))}
            </div>

            {bookModalError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{bookModalError}</span>
              </div>
            )}

            {uploadProgress.stage !== 'idle' && (
              <div
                className="rounded-lg border border-[#DCE1E8] bg-[#F8F9FB] p-3.5 space-y-2"
                role="status"
                aria-live="polite"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-[#0B1F3A]">
                    {uploadProgress.stage === 'done' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Loader2 className="h-4 w-4 animate-spin text-[#9E7426]" />
                    )}
                    {uploadProgress.label}
                  </span>
                  <span className="font-bold tabular-nums text-[#0B1F3A]">
                    {uploadProgress.percent}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E6EC]">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      uploadProgress.stage === 'done'
                        ? 'bg-emerald-600'
                        : 'bg-gradient-to-r from-[#0B1F3A] to-[#C6973F]'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, uploadProgress.percent))}%` }}
                  />
                </div>
                {uploadProgress.total > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-[#526074] tabular-nums">
                    <span>
                      {formatFileSize(uploadProgress.loaded)} of{' '}
                      {formatFileSize(uploadProgress.total)}
                    </span>
                    <span>
                      {uploadProgress.stage === 'processing'
                        ? 'Securing file on server...'
                        : uploadProgress.stage === 'done'
                        ? 'Complete'
                        : 'Please keep this window open'}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E6E9EF]">
              <div>
                {editingBook &&
                  (confirmDeleteModal ? (
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingBookId === editingBook.id || bookSaving}
                        onClick={() => handleDeleteBook(editingBook)}
                        className="rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                      >
                        {deletingBookId === editingBook.id ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={bookSaving}
                        onClick={() => setConfirmDeleteModal(false)}
                        className="rounded-md border border-[#DCE1E8] px-3 py-2 text-xs font-medium text-[#526074] cursor-pointer"
                      >
                        Keep Book
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={bookSaving}
                      onClick={() => setConfirmDeleteModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Book
                    </button>
                  ))}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={bookSaving}
                  onClick={() => {
                    setConfirmDeleteModal(false);
                    setBookModalOpen(false);
                  }}
                  className="rounded-md border border-[#DCE1E8] px-4 py-2 text-xs font-semibold text-[#526074] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bookSaving}
                  className="inline-flex items-center gap-2 rounded-md bg-[#0B1F3A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132D52] disabled:opacity-70 cursor-pointer"
                >
                  {bookSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {bookSaving
                    ? uploadProgress.stage === 'uploading'
                      ? `Uploading ${uploadProgress.percent}%...`
                      : uploadProgress.stage === 'done'
                      ? 'Saved!'
                      : 'Saving...'
                    : editingBook
                    ? 'Save Changes'
                    : 'Publish Book'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import type { DownloadLinkInfo, Order } from '../types.ts';

interface AccountPageProps {
  user: User | null;
  authReady: boolean;
}

export function AccountPage({ user, authReady }: AccountPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  // Editable profile stored in Firestore users/{uid}/private/info
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Guest order lookup
  const [lookupRef, setLookupRef] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupOrder, setLookupOrder] = useState<Order | null>(null);
  const [lookupError, setLookupError] = useState('');

  const [refreshingKey, setRefreshingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !user) {
      setOrders([]);
      return;
    }

    const loadData = async () => {
      setLoadingOrders(true);
      setError('');
      try {
        const res = await apiFetch<{ orders: Order[] }>('/api/orders/my', {}, true);
        setOrders(res.orders || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load order history.');
      } finally {
        setLoadingOrders(false);
      }

      // Load Firestore private profile
      const profilePath = `users/${user.uid}/private/info`;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid, 'private', 'info'));
        if (snap.exists()) {
          const data = snap.data();
          setFullName(String(data.displayName || user.displayName || ''));
          setPhone(String(data.phone || ''));
        } else {
          setFullName(user.displayName || '');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, profilePath);
      }
    };

    loadData().catch(() => {
      // already handled gracefully
    });
  }, [authReady, user]);

  const handleSignIn = async () => {
    setError('');
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in was canceled.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    setSavedNotice('');
    setError('');
    const profilePath = `users/${user.uid}/private/info`;
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'private', 'info'),
        {
          uid: user.uid,
          email: (user.email || '').toLowerCase(),
          displayName: fullName.trim().slice(0, 100),
          phone: phone.trim().slice(0, 30),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setSavedNotice('Account details updated.');
      setTimeout(() => setSavedNotice(''), 2500);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, profilePath);
      } catch {
        setError('Unable to save profile details right now.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleGuestLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupOrder(null);
    setLookupBusy(true);
    try {
      const res = await apiFetch<{ order: Order }>('/api/orders/lookup', {
        method: 'POST',
        body: JSON.stringify({ txRef: lookupRef.trim(), email: lookupEmail.trim() }),
      });
      setLookupOrder(res.order);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleRefreshLink = async (order: Order, bookId: string, isGuest: boolean) => {
    const key = `${order.id}-${bookId}`;
    setRefreshingKey(key);
    try {
      const res = await apiFetch<{ link: DownloadLinkInfo }>(
        `/api/orders/${encodeURIComponent(order.id)}/refresh-link`,
        {
          method: 'POST',
          body: JSON.stringify({
            bookId,
            ...(isGuest ? { email: lookupEmail.trim(), txRef: lookupRef.trim() } : {}),
          }),
        }
      );

      const updateFn = (o: Order): Order => {
        if (o.id !== order.id) return o;
        const others = (o.downloadLinks || []).filter((l) => l.bookId !== bookId);
        return { ...o, downloadLinks: [...others, res.link] };
      };

      if (isGuest) {
        setLookupOrder((prev) => (prev ? updateFn(prev) : null));
      } else {
        setOrders((prev) => prev.map(updateFn));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh download link.');
    } finally {
      setRefreshingKey(null);
    }
  };

  const renderOrderCard = (order: Order, isGuest: boolean) => (
    <div key={order.id} className="rounded-md border border-[#E6E9EF] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0F2F5] pb-4">
        <div>
          <p className="font-mono text-sm font-semibold text-[#0B1F3A]">{order.txRef}</p>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {new Date(order.createdAt).toLocaleString()} · {order.status.toUpperCase()}
            {order.isTestOrder ? ' · Sandbox Test' : ''}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-[#0B1F3A] tabular-nums">
            {order.currency} {order.chargedAmount.toLocaleString()}
          </p>
          <p className="text-xs text-[#64748B]">{order.items.length} title(s)</p>
        </div>
      </div>

      <div className="space-y-3">
        {order.items.map((item, idx) => {
          const isHardCopy = item.edition === 'hard_copy';
          const link = isHardCopy
            ? undefined
            : (order.downloadLinks || []).find((l) => l.bookId === item.bookId);
          const expired = link ? Date.parse(link.expiresAt) < Date.now() : true;
          const maxedOut = link ? link.downloadCount >= link.maxDownloads : false;
          const key = `${order.id}-${item.bookId}`;

          return (
            <div
              key={`${item.bookId}-${item.edition || 'digital'}-${idx}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-sm bg-[#F7F8FA] border border-[#E6E9EF] p-3.5"
            >
              <div>
                <p className="font-serif text-lg font-semibold text-[#0B1F3A] leading-snug">
                  {item.title}
                </p>
                <p className="text-xs text-[#64748B]">
                  {item.author} ·{' '}
                  <span className={isHardCopy ? 'font-medium text-[#9E7426]' : ''}>
                    {isHardCopy ? 'Hard Copy (Printed)' : 'Digital PDF'}
                  </span>{' '}
                  × {item.quantity}
                  {link && (
                    <>
                      {' · '}
                      <span className="tabular-nums">
                        {link.downloadCount}/{link.maxDownloads} used
                      </span>
                      {' · '}
                      {expired ? 'Link expired' : `Expires ${new Date(link.expiresAt).toLocaleDateString()}`}
                    </>
                  )}
                </p>
              </div>

              {order.status === 'paid' && !isHardCopy && item.hasPdf && (
                <div className="flex items-center gap-2 shrink-0">
                  {link && !expired && !maxedOut ? (
                    <a
                      href={link.downloadUrl}
                      className="inline-flex items-center gap-1.5 rounded-sm bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132D52] whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5 text-[#D8AF5E]" />
                      Download PDF
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={refreshingKey === key}
                      onClick={() => handleRefreshLink(order, item.bookId, isGuest)}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-white cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${refreshingKey === key ? 'animate-spin' : ''}`} />
                      Generate Fresh Link
                    </button>
                  )}
                </div>
              )}

              {isHardCopy && (
                <div className="text-xs text-[#526074] shrink-0 font-medium capitalize">
                  {order.fulfillmentStatus && order.fulfillmentStatus !== 'not_required'
                    ? order.fulfillmentStatus.replace(/_/g, ' ')
                    : 'Pending'}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {order.hasHardCopy && (
        <p className="text-xs text-[#526074] pt-3 border-t border-[#F0F2F5]">
          {order.deliveryMethod === 'pickup'
            ? 'Store pickup in Kampala, Uganda.'
            : `Delivery to ${order.deliveryAddress || 'provided address'}${order.deliveryCity ? `, ${order.deliveryCity}` : ''}.`}
          {order.customerPhone ? ` Contact: ${order.customerPhone}` : ''}
        </p>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="border-b border-[#E6E9EF] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#9E7426] tracking-wide">Reader Account</p>
          <h1 className="mt-1 font-serif text-4xl font-semibold text-[#0B1F3A]">
            My Library &amp; Order History
          </h1>
        </div>
        {user && (
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-md border border-[#DCE1E8] bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F8F9FB] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Signed-in or Sign-in Card */}
      {!user ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="rounded-md border border-[#E6E9EF] bg-white p-8 flex flex-col justify-between">
            <div>
              <UserCheck className="h-8 w-8 text-[#9E7426]" />
              <h2 className="mt-4 font-serif text-2xl font-semibold text-[#0B1F3A]">
                Sign In to Your Reader Account
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#526074]">
                Access every book you have purchased, view your full order history, update your contact details, and re-download your PDFs anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignIn}
              disabled={authBusy}
              className="mt-8 w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#0B1F3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#132D52] disabled:opacity-60 cursor-pointer"
            >
              {authBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Continue with Google
            </button>
          </div>

          {/* Guest Order Lookup */}
          <div className="rounded-md border border-[#E6E9EF] bg-white p-8">
            <Search className="h-8 w-8 text-[#9E7426]" />
            <h2 className="mt-4 font-serif text-2xl font-semibold text-[#0B1F3A]">
              Find a Guest Order
            </h2>
            <p className="mt-2 text-sm text-[#526074]">
              Checked out as a guest? Enter your order reference and purchase email to retrieve your private PDF download links.
            </p>
            <form onSubmit={handleGuestLookup} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Order Reference
                </label>
                <input
                  type="text"
                  required
                  value={lookupRef}
                  onChange={(e) => setLookupRef(e.target.value.toUpperCase())}
                  placeholder="e.g. WBS-M9K3X-A1B2C3"
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2.5 text-sm font-mono text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Purchase Email
                </label>
                <input
                  type="email"
                  required
                  value={lookupEmail}
                  onChange={(e) => setLookupEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>
              {lookupError && <p className="text-xs text-red-600">{lookupError}</p>}
              <button
                type="submit"
                disabled={lookupBusy}
                className="w-full rounded-md border border-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] hover:bg-[#F8F9FB] cursor-pointer disabled:opacity-60"
              >
                {lookupBusy ? 'Searching...' : 'Retrieve Order & Downloads'}
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Profile Form */}
          <div className="lg:col-span-4">
            <form
              onSubmit={handleSaveProfile}
              className="rounded-md border border-[#E6E9EF] bg-white p-6 space-y-4"
            >
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Account Details</h2>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Email</label>
                <input
                  type="email"
                  disabled
                  value={user.email || ''}
                  className="w-full rounded-md border border-[#E6E9EF] bg-[#F8F9FB] px-3 py-2 text-sm text-[#64748B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0792 335 383"
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>
              {savedNotice && (
                <div className="flex items-center gap-1.5 text-xs text-[#0F766E]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{savedNotice}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={savingProfile}
                className="w-full rounded-md bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] disabled:opacity-60 cursor-pointer"
              >
                {savingProfile ? 'Saving...' : 'Update Account'}
              </button>
            </form>
          </div>

          {/* Orders List */}
          <div className="lg:col-span-8 space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Purchased Books &amp; Orders
            </h2>
            {loadingOrders ? (
              <div className="rounded-md border border-[#E6E9EF] bg-white p-10 text-center text-sm text-[#64748B]">
                Loading your library...
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-md border border-[#E6E9EF] bg-white p-10 text-center">
                <p className="font-serif text-xl text-[#0B1F3A]">No purchases yet</p>
                <p className="mt-1 text-sm text-[#64748B]">
                  When you complete a purchase, your protected PDF download links will appear here.
                </p>
              </div>
            ) : (
              orders.map((order) => renderOrderCard(order, false))
            )}
          </div>
        </div>
      )}

      {lookupOrder && !user && (
        <div className="space-y-3">
          <h3 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Found Order</h3>
          {renderOrderCard(lookupOrder, true)}
        </div>
      )}
    </div>
  );
}

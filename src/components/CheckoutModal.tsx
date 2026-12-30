import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Download,
  Globe,
  Loader2,
  Lock,
  MapPin,
  Package,
  Smartphone,
  Store,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatMoney } from '../lib/currency.ts';
import {
  getCartItemEdition,
  getEditionLabel,
  getEditionUnitPriceUgx,
} from '../lib/edition.ts';
import type {
  CartItem,
  CurrencyCode,
  Order,
  PaymentConfigStatus,
} from '../types.ts';

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  currency: CurrencyCode;
  ugxPerUsd: number;
  hardCopyDeliveryFeeUgx?: number;
  appliedCoupon: { code: string; discountUgx: number; message: string } | null;
  userName?: string | null;
  userEmail?: string | null;
  paymentConfig: PaymentConfigStatus;
  onCurrencyChange: (code: CurrencyCode) => void;
  onClose: () => void;
  onOrderCompleted: (order: Order) => void;
  initialCompletedOrder?: Order | null;
}

type PayMethod = 'mtn_momo' | 'airtel_money' | 'card' | 'international';
type DeliveryChoice = 'delivery' | 'pickup';

export function CheckoutModal({
  open,
  items,
  currency,
  ugxPerUsd,
  hardCopyDeliveryFeeUgx = 0,
  appliedCoupon,
  userName,
  userEmail,
  paymentConfig,
  onCurrencyChange,
  onClose,
  onOrderCompleted,
  initialCompletedOrder = null,
}: CheckoutModalProps) {
  const [name, setName] = useState(userName || '');
  const [email, setEmail] = useState(userEmail || '');
  const [phone, setPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryChoice>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('Kampala');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [method, setMethod] = useState<PayMethod>(currency === 'USD' ? 'international' : 'mtn_momo');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [pendingSandbox, setPendingSandbox] = useState<{
    txRef: string;
    chargedAmount: number;
    currency: CurrencyCode;
  } | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(initialCompletedOrder);

  useEffect(() => {
    if (userName && !name) setName(userName);
    if (userEmail && !email) setEmail(userEmail);
  }, [userName, userEmail, name, email]);

  useEffect(() => {
    if (initialCompletedOrder) {
      setCompletedOrder(initialCompletedOrder);
    }
  }, [initialCompletedOrder]);

  useEffect(() => {
    if (!open) {
      setError('');
      setPendingSandbox(null);
      if (!initialCompletedOrder) setCompletedOrder(null);
    }
  }, [open, initialCompletedOrder]);

  if (!open) return null;

  const hasHardCopy = items.some((it) => getCartItemEdition(it) === 'hard_copy');
  const hasDigital = items.some((it) => getCartItemEdition(it) === 'digital');

  const subtotalUgx = items.reduce((sum, it) => {
    const ed = getCartItemEdition(it);
    return sum + getEditionUnitPriceUgx(it.book, ed) * it.quantity;
  }, 0);
  const discountUgx = appliedCoupon ? Math.min(subtotalUgx - 1000, appliedCoupon.discountUgx) : 0;
  const deliveryFeeUgx =
    hasHardCopy && deliveryMethod === 'delivery'
      ? Math.max(0, Math.round(hardCopyDeliveryFeeUgx || 0))
      : 0;
  const totalUgx = Math.max(1000, subtotalUgx - Math.max(0, discountUgx)) + deliveryFeeUgx;

  const handleInitialize = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        mode: 'flutterwave_live' | 'sandbox_preview';
        orderId: string;
        txRef: string;
        checkoutUrl?: string;
        currency: CurrencyCode;
        chargedAmount: number;
        totalUgx: number;
        message?: string;
      }>('/api/payments/initialize', {
        method: 'POST',
        body: JSON.stringify({
          customerName: name.trim(),
          customerEmail: email.trim(),
          customerPhone: phone.trim(),
          currency,
          paymentMethod: method,
          couponCode: appliedCoupon?.code || '',
          items: items.map((it) => ({
            bookId: it.book.id,
            quantity: it.quantity,
            edition: getCartItemEdition(it),
          })),
          ...(hasHardCopy
            ? {
                deliveryMethod,
                deliveryAddress: deliveryMethod === 'delivery' ? deliveryAddress.trim() : '',
                deliveryCity: deliveryMethod === 'delivery' ? deliveryCity.trim() : '',
                deliveryNotes: deliveryNotes.trim(),
              }
            : {}),
        }),
      });

      if (res.mode === 'flutterwave_live' && res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return;
      }

      setPendingSandbox({
        txRef: res.txRef,
        chargedAmount: res.chargedAmount,
        currency: res.currency,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSandboxVerify = async () => {
    if (!pendingSandbox) return;
    setError('');
    setVerifying(true);
    try {
      const res = await apiFetch<{ verified: boolean; order: Order }>('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          txRef: pendingSandbox.txRef,
          sandboxConfirm: true,
        }),
      });
      if (res.verified && res.order) {
        setCompletedOrder(res.order);
        setPendingSandbox(null);
        onOrderCompleted(res.order);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const completedLinks = completedOrder?.downloadLinks || [];
  const completedHardCopyItems = (completedOrder?.items || []).filter(
    (it) => it.edition === 'hard_copy'
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071528]/75 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Secure checkout"
    >
      <div className="relative w-full max-w-2xl rounded-sm bg-white shadow-2xl border border-[#DCE1E8] overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between bg-[#0B1F3A] px-6 py-4 text-white border-b-2 border-[#C6973F]">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-[#D8AF5E]" />
            <h2 className="font-serif text-xl sm:text-2xl font-semibold">
              {completedOrder ? 'Payment Verified' : 'Secure Checkout'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close checkout"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 sm:p-8">
          {completedOrder ? (
            <div className="space-y-6">
              <div className="flex items-start gap-3 rounded-sm bg-[#F0FDF9] border border-[#CCFBF1] p-4">
                <CheckCircle2 className="h-6 w-6 text-[#0F766E] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-semibold text-[#0B1F3A]">
                    Thank you, {completedOrder.customerName}!
                  </h3>
                  <p className="mt-1 text-sm text-[#334155]">
                    Order <strong className="font-mono">{completedOrder.txRef}</strong> is confirmed and verified on our server.
                    {completedOrder.emailStatus === 'sent'
                      ? ` A receipt has been emailed to ${completedOrder.customerEmail}.`
                      : ` Your receipt is saved for ${completedOrder.customerEmail}.`}
                  </p>
                  {completedOrder.isTestOrder && (
                    <p className="mt-2 text-xs text-[#9E7426] font-medium">
                      Sandbox test order — live Flutterwave keys are not yet configured.
                    </p>
                  )}
                </div>
              </div>

              {completedLinks.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                    Download Your Digital Books
                  </h4>
                  {completedLinks.map((link) => (
                    <div
                      key={link.token}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-sm border border-[#E2E6EC] bg-[#F7F8FA] p-4"
                    >
                      <div>
                        <p className="font-semibold text-sm text-[#0B1F3A]">{link.title}</p>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          Expires {new Date(link.expiresAt).toLocaleString()} · Max {link.maxDownloads} downloads
                        </p>
                      </div>
                      <a
                        href={link.downloadUrl}
                        className="inline-flex items-center justify-center gap-2 rounded-sm bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5 text-[#D8AF5E]" />
                        Download PDF
                      </a>
                    </div>
                  ))}
                </div>
              )}

              {completedHardCopyItems.length > 0 && (
                <div className="space-y-3 rounded-sm border border-[#E2E6EC] bg-[#F7F8FA] p-5">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-[#9E7426]" />
                    <h4 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                      Hard Copy {completedOrder.deliveryMethod === 'pickup' ? 'Store Pickup' : 'Delivery'} Confirmed
                    </h4>
                  </div>
                  <ul className="divide-y divide-[#E6E9EF] text-sm text-[#334155]">
                    {completedHardCopyItems.map((it) => (
                      <li key={`${it.bookId}-hc`} className="py-2 flex justify-between gap-3">
                        <span>
                          <strong className="text-[#0B1F3A]">{it.title}</strong> × {it.quantity}
                        </span>
                        <span className="font-mono text-xs text-[#64748B] shrink-0">
                          UGX {it.lineTotalUgx.toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs leading-relaxed text-[#526074] pt-2 border-t border-[#E6E9EF]">
                    {completedOrder.deliveryMethod === 'pickup' ? (
                      <>
                        Pickup at <strong>Wisdom Book Store, Kampala, Uganda</strong>. We will contact you on{' '}
                        <strong>{completedOrder.customerPhone}</strong> as soon as your copy is ready.
                      </>
                    ) : (
                      <>
                        Delivering to <strong>{completedOrder.deliveryAddress}</strong>
                        {completedOrder.deliveryCity ? `, ${completedOrder.deliveryCity}` : ''}. Our team will call{' '}
                        <strong>{completedOrder.customerPhone}</strong> to confirm dispatch.
                      </>
                    )}
                    {completedOrder.deliveryNotes ? ` Note: ${completedOrder.deliveryNotes}` : ''}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[#E6E9EF] pt-4 text-sm">
                <span className="text-[#526074]">Total Paid</span>
                <span className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                  {completedOrder.currency} {completedOrder.chargedAmount.toLocaleString()}
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-sm border border-[#0B1F3A] py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#0B1F3A] hover:bg-[#F7F8FA] cursor-pointer"
              >
                Done — Continue Browsing
              </button>
            </div>
          ) : pendingSandbox ? (
            <div className="space-y-5">
              <div className="rounded-sm border border-[#E5C98B] bg-[#F6EEDB]/60 p-4">
                <p className="text-sm font-semibold text-[#0B1F3A]">
                  Flutterwave API Keys Not Configured Yet
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Reference <span className="font-mono font-semibold">{pendingSandbox.txRef}</span> has been created on the server for{' '}
                  <strong className="tabular-nums">
                    {pendingSandbox.currency} {pendingSandbox.chargedAmount.toLocaleString()}
                  </strong>
                  . To accept live MTN MoMo, Airtel Money, Visa, and Mastercard payments, set{' '}
                  <span className="font-mono">FLW_SECRET_KEY</span> and{' '}
                  <span className="font-mono">FLW_WEBHOOK_HASH</span> in your environment.
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-sm bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={handleConfirmSandboxVerify}
                  disabled={verifying}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-sm bg-[#0B1F3A] px-5 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#132D52] disabled:opacity-60 cursor-pointer"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying on Server...
                    </>
                  ) : hasHardCopy && !hasDigital ? (
                    'Complete Sandbox Test Order'
                  ) : (
                    'Complete Sandbox Test & Issue PDF Link'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingSandbox(null)}
                  className="rounded-sm border border-[#DCE1E8] px-4 py-3 text-xs font-semibold text-[#526074] hover:bg-[#F7F8FA] cursor-pointer"
                >
                  Back
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleInitialize} className="space-y-6">
              {!paymentConfig.flutterwaveConfigured && (
                <div className="flex items-start gap-2.5 rounded-sm border border-[#E5C98B] bg-[#F6EEDB]/50 p-3.5 text-xs text-[#475569]">
                  <AlertCircle className="h-4 w-4 text-[#9E7426] shrink-0 mt-0.5" />
                  <span>
                    Flutterwave live keys are not set yet. In preview mode you can test the complete server-verified order &amp; delivery workflow before going live.
                  </span>
                </div>
              )}

              {/* Currency Switch */}
              <div className="flex items-center justify-between gap-4 border-b border-[#E6E9EF] pb-4">
                <div>
                  <p className="text-sm font-semibold text-[#0B1F3A]">Payment Currency</p>
                  <p className="text-xs text-[#64748B]">
                    Default UGX for Uganda · USD for international cards
                  </p>
                </div>
                <div className="inline-flex rounded-sm border border-[#DCE1E8] bg-[#F7F8FA] p-0.5">
                  {(['UGX', 'USD'] as CurrencyCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        onCurrencyChange(code);
                        if (code === 'USD' && (method === 'mtn_momo' || method === 'airtel_money')) {
                          setMethod('international');
                        }
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[2px] transition-colors cursor-pointer ${
                        currency === code
                          ? 'bg-[#0B1F3A] text-white'
                          : 'text-[#526074] hover:text-[#0B1F3A]'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>

              {/* Order Items Mini Summary */}
              <div className="space-y-2 border-b border-[#E6E9EF] pb-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
                  Order Items
                </p>
                <div className="divide-y divide-[#F0F2F5] text-xs">
                  {items.map((it) => {
                    const ed = getCartItemEdition(it);
                    const price = getEditionUnitPriceUgx(it.book, ed) * it.quantity;
                    return (
                      <div key={`${it.book.id}::${ed}`} className="py-1.5 flex items-center justify-between gap-3">
                        <div className="min-w-0 truncate text-[#334155]">
                          <span className="font-semibold text-[#0B1F3A]">{it.book.title}</span>
                          <span className="text-[#64748B]">
                            {' '}· {getEditionLabel(ed)} × {it.quantity}
                          </span>
                        </div>
                        <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums shrink-0">
                          {formatMoney(price, currency, ugxPerUsd)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Customer Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Sarah Nantume"
                    className="w-full rounded-sm border border-[#DCE1E8] px-3 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    {hasDigital ? 'Email for Receipt & PDF Delivery' : 'Email for Order Receipt'}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-sm border border-[#DCE1E8] px-3 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Phone Number (MTN / Airtel / WhatsApp){hasHardCopy ? ' *' : ''}
                </label>
                <input
                  type="tel"
                  required={hasHardCopy}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0792 335 383"
                  className="w-full rounded-sm border border-[#DCE1E8] px-3 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                />
                {hasHardCopy && (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Required so our team can coordinate your printed book delivery or pickup.
                  </p>
                )}
              </div>

              {/* Hard Copy Delivery / Pickup Options */}
              {hasHardCopy && (
                <div className="space-y-4 rounded-sm border border-[#DCE1E8] bg-[#F7F8FA] p-4 sm:p-5">
                  <div>
                    <p className="text-xs font-semibold text-[#0B1F3A] flex items-center gap-2">
                      <Package className="h-4 w-4 text-[#9E7426]" />
                      Hard Copy Delivery or Pickup
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Choose how you would like to receive your printed book(s).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('delivery')}
                      className={`flex items-start gap-2.5 rounded-sm border p-3 text-left transition-colors cursor-pointer ${
                        deliveryMethod === 'delivery'
                          ? 'border-[#0B1F3A] bg-white'
                          : 'border-[#DCE1E8] bg-white/60 hover:border-[#94A3B8]'
                      }`}
                    >
                      <MapPin
                        className={`h-4 w-4 mt-0.5 shrink-0 ${
                          deliveryMethod === 'delivery' ? 'text-[#9E7426]' : 'text-[#64748B]'
                        }`}
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#0B1F3A]">Deliver to Address</p>
                        <p className="text-[11px] text-[#64748B] tabular-nums">
                          {hardCopyDeliveryFeeUgx > 0
                            ? formatMoney(hardCopyDeliveryFeeUgx, currency, ugxPerUsd)
                            : 'Fee arranged / Free'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('pickup')}
                      className={`flex items-start gap-2.5 rounded-sm border p-3 text-left transition-colors cursor-pointer ${
                        deliveryMethod === 'pickup'
                          ? 'border-[#0B1F3A] bg-white'
                          : 'border-[#DCE1E8] bg-white/60 hover:border-[#94A3B8]'
                      }`}
                    >
                      <Store
                        className={`h-4 w-4 mt-0.5 shrink-0 ${
                          deliveryMethod === 'pickup' ? 'text-[#9E7426]' : 'text-[#64748B]'
                        }`}
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#0B1F3A]">Store Pickup</p>
                        <p className="text-[11px] text-[#64748B]">Kampala · Free</p>
                      </div>
                    </button>
                  </div>

                  {deliveryMethod === 'delivery' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          Delivery Address / Landmark *
                        </label>
                        <input
                          type="text"
                          required
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="e.g. Plot 14 Kampala Road, near..."
                          className="w-full rounded-sm border border-[#DCE1E8] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          City / Town
                        </label>
                        <input
                          type="text"
                          value={deliveryCity}
                          onChange={(e) => setDeliveryCity(e.target.value)}
                          placeholder="Kampala"
                          className="w-full rounded-sm border border-[#DCE1E8] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Delivery / Pickup Notes <span className="font-normal text-[#64748B]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                      placeholder="Preferred time, recipient name, or directions..."
                      className="w-full rounded-sm border border-[#DCE1E8] bg-white px-3 py-2 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                    />
                  </div>
                </div>
              )}

              {/* Payment Method */}
              <div>
                <p className="text-xs font-semibold text-[#334155] mb-2">
                  Select Payment Method (via Flutterwave)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    { id: 'mtn_momo' as PayMethod, label: 'MTN Mobile Money', sub: 'Uganda (UGX)', icon: Smartphone },
                    { id: 'airtel_money' as PayMethod, label: 'Airtel Money', sub: 'Uganda (UGX)', icon: Smartphone },
                    { id: 'card' as PayMethod, label: 'Visa & Mastercard', sub: 'Debit / Credit Card', icon: CreditCard },
                    { id: 'international' as PayMethod, label: 'International Payment', sub: 'Worldwide (USD / Card)', icon: Globe },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = method === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setMethod(opt.id);
                          if (opt.id === 'international') onCurrencyChange('USD');
                        }}
                        className={`flex items-center gap-3 rounded-sm border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0B1F3A] bg-[#F4F6FA]'
                            : 'border-[#DCE1E8] bg-white hover:border-[#94A3B8]'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#9E7426]' : 'text-[#64748B]'}`} />
                        <div>
                          <p className="text-xs font-semibold text-[#0B1F3A]">{opt.label}</p>
                          <p className="text-[11px] text-[#64748B]">{opt.sub}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Summary */}
              <div className="rounded-sm bg-[#F7F8FA] border border-[#E6E9EF] p-4 space-y-2 text-sm">
                <div className="flex justify-between text-[#526074]">
                  <span>{items.reduce((n, i) => n + i.quantity, 0)} item(s)</span>
                  <span className="font-mono tabular-nums">{formatMoney(subtotalUgx, currency, ugxPerUsd)}</span>
                </div>
                {discountUgx > 0 && (
                  <div className="flex justify-between text-[#0F766E]">
                    <span>Promo ({appliedCoupon?.code})</span>
                    <span className="font-mono tabular-nums">-{formatMoney(discountUgx, currency, ugxPerUsd)}</span>
                  </div>
                )}
                {deliveryFeeUgx > 0 && (
                  <div className="flex justify-between text-[#526074]">
                    <span>Hard copy delivery</span>
                    <span className="font-mono tabular-nums">{formatMoney(deliveryFeeUgx, currency, ugxPerUsd)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-[#E2E6EC] font-bold text-[#0B1F3A]">
                  <span>Amount Due</span>
                  <span className="font-mono tabular-nums">{formatMoney(totalUgx, currency, ugxPerUsd)}</span>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-sm bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || items.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-sm bg-[#0B1F3A] px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#132D52] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing Secure Payment...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-[#D8AF5E]" />
                    Pay {formatMoney(totalUgx, currency, ugxPerUsd)} Securely
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

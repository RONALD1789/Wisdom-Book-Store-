import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Download,
  Globe,
  Loader2,
  Lock,
  Smartphone,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatMoney } from '../lib/currency.ts';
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

export function CheckoutModal({
  open,
  items,
  currency,
  ugxPerUsd,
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

  const subtotalUgx = items.reduce((sum, it) => sum + it.book.priceUgx * it.quantity, 0);
  const discountUgx = appliedCoupon ? Math.min(subtotalUgx - 1000, appliedCoupon.discountUgx) : 0;
  const totalUgx = Math.max(1000, subtotalUgx - Math.max(0, discountUgx));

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
          items: items.map((it) => ({ bookId: it.book.id, quantity: it.quantity })),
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071528]/75 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Secure checkout"
    >
      <div className="relative w-full max-w-2xl rounded-lg bg-white shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close checkout"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 sm:p-8">
          {completedOrder ? (
            <div className="space-y-6">
              <div className="flex items-start gap-3 rounded-md bg-[#F0FDF9] border border-[#CCFBF1] p-4">
                <CheckCircle2 className="h-6 w-6 text-[#0F766E] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-semibold text-[#0B1F3A]">
                    Thank you, {completedOrder.customerName}!
                  </h3>
                  <p className="mt-1 text-sm text-[#334155]">
                    Order <strong className="font-mono">{completedOrder.txRef}</strong> is confirmed and verified on our server.
                    {completedOrder.emailStatus === 'sent'
                      ? ` A receipt with your download links has been emailed to ${completedOrder.customerEmail}.`
                      : ` Your receipt is saved for ${completedOrder.customerEmail} (configure SMTP in .env to enable automated outbound emails).`}
                  </p>
                  {completedOrder.isTestOrder && (
                    <p className="mt-2 text-xs text-[#9E7426] font-medium">
                      Sandbox test order — live Flutterwave keys are not yet configured.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                  Download Your Books
                </h4>
                {(completedOrder.downloadLinks || []).map((link) => (
                  <div
                    key={link.token}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-[#E2E6EC] bg-[#F8F9FB] p-4"
                  >
                    <div>
                      <p className="font-semibold text-sm text-[#0B1F3A]">{link.title}</p>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        Expires {new Date(link.expiresAt).toLocaleString()} · Max {link.maxDownloads} downloads
                      </p>
                    </div>
                    <a
                      href={link.downloadUrl}
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5 text-[#D8AF5E]" />
                      Download Your Book
                    </a>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-[#E6E9EF] pt-4 text-sm">
                <span className="text-[#526074]">Total Paid</span>
                <span className="font-bold text-[#0B1F3A] tabular-nums">
                  {completedOrder.currency} {completedOrder.chargedAmount.toLocaleString()}
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-md border border-[#0B1F3A] py-2.5 text-sm font-semibold text-[#0B1F3A] hover:bg-[#F8F9FB] cursor-pointer"
              >
                Done — Keep Reading
              </button>
            </div>
          ) : pendingSandbox ? (
            <div className="space-y-5">
              <div className="rounded-md border border-[#E5C98B] bg-[#F6EEDB]/60 p-4">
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
                <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={handleConfirmSandboxVerify}
                  disabled={verifying}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-[#0B1F3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#132D52] disabled:opacity-60 cursor-pointer"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying on Server...
                    </>
                  ) : (
                    'Complete Sandbox Test & Generate PDF Link'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingSandbox(null)}
                  className="rounded-md border border-[#DCE1E8] px-4 py-3 text-sm font-medium text-[#526074] hover:bg-[#F8F9FB] cursor-pointer"
                >
                  Back
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleInitialize} className="space-y-6">
              {!paymentConfig.flutterwaveConfigured && (
                <div className="flex items-start gap-2.5 rounded-md border border-[#E5C98B] bg-[#F6EEDB]/50 p-3.5 text-xs text-[#475569]">
                  <AlertCircle className="h-4 w-4 text-[#9E7426] shrink-0 mt-0.5" />
                  <span>
                    Flutterwave live keys are not set yet. In preview mode you can test the complete server-verified order &amp; private PDF delivery workflow before going live.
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
                <div className="inline-flex rounded-md border border-[#DCE1E8] bg-[#F8F9FB] p-0.5">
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
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[5px] transition-colors cursor-pointer ${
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

              {/* Customer Details (Guest or Account) */}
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
                    className="w-full rounded-md border border-[#DCE1E8] px-3 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Email for PDF Delivery
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-md border border-[#DCE1E8] px-3 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Phone Number (MTN / Airtel / WhatsApp)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0792 335 383"
                  className="w-full rounded-md border border-[#DCE1E8] px-3 py-2.5 text-sm text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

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
                        className={`flex items-center gap-3 rounded-md border p-3 text-left transition-colors cursor-pointer ${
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
              <div className="rounded-md bg-[#F8F9FB] border border-[#E6E9EF] p-4 space-y-2 text-sm">
                <div className="flex justify-between text-[#526074]">
                  <span>{items.reduce((n, i) => n + i.quantity, 0)} item(s)</span>
                  <span className="tabular-nums">{formatMoney(subtotalUgx, currency, ugxPerUsd)}</span>
                </div>
                {discountUgx > 0 && (
                  <div className="flex justify-between text-[#0F766E]">
                    <span>Promo ({appliedCoupon?.code})</span>
                    <span className="tabular-nums">-{formatMoney(discountUgx, currency, ugxPerUsd)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-[#E2E6EC] font-bold text-[#0B1F3A]">
                  <span>Amount Due</span>
                  <span className="tabular-nums">{formatMoney(totalUgx, currency, ugxPerUsd)}</span>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || items.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#0B1F3A] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#132D52] disabled:opacity-60 transition-colors cursor-pointer"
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

import { Minus, Plus, ShoppingCart, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import { ManualOrderHelp } from './ManualOrderHelp.tsx';
import { formatMoney } from '../lib/currency.ts';
import {
  getCartItemEdition,
  getCartItemKey,
  getEditionLabel,
  getEditionUnitPriceUgx,
} from '../lib/edition.ts';
import type { CartItem, Coupon, CurrencyCode, OrderEdition } from '../types.ts';
import { BookCover } from './BookCover.tsx';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  offers?: Omit<Coupon, 'maxUses' | 'usedCount' | 'active'>[];
  currency: CurrencyCode;
  ugxPerUsd: number;
  hardCopyDeliveryFeeUgx?: number;
  appliedCoupon: { code: string; discountUgx: number; message: string } | null;
  onApplyCoupon: (coupon: { code: string; discountUgx: number; message: string } | null) => void;
  onClose: () => void;
  onUpdateQty: (bookId: string, qty: number, edition: OrderEdition) => void;
  onRemove: (bookId: string, edition: OrderEdition) => void;
  onCheckout: () => void;
  /** False when the store API is unreachable; online payment will not work. */
  backendOnline?: boolean;
  storeContact?: { mtnPhone?: string; airtelPhone?: string; supportEmail?: string };
}

export function CartDrawer({
  open,
  items,
  offers = [],
  currency,
  ugxPerUsd,
  hardCopyDeliveryFeeUgx = 0,
  appliedCoupon,
  onApplyCoupon,
  onClose,
  onUpdateQty,
  onRemove,
  onCheckout,
  backendOnline = true,
  storeContact,
}: CartDrawerProps) {
  const [couponInput, setCouponInput] = useState(appliedCoupon?.code || '');
  const [couponError, setCouponError] = useState('');

  const [validating, setValidating] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const drawer = drawerRef.current;
    const selector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    drawer?.querySelector<HTMLElement>(selector)?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !drawer) return;

      const controls = Array.from(drawer.querySelectorAll<HTMLElement>(selector))
        .filter((element) => element.getAttribute('aria-hidden') !== 'true');
      if (controls.length === 0) {
        event.preventDefault();
        drawer.focus();
        return;
      }

      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || !drawer.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const subtotalUgx = items.reduce((sum, it) => {
    const ed = getCartItemEdition(it);
    return sum + getEditionUnitPriceUgx(it.book, ed) * it.quantity;
  }, 0);
  const hasHardCopy = items.some((it) => getCartItemEdition(it) === 'hard_copy');
  const discountUgx = appliedCoupon ? Math.min(subtotalUgx - 1000, appliedCoupon.discountUgx) : 0;
  // Mirror the checkout default: delivery is charged when a hard copy is in the
  // cart, and the buyer can switch to free pickup there.
  const hasHardCopyItem = items.some((it) => getCartItemEdition(it) === 'hard_copy');
  const estimatedDeliveryFeeUgx = hasHardCopyItem
    ? Math.max(0, Math.round(hardCopyDeliveryFeeUgx || 0))
    : 0;
  const totalUgx =
    Math.max(0, subtotalUgx - Math.max(0, discountUgx)) + estimatedDeliveryFeeUgx;
  const itemCount = items.reduce((sum, it) => sum + it.quantity, 0);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Enter a promo code.');
      return;
    }
    setValidating(true);
    setCouponError('');
    try {
      const res = await apiFetch<{
        valid: boolean;
        discountUgx: number;
        message: string;
        code: string;
      }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code,
          items: items.map((it) => ({
            bookId: it.book.id,
            quantity: it.quantity,
            edition: getCartItemEdition(it),
          })),
        }),
      });
      if (!res.valid) {
        setCouponError(res.message);
        onApplyCoupon(null);
      } else {
        onApplyCoupon({ code: res.code, discountUgx: res.discountUgx, message: res.message });
      }
    } catch {
      const matched = offers.find((o) => o.code.toUpperCase() === code);
      if (!matched) {
        setCouponError('Promo code not found or inactive.');
        onApplyCoupon(null);
      } else if (Date.parse(matched.expiresAt) < Date.now()) {
        setCouponError('This promo code has expired.');
        onApplyCoupon(null);
      } else if (subtotalUgx < matched.minOrderUgx) {
        setCouponError(
          `Minimum order of UGX ${matched.minOrderUgx.toLocaleString()} required for ${matched.code}.`
        );
        onApplyCoupon(null);
      } else {
        const computedDiscount =
          matched.discountType === 'percent'
            ? Math.round((subtotalUgx * Math.min(90, Math.max(1, matched.discountValue))) / 100)
            : Math.min(subtotalUgx - 1000, Math.max(0, Math.round(matched.discountValue)));
        onApplyCoupon({
          code: matched.code,
          discountUgx: Math.max(0, computedDiscount),
          message: `${matched.title} applied (-UGX ${Math.max(0, computedDiscount).toLocaleString()}).`,
        });
      }
    } finally {
      setValidating(false);
    }
  };

  return (
    <div
      className="cart-drawer-shell fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
      ref={drawerRef}
      tabIndex={-1}
    >
      <div className="fixed inset-0 bg-brand-primary-deep/65 backdrop-blur-xs" onClick={onClose} />
      <aside className="cart-drawer relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-[#DCE1E8]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6E9EF] px-6 py-5">
          <div className="flex items-baseline gap-2.5">
            <ShoppingCart className="h-4 w-4 text-brand-accent-dark self-center" />
            <h2 className="font-serif text-2xl font-semibold text-heading">Your Bag</h2>
            {itemCount > 0 && (
              <span className="font-mono text-xs text-muted tabular-nums">
                ({itemCount})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-muted hover:bg-[#F7F8FA] hover:text-heading transition-colors cursor-pointer"
            aria-label="Close bag"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <div className="h-14 w-14 rounded-sm bg-[#F1F2F4] flex items-center justify-center text-muted/70">
                <ShoppingCart className="h-6 w-6 stroke-[1.5]" />
              </div>
              <p className="mt-5 font-serif text-2xl font-semibold text-heading">
                Your bag is empty
              </p>
              <p className="mt-2 text-sm text-muted max-w-xs leading-relaxed">
                Explore our original publications available in Digital PDF and printed Hard Copy editions.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-7 rounded-sm bg-brand-primary px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-on-dark hover:bg-brand-primary-hover transition-colors cursor-pointer"
              >
                Continue Browsing
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F0F2F5]">
              {items.map((item) => {
                const edition = getCartItemEdition(item);
                const unitPriceUgx = getEditionUnitPriceUgx(item.book, edition);
                const key = getCartItemKey(item.book.id, edition);
                const maxStock =
                  edition === 'hard_copy' &&
                  typeof item.book.hardCopyStock === 'number' &&
                  Number.isFinite(item.book.hardCopyStock)
                    ? Math.min(20, Math.max(1, item.book.hardCopyStock))
                    : 20;

                return (
                  <div key={key} className="flex gap-4 py-5 first:pt-0">
                    <div className="h-24 w-[76px] shrink-0 bg-[#F1F2F4] bg-archival-grid p-1.5 flex items-center justify-center">
                      <div className="h-full w-full overflow-hidden shadow-md">
                        <BookCover book={item.book} className="h-full w-full" />
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-[17px] font-semibold text-heading leading-snug line-clamp-2">
                          {item.book.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onRemove(item.book.id, edition)}
                          className="text-muted/60 hover:text-red-600 transition-colors cursor-pointer shrink-0 p-1"
                          aria-label={`Remove ${item.book.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-muted truncate">
                        {item.book.author} ·{' '}
                        <span className={edition === 'hard_copy' ? 'font-medium text-brand-accent-dark' : ''}>
                          {getEditionLabel(edition)}
                        </span>
                      </p>
                      <div className="mt-auto pt-3 flex items-center justify-between">
                        <div className="inline-flex items-center border border-[#DCE1E8] rounded-sm bg-white">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.book.id, item.quantity - 1, edition)}
                            className="h-7 w-7 flex items-center justify-center text-heading hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                            aria-label={`Decrease quantity of ${item.book.title}`}
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums text-heading">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= maxStock}
                            onClick={() => onUpdateQty(item.book.id, item.quantity + 1, edition)}
                            className="h-7 w-7 flex items-center justify-center text-heading hover:bg-[#F7F8FA] disabled:opacity-40 transition-colors cursor-pointer"
                            aria-label={`Increase quantity of ${item.book.title}`}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <span className="font-mono text-sm font-semibold text-heading tabular-nums">
                          {formatMoney(unitPriceUgx * item.quantity, currency, ugxPerUsd)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Summary & Checkout */}
        {items.length > 0 && (
          <div className="cart-drawer__summary border-t border-[#E6E9EF] bg-[#F7F8FA] px-6 py-5 space-y-4">
            <div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="h-3.5 w-3.5 text-muted/70 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    id="cart-promo-code"
                    aria-label="Promotional code"
                    aria-describedby={couponError ? "cart-promo-error" : undefined}
                    autoComplete="off"
                    placeholder="Promo code (e.g. WISDOM15)"
                    className="w-full rounded-sm border border-[#DCE1E8] bg-white pl-8 pr-3 py-2 font-mono text-xs text-heading placeholder:font-sans placeholder:text-muted/70 focus:outline-none focus:border-brand-primary transition-colors"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={validating}
                  className="rounded-sm border border-brand-primary bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-heading hover:bg-brand-primary hover:text-on-dark disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {validating ? 'Checking...' : 'Apply'}
                </button>
              </div>
              {couponError && <p id="cart-promo-error" role="alert" className="mt-1.5 text-xs text-red-600">{couponError}</p>}
              {appliedCoupon && (
                <div role="status" className="mt-2 flex items-center justify-between text-xs text-[#0F766E]">
                  <span>{appliedCoupon.message}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyCoupon(null);
                      setCouponInput('');
                    }}
                    className="underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-body">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(subtotalUgx, currency, ugxPerUsd)}
                </span>
              </div>
              {discountUgx > 0 && (
                <div className="flex justify-between text-[#0F766E]">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoney(discountUgx, currency, ugxPerUsd)}
                  </span>
                </div>
              )}
              {hasHardCopy && (
                <div className="flex justify-between text-xs text-muted">
                  <span>Hard copy delivery</span>
                  <span className="tabular-nums">
                    {hardCopyDeliveryFeeUgx > 0
                      ? `${formatMoney(hardCopyDeliveryFeeUgx, currency, ugxPerUsd)} (or free pickup)`
                      : 'Free pickup / arranged at checkout'}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-3 border-t border-[#DCE1E8] text-base font-semibold text-heading">
                <span>Estimated Total</span>
                <span className="font-mono font-bold tabular-nums">
                  {formatMoney(totalUgx, currency, ugxPerUsd)}
                </span>
              </div>
              {estimatedDeliveryFeeUgx > 0 && (
                <p className="text-[11px] leading-relaxed text-muted">
                  Includes hard copy delivery. Choose free pickup at checkout to remove it.
                </p>
              )}
            </div>

            {!backendOnline && (
              <div className="rounded-sm border border-brand-accent/50 bg-brand-accent-soft p-3 space-y-2">
                <p className="text-[11px] leading-relaxed text-body">
                  Online payment is unavailable right now, so checkout cannot take payment. Send
                  us this order and we will confirm it with you.
                </p>
                <ManualOrderHelp
                  mtnPhone={storeContact?.mtnPhone}
                  airtelPhone={storeContact?.airtelPhone}
                  supportEmail={storeContact?.supportEmail}
                  message={[
                    'Hello Wisdom Book Store, I would like to order:',
                    ...items.map(
                      (it) =>
                        `- ${it.quantity}x ${it.book.title} (${getEditionLabel(getCartItemEdition(it))})`
                    ),
                    `Total: ${formatMoney(totalUgx, currency, ugxPerUsd)}`,
                  ].join('\n')}
                  compact
                />
              </div>
            )}

            <button
              type="button"
              onClick={onCheckout}
              className="w-full rounded-sm bg-brand-primary px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-on-dark hover:bg-brand-primary-hover active:scale-[0.99] transition-all cursor-pointer"
            >
              {backendOnline ? 'Proceed to Secure Checkout' : 'See order options'}
            </button>
            <p className="text-center text-[11px] text-muted tracking-[0.01em]">
              MTN MoMo · Airtel Money · Visa · Mastercard
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}

import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import { formatMoney } from '../lib/currency.ts';
import type { CartItem, CurrencyCode } from '../types.ts';
import { BookCover } from './BookCover.tsx';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  currency: CurrencyCode;
  ugxPerUsd: number;
  appliedCoupon: { code: string; discountUgx: number; message: string } | null;
  onApplyCoupon: (coupon: { code: string; discountUgx: number; message: string } | null) => void;
  onClose: () => void;
  onUpdateQty: (bookId: string, qty: number) => void;
  onRemove: (bookId: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  currency,
  ugxPerUsd,
  appliedCoupon,
  onApplyCoupon,
  onClose,
  onUpdateQty,
  onRemove,
  onCheckout,
}: CartDrawerProps) {
  const [couponInput, setCouponInput] = useState(appliedCoupon?.code || '');
  const [couponError, setCouponError] = useState('');
  const [validating, setValidating] = useState(false);

  if (!open) return null;

  const subtotalUgx = items.reduce((sum, it) => sum + it.book.priceUgx * it.quantity, 0);
  const discountUgx = appliedCoupon ? Math.min(subtotalUgx - 1000, appliedCoupon.discountUgx) : 0;
  const totalUgx = Math.max(0, subtotalUgx - Math.max(0, discountUgx));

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
          items: items.map((it) => ({ bookId: it.book.id, quantity: it.quantity })),
        }),
      });
      if (!res.valid) {
        setCouponError(res.message);
        onApplyCoupon(null);
      } else {
        onApplyCoupon({ code: res.code, discountUgx: res.discountUgx, message: res.message });
      }
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to validate code.');
    } finally {
      setValidating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <div className="fixed inset-0 bg-[#071528]/60 backdrop-blur-xs" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E6E9EF] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#9E7426]" />
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Your Bag</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#526074] hover:bg-[#F8F9FB] hover:text-[#0B1F3A] cursor-pointer"
            aria-label="Close bag"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="h-10 w-10 text-[#CBD5E1]" />
              <p className="mt-4 font-serif text-xl text-[#0B1F3A]">Your bag is empty</p>
              <p className="mt-1 text-sm text-[#64748B] max-w-xs">
                Explore our curated collection of digital editions and print favorites.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 rounded-md bg-[#0B1F3A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#132D52] cursor-pointer"
              >
                Continue Browsing
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.book.id}
                  className="flex gap-4 border-b border-[#F0F2F5] pb-4"
                >
                  <div className="h-24 w-[72px] shrink-0 overflow-hidden rounded-sm shadow-sm">
                    <BookCover book={item.book} className="h-full w-full" />
                  </div>
                  <div className="flex flex-1 flex-col min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-base font-semibold text-[#0B1F3A] leading-snug line-clamp-2">
                        {item.book.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemove(item.book.id)}
                        className="text-[#94A3B8] hover:text-red-600 transition-colors cursor-pointer shrink-0 p-1"
                        aria-label={`Remove ${item.book.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#64748B] truncate">{item.book.author} · {item.book.format}</p>
                    <div className="mt-auto pt-2 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#DCE1E8] rounded-md">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.book.id, item.quantity - 1)}
                          className="h-7 w-7 flex items-center justify-center text-[#0B1F3A] hover:bg-[#F8F9FB] cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.book.id, item.quantity + 1)}
                          className="h-7 w-7 flex items-center justify-center text-[#0B1F3A] hover:bg-[#F8F9FB] cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-[#0B1F3A] tabular-nums">
                        {formatMoney(item.book.priceUgx * item.quantity, currency, ugxPerUsd)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[#E6E9EF] bg-[#F8F9FB] px-6 py-5 space-y-4">
            {/* Promo Code */}
            <div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="h-3.5 w-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Promo code (e.g. WISDOM15)"
                    className="w-full rounded-md border border-[#DCE1E8] bg-white pl-8 pr-3 py-2 text-xs text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={validating}
                  className="rounded-md border border-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-white disabled:opacity-50 cursor-pointer"
                >
                  {validating ? 'Checking...' : 'Apply'}
                </button>
              </div>
              {couponError && <p className="mt-1.5 text-xs text-red-600">{couponError}</p>}
              {appliedCoupon && (
                <div className="mt-1.5 flex items-center justify-between text-xs text-[#0F766E]">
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

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#526074]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatMoney(subtotalUgx, currency, ugxPerUsd)}</span>
              </div>
              {discountUgx > 0 && (
                <div className="flex justify-between text-[#0F766E]">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="tabular-nums">-{formatMoney(discountUgx, currency, ugxPerUsd)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#E2E6EC] text-base font-bold text-[#0B1F3A]">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(totalUgx, currency, ugxPerUsd)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full rounded-md bg-[#0B1F3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#132D52] transition-colors cursor-pointer"
            >
              Proceed to Secure Checkout
            </button>
            <p className="text-center text-[11px] text-[#64748B]">
              MTN MoMo · Airtel Money · Visa · Mastercard · Instant PDF Delivery
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}

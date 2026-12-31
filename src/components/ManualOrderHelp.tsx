import { Mail, MessageCircle, Phone } from 'lucide-react';

interface ManualOrderHelpProps {
  mtnPhone?: string;
  airtelPhone?: string;
  supportEmail?: string;
  /** Pre-filled WhatsApp text with the cart contents and total. */
  message: string;
  compact?: boolean;
}

/** Converts a Ugandan local number (0792 335 383) into 256792335383. */
export function toInternationalPhone(raw?: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('256')) return digits;
  if (digits.startsWith('0')) return `256${digits.slice(1)}`;
  return digits;
}

function displayPhone(raw?: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length === 10 && digits.startsWith('0')) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return String(raw || '').trim();
}

/**
 * Shown when the online checkout cannot be reached, so a ready buyer still has
 * a way to order instead of hitting a dead end.
 */
export function ManualOrderHelp({
  mtnPhone,
  airtelPhone,
  supportEmail,
  message,
  compact = false,
}: ManualOrderHelpProps) {
  const whatsappNumber = toInternationalPhone(mtnPhone) || toInternationalPhone(airtelPhone);
  const callNumber = toInternationalPhone(mtnPhone) || toInternationalPhone(airtelPhone);
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
    : '';
  const emailHref = supportEmail
    ? `mailto:${supportEmail}?subject=${encodeURIComponent('Book order')}&body=${encodeURIComponent(message)}`
    : '';

  if (!whatsappHref && !emailHref) return null;

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <div className="flex flex-col gap-2 sm:flex-row">
        {whatsappHref && (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-sm bg-[#0F7A5A] px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#0C6249]"
          >
            <MessageCircle className="h-4 w-4" />
            Order on WhatsApp
          </a>
        )}
        {callNumber && (
          <a
            href={`tel:+${callNumber}`}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-sm border border-[#DCE1E8] px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] text-heading transition-colors hover:bg-[#F7F8FA]"
          >
            <Phone className="h-4 w-4 text-brand-accent-dark" />
            Call {displayPhone(mtnPhone) || displayPhone(airtelPhone)}
          </a>
        )}
      </div>

      {(airtelPhone || supportEmail) && (
        <p className="text-[11px] leading-relaxed text-muted">
          {airtelPhone ? (
            <>
              Airtel Money line: <strong className="text-heading">{displayPhone(airtelPhone)}</strong>
            </>
          ) : null}
          {airtelPhone && supportEmail ? ' · ' : null}
          {supportEmail ? (
            <a href={emailHref} className="inline-flex items-center gap-1 font-semibold text-heading hover:underline">
              <Mail className="h-3 w-3" />
              {supportEmail}
            </a>
          ) : null}
        </p>
      )}
    </div>
  );
}

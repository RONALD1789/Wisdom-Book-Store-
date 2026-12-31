import { Mail, MapPin, Phone } from 'lucide-react';
import type { BookCategory, SiteContent, StoreSettings } from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';
import type { AppPage } from './Header.tsx';

interface FooterProps {
  settings: StoreSettings;
  categories: string[];
  siteContent: SiteContent;
  onNavigate: (page: AppPage) => void;
  onSelectCategory: (cat: BookCategory) => void;
}

export function Footer({
  settings,
  categories,
  siteContent,
  onNavigate,
  onSelectCategory,
}: FooterProps) {
  const safeHref = (url: string): string | null => {
    if (!url) return null;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? url : null;
    } catch {
      return null;
    }
  };

  const socials = [
    { label: 'WhatsApp', href: safeHref(siteContent.whatsappUrl) },
    { label: 'Facebook', href: safeHref(siteContent.facebookUrl) },
    { label: 'Instagram', href: safeHref(siteContent.instagramUrl) },
  ].filter((s): s is { label: string; href: string } => Boolean(s.href));

  return (
    <footer className="store-footer relative bg-brand-primary text-on-dark border-t border-brand-accent/40">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
          {/* Publisher Colophon Column */}
          <div className="md:col-span-4 space-y-5">
            <BrandLogo
              variant="light"
              storeName={settings.storeName}
              accentColor={siteContent.accentColor}
              logoUrl={siteContent.logoUrl}
            />
            <p className="text-[13.5px] leading-[1.7] text-on-dark/80 max-w-sm">
              {siteContent.footerDescription}
            </p>
            <div className="pt-1 space-y-2.5 text-[13px] text-on-dark/90">
              <div className="flex items-center gap-2.5">
                <Phone className="h-3.5 w-3.5 shrink-0 text-brand-accent-light" />
                <span className="tabular-nums">
                  MTN{' '}
                  <a
                    href={`tel:${settings.mtnPhone.replace(/[^\d+]/g, '')}`}
                    className="underline-offset-4 hover:text-on-dark hover:underline"
                    aria-label={`Call MTN support at ${settings.mtnPhone}`}
                  >
                    {settings.mtnPhone}
                  </a>
                  {' · '}Airtel{' '}
                  <a
                    href={`tel:${settings.airtelPhone.replace(/[^\d+]/g, '')}`}
                    className="underline-offset-4 hover:text-on-dark hover:underline"
                    aria-label={`Call Airtel support at ${settings.airtelPhone}`}
                  >
                    {settings.airtelPhone}
                  </a>
                </span>
              </div>
              {settings.supportEmail?.trim() && (
                <div className="flex items-center gap-2.5">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-brand-accent-light" />
                  <a
                    href={`mailto:${settings.supportEmail.trim()}`}
                    className="break-all underline-offset-4 hover:text-on-dark hover:underline"
                    aria-label={`Email support at ${settings.supportEmail}`}
                  >
                    {settings.supportEmail}
                  </a>
                </div>
              )}
              <div className="flex items-center gap-2.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-accent-light" />
                <span>{settings.location}</span>
              </div>
            </div>
            {socials.length > 0 && (
              <div className="pt-2 flex flex-wrap gap-5 text-xs font-medium tracking-wide">
                {socials.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="border-b border-on-dark/30 pb-0.5 text-brand-accent-light hover:border-brand-accent-light hover:text-on-dark transition-colors"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Navigation Column */}
          <div className="md:col-span-3 md:pl-4">
            <h3 className="font-serif text-xl font-semibold tracking-tight mb-5 text-brand-accent-light">
              Navigate
            </h3>
            <ul className="space-y-3 text-[13.5px] text-on-dark/80">
              {[
                { id: 'home' as AppPage, label: 'Home' },
                { id: 'catalog' as AppPage, label: 'Explore Books' },
                { id: 'offers' as AppPage, label: 'Special Offers' },
                { id: 'account' as AppPage, label: 'My Orders & Downloads' },
                { id: 'admin' as AppPage, label: 'Admin Dashboard' },
              ].map((link) => (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(link.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="hover:text-on-dark hover:translate-x-0.5 transition-all duration-150 cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Categories Column */}
          <div className="md:col-span-5">
            <h3 className="font-serif text-xl font-semibold tracking-tight mb-5 text-brand-accent-light">
              Departments
            </h3>
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13.5px] text-on-dark/80">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-left hover:text-on-dark transition-colors duration-150 cursor-pointer truncate"
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-on-dark/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-on-dark/65">
          <p>
            © {new Date().getFullYear()} {settings.storeName}. {siteContent.footerCopyright}
          </p>
          <p className="text-center sm:text-right">{siteContent.footerPaymentLine}</p>
        </div>
      </div>
    </footer>
  );
}

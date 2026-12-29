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
    <footer
      className="text-white border-t-2"
      style={{
        backgroundColor: siteContent.primaryColor || '#0B1F3A',
        borderTopColor: siteContent.accentColor || '#C6973F',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-4 space-y-4">
            <BrandLogo
              variant="light"
              storeName={settings.storeName}
              accentColor={siteContent.accentColor}
              logoUrl={siteContent.logoUrl}
            />
            <p className="text-sm leading-relaxed text-[#C2CEE0] max-w-sm">
              {siteContent.footerDescription}
            </p>
            <div className="pt-2 space-y-2 text-sm text-[#D6DEEA]">
              <div className="flex items-center gap-2.5">
                <Phone
                  className="h-4 w-4 shrink-0"
                  style={{ color: siteContent.accentColor || '#D8AF5E' }}
                />
                <span className="tabular-nums">
                  MTN: {settings.mtnPhone} · Airtel: {settings.airtelPhone}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail
                  className="h-4 w-4 shrink-0"
                  style={{ color: siteContent.accentColor || '#D8AF5E' }}
                />
                <span>{settings.supportEmail}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <MapPin
                  className="h-4 w-4 shrink-0"
                  style={{ color: siteContent.accentColor || '#D8AF5E' }}
                />
                <span>{settings.location}</span>
              </div>
            </div>
            {socials.length > 0 && (
              <div className="pt-2 flex flex-wrap gap-4 text-xs text-[#D8AF5E]">
                {socials.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="hover:underline"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-3">
            <h3
              className="font-serif text-lg font-semibold mb-4"
              style={{ color: siteContent.accentColor || '#D8AF5E' }}
            >
              Navigation
            </h3>
            <ul className="space-y-2.5 text-sm text-[#C2CEE0]">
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
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-5">
            <h3
              className="font-serif text-lg font-semibold mb-4"
              style={{ color: siteContent.accentColor || '#D8AF5E' }}
            >
              Book Categories
            </h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm text-[#C2CEE0]">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-left hover:text-white transition-colors cursor-pointer truncate"
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#9FB0C9]">
          <p>
            © {new Date().getFullYear()} {settings.storeName}. {siteContent.footerCopyright}
          </p>
          <p>{siteContent.footerPaymentLine}</p>
        </div>
      </div>
    </footer>
  );
}

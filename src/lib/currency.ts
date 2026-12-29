import type { CurrencyCode } from '../types.ts';

export function convertUgxToUsd(ugx: number, ugxPerUsd: number): number {
  const safeRate = ugxPerUsd > 1000 ? ugxPerUsd : 3700;
  return ugx / safeRate;
}

export function formatMoney(
  ugx: number,
  currency: CurrencyCode,
  ugxPerUsd: number
): string {
  if (currency === 'USD') {
    const usd = convertUgxToUsd(ugx, ugxPerUsd);
    return `$${usd.toFixed(2)}`;
  }
  return `UGX ${Math.round(ugx).toLocaleString('en-US')}`;
}

export function formatUgx(ugx: number): string {
  return `UGX ${Math.round(ugx).toLocaleString('en-US')}`;
}

export function detectPreferredCurrency(): CurrencyCode {
  try {
    const saved = localStorage.getItem('wbs_currency');
    if (saved === 'UGX' || saved === 'USD') return saved;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Kampala') || tz.includes('Nairobi') || tz.includes('Africa/Kampala')) {
      return 'UGX';
    }
    const lang = navigator.language || '';
    if (lang.toLowerCase().includes('ug')) return 'UGX';
    // Default to UGX for Uganda-primary store
    return 'UGX';
  } catch {
    return 'UGX';
  }
}

export function savePreferredCurrency(code: CurrencyCode): void {
  try {
    localStorage.setItem('wbs_currency', code);
  } catch {
    // ignore storage errors
  }
}

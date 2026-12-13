import type { Locale } from './types';

export type Currency = '$' | '€' | '£';

export function currencyFor(timeZone: string): Currency {
  if (timeZone === 'Europe/London') return '£';
  if (timeZone.startsWith('Europe/') || timeZone === 'Atlantic/Canary') {
    return '€';
  }
  return '$';
}

/** Amounts are kept in cents. Whole amounts are shown without them. */
export function money(cents: number, locale: Locale, currency: Currency) {
  const whole = cents % 100 === 0;
  const number = new Intl.NumberFormat(locale === 'es' ? 'es-AR' : 'en-US', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(cents) / 100);
  const sign = cents < 0 ? '-' : '';
  if (locale === 'en') return `${sign}${currency}${number}`;
  return currency === '$'
    ? `${sign}$ ${number}`
    : `${sign}${number} ${currency}`;
}

/**
 * Reads an amount typed with either decimal mark. A lone mark followed by
 * exactly three digits is a thousands separator, as in `1.250`.
 */
export function toCents(text: string): number | null {
  const cleaned = text.replace(/[^\d.,-]/g, '');
  if (!/\d/.test(cleaned)) return null;
  const marks = [...cleaned.matchAll(/[.,]/g)];
  let normal = cleaned;
  if (marks.length) {
    const last = marks[marks.length - 1];
    const decimals = cleaned.length - last.index - 1;
    const single = marks.every((m) => m[0] === last[0]);
    const thousands = single && decimals === 3;
    normal = thousands
      ? cleaned.replace(/[.,]/g, '')
      : cleaned.slice(0, last.index).replace(/[.,]/g, '') +
        '.' +
        cleaned.slice(last.index + 1);
  }
  const value = Number(normal);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

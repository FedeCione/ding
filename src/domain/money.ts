import type { Locale } from './types';

export type Currency = '$' | '€' | '£' | 'S/';

export function currencyFor(timeZone: string): Currency {
  if (timeZone === 'Europe/London') return '£';
  if (timeZone === 'America/Lima') return 'S/';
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
  // A no-break space keeps the sign and the amount on one line.
  return currency === '$' || currency === 'S/'
    ? `${sign}${currency}\u00a0${number}`
    : `${sign}${number}\u00a0${currency}`;
}

/**
 * Roughly how many local units the sample's dollar prices are worth, so a
 * haircut in Buenos Aires reads $ 12.500 and not $ 18.
 */
const SCALES: [RegExp, number][] = [
  [/^America\/(Argentina\/|Buenos_Aires$|Cordoba$|Mendoza$)/, 700],
  [
    /^America\/(Mexico_City|Monterrey|Merida|Cancun|Chihuahua|Hermosillo|Mazatlan|Tijuana|Bahia_Banderas|Matamoros|Ojinaga|Ciudad_Juarez)$/,
    17,
  ],
  [/^America\/Bogota$/, 2000],
  [/^America\/(Santiago|Punta_Arenas)$/, 800],
  [/^America\/Montevideo$/, 35],
  [/^America\/Lima$/, 2.5],
];

export function priceScale(timeZone: string): number {
  return SCALES.find(([zone]) => zone.test(timeZone))?.[1] ?? 1;
}

/** Rounds to a price a shop would print: 12.500, 1.400, 310, 18. */
export function nicePrice(units: number): number {
  const step =
    units >= 10_000 ? 500 : units >= 1_000 ? 100 : units >= 100 ? 10 : 1;
  return Math.round(units / step) * step;
}

/** The change the drawer starts the day with, in cents. */
export function cashFloat(timeZone: string): number {
  return nicePrice(40 * priceScale(timeZone)) * 100;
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

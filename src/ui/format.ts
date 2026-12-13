import { dayOf, minutesOf, type Day, type Minutes } from '@/domain/time';
import type { Locale } from '@/domain/types';

const TAG: Record<Locale, string> = { es: 'es-AR', en: 'en-US' };
export const localeTag = (locale: Locale) => TAG[locale];

const atNoon = (day: Day) => new Date(`${day}T12:00:00Z`);

/** "sábado 12 de diciembre" or "Saturday, December 12". */
export function dayLabel(
  day: Day,
  locale: Locale,
  style: 'long' | 'short' | 'weekday' | 'numeric' = 'long',
): string {
  const options: Intl.DateTimeFormatOptions =
    style === 'long'
      ? { weekday: 'long', day: 'numeric', month: 'long' }
      : style === 'short'
        ? { weekday: 'short', day: 'numeric', month: 'short' }
        : style === 'weekday'
          ? { weekday: 'short' }
          : { day: 'numeric', month: 'numeric' };
  return new Intl.DateTimeFormat(TAG[locale], {
    ...options,
    timeZone: 'UTC',
  }).format(atNoon(day));
}

/**
 * "15:30" in Spanish, "3:30 PM" in English. A no-break space keeps AM and PM
 * on the same line as the time.
 */
export function timeLabel(minutes: Minutes, locale: Locale): string {
  const hours = Math.floor(minutes / 60);
  const rest = String(minutes % 60).padStart(2, '0');
  if (locale === 'es') return `${String(hours).padStart(2, '0')}:${rest}`;
  const twelve = hours % 12 || 12;
  return `${twelve}:${rest}\u00a0${hours < 12 ? 'AM' : 'PM'}`;
}

export const timeOf = (iso: string | Date, timeZone: string, locale: Locale) =>
  timeLabel(minutesOf(new Date(iso), timeZone), locale);

export const dayOfIso = (iso: string | Date, timeZone: string) =>
  dayOf(new Date(iso), timeZone);

/** "hace 3 días", "in 2 weeks"… from `now`. */
export function relative(iso: string, now: Date, locale: Locale): string {
  const days = Math.round((+new Date(iso) - +now) / 86_400_000);
  const format = new Intl.RelativeTimeFormat(TAG[locale], { numeric: 'auto' });
  if (Math.abs(days) < 14) return format.format(days, 'day');
  if (Math.abs(days) < 60) return format.format(Math.round(days / 7), 'week');
  return format.format(Math.round(days / 30), 'month');
}

export const percent = (share: number, locale: Locale, digits = 0) =>
  new Intl.NumberFormat(TAG[locale], {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(share * 100);

export const count = (n: number, locale: Locale) =>
  new Intl.NumberFormat(TAG[locale]).format(n);

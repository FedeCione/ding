import { TZDateMini } from '@date-fns/tz';

/** A day on the business's calendar, such as `2026-12-12`. */
export type Day = string;

/** Minutes since midnight on the business's clock: 9:30 is 570. */
export type Minutes = number;

const DAY_MS = 24 * 60 * 60 * 1000;
const two = (value: number) => String(value).padStart(2, '0');
const utcMidnight = (day: Day) => Date.parse(`${day}T00:00:00Z`);

export function isTimeZone(value: string): boolean {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function dayOf(instant: Date, timeZone: string): Day {
  const local = new TZDateMini(instant.getTime(), timeZone);
  return `${local.getFullYear()}-${two(local.getMonth() + 1)}-${two(local.getDate())}`;
}

export function minutesOf(instant: Date, timeZone: string): Minutes {
  const local = new TZDateMini(instant.getTime(), timeZone);
  return local.getHours() * 60 + local.getMinutes();
}

export function instantAt(day: Day, minutes: Minutes, timeZone: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  const local = new TZDateMini(
    year,
    month - 1,
    date,
    Math.floor(minutes / 60),
    minutes % 60,
    timeZone,
  );
  return new Date(local.getTime());
}

export function addDays(day: Day, count: number): Day {
  return new Date(utcMidnight(day) + count * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: Day, to: Day): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MS);
}

/** 0 is Sunday, as in `Date`. */
export function weekdayOf(day: Day): number {
  return new Date(utcMidnight(day)).getUTCDay();
}

export function clock(minutes: Minutes): string {
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

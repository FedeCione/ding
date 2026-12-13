import { describe, expect, it } from 'vitest';
import {
  addDays,
  clock,
  dayOf,
  daysBetween,
  instantAt,
  isTimeZone,
  minutesOf,
  weekdayOf,
} from './time';

const BUENOS_AIRES = 'America/Argentina/Buenos_Aires';
const MADRID = 'Europe/Madrid';

describe('business days and times', () => {
  it('reads the day and the time on the business wall clock', () => {
    const instant = new Date('2026-12-13T02:30:00Z');

    expect(dayOf(instant, BUENOS_AIRES)).toBe('2026-12-12');
    expect(minutesOf(instant, BUENOS_AIRES)).toBe(23 * 60 + 30);
    expect(dayOf(instant, MADRID)).toBe('2026-12-13');
    expect(minutesOf(instant, MADRID)).toBe(3 * 60 + 30);
  });

  it('turns a day and a time back into the same instant', () => {
    const instant = instantAt('2026-12-12', 23 * 60 + 30, BUENOS_AIRES);

    expect(instant.toISOString()).toBe('2026-12-13T02:30:00.000Z');
  });

  it('keeps opening time at nine on the day the clocks change', () => {
    // Madrid: summer time starts on 2026-03-29 at 02:00.
    const before = instantAt('2026-03-28', 9 * 60, MADRID);
    const after = instantAt('2026-03-29', 9 * 60, MADRID);

    expect(before.toISOString()).toBe('2026-03-28T08:00:00.000Z');
    expect(after.toISOString()).toBe('2026-03-29T07:00:00.000Z');
    expect(minutesOf(after, MADRID)).toBe(9 * 60);
  });

  it('counts days across months, years and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-12-12', '2026-11-12')).toBe(-30);
  });

  it('numbers weekdays from Sunday', () => {
    expect(weekdayOf('2026-12-12')).toBe(6);
    expect(weekdayOf('2026-12-13')).toBe(0);
  });

  it('writes times as a clock shows them', () => {
    expect(clock(9 * 60)).toBe('09:00');
    expect(clock(20 * 60 + 45)).toBe('20:45');
  });

  it('accepts only real time zones', () => {
    expect(isTimeZone(BUENOS_AIRES)).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
    expect(isTimeZone('')).toBe(false);
  });
});

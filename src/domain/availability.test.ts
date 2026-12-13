import { describe, expect, it } from 'vitest';
import { openSlots, type SlotQuery } from './availability';
import { instantAt } from './time';

const TZ = 'America/Argentina/Buenos_Aires';
const SATURDAY = '2026-12-12';
const at = (hours: number, minutes = 0) =>
  instantAt(SATURDAY, hours * 60 + minutes, TZ);

const makeQuery = (changes: Partial<SlotQuery> = {}): SlotQuery => ({
  day: SATURDAY,
  timeZone: TZ,
  minutes: 60,
  staffIds: [1],
  shifts: [{ staffId: 1, weekday: 6, start: 9 * 60, end: 12 * 60 }],
  busy: [],
  now: at(0),
  ...changes,
});

const times = (changes?: Partial<SlotQuery>) =>
  openSlots(makeQuery(changes)).map((slot) => slot.start / 60);

describe('openSlots', () => {
  it('offers every half hour in which the service fits before closing', () => {
    expect(times()).toEqual([9, 9.5, 10, 10.5, 11]);
  });

  it('offers nothing when nobody works that day', () => {
    expect(times({ day: '2026-12-13' })).toEqual([]);
  });

  it('skips the times that touch another booking, not the ones beside it', () => {
    expect(
      times({ busy: [{ staffId: 1, start: at(10), end: at(10, 30) }] }),
    ).toEqual([9, 10.5, 11]);
  });

  it('offers no time that has already started', () => {
    expect(times({ now: at(10, 1) })).toEqual([10.5, 11]);
    expect(times({ now: at(10) })).toEqual([10, 10.5, 11]);
  });

  it('respects the break between two shifts', () => {
    expect(
      times({
        shifts: [
          { staffId: 1, weekday: 6, start: 9 * 60, end: 10 * 60 },
          { staffId: 1, weekday: 6, start: 14 * 60, end: 15 * 60 },
        ],
      }),
    ).toEqual([9, 14]);
  });

  it('lists who is free at each time', () => {
    const slots = openSlots(
      makeQuery({
        staffIds: [1, 2],
        shifts: [
          { staffId: 1, weekday: 6, start: 9 * 60, end: 10 * 60 },
          { staffId: 2, weekday: 6, start: 9 * 60, end: 10 * 60 + 30 },
          { staffId: 3, weekday: 6, start: 9 * 60, end: 18 * 60 },
        ],
      }),
    );

    expect(slots).toEqual([
      { start: 9 * 60, staffIds: [1, 2] },
      { start: 9 * 60 + 30, staffIds: [2] },
    ]);
  });
});

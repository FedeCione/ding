import { describe, expect, it } from 'vitest';
import { standingOf } from './standing';

const TODAY = '2026-12-12';

describe('standingOf', () => {
  it('calls a regular who is late by half a usual gap', () => {
    expect(
      standingOf(['2026-08-01', '2026-08-29', '2026-09-26', '2026-10-24'], {
        today: TODAY,
        nextBooking: null,
      }),
    ).toEqual({ kind: 'lapsed', usualGap: 28, daysSince: 49 });
  });

  it('leaves alone a regular who is only a little late', () => {
    expect(
      standingOf(['2026-10-01', '2026-10-29', '2026-11-12'], {
        today: TODAY,
        nextBooking: null,
      }),
    ).toEqual({ kind: 'regular', usualGap: 21, daysSince: 30 });
  });

  it('does not chase anyone who already booked again', () => {
    expect(
      standingOf(['2026-08-01', '2026-08-29'], {
        today: TODAY,
        nextBooking: '2026-12-15',
      }).kind,
    ).toBe('booked');
  });

  it('tells a new client from one who came once, long ago', () => {
    expect(
      standingOf(['2026-11-20'], { today: TODAY, nextBooking: null }).kind,
    ).toBe('new');
    expect(
      standingOf(['2026-09-20'], { today: TODAY, nextBooking: null }).kind,
    ).toBe('lapsed');
    expect(standingOf([], { today: TODAY, nextBooking: null }).kind).toBe(
      'new',
    );
  });
});

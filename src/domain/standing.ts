import { daysBetween, type Day } from './time';

export type Standing =
  | { kind: 'new'; usualGap: null; daysSince: number | null }
  | { kind: 'booked'; usualGap: number | null; daysSince: number | null }
  | { kind: 'regular' | 'lapsed'; usualGap: number | null; daysSince: number };

/** A single visit counts as lost after this many days. */
const ONE_VISIT_LOST = 60;

/**
 * Where a client stands, from the days of their past visits (oldest first).
 * A regular is "lapsed" once they are late by half their usual gap.
 */
export function standingOf(
  visits: Day[],
  { today, nextBooking }: { today: Day; nextBooking: Day | null },
): Standing {
  const last = visits.at(-1);
  const daysSince = last ? daysBetween(last, today) : null;
  const gaps = visits.slice(1).map((day, i) => daysBetween(visits[i], day));
  const usualGap = gaps.length ? median(gaps) : null;

  if (nextBooking) return { kind: 'booked', usualGap, daysSince };
  if (daysSince === null) return { kind: 'new', usualGap: null, daysSince };
  if (usualGap === null) {
    return daysSince > ONE_VISIT_LOST
      ? { kind: 'lapsed', usualGap, daysSince }
      : { kind: 'new', usualGap, daysSince };
  }
  const late = daysSince > usualGap * 1.5 && daysSince > 21;
  return { kind: late ? 'lapsed' : 'regular', usualGap, daysSince };
}

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

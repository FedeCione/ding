import { instantAt, weekdayOf, type Day, type Minutes } from './time';

export interface Shift {
  staffId: number;
  weekday: number;
  start: Minutes;
  end: Minutes;
}

export interface Busy {
  staffId: number;
  start: Date;
  end: Date;
}

export interface SlotQuery {
  day: Day;
  timeZone: string;
  /** How long the service takes. */
  minutes: Minutes;
  /** Who can do it. */
  staffIds: number[];
  shifts: Shift[];
  busy: Busy[];
  now: Date;
}

export interface Slot {
  start: Minutes;
  staffIds: number[];
}

/** Customers choose among the half hours; the front desk can use any time. */
const STEP = 30;

export function openSlots(query: SlotQuery): Slot[] {
  const { day, timeZone, minutes, now } = query;
  const weekday = weekdayOf(day);
  const slots = new Map<Minutes, number[]>();

  for (const shift of query.shifts) {
    if (shift.weekday !== weekday || !query.staffIds.includes(shift.staffId)) {
      continue;
    }
    const busy = query.busy.filter((b) => b.staffId === shift.staffId);
    for (let start = shift.start; start + minutes <= shift.end; start += STEP) {
      const from = instantAt(day, start, timeZone);
      const to = instantAt(day, start + minutes, timeZone);
      if (from < now) continue;
      if (busy.some((b) => from < b.end && to > b.start)) continue;
      slots.set(start, [...(slots.get(start) ?? []), shift.staffId]);
    }
  }

  return [...slots]
    .map(([start, staffIds]) => ({ start, staffIds }))
    .sort((a, b) => a.start - b.start);
}

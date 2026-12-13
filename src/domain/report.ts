import type { Shift } from './availability';
import { addDays, dayOf, minutesOf, weekdayOf, type Day } from './time';
import {
  PAYMENT_METHODS,
  type AppointmentStatus,
  type PaymentMethod,
  type Source,
} from './types';

export interface ReportAppointment {
  id: number;
  clientId: number;
  staffId: number;
  serviceId: number;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  source: Source;
  price: number;
}

export interface ReportPayment {
  kind: 'sale' | 'expense';
  amount: number;
  method: PaymentMethod;
  at: Date;
}

export interface ReportInput {
  today: Day;
  timeZone: string;
  /** Length of the period, ending today. The previous one is as long. */
  days: number;
  /** Every booking there is: a client is new only on the first one. */
  appointments: ReportAppointment[];
  payments: ReportPayment[];
  shifts: Shift[];
}

export interface Totals {
  sales: number;
  visits: number;
  averageTicket: number;
  /** Share of the working hours spent with someone booked. */
  occupancy: number;
  /** Share of the people expected who did not come. */
  noShows: number;
  newClients: number;
  expenses: number;
}

export interface Report {
  from: Day;
  to: Day;
  totals: Totals;
  previous: Totals;
  weekly: { from: Day; to: Day; sales: number }[];
  services: { serviceId: number; visits: number; sales: number }[];
  staff: {
    staffId: number;
    visits: number;
    sales: number;
    occupancy: number;
  }[];
  /** `share` is null when nobody works at that hour. */
  heat: { weekday: number; hour: number; share: number | null }[];
  methods: { method: PaymentMethod; amount: number }[];
  /** Share of the bookings the customers made by themselves. */
  online: number;
}

const WEEKS = 8;
const MINUTE = 60_000;

/** Relative change, or null when there is nothing to compare with. */
export function change(current: number, previous: number): number | null {
  return previous === 0 ? null : (current - previous) / previous;
}

export function buildReport(input: ReportInput): Report {
  const { today, timeZone, days } = input;
  const from = addDays(today, -(days - 1));
  const previousFrom = addDays(from, -days);

  const appointments = input.appointments.map((a) => ({
    ...a,
    day: dayOf(a.startsAt, timeZone),
  }));
  const payments = input.payments.map((p) => ({
    ...p,
    day: dayOf(p.at, timeZone),
  }));
  const kept = appointments.filter((a) => a.status !== 'cancelled');

  const firstVisit = new Map<number, Day>();
  for (const a of kept.toSorted((x, y) => +x.startsAt - +y.startsAt)) {
    if (!firstVisit.has(a.clientId)) firstVisit.set(a.clientId, a.day);
  }

  const capacity = (start: Day, end: Day, staffId?: number) => {
    let minutes = 0;
    for (let day = start; day <= end; day = addDays(day, 1)) {
      for (const shift of input.shifts) {
        if (shift.weekday !== weekdayOf(day)) continue;
        if (staffId !== undefined && shift.staffId !== staffId) continue;
        minutes += shift.end - shift.start;
      }
    }
    return minutes;
  };
  const length = (a: ReportAppointment) => (+a.endsAt - +a.startsAt) / MINUTE;
  const share = (part: number, whole: number) => (whole ? part / whole : 0);

  const totalsFor = (start: Day, end: Day): Totals => {
    const inside = <T extends { day: Day }>(list: T[]) =>
      list.filter((x) => x.day >= start && x.day <= end);
    const booked = inside(kept);
    const done = booked.filter((a) => a.status === 'done');
    const missed = booked.filter((a) => a.status === 'no_show');
    const sales = inside(payments)
      .filter((p) => p.kind === 'sale')
      .reduce((sum, p) => sum + p.amount, 0);
    return {
      sales,
      visits: done.length,
      averageTicket: done.length ? Math.round(sales / done.length) : 0,
      occupancy: share(
        booked.reduce((sum, a) => sum + length(a), 0),
        capacity(start, end),
      ),
      noShows: share(missed.length, done.length + missed.length),
      newClients: [...firstVisit.values()].filter(
        (day) => day >= start && day <= end,
      ).length,
      expenses: inside(payments)
        .filter((p) => p.kind === 'expense')
        .reduce((sum, p) => sum + p.amount, 0),
    };
  };

  const current = kept.filter((a) => a.day >= from && a.day <= today);
  const done = current.filter((a) => a.status === 'done');

  const weekly = Array.from({ length: WEEKS }, (_, index) => {
    const weekTo = addDays(today, -7 * (WEEKS - 1 - index));
    const weekFrom = addDays(weekTo, -6);
    const sales = payments
      .filter((p) => p.kind === 'sale' && p.day >= weekFrom && p.day <= weekTo)
      .reduce((sum, p) => sum + p.amount, 0);
    return { from: weekFrom, to: weekTo, sales };
  });

  const services = [...Map.groupBy(done, (a) => a.serviceId)]
    .map(([serviceId, list]) => ({
      serviceId,
      visits: list.length,
      sales: list.reduce((sum, a) => sum + a.price, 0),
    }))
    .sort((a, b) => b.sales - a.sales);

  const staffIds = [...new Set(input.shifts.map((s) => s.staffId))];
  const staff = staffIds
    .map((staffId) => {
      const theirs = current.filter((a) => a.staffId === staffId);
      const finished = theirs.filter((a) => a.status === 'done');
      return {
        staffId,
        visits: finished.length,
        sales: finished.reduce((sum, a) => sum + a.price, 0),
        occupancy: share(
          theirs.reduce((sum, a) => sum + length(a), 0),
          capacity(from, today, staffId),
        ),
      };
    })
    .sort((a, b) => b.sales - a.sales);

  const heat = heatOf(current, input.shifts, from, today, timeZone);

  const methods = PAYMENT_METHODS.map((method) => ({
    method,
    amount: payments
      .filter(
        (p) =>
          p.kind === 'sale' &&
          p.method === method &&
          p.day >= from &&
          p.day <= today,
      )
      .reduce((sum, p) => sum + p.amount, 0),
  }));

  return {
    from,
    to: today,
    totals: totalsFor(from, today),
    previous: totalsFor(previousFrom, addDays(from, -1)),
    weekly,
    services,
    staff,
    heat,
    methods,
    online: share(
      current.filter((a) => a.source === 'online').length,
      current.length,
    ),
  };
}

function heatOf(
  booked: (ReportAppointment & { day: Day })[],
  shifts: Shift[],
  from: Day,
  to: Day,
  timeZone: string,
) {
  const open = new Map<string, number>();
  const used = new Map<string, number>();
  const key = (weekday: number, hour: number) => `${weekday}/${hour}`;
  const add = (map: Map<string, number>, k: string, minutes: number) =>
    map.set(k, (map.get(k) ?? 0) + minutes);

  for (let day = from; day <= to; day = addDays(day, 1)) {
    const weekday = weekdayOf(day);
    for (const shift of shifts.filter((s) => s.weekday === weekday)) {
      for (
        let hour = Math.floor(shift.start / 60);
        hour * 60 < shift.end;
        hour += 1
      ) {
        const overlap =
          Math.min(shift.end, hour * 60 + 60) -
          Math.max(shift.start, hour * 60);
        if (overlap > 0) add(open, key(weekday, hour), overlap);
      }
    }
    for (const a of booked.filter((x) => x.day === day)) {
      const start = minutesOf(a.startsAt, timeZone);
      const end = start + (+a.endsAt - +a.startsAt) / MINUTE;
      for (let hour = Math.floor(start / 60); hour * 60 < end; hour += 1) {
        const overlap =
          Math.min(end, hour * 60 + 60) - Math.max(start, hour * 60);
        if (overlap > 0) add(used, key(weekday, hour), overlap);
      }
    }
  }

  const cells = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    for (let hour = 0; hour < 24; hour += 1) {
      const capacity = open.get(key(weekday, hour));
      if (capacity === undefined && !used.has(key(weekday, hour))) continue;
      cells.push({
        weekday,
        hour,
        share: capacity
          ? Math.min(1, (used.get(key(weekday, hour)) ?? 0) / capacity)
          : null,
      });
    }
  }
  const hours = cells.map((c) => c.hour);
  const first = Math.min(...hours);
  const last = Math.max(...hours);
  const grid = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    for (let hour = first; hour <= last; hour += 1) {
      grid.push(
        cells.find((c) => c.weekday === weekday && c.hour === hour) ?? {
          weekday,
          hour,
          share: null,
        },
      );
    }
  }
  return grid;
}

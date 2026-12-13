import { describe, expect, it } from 'vitest';
import {
  buildReport,
  change,
  type ReportAppointment,
  type ReportInput,
  type ReportPayment,
} from './report';
import { instantAt } from './time';

const TZ = 'UTC';
const TODAY = '2026-12-12'; // Saturday

let nextId = 1;
const makeAppointment = (
  day: string,
  hour: number,
  changes: Partial<ReportAppointment> = {},
): ReportAppointment => {
  const startsAt = instantAt(day, hour * 60, TZ);
  return {
    id: nextId++,
    clientId: nextId,
    staffId: 1,
    serviceId: 1,
    startsAt,
    endsAt: new Date(+startsAt + 60 * 60_000),
    status: 'done',
    source: 'desk',
    price: 20_00,
    ...changes,
  };
};

const makeSale = (
  day: string,
  amount: number,
  changes: Partial<ReportPayment> = {},
): ReportPayment => ({
  kind: 'sale',
  amount,
  method: 'cash',
  at: instantAt(day, 12 * 60, TZ),
  ...changes,
});

// One professional, Saturdays 9 to 13: four hours a week.
const makeInput = (changes: Partial<ReportInput> = {}): ReportInput => ({
  today: TODAY,
  timeZone: TZ,
  days: 7,
  appointments: [],
  clients: [],
  payments: [],
  shifts: [{ staffId: 1, weekday: 6, start: 9 * 60, end: 13 * 60 }],
  ...changes,
});

describe('buildReport', () => {
  it('adds up what came in and what was done in the period', () => {
    const report = buildReport(
      makeInput({
        appointments: [
          makeAppointment(TODAY, 9),
          makeAppointment(TODAY, 10),
          makeAppointment(TODAY, 11, { status: 'no_show' }),
          makeAppointment(TODAY, 12, { status: 'cancelled' }),
        ],
        payments: [
          makeSale(TODAY, 20_00),
          makeSale(TODAY, 20_00, { method: 'transfer' }),
          makeSale(TODAY, 15_00, { kind: 'expense' }),
        ],
      }),
    );

    expect(report.totals).toEqual({
      sales: 40_00,
      visits: 2,
      averageTicket: 20_00,
      occupancy: 0.75,
      noShows: 1 / 3,
      newClients: 0,
      expenses: 15_00,
    });
    expect(report.methods).toEqual([
      { method: 'cash', amount: 20_00 },
      { method: 'transfer', amount: 20_00 },
      { method: 'card', amount: 0 },
    ]);
  });

  it('keeps the previous period apart, to compare with', () => {
    const report = buildReport(
      makeInput({
        payments: [makeSale(TODAY, 30_00), makeSale('2026-12-05', 20_00)],
      }),
    );

    expect(report.totals.sales).toBe(30_00);
    expect(report.previous.sales).toBe(20_00);
    expect(change(report.totals.sales, report.previous.sales)).toBe(0.5);
    expect(change(10, 0)).toBeNull();
  });

  it('counts a client as new in the period they were first written down', () => {
    const report = buildReport(
      makeInput({
        clients: [
          { id: 6, createdAt: instantAt('2026-10-01', 600, TZ) },
          { id: 7, createdAt: instantAt('2026-12-05', 600, TZ) },
          { id: 8, createdAt: instantAt(TODAY, 600, TZ) },
          { id: 9, createdAt: instantAt(TODAY, 700, TZ) },
        ],
      }),
    );

    expect(report.totals.newClients).toBe(2);
    expect(report.previous.newClients).toBe(1);
  });

  it('sums the takings of each of the last eight weeks', () => {
    const report = buildReport(
      makeInput({
        payments: [
          makeSale(TODAY, 10_00),
          makeSale('2026-12-06', 10_00),
          makeSale('2026-12-05', 25_00),
          makeSale('2026-10-18', 5_00),
          makeSale('2026-10-17', 99_00),
        ],
      }),
    );

    expect(report.weekly).toHaveLength(8);
    expect(report.weekly.at(-1)).toEqual({
      from: '2026-12-06',
      to: TODAY,
      sales: 20_00,
    });
    expect(report.weekly.at(-2)?.sales).toBe(25_00);
    expect(report.weekly[0]).toEqual({
      from: '2026-10-18',
      to: '2026-10-24',
      sales: 5_00,
    });
  });

  it('ranks what sells and who does it', () => {
    const report = buildReport(
      makeInput({
        appointments: [
          makeAppointment(TODAY, 9, { serviceId: 1, price: 10_00 }),
          makeAppointment(TODAY, 10, { serviceId: 2, price: 50_00 }),
          makeAppointment(TODAY, 11, { serviceId: 1, price: 10_00 }),
          makeAppointment(TODAY, 12, { serviceId: 2, status: 'no_show' }),
        ],
      }),
    );

    expect(report.services).toEqual([
      { serviceId: 2, visits: 1, sales: 50_00 },
      { serviceId: 1, visits: 2, sales: 20_00 },
    ]);
    expect(report.staff).toEqual([
      { staffId: 1, visits: 3, sales: 70_00, occupancy: 1 },
    ]);
  });

  it('shows which opening hours fill up, and leaves closed ones empty', () => {
    const report = buildReport(
      makeInput({
        appointments: [
          makeAppointment(TODAY, 9),
          makeAppointment(TODAY, 10, { status: 'cancelled' }),
        ],
      }),
    );
    const cell = (weekday: number, hour: number) =>
      report.heat.find((c) => c.weekday === weekday && c.hour === hour)?.share;

    expect(cell(6, 9)).toBe(1);
    expect(cell(6, 10)).toBe(0);
    expect(cell(1, 9)).toBeNull();
    expect(report.heat).toHaveLength(7 * 4);
    expect(new Set(report.heat.map((c) => c.hour))).toEqual(
      new Set([9, 10, 11, 12]),
    );
  });

  it('tells how many bookings the customers made by themselves', () => {
    const report = buildReport(
      makeInput({
        appointments: [
          makeAppointment(TODAY, 9, { source: 'online' }),
          makeAppointment(TODAY, 10, { source: 'online' }),
          makeAppointment(TODAY, 11),
          makeAppointment(TODAY, 12, { source: 'online', status: 'cancelled' }),
        ],
      }),
    );

    expect(report.online).toBeCloseTo(2 / 3);
  });
});

describe('buildReport on a real-sized business', () => {
  it('takes little time', async () => {
    const { buildSample } = await import('./sample/build');
    const asOf = new Date('2026-12-12T18:00:00Z');
    const timeZone = 'America/Argentina/Buenos_Aires';
    const sample = buildSample({
      type: 'salon',
      locale: 'es',
      asOf,
      timeZone,
      seed: 'size',
    });
    const started = performance.now();
    const report = buildReport({
      today: '2026-12-12',
      timeZone,
      days: 28,
      appointments: sample.appointments,
      clients: sample.clients,
      payments: sample.payments,
      shifts: sample.shifts,
    });

    expect(performance.now() - started).toBeLessThan(150);
    expect(report.totals.visits).toBeGreaterThan(300);
    expect(report.totals.occupancy).toBeGreaterThan(0.4);
    expect(report.totals.occupancy).toBeLessThan(0.95);
  });
});

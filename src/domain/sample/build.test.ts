import { describe, expect, it } from 'vitest';
import { openSlots } from '../availability';
import { addDays, dayOf, minutesOf, weekdayOf } from '../time';
import { BUSINESS_TYPES, LOCALES } from '../types';
import { buildSample, type SampleInput } from './build';

const TZ = 'America/Argentina/Buenos_Aires';

const makeInput = (changes: Partial<SampleInput> = {}): SampleInput => ({
  type: 'salon',
  locale: 'es',
  asOf: new Date('2026-12-12T18:00:00Z'), // Saturday, 15:00 in Buenos Aires
  timeZone: TZ,
  seed: 'test',
  ...changes,
});

const everyKind = BUSINESS_TYPES.flatMap((type) =>
  LOCALES.map((locale) => ({ type, locale })),
);

describe('buildSample', () => {
  it('gives the same business for the same input', () => {
    expect(buildSample(makeInput())).toEqual(buildSample(makeInput()));
  });

  it.each(everyKind)(
    'never books a professional twice at once ($type, $locale)',
    ({ type, locale }) => {
      const { appointments } = buildSample(makeInput({ type, locale }));
      const byStaff = Map.groupBy(
        appointments.filter(
          (a) => a.status !== 'cancelled' && a.status !== 'no_show',
        ),
        (a) => a.staffId,
      );

      for (const list of byStaff.values()) {
        const sorted = list.toSorted((a, b) => +a.startsAt - +b.startsAt);
        for (let i = 1; i < sorted.length; i += 1) {
          expect(+sorted[i].startsAt).toBeGreaterThanOrEqual(
            +sorted[i - 1].endsAt,
          );
        }
      }
    },
  );

  it.each(everyKind)(
    'books only during shifts, and only what each one does ($type, $locale)',
    ({ type, locale }) => {
      const { appointments, staff, shifts } = buildSample(
        makeInput({ type, locale }),
      );

      for (const a of appointments) {
        const start = minutesOf(a.startsAt, TZ);
        const end = start + (+a.endsAt - +a.startsAt) / 60_000;
        const weekday = weekdayOf(dayOf(a.startsAt, TZ));
        expect(
          shifts.some(
            (s) =>
              s.staffId === a.staffId &&
              s.weekday === weekday &&
              s.start <= start &&
              s.end >= end,
          ),
        ).toBe(true);
        expect(staff.find((s) => s.id === a.staffId)?.serviceIds).toContain(
          a.serviceId,
        );
      }
    },
  );

  it('leaves nothing finished in the future nor pending days ago', () => {
    const input = makeInput();
    const { appointments, payments } = buildSample(input);

    for (const a of appointments) {
      expect(+a.createdAt).toBeLessThanOrEqual(+input.asOf);
      if (a.status === 'done')
        expect(+a.endsAt).toBeLessThanOrEqual(+input.asOf);
      if (a.status === 'booked') {
        expect(+a.startsAt).toBeGreaterThan(+input.asOf - 30 * 60_000);
      }
    }
    for (const p of payments) expect(+p.at).toBeLessThanOrEqual(+input.asOf);
  });

  it('charges finished bookings, except a few that still owe', () => {
    const { appointments, payments } = buildSample(makeInput());
    const done = appointments.filter((a) => a.status === 'done');
    const charged = new Set(payments.map((p) => p.appointmentId));
    const owing = done.filter((a) => !charged.has(a.id));

    expect(owing.length).toBeGreaterThan(0);
    expect(owing.length / done.length).toBeLessThan(0.05);
    for (const p of payments.filter((x) => x.kind === 'sale')) {
      const a = appointments.find((x) => x.id === p.appointmentId);
      expect(a?.status).toBe('done');
      expect(p.amount).toBe(a?.price);
    }
  });

  it('numbers the bookings in the order they were taken', () => {
    const { appointments } = buildSample(makeInput());
    const byNumber = appointments.toSorted((a, b) => a.id - b.id);

    for (let i = 1; i < byNumber.length; i += 1) {
      expect(byNumber[i].id).toBe(byNumber[i - 1].id + 1);
      expect(+byNumber[i].createdAt).toBeGreaterThanOrEqual(
        +byNumber[i - 1].createdAt,
      );
    }
  });

  // Whatever the day and the hour, a visitor must find a working business.
  it.each([
    ['Sunday morning', '2026-12-13T12:00:00Z'],
    ['Monday at noon', '2026-12-14T15:00:00Z'],
    ['Wednesday near closing time', '2026-12-16T21:30:00Z'],
    ['Saturday at midnight', '2026-12-13T02:59:00Z'],
  ])('has people booked and times to spare on %s', (_, iso) => {
    for (const type of BUSINESS_TYPES) {
      const input = makeInput({ type, asOf: new Date(iso) });
      const { appointments, staff, services, shifts } = buildSample(input);
      const today = dayOf(input.asOf, TZ);
      const tomorrow = addDays(today, 1);
      const on = (day: string) =>
        appointments.filter((a) => dayOf(a.startsAt, TZ) === day);

      expect(on(today).length).toBeGreaterThanOrEqual(8);
      expect(on(tomorrow).length).toBeGreaterThanOrEqual(5);

      for (const service of services) {
        const free = [today, tomorrow].flatMap((day) =>
          openSlots({
            day,
            timeZone: TZ,
            minutes: service.minutes,
            staffIds: staff
              .filter((s) => s.serviceIds.includes(service.id))
              .map((s) => s.id),
            shifts,
            busy: appointments
              .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
              .map((a) => ({
                staffId: a.staffId,
                start: a.startsAt,
                end: a.endsAt,
              })),
            now: input.asOf,
          }),
        );
        expect(free.length, `${type}: ${service.name}`).toBeGreaterThan(0);
      }
    }
  });

  it('shows how many bookings the customers made by themselves', () => {
    const { appointments } = buildSample(makeInput());
    const online = appointments.filter((a) => a.source === 'online').length;

    expect(online / appointments.length).toBeGreaterThan(0.3);
    expect(online / appointments.length).toBeLessThan(0.7);
  });

  it('includes regulars who stopped coming', () => {
    const input = makeInput();
    const { clients, appointments } = buildSample(input);
    const today = dayOf(input.asOf, TZ);
    const lapsed = clients.filter((client) => {
      const visits = appointments.filter((a) => a.clientId === client.id);
      return (
        visits.length >= 3 &&
        visits.every((a) => dayOf(a.startsAt, TZ) < addDays(today, -40))
      );
    });

    expect(lapsed.length).toBeGreaterThanOrEqual(6);
  });

  it('uses phone numbers that cannot belong to anyone', () => {
    for (const locale of LOCALES) {
      for (const client of buildSample(makeInput({ locale })).clients) {
        expect(client.phone).toMatch(/555[- ]01\d\d$/);
      }
    }
  });
});

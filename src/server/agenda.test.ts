import { describe, expect, it } from 'vitest';
import { addDays, dayOf, weekdayOf } from '@/domain/time';
import { agendaDay, currentVersion, loadReport } from './agenda';
import { createBooking } from './bookings';
import { freeSlot, makeBusiness, NOW, TZ } from './testing/business';

const TODAY = dayOf(NOW, TZ);

describe('agendaDay', () => {
  it('shows each professional’s hours and the day’s bookings', async () => {
    const { db, id, sample } = await makeBusiness();
    const todays = sample.appointments.filter(
      (a) => dayOf(a.startsAt, TZ) === TODAY,
    );

    const agenda = await agendaDay(db, id, TODAY, NOW);

    expect(agenda.staff.map((s) => s.name)).toEqual(
      sample.staff.map((s) => s.name),
    );
    const working = sample.shifts.filter((s) => s.weekday === weekdayOf(TODAY));
    expect(agenda.staff.flatMap((s) => s.shifts)).toHaveLength(working.length);
    expect(agenda.open).toBe(Math.min(...working.map((s) => s.start)));
    expect(agenda.close).toBe(Math.max(...working.map((s) => s.end)));
    expect(agenda.appointments).toHaveLength(todays.length);
    expect(agenda.appointments[0]).toMatchObject({
      clientName: expect.any(String),
      serviceName: expect.any(String),
      owed: expect.any(Number),
    });
  });

  it('counts the bookings of the days around, for the day picker', async () => {
    const { db, id } = await makeBusiness();

    const agenda = await agendaDay(db, id, TODAY, NOW);

    expect(agenda.week).toHaveLength(7);
    expect(agenda.week.map((d) => d.day)).toContain(TODAY);
    expect(agenda.week.find((d) => d.day === TODAY)!.count).toBe(
      agenda.appointments.filter(
        (a) => a.status !== 'cancelled' && a.status !== 'no_show',
      ).length,
    );
  });

  it('moves the version with each change, so screens know to reload', async () => {
    const { db, id, sample } = await makeBusiness();
    const before = await currentVersion(db, id);

    await createBooking(
      db,
      id,
      {
        ...freeSlot(sample, addDays(TODAY, 2)),
        client: { name: 'Ana Prueba', phone: '(11) 4444-0000' },
        source: 'online',
      },
      NOW,
    );

    expect(await currentVersion(db, id)).toBe(before! + 1);
    expect(await currentVersion(db, crypto.randomUUID())).toBeNull();
  });
});

describe('loadReport', () => {
  it('reports on the business with the names of who and what', async () => {
    const { db, id, sample } = await makeBusiness();

    const { report, staff, services } = await loadReport(db, id, 28, NOW);

    expect(report.to).toBe(TODAY);
    expect(report.totals.visits).toBeGreaterThan(100);
    expect(report.weekly).toHaveLength(8);
    expect(staff.map((s) => s.name)).toEqual(sample.staff.map((s) => s.name));
    expect(services).toHaveLength(sample.services.length);
  });
});

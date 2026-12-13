import { and, eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { openSlots } from '@/domain/availability';
import { buildSample } from '@/domain/sample/build';
import { addDays, dayOf, instantAt } from '@/domain/time';
import {
  bookingContext,
  charge,
  createBooking,
  moveBooking,
  setStatus,
  type BookingRequest,
} from './bookings';
import * as t from './db/schema';
import { makeTestDb } from './db/testing';
import type { Db } from './db/types';
import { createWorkspace, findWorkspace, type NewWorkspace } from './workspace';

const TZ = 'America/Argentina/Buenos_Aires';
const NOW = new Date('2026-12-12T18:00:00Z'); // Saturday 15:00 there
const TODAY = dayOf(NOW, TZ);
const TOMORROW = addDays(TODAY, 1);

const sampleInput: NewWorkspace = {
  type: 'salon',
  locale: 'es',
  name: null,
  timeZone: TZ,
  seed: 'bookings',
  asOf: NOW,
  origin: null,
};
const sample = buildSample(sampleInput);

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const newBusiness = async () =>
  (await createWorkspace(db, sampleInput, NOW)).id;

/** A half hour tomorrow when the haircut can be booked with someone. */
function freeHaircut() {
  const haircut = sample.services[0];
  const slot = openSlots({
    day: TOMORROW,
    timeZone: TZ,
    minutes: haircut.minutes,
    staffIds: sample.staff
      .filter((s) => s.serviceIds.includes(haircut.id))
      .map((s) => s.id),
    shifts: sample.shifts,
    busy: sample.appointments
      .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
      .map((a) => ({ staffId: a.staffId, start: a.startsAt, end: a.endsAt })),
    now: NOW,
  })[0];
  return {
    serviceId: haircut.id,
    start: slot.start,
    staffId: slot.staffIds[0],
  };
}

const makeRequest = (changes: Partial<BookingRequest> = {}): BookingRequest => {
  const free = freeHaircut();
  return {
    serviceId: free.serviceId,
    staffId: free.staffId,
    day: TOMORROW,
    start: free.start,
    client: { name: 'Ana Prueba', phone: '(300) 555-0100' },
    source: 'online',
    ...changes,
  };
};

const appointment = async (workspaceId: string, id: number) =>
  (
    await db
      .select()
      .from(t.appointments)
      .where(
        and(
          eq(t.appointments.workspaceId, workspaceId),
          eq(t.appointments.id, id),
        ),
      )
  )[0];

describe('createBooking', () => {
  it('books a free time, numbers it and tells open screens', async () => {
    const id = await newBusiness();
    const before = (await findWorkspace(db, id, NOW))!;

    const result = await createBooking(db, id, makeRequest(), NOW);

    expect(result).toEqual({ ok: true, id: before.lastAppointment + 1 });
    const after = (await findWorkspace(db, id, NOW))!;
    expect(after.version).toBe(before.version + 1);
    expect(after.lastClient).toBe(before.lastClient + 1);
    const booked = await appointment(id, before.lastAppointment + 1);
    expect(booked).toMatchObject({
      status: 'booked',
      source: 'online',
      price: sample.services[0].price,
      startsAt: instantAt(TOMORROW, makeRequest().start, TZ),
    });
  });

  it('refuses a time someone else just took', async () => {
    const id = await newBusiness();
    await createBooking(db, id, makeRequest(), NOW);

    expect(await createBooking(db, id, makeRequest(), NOW)).toEqual({
      ok: false,
      reason: 'taken',
    });
  });

  it('finds the client by phone instead of creating a twin', async () => {
    const id = await newBusiness();
    const regular = sample.clients[0];
    const before = (await findWorkspace(db, id, NOW))!;

    const result = await createBooking(
      db,
      id,
      makeRequest({ client: { name: 'otro nombre', phone: regular.phone } }),
      NOW,
    );

    expect(result.ok).toBe(true);
    expect((await findWorkspace(db, id, NOW))!.lastClient).toBe(
      before.lastClient,
    );
    if (result.ok) {
      expect((await appointment(id, result.id)).clientId).toBe(regular.id);
    }
  });

  it('picks whoever is free when the customer has no preference', async () => {
    const id = await newBusiness();
    const result = await createBooking(
      db,
      id,
      makeRequest({ staffId: null }),
      NOW,
    );

    expect(result.ok).toBe(true);
  });

  it('keeps customers to the half hours, inside the opening hours, ahead of now', async () => {
    const id = await newBusiness();
    const request = makeRequest();

    expect(
      await createBooking(
        db,
        id,
        { ...request, start: request.start + 15 },
        NOW,
      ),
    ).toEqual({ ok: false, reason: 'unavailable' });
    expect(
      await createBooking(db, id, { ...request, start: 23 * 60 }, NOW),
    ).toEqual({ ok: false, reason: 'unavailable' });
    expect(
      await createBooking(db, id, { ...request, day: addDays(TODAY, -1) }, NOW),
    ).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('lets the front desk book at a quarter past', async () => {
    const id = await newBusiness();
    const request = makeRequest({ source: 'desk' });

    expect(
      (
        await createBooking(
          db,
          id,
          { ...request, start: request.start + 15 },
          NOW,
        )
      ).ok,
    ).toBe(true);
  });

  it('refuses a service that professional does not do', async () => {
    const id = await newBusiness();
    const nails = sample.services.find((s) => s.name === 'Manicura')!;
    const barber = sample.staff.find((s) => s.name === 'Martín')!;

    expect(
      await createBooking(
        db,
        id,
        makeRequest({ serviceId: nails.id, staffId: barber.id }),
        NOW,
      ),
    ).toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('after booking', () => {
  it('frees the time when the booking is cancelled', async () => {
    const id = await newBusiness();
    const first = await createBooking(db, id, makeRequest(), NOW);
    if (!first.ok) throw new Error('could not book');

    expect(await setStatus(db, id, first.id, 'cancelled')).toEqual({
      ok: true,
    });
    expect((await createBooking(db, id, makeRequest(), NOW)).ok).toBe(true);
  });

  it('allows only the next sensible step', async () => {
    const id = await newBusiness();
    const first = await createBooking(db, id, makeRequest(), NOW);
    if (!first.ok) throw new Error('could not book');

    expect(await setStatus(db, id, first.id, 'done')).toEqual({
      ok: false,
      reason: 'not_allowed',
    });
    expect((await setStatus(db, id, first.id, 'arrived')).ok).toBe(true);
    expect((await setStatus(db, id, first.id, 'booked')).ok).toBe(true);
  });

  it('moves a booking to another free time and person', async () => {
    const id = await newBusiness();
    const request = makeRequest();
    const first = await createBooking(db, id, request, NOW);
    if (!first.ok) throw new Error('could not book');

    expect(
      await moveBooking(
        db,
        id,
        first.id,
        {
          day: request.day,
          start: request.start + 30,
          staffId: request.staffId!,
        },
        NOW,
      ),
    ).toEqual({ ok: true });
    expect((await appointment(id, first.id)).startsAt).toEqual(
      instantAt(request.day, request.start + 30, TZ),
    );
  });

  it('charges a visit, in parts if needed, and never more than its price', async () => {
    const id = await newBusiness();
    const first = await createBooking(db, id, makeRequest(), NOW);
    if (!first.ok) throw new Error('could not book');
    const price = sample.services[0].price;

    expect(
      await charge(
        db,
        id,
        first.id,
        { amount: price - 500, method: 'cash' },
        NOW,
      ),
    ).toEqual({ ok: true, owed: 500 });
    expect((await appointment(id, first.id)).status).toBe('done');
    expect(
      await charge(db, id, first.id, { amount: 501, method: 'card' }, NOW),
    ).toEqual({ ok: false, reason: 'too_much' });
    expect(
      await charge(db, id, first.id, { amount: 500, method: 'card' }, NOW),
    ).toEqual({ ok: true, owed: 0 });
  });
});

describe('bookingContext', () => {
  it('gives the customer page what it needs to offer times', async () => {
    const id = await newBusiness();
    const context = await bookingContext(db, id, NOW);

    expect(context.services).toHaveLength(sample.services.length);
    expect(context.services[0].staffIds.length).toBeGreaterThan(0);
    expect(context.busy.length).toBeGreaterThan(10);
    expect(context.busy.every((b) => b.end > NOW.toISOString())).toBe(true);
    expect(context.days).toHaveLength(14);
  });
});

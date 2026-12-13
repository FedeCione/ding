import { describe, expect, it } from 'vitest';
import { CASH_FLOAT } from '@/domain/sample/build';
import { dayOf } from '@/domain/time';
import { charge, createBooking, setStatus } from './bookings';
import { addExpense, cashDay, closeDay, pastClosings } from './cash';
import { freeSlot, makeBusiness, NOW, TZ } from './testing/business';

const TODAY = dayOf(NOW, TZ);

describe('cashDay', () => {
  it('adds up the day by method, and what the drawer should hold', async () => {
    const { db, id, sample } = await makeBusiness();
    const today = sample.payments.filter((p) => dayOf(p.at, TZ) === TODAY);
    const total = (kind: string, method?: string) =>
      today
        .filter((p) => p.kind === kind && (!method || p.method === method))
        .reduce((sum, p) => sum + p.amount, 0);

    const cash = await cashDay(db, id, TODAY, NOW);

    expect(cash.opening).toBe(CASH_FLOAT);
    expect(cash.sales).toEqual([
      { method: 'cash', amount: total('sale', 'cash') },
      { method: 'transfer', amount: total('sale', 'transfer') },
      { method: 'card', amount: total('sale', 'card') },
    ]);
    expect(cash.expected).toBe(
      CASH_FLOAT + total('sale', 'cash') - total('expense', 'cash'),
    );
    expect(cash.movements).toHaveLength(today.length);
    expect(cash.closing).toBeNull();
  });

  it('lists the visits still to charge, oldest first', async () => {
    const { db, id, sample } = await makeBusiness();
    const owing = sample.appointments.filter(
      (a) =>
        a.status === 'done' &&
        !sample.payments.some((p) => p.appointmentId === a.id),
    );

    const cash = await cashDay(db, id, TODAY, NOW);

    expect(cash.toCharge.map((c) => c.id)).toEqual(
      expect.arrayContaining(owing.map((a) => a.id)),
    );
    const starts = cash.toCharge.map((c) => c.startsAt);
    expect(starts).toEqual(starts.toSorted());
    expect(cash.toCharge[0]).toMatchObject({
      clientName: expect.any(String),
      serviceName: expect.any(String),
      owed: expect.any(Number),
    });
  });

  it('moves a visit from "to charge" into the takings once paid', async () => {
    const { db, id, sample } = await makeBusiness();
    const free = freeSlot(sample, TODAY);
    const booked = await createBooking(
      db,
      id,
      {
        ...free,
        client: { name: 'Ana Prueba', phone: '(11) 4444-0000' },
        source: 'desk',
      },
      NOW,
    );
    if (!booked.ok) throw new Error('could not book');
    await setStatus(db, id, booked.id, 'arrived');
    const before = await cashDay(db, id, TODAY, NOW);

    expect(before.toCharge.map((c) => c.id)).toContain(booked.id);
    const price = sample.services[0].price;
    await charge(db, id, booked.id, { amount: price, method: 'cash' }, NOW);
    const after = await cashDay(db, id, TODAY, NOW);

    expect(after.toCharge.map((c) => c.id)).not.toContain(booked.id);
    expect(after.expected).toBe(before.expected + price);
  });
});

describe('expenses and closing', () => {
  it('takes cash expenses out of the drawer, and not the others', async () => {
    const { db, id } = await makeBusiness();
    const before = await cashDay(db, id, TODAY, NOW);

    expect(
      await addExpense(
        db,
        id,
        { concept: 'Café', amount: 12_00, method: 'cash' },
        NOW,
      ),
    ).toEqual({ ok: true });
    await addExpense(
      db,
      id,
      { concept: 'Luz', amount: 90_00, method: 'transfer' },
      NOW,
    );
    const after = await cashDay(db, id, TODAY, NOW);

    expect(after.expected).toBe(before.expected - 12_00);
    expect(after.expenses).toBe(before.expenses + 102_00);
  });

  it('closes the day once, and keeps the difference', async () => {
    const { db, id } = await makeBusiness();
    const { expected } = await cashDay(db, id, TODAY, NOW);

    expect(await closeDay(db, id, expected - 3_00, NOW)).toEqual({
      ok: true,
      difference: -3_00,
    });
    expect(await closeDay(db, id, expected, NOW)).toEqual({
      ok: false,
      reason: 'not_allowed',
    });
    expect((await cashDay(db, id, TODAY, NOW)).closing).toMatchObject({
      counted: expected - 3_00,
      expected,
    });
  });

  it('shows the owner the closings of the last days, the latest first', async () => {
    const { db, id, sample } = await makeBusiness();

    const closings = await pastClosings(db, id, 14);

    expect(closings).toHaveLength(14);
    expect(closings[0].day > closings[1].day).toBe(true);
    const off = sample.closings.filter((c) => c.counted !== c.expected).length;
    expect(off).toBeGreaterThan(0);
    expect(closings[0]).toEqual({
      day: expect.any(String),
      expected: expect.any(Number),
      counted: expect.any(Number),
      difference: expect.any(Number),
    });
  });
});

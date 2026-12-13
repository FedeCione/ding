import { describe, expect, it } from 'vitest';
import { createBooking } from './bookings';
import {
  addFollowUp,
  clientDetail,
  listClients,
  updateClient,
} from './clients';
import { freeSlot, makeBusiness, NOW } from './testing/business';

describe('listClients', () => {
  it('lists everyone, the latest visits first, with what they spent', async () => {
    const { db, id, sample } = await makeBusiness();

    const list = await listClients(db, id, { query: '', filter: 'all' }, NOW);

    expect(list.total).toBe(sample.clients.length);
    expect(list.rows.length).toBeLessThanOrEqual(50);
    const days = list.rows.map((r) => r.lastVisit ?? '');
    expect(days).toEqual(days.toSorted().reverse());
    expect(list.rows[0].visits).toBeGreaterThan(0);
    expect(list.rows[0].spent).toBeGreaterThan(0);
  });

  it('finds clients by name or by phone, ignoring accents and symbols', async () => {
    const { db, id, sample } = await makeBusiness();
    const someone = sample.clients[3];
    const digits = someone.phone.replace(/\D/g, '').slice(-4);

    const byName = await listClients(
      db,
      id,
      { query: someone.name.split(' ')[0].toUpperCase(), filter: 'all' },
      NOW,
    );
    const byPhone = await listClients(
      db,
      id,
      { query: digits, filter: 'all' },
      NOW,
    );

    expect(byName.rows.map((r) => r.id)).toContain(someone.id);
    expect(byPhone.rows.map((r) => r.id)).toContain(someone.id);
    expect(byPhone.total).toBeLessThan(sample.clients.length);
  });

  it('puts the lapsed regulars worth most first, to win them back', async () => {
    const { db, id } = await makeBusiness();

    const list = await listClients(
      db,
      id,
      { query: '', filter: 'lapsed' },
      NOW,
    );

    expect(list.counts.lapsed).toBeGreaterThanOrEqual(6);
    expect(list.rows.every((r) => r.standing.kind === 'lapsed')).toBe(true);
    const spent = list.rows.map((r) => r.spent);
    expect(spent).toEqual(spent.toSorted((a, b) => b - a));
  });
});

describe('a client’s card', () => {
  it('shows the history, what is owed and the notes', async () => {
    const { db, id, sample } = await makeBusiness();
    const owing = sample.appointments.find(
      (a) =>
        a.status === 'done' &&
        !sample.payments.some((p) => p.appointmentId === a.id),
    )!;

    const card = await clientDetail(db, id, owing.clientId, NOW);

    const starts = card!.history.map((visit) => visit.startsAt);
    expect(starts.length).toBeGreaterThan(0);
    expect(starts).toEqual(starts.toSorted().reverse());
    expect(card!.owed).toBeGreaterThanOrEqual(owing.price);
  });

  it('keeps what the front desk did to bring a client back', async () => {
    const { db, id, sample } = await makeBusiness();
    const client = sample.clients[0];

    expect(
      await addFollowUp(db, id, client.id, 'Le escribí por WhatsApp', NOW),
    ).toEqual({ ok: true });
    const list = await listClients(
      db,
      id,
      { query: client.phone, filter: 'all' },
      NOW,
    );
    const card = await clientDetail(db, id, client.id, NOW);

    expect(card?.followUps[0].note).toBe('Le escribí por WhatsApp');
    expect(list.rows.find((r) => r.id === client.id)?.contactedAt).toBe(
      NOW.toISOString(),
    );
  });

  it('saves changes to a client, and refuses a phone that is someone else’s', async () => {
    const { db, id, sample } = await makeBusiness();
    const [first, second] = sample.clients;

    expect(
      await updateClient(
        db,
        id,
        first.id,
        { name: 'Ana Nueva', phone: '(11) 5555-0000', note: 'Alérgica' },
        NOW,
      ),
    ).toEqual({ ok: true });
    expect(
      await updateClient(
        db,
        id,
        first.id,
        { name: 'Ana Nueva', phone: second.phone, note: '' },
        NOW,
      ),
    ).toEqual({ ok: false, reason: 'taken' });
    expect((await clientDetail(db, id, first.id, NOW))?.client).toMatchObject({
      name: 'Ana Nueva',
      note: 'Alérgica',
    });
  });

  it('counts a client booked online as booked, not lapsed', async () => {
    const { db, id, sample } = await makeBusiness();
    const lapsed = (
      await listClients(db, id, { query: '', filter: 'lapsed' }, NOW)
    ).rows[0];
    const free = freeSlot(sample, '2026-12-15');

    const booked = await createBooking(
      db,
      id,
      {
        ...free,
        client: { id: lapsed.id, name: lapsed.name, phone: lapsed.phone },
        source: 'online',
      },
      NOW,
    );

    expect(booked.ok).toBe(true);
    const card = await clientDetail(db, id, lapsed.id, NOW);
    expect(card?.standing.kind).toBe('booked');
    expect(card?.nextBooking).toBe('2026-12-15');
  });
});

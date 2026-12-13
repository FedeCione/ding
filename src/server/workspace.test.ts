import { count, eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildSample } from '@/domain/sample/build';
import * as t from './db/schema';
import { makeTestDb } from './db/testing';
import type { Db } from './db/types';
import {
  createWorkspace,
  findWorkspace,
  purgeExpired,
  recentlyCreatedBy,
  type NewWorkspace,
} from './workspace';

const NOW = new Date('2026-12-12T18:00:00Z');

const makeNew = (changes: Partial<NewWorkspace> = {}): NewWorkspace => ({
  type: 'salon',
  locale: 'es',
  name: null,
  timeZone: 'America/Argentina/Buenos_Aires',
  seed: 'timbre',
  asOf: NOW,
  origin: 'abc',
  ...changes,
});

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe('createWorkspace', () => {
  it('stores the same business the landing page showed', async () => {
    const input = makeNew();
    const { id } = await createWorkspace(db, input, NOW);
    const sample = buildSample(input);
    const rows = (table: typeof t.appointments | typeof t.clients) =>
      db.select({ n: count() }).from(table).where(eq(table.workspaceId, id));

    expect((await rows(t.appointments))[0].n).toBe(sample.appointments.length);
    expect((await rows(t.clients))[0].n).toBe(sample.clients.length);
    const workspace = await findWorkspace(db, id, NOW);
    expect(workspace).toMatchObject({
      name: 'Estudio Brisa',
      currency: '$',
      lastAppointment: sample.appointments.at(-1)!.id,
    });
  });

  it('takes the name of the visitor’s business when there is one', async () => {
    const { id } = await createWorkspace(
      db,
      makeNew({ name: 'Peluquería Lola', timeZone: 'Europe/Madrid' }),
      NOW,
    );

    expect(await findWorkspace(db, id, NOW)).toMatchObject({
      name: 'Peluquería Lola',
      currency: '€',
    });
  });

  it('gives every business its own unguessable booking link', async () => {
    const a = await createWorkspace(db, makeNew(), NOW);
    const b = await createWorkspace(db, makeNew(), NOW);

    expect(a.slug).not.toBe(b.slug);
    expect(a.slug).toMatch(/^[a-z0-9]{10}$/);
  });
});

describe('the database itself', () => {
  it('refuses two live bookings of one professional at the same time', async () => {
    const { id } = await createWorkspace(db, makeNew({ seed: 'overlap' }), NOW);
    const [taken] = await db
      .select()
      .from(t.appointments)
      .where(
        sql`${t.appointments.workspaceId} = ${id} and ${t.appointments.status} = 'booked'`,
      )
      .limit(1);

    await expect(
      db.insert(t.appointments).values({ ...taken, id: 99_999 }),
    ).rejects.toThrow();
    await expect(
      db
        .insert(t.appointments)
        .values({ ...taken, id: 99_998, status: 'cancelled' }),
    ).resolves.toBeDefined();
  });
});

describe('expiry and limits', () => {
  it('forgets expired businesses with everything in them', async () => {
    const { id } = await createWorkspace(db, makeNew({ seed: 'old' }), NOW);
    const later = new Date(+NOW + 4 * 24 * 60 * 60_000);

    expect(await findWorkspace(db, id, later)).toBeNull();
    await purgeExpired(db, later);
    const left = await db
      .select({ n: count() })
      .from(t.appointments)
      .where(eq(t.appointments.workspaceId, id));
    expect(left[0].n).toBe(0);
  });

  it('counts the businesses one visitor created lately', async () => {
    await createWorkspace(db, makeNew({ origin: 'someone' }), NOW);
    await createWorkspace(db, makeNew({ origin: 'someone' }), NOW);

    expect(
      await recentlyCreatedBy(db, 'someone', new Date(+NOW - 60 * 60_000)),
    ).toBe(2);
  });
});

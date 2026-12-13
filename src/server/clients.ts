import { and, asc, desc, eq, max, ne, sql } from 'drizzle-orm';
import { standingOf, type Standing } from '@/domain/standing';
import { dayOf, type Day } from '@/domain/time';
import type { AppointmentStatus } from '@/domain/types';
import type { Refusal, Result } from './bookings';
import * as t from './db/schema';
import type { Db } from './db/types';
import { bumpVersion } from './workspace';

export type ClientFilter = 'all' | 'lapsed' | 'new';

export interface ClientRow {
  id: number;
  name: string;
  phone: string;
  visits: number;
  spent: number;
  lastVisit: Day | null;
  nextBooking: Day | null;
  standing: Standing;
  /** When the front desk last reached out, as an ISO string. */
  contactedAt: string | null;
}

const PAGE = 50;
const refuse = (reason: Refusal) => ({ ok: false, reason }) as const;

/** Lowercase, without accents, for searching. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
const digits = (text: string) => text.replace(/\D/g, '');

async function timeZoneOf(db: Db, workspaceId: string) {
  const [row] = await db
    .select({ timeZone: t.workspaces.timeZone })
    .from(t.workspaces)
    .where(eq(t.workspaces.id, workspaceId));
  return row?.timeZone ?? null;
}

/** Every client with their visits, money and standing, computed once. */
export async function allClients(db: Db, workspaceId: string, now: Date) {
  const timeZone = await timeZoneOf(db, workspaceId);
  if (!timeZone) return [];
  const today = dayOf(now, timeZone);

  const [clients, appointments, paid, contacted] = await Promise.all([
    db
      .select({
        id: t.clients.id,
        name: t.clients.name,
        phone: t.clients.phone,
        createdAt: t.clients.createdAt,
      })
      .from(t.clients)
      .where(eq(t.clients.workspaceId, workspaceId)),
    db
      .select({
        clientId: t.appointments.clientId,
        startsAt: t.appointments.startsAt,
        status: t.appointments.status,
      })
      .from(t.appointments)
      .where(eq(t.appointments.workspaceId, workspaceId))
      .orderBy(asc(t.appointments.startsAt)),
    db
      .select({
        clientId: t.appointments.clientId,
        amount: sql<number>`sum(${t.payments.amount})`.mapWith(Number),
      })
      .from(t.payments)
      .innerJoin(
        t.appointments,
        and(
          eq(t.appointments.workspaceId, t.payments.workspaceId),
          eq(t.appointments.id, t.payments.appointmentId),
        ),
      )
      .where(eq(t.payments.workspaceId, workspaceId))
      .groupBy(t.appointments.clientId),
    db
      .select({ clientId: t.followUps.clientId, at: max(t.followUps.at) })
      .from(t.followUps)
      .where(eq(t.followUps.workspaceId, workspaceId))
      .groupBy(t.followUps.clientId),
  ]);

  const visits = new Map<number, Day[]>();
  const next = new Map<number, Day>();
  for (const a of appointments) {
    if (a.status === 'done') {
      const list = visits.get(a.clientId) ?? [];
      list.push(dayOf(a.startsAt, timeZone));
      visits.set(a.clientId, list);
    } else if (
      a.status === 'booked' &&
      a.startsAt >= now &&
      !next.has(a.clientId)
    ) {
      next.set(a.clientId, dayOf(a.startsAt, timeZone));
    }
  }
  const spent = new Map(paid.map((p) => [p.clientId, p.amount]));
  const lastContact = new Map(contacted.map((c) => [c.clientId, c.at]));

  return clients.map((client) => {
    const days = visits.get(client.id) ?? [];
    const nextBooking = next.get(client.id) ?? null;
    return {
      id: client.id,
      name: client.name,
      phone: client.phone,
      createdAt: client.createdAt,
      visits: days.length,
      spent: spent.get(client.id) ?? 0,
      lastVisit: days.at(-1) ?? null,
      nextBooking,
      standing: standingOf(days, { today, nextBooking }),
      contactedAt: lastContact.get(client.id)?.toISOString() ?? null,
    };
  });
}

export async function listClients(
  db: Db,
  workspaceId: string,
  { query, filter }: { query: string; filter: ClientFilter },
  now: Date,
): Promise<{
  rows: ClientRow[];
  total: number;
  counts: Record<ClientFilter, number>;
}> {
  const everyone = await allClients(db, workspaceId, now);
  const counts = {
    all: everyone.length,
    lapsed: everyone.filter((c) => c.standing.kind === 'lapsed').length,
    new: everyone.filter((c) => c.standing.kind === 'new').length,
  };

  const wanted = plain(query.trim());
  const number = digits(query);
  const byPhone = number.length >= 3 && !/\p{L}/u.test(query);
  const matching = everyone.filter((c) => {
    if (filter !== 'all' && c.standing.kind !== filter) return false;
    if (!wanted) return true;
    return byPhone
      ? digits(c.phone).includes(number)
      : plain(c.name).includes(wanted);
  });

  const sorted =
    filter === 'lapsed'
      ? matching.toSorted((a, b) => b.spent - a.spent)
      : filter === 'new'
        ? matching.toSorted((a, b) => +b.createdAt - +a.createdAt)
        : matching.toSorted(
            (a, b) =>
              (b.lastVisit ?? '').localeCompare(a.lastVisit ?? '') ||
              b.id - a.id,
          );

  return {
    rows: sorted.slice(0, PAGE).map(({ createdAt: _, ...row }) => row),
    total: matching.length,
    counts,
  };
}

export interface ClientCard {
  client: { id: number; name: string; phone: string; note: string };
  standing: Standing;
  nextBooking: Day | null;
  owed: number;
  history: {
    id: number;
    startsAt: string;
    status: AppointmentStatus;
    serviceName: string;
    staffName: string;
    price: number;
    paid: number;
  }[];
  followUps: { note: string; at: string }[];
}

export async function clientDetail(
  db: Db,
  workspaceId: string,
  clientId: number,
  now: Date,
): Promise<ClientCard | null> {
  const timeZone = await timeZoneOf(db, workspaceId);
  const [client] = await db
    .select({
      id: t.clients.id,
      name: t.clients.name,
      phone: t.clients.phone,
      note: t.clients.note,
    })
    .from(t.clients)
    .where(
      and(eq(t.clients.workspaceId, workspaceId), eq(t.clients.id, clientId)),
    );
  if (!client || !timeZone) return null;

  const [history, followUps] = await Promise.all([
    db
      .select({
        id: t.appointments.id,
        startsAt: t.appointments.startsAt,
        status: t.appointments.status,
        serviceName: t.services.name,
        staffName: t.staff.name,
        price: t.appointments.price,
        paid: sql<number>`coalesce((
          select sum(${t.payments.amount}) from ${t.payments}
          where ${t.payments.workspaceId} = ${t.appointments.workspaceId}
            and ${t.payments.appointmentId} = ${t.appointments.id}
        ), 0)`.mapWith(Number),
      })
      .from(t.appointments)
      .innerJoin(
        t.services,
        and(
          eq(t.services.workspaceId, t.appointments.workspaceId),
          eq(t.services.id, t.appointments.serviceId),
        ),
      )
      .innerJoin(
        t.staff,
        and(
          eq(t.staff.workspaceId, t.appointments.workspaceId),
          eq(t.staff.id, t.appointments.staffId),
        ),
      )
      .where(
        and(
          eq(t.appointments.workspaceId, workspaceId),
          eq(t.appointments.clientId, clientId),
        ),
      )
      .orderBy(desc(t.appointments.startsAt)),
    db
      .select({ note: t.followUps.note, at: t.followUps.at })
      .from(t.followUps)
      .where(
        and(
          eq(t.followUps.workspaceId, workspaceId),
          eq(t.followUps.clientId, clientId),
        ),
      )
      .orderBy(desc(t.followUps.at), desc(t.followUps.id)),
  ]);

  const visits = history
    .filter((a) => a.status === 'done')
    .map((a) => dayOf(a.startsAt, timeZone))
    .reverse();
  const upcoming = history
    .filter((a) => a.status === 'booked' && a.startsAt >= now)
    .at(-1);
  const nextBooking = upcoming ? dayOf(upcoming.startsAt, timeZone) : null;

  return {
    client,
    standing: standingOf(visits, { today: dayOf(now, timeZone), nextBooking }),
    nextBooking,
    owed: history
      .filter((a) => a.status === 'done' || a.status === 'arrived')
      .reduce((sum, a) => sum + Math.max(0, a.price - a.paid), 0),
    history: history.map((a) => ({ ...a, startsAt: a.startsAt.toISOString() })),
    followUps: followUps.map((f) => ({ note: f.note, at: f.at.toISOString() })),
  };
}

export async function addFollowUp(
  db: Db,
  workspaceId: string,
  clientId: number,
  note: string,
  now: Date,
): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await bumpVersion(tx, workspaceId))) return refuse('not_found');
    const [client] = await tx
      .select({ id: t.clients.id })
      .from(t.clients)
      .where(
        and(eq(t.clients.workspaceId, workspaceId), eq(t.clients.id, clientId)),
      );
    if (!client) return refuse('not_found');
    await tx
      .insert(t.followUps)
      .values({ workspaceId, clientId, note: note.trim(), at: now });
    return { ok: true } as const;
  });
}

export async function updateClient(
  db: Db,
  workspaceId: string,
  clientId: number,
  changes: { name: string; phone: string; note: string },
  _now: Date,
): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await bumpVersion(tx, workspaceId))) return refuse('not_found');
    const [twin] = await tx
      .select({ id: t.clients.id })
      .from(t.clients)
      .where(
        and(
          eq(t.clients.workspaceId, workspaceId),
          ne(t.clients.id, clientId),
          sql`regexp_replace(${t.clients.phone}, '\\D', '', 'g') = ${digits(changes.phone)}`,
        ),
      )
      .limit(1);
    if (twin) return refuse('taken');
    const updated = await tx
      .update(t.clients)
      .set({
        name: changes.name.trim(),
        phone: changes.phone.trim(),
        note: changes.note.trim(),
      })
      .where(
        and(eq(t.clients.workspaceId, workspaceId), eq(t.clients.id, clientId)),
      )
      .returning({ id: t.clients.id });
    return updated.length ? ({ ok: true } as const) : refuse('not_found');
  });
}

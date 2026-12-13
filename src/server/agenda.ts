import { and, asc, desc, eq, gte, lt, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { buildReport, type Report } from '@/domain/report';
import {
  addDays,
  dayOf,
  instantAt,
  weekdayOf,
  type Day,
  type Minutes,
} from '@/domain/time';
import {
  FREES_THE_TIME,
  type AppointmentStatus,
  type Paper,
  type Source,
} from '@/domain/types';
import * as t from './db/schema';
import type { Db } from './db/types';

export interface AgendaAppointment {
  id: number;
  staffId: number;
  clientId: number;
  clientName: string;
  clientPhone: string;
  serviceId: number;
  serviceName: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  source: Source;
  price: number;
  owed: number;
  createdAt: string;
}

export interface AgendaDay {
  day: Day;
  version: number;
  /** Earliest opening and latest closing of anyone that day. */
  open: Minutes;
  close: Minutes;
  staff: {
    id: number;
    name: string;
    title: string;
    paper: Paper;
    shifts: { start: Minutes; end: Minutes }[];
  }[];
  appointments: AgendaAppointment[];
  /** Live bookings per day, Monday to Sunday of that week. */
  week: { day: Day; count: number }[];
}

const paidFor = sql<number>`coalesce((
  select sum(${t.payments.amount}) from ${t.payments}
  where ${t.payments.workspaceId} = ${t.appointments.workspaceId}
    and ${t.payments.appointmentId} = ${t.appointments.id}
), 0)`.mapWith(Number);

export async function currentVersion(
  db: Db,
  workspaceId: string,
): Promise<number | null> {
  const [row] = await db
    .select({ version: t.workspaces.version })
    .from(t.workspaces)
    .where(eq(t.workspaces.id, workspaceId));
  return row?.version ?? null;
}

export async function agendaDay(
  db: Db,
  workspaceId: string,
  day: Day,
  _now: Date,
): Promise<AgendaDay> {
  const [business] = await db
    .select({ timeZone: t.workspaces.timeZone, version: t.workspaces.version })
    .from(t.workspaces)
    .where(eq(t.workspaces.id, workspaceId));
  const { timeZone } = business;
  const monday = addDays(day, -((weekdayOf(day) + 6) % 7));

  const [staff, shifts, appointments, around] = await Promise.all([
    db
      .select({
        id: t.staff.id,
        name: t.staff.name,
        title: t.staff.title,
        paper: t.staff.paper,
      })
      .from(t.staff)
      .where(eq(t.staff.workspaceId, workspaceId))
      .orderBy(asc(t.staff.id)),
    db
      .select({
        staffId: t.shifts.staffId,
        start: t.shifts.start,
        end: t.shifts.end,
      })
      .from(t.shifts)
      .where(
        and(
          eq(t.shifts.workspaceId, workspaceId),
          eq(t.shifts.weekday, weekdayOf(day)),
        ),
      )
      .orderBy(asc(t.shifts.start)),
    db
      .select({
        id: t.appointments.id,
        staffId: t.appointments.staffId,
        clientId: t.appointments.clientId,
        clientName: t.clients.name,
        clientPhone: t.clients.phone,
        serviceId: t.appointments.serviceId,
        serviceName: t.services.name,
        startsAt: t.appointments.startsAt,
        endsAt: t.appointments.endsAt,
        status: t.appointments.status,
        source: t.appointments.source,
        price: t.appointments.price,
        paid: paidFor,
        createdAt: t.appointments.createdAt,
      })
      .from(t.appointments)
      .innerJoin(
        t.clients,
        and(
          eq(t.clients.workspaceId, t.appointments.workspaceId),
          eq(t.clients.id, t.appointments.clientId),
        ),
      )
      .innerJoin(
        t.services,
        and(
          eq(t.services.workspaceId, t.appointments.workspaceId),
          eq(t.services.id, t.appointments.serviceId),
        ),
      )
      .where(
        and(
          eq(t.appointments.workspaceId, workspaceId),
          gte(t.appointments.startsAt, instantAt(day, 0, timeZone)),
          lt(t.appointments.startsAt, instantAt(addDays(day, 1), 0, timeZone)),
        ),
      )
      .orderBy(asc(t.appointments.startsAt)),
    db
      .select({
        startsAt: t.appointments.startsAt,
        status: t.appointments.status,
      })
      .from(t.appointments)
      .where(
        and(
          eq(t.appointments.workspaceId, workspaceId),
          gte(t.appointments.startsAt, instantAt(monday, 0, timeZone)),
          lt(
            t.appointments.startsAt,
            instantAt(addDays(monday, 7), 0, timeZone),
          ),
        ),
      ),
  ]);

  const live = around.filter((a) => !FREES_THE_TIME.includes(a.status));
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return {
      day: date,
      count: live.filter((a) => dayOf(a.startsAt, timeZone) === date).length,
    };
  });

  return {
    day,
    version: business.version,
    open: shifts.length ? Math.min(...shifts.map((s) => s.start)) : 9 * 60,
    close: shifts.length ? Math.max(...shifts.map((s) => s.end)) : 18 * 60,
    staff: staff.map((person) => ({
      ...person,
      shifts: shifts
        .filter((s) => s.staffId === person.id)
        .map(({ start, end }) => ({ start, end })),
    })),
    appointments: appointments.map(({ paid, ...a }) => ({
      ...a,
      startsAt: a.startsAt.toISOString(),
      endsAt: a.endsAt.toISOString(),
      createdAt: a.createdAt.toISOString(),
      owed: a.status === 'done' || a.status === 'arrived' ? a.price - paid : 0,
    })),
    week,
  };
}

export async function loadReport(
  db: Db,
  workspaceId: string,
  days: number,
  now: Date,
): Promise<{
  report: Report;
  staff: { id: number; name: string; paper: Paper }[];
  services: { id: number; name: string }[];
}> {
  const [business] = await db
    .select({ timeZone: t.workspaces.timeZone })
    .from(t.workspaces)
    .where(eq(t.workspaces.id, workspaceId));
  const where = (table: { workspaceId: AnyPgColumn }) =>
    eq(table.workspaceId, workspaceId);

  const [appointments, clients, payments, shifts, staff, services] =
    await Promise.all([
      db
        .select({
          id: t.appointments.id,
          clientId: t.appointments.clientId,
          staffId: t.appointments.staffId,
          serviceId: t.appointments.serviceId,
          startsAt: t.appointments.startsAt,
          endsAt: t.appointments.endsAt,
          status: t.appointments.status,
          source: t.appointments.source,
          price: t.appointments.price,
        })
        .from(t.appointments)
        .where(and(where(t.appointments), lt(t.appointments.startsAt, now))),
      db
        .select({ id: t.clients.id, createdAt: t.clients.createdAt })
        .from(t.clients)
        .where(where(t.clients)),
      db
        .select({
          kind: t.payments.kind,
          amount: t.payments.amount,
          method: t.payments.method,
          at: t.payments.at,
        })
        .from(t.payments)
        .where(where(t.payments)),
      db
        .select({
          staffId: t.shifts.staffId,
          weekday: t.shifts.weekday,
          start: t.shifts.start,
          end: t.shifts.end,
        })
        .from(t.shifts)
        .where(where(t.shifts)),
      db
        .select({ id: t.staff.id, name: t.staff.name, paper: t.staff.paper })
        .from(t.staff)
        .where(where(t.staff))
        .orderBy(asc(t.staff.id)),
      db
        .select({ id: t.services.id, name: t.services.name })
        .from(t.services)
        .where(where(t.services))
        .orderBy(asc(t.services.id)),
    ]);

  return {
    report: buildReport({
      today: dayOf(now, business.timeZone),
      timeZone: business.timeZone,
      days,
      appointments,
      clients,
      payments,
      shifts,
    }),
    staff,
    services,
  };
}

export interface LatestOnline {
  id: number;
  clientName: string;
  serviceName: string;
  startsAt: string;
  createdAt: string;
}

/** The last booking a customer made online, to ring the bell for it. */
export async function latestOnline(
  db: Db,
  workspaceId: string,
): Promise<LatestOnline | null> {
  const [row] = await db
    .select({
      id: t.appointments.id,
      clientName: t.clients.name,
      serviceName: t.services.name,
      startsAt: t.appointments.startsAt,
      createdAt: t.appointments.createdAt,
    })
    .from(t.appointments)
    .innerJoin(
      t.clients,
      and(
        eq(t.clients.workspaceId, t.appointments.workspaceId),
        eq(t.clients.id, t.appointments.clientId),
      ),
    )
    .innerJoin(
      t.services,
      and(
        eq(t.services.workspaceId, t.appointments.workspaceId),
        eq(t.services.id, t.appointments.serviceId),
      ),
    )
    .where(
      and(
        eq(t.appointments.workspaceId, workspaceId),
        eq(t.appointments.source, 'online'),
      ),
    )
    .orderBy(desc(t.appointments.createdAt), desc(t.appointments.id))
    .limit(1);
  return row
    ? {
        ...row,
        startsAt: row.startsAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
      }
    : null;
}

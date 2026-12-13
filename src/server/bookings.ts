import {
  and,
  asc,
  eq,
  gt,
  inArray,
  lt,
  notInArray,
  sql,
  sum,
} from 'drizzle-orm';
import { openSlots, type Busy, type Shift } from '@/domain/availability';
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
  type PaymentMethod,
  type Source,
} from '@/domain/types';
import * as t from './db/schema';
import type { Db } from './db/types';
import { bumpVersion } from './workspace';

export interface BookingRequest {
  serviceId: number;
  /** Null when the customer does not mind who. */
  staffId: number | null;
  day: Day;
  start: Minutes;
  client: { id?: number; name: string; phone: string };
  source: Source;
}

export type Refusal =
  'unavailable' | 'taken' | 'not_found' | 'not_allowed' | 'too_much';

export type Result<T extends object = object> =
  ({ ok: true } & T) | { ok: false; reason: Refusal };

const refuse = (reason: Refusal) => ({ ok: false, reason }) as const;
const MINUTE = 60_000;
/** How far ahead customers can book. */
export const BOOKING_DAYS = 14;

/** Postgres refused an overlap through `appointments_no_overlap`. */
function isOverlap(error: unknown): boolean {
  const codes = [error, (error as { cause?: unknown })?.cause].map(
    (e) => (e as { code?: string } | undefined)?.code,
  );
  return codes.includes('23P01');
}

const live = notInArray(t.appointments.status, [...FREES_THE_TIME]);

async function busyOn(
  db: Db,
  workspaceId: string,
  staffIds: number[],
  from: Date,
  to: Date,
  except?: number,
): Promise<Busy[]> {
  const rows = await db
    .select({
      id: t.appointments.id,
      staffId: t.appointments.staffId,
      start: t.appointments.startsAt,
      end: t.appointments.endsAt,
    })
    .from(t.appointments)
    .where(
      and(
        eq(t.appointments.workspaceId, workspaceId),
        inArray(t.appointments.staffId, staffIds),
        lt(t.appointments.startsAt, to),
        gt(t.appointments.endsAt, from),
        live,
      ),
    );
  return rows.filter((row) => row.id !== except);
}

/** Who among `staffIds` can take that time, and why not if nobody can. */
async function whoCanTake(
  db: Db,
  workspaceId: string,
  options: {
    staffIds: number[];
    day: Day;
    start: Minutes;
    minutes: number;
    timeZone: string;
    onlyHalfHours: boolean;
    now: Date;
    except?: number;
  },
): Promise<Result<{ staffIds: number[] }>> {
  const { day, start, minutes, timeZone, staffIds } = options;
  const shifts: Shift[] = await db
    .select({
      staffId: t.shifts.staffId,
      weekday: t.shifts.weekday,
      start: t.shifts.start,
      end: t.shifts.end,
    })
    .from(t.shifts)
    .where(
      and(
        eq(t.shifts.workspaceId, workspaceId),
        eq(t.shifts.weekday, weekdayOf(day)),
        inArray(t.shifts.staffId, staffIds),
      ),
    );
  const startsAt = instantAt(day, start, timeZone);
  const endsAt = new Date(+startsAt + minutes * MINUTE);
  const busy = await busyOn(
    db,
    workspaceId,
    staffIds,
    instantAt(day, 0, timeZone),
    instantAt(addDays(day, 1), 0, timeZone),
    options.except,
  );

  let open: number[];
  let free: number[];
  if (options.onlyHalfHours) {
    const query = {
      day,
      timeZone,
      minutes,
      staffIds,
      shifts,
      now: options.now,
    };
    const at = (slots: ReturnType<typeof openSlots>) =>
      slots.find((slot) => slot.start === start)?.staffIds ?? [];
    open = at(openSlots({ ...query, busy: [] }));
    free = at(openSlots({ ...query, busy }));
  } else {
    open = staffIds.filter((id) =>
      shifts.some(
        (s) => s.staffId === id && s.start <= start && start + minutes <= s.end,
      ),
    );
    free = open.filter(
      (id) =>
        !busy.some(
          (b) => b.staffId === id && startsAt < b.end && endsAt > b.start,
        ),
    );
  }

  if (!open.length) return refuse('unavailable');
  if (!free.length) return refuse('taken');
  // The least busy goes first, so work is shared out.
  const load = (id: number) => busy.filter((b) => b.staffId === id).length;
  return { ok: true, staffIds: free.toSorted((a, b) => load(a) - load(b)) };
}

const digits = (phone: string) => phone.replace(/\D/g, '');

export async function createBooking(
  db: Db,
  workspaceId: string,
  request: BookingRequest,
  now: Date,
): Promise<Result<{ id: number }>> {
  try {
    return await db.transaction(async (tx) => {
      const business = await bumpVersion(tx, workspaceId);
      if (!business) return refuse('not_found');

      const [service] = await tx
        .select()
        .from(t.services)
        .where(
          and(
            eq(t.services.workspaceId, workspaceId),
            eq(t.services.id, request.serviceId),
            eq(t.services.active, true),
          ),
        );
      if (!service) return refuse('unavailable');

      const capable = (
        await tx
          .select({ staffId: t.staffServices.staffId })
          .from(t.staffServices)
          .where(
            and(
              eq(t.staffServices.workspaceId, workspaceId),
              eq(t.staffServices.serviceId, service.id),
            ),
          )
      ).map((row) => row.staffId);
      const wanted =
        request.staffId === null
          ? capable
          : capable.filter((id) => id === request.staffId);
      if (!wanted.length) return refuse('unavailable');

      const who = await whoCanTake(tx, workspaceId, {
        staffIds: wanted,
        day: request.day,
        start: request.start,
        minutes: service.minutes,
        timeZone: business.timeZone,
        onlyHalfHours: request.source === 'online',
        now,
      });
      if (!who.ok) return who;

      const clientId = await clientFor(tx, workspaceId, request.client, {
        lastClient: business.lastClient,
        now,
      });
      if (clientId === null) return refuse('not_found');

      const id = business.lastAppointment + 1;
      const startsAt = instantAt(request.day, request.start, business.timeZone);
      await tx.insert(t.appointments).values({
        workspaceId,
        id,
        clientId,
        staffId: who.staffIds[0],
        serviceId: service.id,
        startsAt,
        endsAt: new Date(+startsAt + service.minutes * MINUTE),
        status: 'booked',
        source: request.source,
        price: service.price,
        createdAt: now,
      });
      await tx
        .update(t.workspaces)
        .set({ lastAppointment: id })
        .where(eq(t.workspaces.id, workspaceId));
      return { ok: true, id } as const;
    });
  } catch (error) {
    if (isOverlap(error)) return refuse('taken');
    throw error;
  }
}

async function clientFor(
  db: Db,
  workspaceId: string,
  client: BookingRequest['client'],
  { lastClient, now }: { lastClient: number; now: Date },
): Promise<number | null> {
  if (client.id !== undefined) {
    const [found] = await db
      .select({ id: t.clients.id })
      .from(t.clients)
      .where(
        and(
          eq(t.clients.workspaceId, workspaceId),
          eq(t.clients.id, client.id),
        ),
      );
    return found?.id ?? null;
  }
  const [byPhone] = await db
    .select({ id: t.clients.id })
    .from(t.clients)
    .where(
      and(
        eq(t.clients.workspaceId, workspaceId),
        sql`regexp_replace(${t.clients.phone}, '\\D', '', 'g') = ${digits(client.phone)}`,
      ),
    )
    .limit(1);
  if (byPhone) return byPhone.id;

  const id = lastClient + 1;
  await db.insert(t.clients).values({
    workspaceId,
    id,
    name: client.name.trim(),
    phone: client.phone.trim(),
    createdAt: now,
  });
  await db
    .update(t.workspaces)
    .set({ lastClient: id })
    .where(eq(t.workspaces.id, workspaceId));
  return id;
}

const NEXT: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ['arrived', 'cancelled', 'no_show'],
  arrived: ['booked', 'done', 'cancelled'],
  no_show: ['booked'],
  cancelled: ['booked'],
  done: [],
};

async function findAppointment(db: Db, workspaceId: string, id: number) {
  const [row] = await db
    .select()
    .from(t.appointments)
    .where(
      and(
        eq(t.appointments.workspaceId, workspaceId),
        eq(t.appointments.id, id),
      ),
    );
  return row ?? null;
}

export async function setStatus(
  db: Db,
  workspaceId: string,
  id: number,
  status: AppointmentStatus,
): Promise<Result> {
  try {
    return await db.transaction(async (tx) => {
      if (!(await bumpVersion(tx, workspaceId))) return refuse('not_found');
      const booking = await findAppointment(tx, workspaceId, id);
      if (!booking) return refuse('not_found');
      if (!NEXT[booking.status].includes(status)) return refuse('not_allowed');
      await tx
        .update(t.appointments)
        .set({ status })
        .where(
          and(
            eq(t.appointments.workspaceId, workspaceId),
            eq(t.appointments.id, id),
          ),
        );
      return { ok: true } as const;
    });
  } catch (error) {
    // Bringing back a cancelled booking whose time was given away.
    if (isOverlap(error)) return refuse('taken');
    throw error;
  }
}

export async function moveBooking(
  db: Db,
  workspaceId: string,
  id: number,
  to: { day: Day; start: Minutes; staffId: number },
  now: Date,
): Promise<Result> {
  try {
    return await db.transaction(async (tx) => {
      const business = await bumpVersion(tx, workspaceId);
      if (!business) return refuse('not_found');
      const booking = await findAppointment(tx, workspaceId, id);
      if (!booking) return refuse('not_found');
      if (booking.status !== 'booked') return refuse('not_allowed');

      const [does] = await tx
        .select()
        .from(t.staffServices)
        .where(
          and(
            eq(t.staffServices.workspaceId, workspaceId),
            eq(t.staffServices.staffId, to.staffId),
            eq(t.staffServices.serviceId, booking.serviceId),
          ),
        );
      if (!does) return refuse('unavailable');

      const minutes = (+booking.endsAt - +booking.startsAt) / MINUTE;
      const who = await whoCanTake(tx, workspaceId, {
        staffIds: [to.staffId],
        day: to.day,
        start: to.start,
        minutes,
        timeZone: business.timeZone,
        onlyHalfHours: false,
        now,
        except: id,
      });
      if (!who.ok) return who;

      const startsAt = instantAt(to.day, to.start, business.timeZone);
      await tx
        .update(t.appointments)
        .set({
          staffId: to.staffId,
          startsAt,
          endsAt: new Date(+startsAt + minutes * MINUTE),
        })
        .where(
          and(
            eq(t.appointments.workspaceId, workspaceId),
            eq(t.appointments.id, id),
          ),
        );
      return { ok: true } as const;
    });
  } catch (error) {
    if (isOverlap(error)) return refuse('taken');
    throw error;
  }
}

/** What the visit still owes. */
async function owedFor(db: Db, workspaceId: string, id: number, price: number) {
  const [row] = await db
    .select({ paid: sum(t.payments.amount).mapWith(Number) })
    .from(t.payments)
    .where(
      and(
        eq(t.payments.workspaceId, workspaceId),
        eq(t.payments.appointmentId, id),
      ),
    );
  return price - (row?.paid ?? 0);
}

export async function charge(
  db: Db,
  workspaceId: string,
  id: number,
  payment: { amount: number; method: PaymentMethod },
  now: Date,
): Promise<Result<{ owed: number }>> {
  return db.transaction(async (tx) => {
    if (!(await bumpVersion(tx, workspaceId))) return refuse('not_found');
    const booking = await findAppointment(tx, workspaceId, id);
    if (!booking) return refuse('not_found');
    if (booking.status === 'cancelled' || booking.status === 'no_show') {
      return refuse('not_allowed');
    }
    const owed = await owedFor(tx, workspaceId, id, booking.price);
    if (payment.amount > owed) return refuse('too_much');

    await tx.insert(t.payments).values({
      workspaceId,
      kind: 'sale',
      appointmentId: id,
      amount: payment.amount,
      method: payment.method,
      at: now,
    });
    if (booking.status !== 'done') {
      await tx
        .update(t.appointments)
        .set({ status: 'done' })
        .where(
          and(
            eq(t.appointments.workspaceId, workspaceId),
            eq(t.appointments.id, id),
          ),
        );
    }
    return { ok: true, owed: owed - payment.amount } as const;
  });
}

export interface BookingContext {
  timeZone: string;
  now: string;
  days: Day[];
  services: {
    id: number;
    name: string;
    minutes: number;
    price: number;
    staffIds: number[];
  }[];
  staff: { id: number; name: string; title: string; paper: string }[];
  shifts: Shift[];
  /** Times already taken, as ISO strings so they reach the browser. */
  busy: { staffId: number; start: string; end: string }[];
}

/** Everything the booking screens need to offer free times on their own. */
export async function bookingContext(
  db: Db,
  workspaceId: string,
  now: Date,
): Promise<BookingContext> {
  const [business] = await db
    .select({ timeZone: t.workspaces.timeZone })
    .from(t.workspaces)
    .where(eq(t.workspaces.id, workspaceId));
  const today = dayOf(now, business.timeZone);
  const days = Array.from({ length: BOOKING_DAYS }, (_, i) =>
    addDays(today, i),
  );
  const where = eq(t.services.workspaceId, workspaceId);

  const [services, links, staff, shifts] = await Promise.all([
    db
      .select()
      .from(t.services)
      .where(and(where, eq(t.services.active, true)))
      .orderBy(asc(t.services.id)),
    db
      .select()
      .from(t.staffServices)
      .where(eq(t.staffServices.workspaceId, workspaceId)),
    db
      .select()
      .from(t.staff)
      .where(eq(t.staff.workspaceId, workspaceId))
      .orderBy(asc(t.staff.id)),
    db
      .select({
        staffId: t.shifts.staffId,
        weekday: t.shifts.weekday,
        start: t.shifts.start,
        end: t.shifts.end,
      })
      .from(t.shifts)
      .where(eq(t.shifts.workspaceId, workspaceId)),
  ]);
  const busy = await busyOn(
    db,
    workspaceId,
    staff.map((s) => s.id),
    now,
    instantAt(addDays(today, BOOKING_DAYS), 0, business.timeZone),
  );

  return {
    timeZone: business.timeZone,
    now: now.toISOString(),
    days,
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      minutes: s.minutes,
      price: s.price,
      staffIds: links.filter((l) => l.serviceId === s.id).map((l) => l.staffId),
    })),
    staff: staff.map(({ id, name, title, paper }) => ({
      id,
      name,
      title,
      paper,
    })),
    shifts,
    busy: busy.map((b) => ({
      staffId: b.staffId,
      start: b.start.toISOString(),
      end: b.end.toISOString(),
    })),
  };
}

/** Bookings customers made online lately, to cap abuse of the public page. */
export async function onlineBookingsSince(
  db: Db,
  workspaceId: string,
  since: Date,
): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(t.appointments)
    .where(
      and(
        eq(t.appointments.workspaceId, workspaceId),
        eq(t.appointments.source, 'online'),
        gt(t.appointments.createdAt, since),
      ),
    );
  return row.n;
}

export async function staffOf(
  db: Db,
  workspaceId: string,
  id: number,
): Promise<number> {
  const [row] = await db
    .select({ staffId: t.appointments.staffId })
    .from(t.appointments)
    .where(
      and(
        eq(t.appointments.workspaceId, workspaceId),
        eq(t.appointments.id, id),
      ),
    );
  return row.staffId;
}

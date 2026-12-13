import { and, asc, desc, eq, gte, inArray, lt, or, sql } from 'drizzle-orm';
import { cashFloat } from '@/domain/money';
import { addDays, dayOf, instantAt, type Day } from '@/domain/time';
import { PAYMENT_METHODS, type PaymentMethod } from '@/domain/types';
import type { Refusal, Result } from './bookings';
import * as t from './db/schema';
import type { Db } from './db/types';
import { bumpVersion } from './workspace';

const refuse = (reason: Refusal) => ({ ok: false, reason }) as const;
/** How far back a visit left unpaid still shows up to charge. */
const OWED_DAYS = 30;

export interface CashDay {
  day: Day;
  opening: number;
  sales: { method: PaymentMethod; amount: number }[];
  expenses: number;
  /** What the drawer should hold: the float, plus cash in, minus cash out. */
  expected: number;
  movements: {
    kind: 'sale' | 'expense';
    at: string;
    amount: number;
    method: PaymentMethod;
    appointmentId: number | null;
    concept: string;
    clientName: string | null;
  }[];
  toCharge: {
    id: number;
    startsAt: string;
    clientName: string;
    serviceName: string;
    staffName: string;
    price: number;
    owed: number;
  }[];
  closing: { expected: number; counted: number; closedAt: string } | null;
}

async function timeZoneOf(db: Db, workspaceId: string) {
  const [row] = await db
    .select({ timeZone: t.workspaces.timeZone })
    .from(t.workspaces)
    .where(eq(t.workspaces.id, workspaceId));
  return row?.timeZone ?? null;
}

const paidFor = sql<number>`coalesce((
  select sum(${t.payments.amount}) from ${t.payments}
  where ${t.payments.workspaceId} = ${t.appointments.workspaceId}
    and ${t.payments.appointmentId} = ${t.appointments.id}
), 0)`.mapWith(Number);

async function movementsOn(
  db: Db,
  workspaceId: string,
  day: Day,
  timeZone: string,
) {
  return db
    .select({
      kind: t.payments.kind,
      at: t.payments.at,
      amount: t.payments.amount,
      method: t.payments.method,
      appointmentId: t.payments.appointmentId,
      concept: t.payments.concept,
      clientName: t.clients.name,
    })
    .from(t.payments)
    .leftJoin(
      t.appointments,
      and(
        eq(t.appointments.workspaceId, t.payments.workspaceId),
        eq(t.appointments.id, t.payments.appointmentId),
      ),
    )
    .leftJoin(
      t.clients,
      and(
        eq(t.clients.workspaceId, t.appointments.workspaceId),
        eq(t.clients.id, t.appointments.clientId),
      ),
    )
    .where(
      and(
        eq(t.payments.workspaceId, workspaceId),
        gte(t.payments.at, instantAt(day, 0, timeZone)),
        lt(t.payments.at, instantAt(addDays(day, 1), 0, timeZone)),
      ),
    )
    .orderBy(asc(t.payments.at), asc(t.payments.id));
}

function drawer(
  movements: { kind: string; method: string; amount: number }[],
  float: number,
) {
  const sum = (kind: string, method?: string) =>
    movements
      .filter((m) => m.kind === kind && (!method || m.method === method))
      .reduce((total, m) => total + m.amount, 0);
  return {
    sales: PAYMENT_METHODS.map((method) => ({
      method,
      amount: sum('sale', method),
    })),
    expenses: sum('expense'),
    expected: float + sum('sale', 'cash') - sum('expense', 'cash'),
  };
}

export async function cashDay(
  db: Db,
  workspaceId: string,
  day: Day,
  now: Date,
): Promise<CashDay> {
  const timeZone = (await timeZoneOf(db, workspaceId)) ?? 'UTC';
  const since = instantAt(
    addDays(dayOf(now, timeZone), -OWED_DAYS),
    0,
    timeZone,
  );

  const [movements, unpaid, [closing]] = await Promise.all([
    movementsOn(db, workspaceId, day, timeZone),
    db
      .select({
        id: t.appointments.id,
        startsAt: t.appointments.startsAt,
        clientName: t.clients.name,
        serviceName: t.services.name,
        staffName: t.staff.name,
        price: t.appointments.price,
        paid: paidFor,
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
          inArray(t.appointments.status, ['done', 'arrived']),
          gte(t.appointments.startsAt, since),
          // Someone in the chair can pay before their booked time.
          or(
            eq(t.appointments.status, 'arrived'),
            lt(t.appointments.startsAt, now),
          ),
          sql`${t.appointments.price} > ${paidFor}`,
        ),
      )
      .orderBy(asc(t.appointments.startsAt)),
    db
      .select()
      .from(t.closings)
      .where(
        and(eq(t.closings.workspaceId, workspaceId), eq(t.closings.day, day)),
      ),
  ]);

  return {
    day,
    opening: cashFloat(timeZone),
    ...drawer(movements, cashFloat(timeZone)),
    movements: movements.map((m) => ({ ...m, at: m.at.toISOString() })),
    toCharge: unpaid.map(({ paid, ...visit }) => ({
      ...visit,
      startsAt: visit.startsAt.toISOString(),
      owed: visit.price - paid,
    })),
    closing: closing
      ? {
          expected: closing.expected,
          counted: closing.counted,
          closedAt: closing.closedAt.toISOString(),
        }
      : null,
  };
}

export async function addExpense(
  db: Db,
  workspaceId: string,
  expense: { concept: string; amount: number; method: PaymentMethod },
  now: Date,
): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await bumpVersion(tx, workspaceId))) return refuse('not_found');
    await tx.insert(t.payments).values({
      workspaceId,
      kind: 'expense',
      concept: expense.concept.trim(),
      amount: expense.amount,
      method: expense.method,
      at: now,
    });
    return { ok: true } as const;
  });
}

/** Counts the drawer at the end of today. Each day closes once. */
export async function closeDay(
  db: Db,
  workspaceId: string,
  counted: number,
  now: Date,
): Promise<Result<{ difference: number }>> {
  return db.transaction(async (tx) => {
    const business = await bumpVersion(tx, workspaceId);
    if (!business) return refuse('not_found');
    const day = dayOf(now, business.timeZone);
    const float = cashFloat(business.timeZone);
    const { expected } = drawer(
      await movementsOn(tx, workspaceId, day, business.timeZone),
      float,
    );
    const inserted = await tx
      .insert(t.closings)
      .values({
        workspaceId,
        day,
        opening: float,
        expected,
        counted,
        closedAt: now,
      })
      .onConflictDoNothing()
      .returning({ day: t.closings.day });
    if (!inserted.length) return refuse('not_allowed');
    return { ok: true, difference: counted - expected } as const;
  });
}

export async function pastClosings(db: Db, workspaceId: string, limit: number) {
  const rows = await db
    .select({
      day: t.closings.day,
      expected: t.closings.expected,
      counted: t.closings.counted,
    })
    .from(t.closings)
    .where(eq(t.closings.workspaceId, workspaceId))
    .orderBy(desc(t.closings.day))
    .limit(limit);
  return rows.map((row) => ({
    ...row,
    difference: row.counted - row.expected,
  }));
}

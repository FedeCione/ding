'use server';

import { refresh } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { z } from 'zod';
import { can, type Permission } from '@/domain/permissions';
import { SAMPLE_SEED } from '@/domain/sample/build';
import { isTimeZone } from '@/domain/time';
import {
  APPOINTMENT_STATUSES,
  BUSINESS_TYPES,
  LOCALES,
  PAYMENT_METHODS,
  ROLES,
  type AppointmentStatus,
  type PaymentMethod,
  type Role,
} from '@/domain/types';
import {
  charge,
  createBooking,
  moveBooking,
  onlineBookingsSince,
  setStatus,
  staffOf,
  type Refusal,
} from '@/server/bookings';
import { addExpense, closeDay } from '@/server/cash';
import { addFollowUp, listClients, updateClient } from '@/server/clients';
import { currentBusiness, db, secret, visitorAddress } from '@/server/context';
import {
  originOf,
  SESSION_COOKIE,
  SESSION_DAYS,
  signSession,
  type Session,
} from '@/server/session';
import {
  createWorkspace,
  findWorkspaceBySlug,
  purgeExpired,
  recentlyCreatedBy,
} from '@/server/workspace';

// How many demos one visitor may open per hour; the e2e suite raises it.
const PER_HOUR = Number(process.env.DEMOS_PER_HOUR) || 6;

const landingBooking = z.object({
  serviceId: z.number().int().positive(),
  staffId: z.number().int().positive().nullable(),
  day: z.iso.date(),
  start: z.number().int().min(0).max(1440),
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().min(8).max(30),
});

const startInput = z.object({
  locale: z.enum(LOCALES),
  type: z.enum(BUSINESS_TYPES),
  name: z.string().trim().max(60).optional().default(''),
  timeZone: z
    .string()
    .refine(isTimeZone)
    .catch('America/Argentina/Buenos_Aires'),
  bookings: z
    .string()
    .optional()
    .transform((text, ctx) => {
      try {
        return z
          .array(landingBooking)
          .max(5)
          .parse(JSON.parse(text || '[]'));
      } catch {
        ctx.addIssue({ code: 'custom', message: 'bookings' });
        return z.NEVER;
      }
    }),
});

async function setSession(session: Session, now: Date) {
  (await cookies()).set(
    SESSION_COOKIE,
    await signSession(session, secret(), now),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_DAYS * 24 * 60 * 60,
    },
  );
}

export type StartState = { error: 'invalid' | 'limit' | 'failed' } | null;

/** Opens the full system: a business of one's own, filled with the sample. */
export async function startDemo(
  _previous: StartState,
  form: FormData,
): Promise<StartState> {
  const input = startInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: 'invalid' };
  const { locale, type, name, timeZone, bookings } = input.data;
  const now = new Date();

  const origin = await originOf(await visitorAddress(), secret());
  const lastHour = new Date(+now - 60 * 60 * 1000);
  if ((await recentlyCreatedBy(db, origin, lastHour)) >= PER_HOUR) {
    return { error: 'limit' };
  }

  const { id } = await createWorkspace(
    db,
    {
      type,
      locale,
      name: name || null,
      timeZone,
      seed: SAMPLE_SEED,
      asOf: now,
      origin,
    },
    now,
  );
  // What the visitor booked on the landing page is waiting for them inside.
  for (const booking of bookings) {
    await createBooking(
      db,
      id,
      {
        serviceId: booking.serviceId,
        staffId: booking.staffId,
        day: booking.day,
        start: booking.start,
        client: { name: booking.name, phone: booking.phone },
        source: 'online',
      },
      now,
    );
  }
  await setSession({ workspaceId: id, role: 'owner' }, now);
  after(() => purgeExpired(db, new Date()));
  redirect(`/${locale}/app`);
}

// ---------------------------------------------------------------------------
// Inside the system. Every action checks the session and the role again:
// a server action is a public endpoint, whatever the screen shows.

type Refused = {
  ok: false;
  reason: Refusal | 'invalid' | 'forbidden' | 'expired';
};

async function business(permission: Permission) {
  const found = await currentBusiness();
  if (!found) return { ok: false, reason: 'expired' } as const;
  if (!can(found.session.role, permission)) {
    return { ok: false, reason: 'forbidden' } as const;
  }
  return { ok: true, ...found } as const;
}

function parse<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

const id = z.number().int().positive();
const day = z.iso.date();
const minutes = z.number().int().min(0).max(1440);
const cents = z.number().int().positive().max(1_000_000_000);
const text = (max: number) => z.string().trim().max(max);

const deskBooking = z.object({
  serviceId: id,
  staffId: id.nullable(),
  day,
  start: minutes,
  client: z.union([
    z.object({ id }),
    z.object({ name: text(60).min(1), phone: text(30).min(8) }),
  ]),
});

export async function bookAction(
  input: z.infer<typeof deskBooking>,
): Promise<{ ok: true; id: number } | Refused> {
  const found = await business('bookings');
  if (!found.ok) return found;
  const request = parse(deskBooking, input);
  if (!request) return { ok: false, reason: 'invalid' };
  const client =
    'id' in request.client
      ? { id: request.client.id, name: '', phone: '' }
      : request.client;
  const result = await createBooking(
    db,
    found.workspace.id,
    { ...request, client, source: 'desk' },
    found.now,
  );
  if (result.ok) refresh();
  return result;
}

export async function setStatusAction(input: {
  id: number;
  status: AppointmentStatus;
}): Promise<{ ok: true } | Refused> {
  const found = await business('bookings');
  if (!found.ok) return found;
  const request = parse(
    z.object({ id, status: z.enum(APPOINTMENT_STATUSES) }),
    input,
  );
  if (!request) return { ok: false, reason: 'invalid' };
  const result = await setStatus(
    db,
    found.workspace.id,
    request.id,
    request.status,
  );
  if (result.ok) refresh();
  return result;
}

export async function moveAction(input: {
  id: number;
  day: string;
  start: number;
  staffId: number;
}): Promise<{ ok: true } | Refused> {
  const found = await business('bookings');
  if (!found.ok) return found;
  const request = parse(
    z.object({ id, day, start: minutes, staffId: id }),
    input,
  );
  if (!request) return { ok: false, reason: 'invalid' };
  const result = await moveBooking(
    db,
    found.workspace.id,
    request.id,
    request,
    found.now,
  );
  if (result.ok) refresh();
  return result;
}

export async function chargeAction(input: {
  id: number;
  amount: number;
  method: PaymentMethod;
}): Promise<{ ok: true; owed: number } | Refused> {
  const found = await business('charge');
  if (!found.ok) return found;
  const request = parse(
    z.object({ id, amount: cents, method: z.enum(PAYMENT_METHODS) }),
    input,
  );
  if (!request) return { ok: false, reason: 'invalid' };
  const result = await charge(
    db,
    found.workspace.id,
    request.id,
    request,
    found.now,
  );
  if (result.ok) refresh();
  return result;
}

export async function addExpenseAction(input: {
  concept: string;
  amount: number;
  method: PaymentMethod;
}): Promise<{ ok: true } | Refused> {
  const found = await business('closeCash');
  if (!found.ok) return found;
  const request = parse(
    z.object({
      concept: text(80).min(1),
      amount: cents,
      method: z.enum(PAYMENT_METHODS),
    }),
    input,
  );
  if (!request) return { ok: false, reason: 'invalid' };
  const result = await addExpense(db, found.workspace.id, request, found.now);
  if (result.ok) refresh();
  return result;
}

export async function closeDayAction(input: {
  counted: number;
}): Promise<{ ok: true; difference: number } | Refused> {
  const found = await business('closeCash');
  if (!found.ok) return found;
  const request = parse(
    z.object({ counted: z.number().int().min(0).max(1_000_000_000) }),
    input,
  );
  if (!request) return { ok: false, reason: 'invalid' };
  const result = await closeDay(
    db,
    found.workspace.id,
    request.counted,
    found.now,
  );
  if (result.ok) refresh();
  return result;
}

export async function addFollowUpAction(input: {
  clientId: number;
  note: string;
}): Promise<{ ok: true } | Refused> {
  const found = await business('clients');
  if (!found.ok) return found;
  const request = parse(
    z.object({ clientId: id, note: text(200).min(1) }),
    input,
  );
  if (!request) return { ok: false, reason: 'invalid' };
  const result = await addFollowUp(
    db,
    found.workspace.id,
    request.clientId,
    request.note,
    found.now,
  );
  if (result.ok) refresh();
  return result;
}

export async function updateClientAction(input: {
  clientId: number;
  name: string;
  phone: string;
  note: string;
}): Promise<{ ok: true } | Refused> {
  const found = await business('clients');
  if (!found.ok) return found;
  const request = parse(
    z.object({
      clientId: id,
      name: text(60).min(1),
      phone: text(30).min(8),
      note: text(300),
    }),
    input,
  );
  if (!request) return { ok: false, reason: 'invalid' };
  const result = await updateClient(
    db,
    found.workspace.id,
    request.clientId,
    request,
    found.now,
  );
  if (result.ok) refresh();
  return result;
}

/** Owner and front desk are two views of the same business, one click apart. */
export async function switchRoleAction(role: Role): Promise<void> {
  const found = await currentBusiness();
  const parsed = z.enum(ROLES).safeParse(role);
  if (!found || !parsed.success) return;
  await setSession(
    { workspaceId: found.workspace.id, role: parsed.data },
    found.now,
  );
  refresh();
}

/** Customers book from the public page: no session, a limit per hour. */
const ONLINE_PER_HOUR = 40;

export async function publicBookAction(
  slug: string,
  input: unknown,
): Promise<{ ok: true; id: number; staffId: number } | Refused> {
  const now = new Date();
  const workspace = await findWorkspaceBySlug(
    db,
    z.string().max(20).parse(slug),
    now,
  );
  if (!workspace) return { ok: false, reason: 'expired' };
  const request = parse(landingBooking, input);
  if (!request) return { ok: false, reason: 'invalid' };
  if (
    (await onlineBookingsSince(db, workspace.id, new Date(+now - 3_600_000))) >=
    ONLINE_PER_HOUR
  ) {
    return { ok: false, reason: 'unavailable' };
  }
  const result = await createBooking(
    db,
    workspace.id,
    {
      serviceId: request.serviceId,
      staffId: request.staffId,
      day: request.day,
      start: request.start,
      client: { name: request.name, phone: request.phone },
      source: 'online',
    },
    now,
  );
  if (!result.ok) return result;
  const staffId = await staffOf(db, workspace.id, result.id);
  return { ok: true, id: result.id, staffId };
}

export async function findClientsAction(
  query: string,
): Promise<{ id: number; name: string; phone: string }[]> {
  const found = await business('clients');
  const wanted = z.string().trim().min(2).max(40).safeParse(query);
  if (!found.ok || !wanted.success) return [];
  const { rows } = await listClients(
    db,
    found.workspace.id,
    { query: wanted.data, filter: 'all' },
    found.now,
  );
  return rows.slice(0, 8).map(({ id, name, phone }) => ({ id, name, phone }));
}

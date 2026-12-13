import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  APPOINTMENT_STATUSES,
  BUSINESS_TYPES,
  LOCALES,
  PAPERS,
  PAYMENT_METHODS,
  SOURCES,
} from '@/domain/types';

const at = (name: string) => timestamp(name, { withTimezone: true });

/**
 * One visitor's business. Everything below hangs from it and goes with it
 * when it expires. Rows are numbered per business, so every key includes
 * `workspace_id` and no row can point into another business.
 */
export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Public, for the customers' booking page. */
    slug: text().notNull().unique(),
    name: text().notNull(),
    type: text({ enum: BUSINESS_TYPES }).notNull(),
    locale: text({ enum: LOCALES }).notNull(),
    timeZone: text().notNull(),
    currency: text().notNull(),
    /** Goes up with every change, so open screens know when to reload. */
    version: integer().notNull().default(1),
    lastAppointment: integer().notNull(),
    lastClient: integer().notNull(),
    /** A keyed hash of the creator's address, to limit how many one makes. */
    origin: text(),
    createdAt: at('created_at').notNull().defaultNow(),
    expiresAt: at('expires_at').notNull(),
  },
  (t) => [
    index('workspaces_expires_idx').on(t.expiresAt),
    index('workspaces_origin_idx').on(t.origin, t.createdAt),
  ],
);

const workspaceId = () =>
  uuid()
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' });

export const staff = pgTable(
  'staff',
  {
    workspaceId: workspaceId(),
    id: smallint().notNull(),
    name: text().notNull(),
    title: text().notNull(),
    paper: text({ enum: PAPERS }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.id] })],
);

export const services = pgTable(
  'services',
  {
    workspaceId: workspaceId(),
    id: smallint().notNull(),
    name: text().notNull(),
    minutes: smallint().notNull(),
    /** Cents, as every amount. */
    price: integer().notNull(),
    active: boolean().notNull().default(true),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.id] }),
    check('services_minutes_check', sql`${t.minutes} between 5 and 600`),
    check('services_price_check', sql`${t.price} >= 0`),
  ],
);

export const staffServices = pgTable(
  'staff_services',
  {
    workspaceId: workspaceId(),
    staffId: smallint().notNull(),
    serviceId: smallint().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.staffId, t.serviceId] }),
    foreignKey({
      name: 'staff_services_staff_fk',
      columns: [t.workspaceId, t.staffId],
      foreignColumns: [staff.workspaceId, staff.id],
    }),
    foreignKey({
      name: 'staff_services_service_fk',
      columns: [t.workspaceId, t.serviceId],
      foreignColumns: [services.workspaceId, services.id],
    }),
  ],
);

export const shifts = pgTable(
  'shifts',
  {
    workspaceId: workspaceId(),
    staffId: smallint().notNull(),
    /** 0 is Sunday. */
    weekday: smallint().notNull(),
    /** Minutes since midnight on the business's clock. */
    start: smallint().notNull(),
    end: smallint().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.staffId, t.weekday, t.start] }),
    check('shifts_weekday_check', sql`${t.weekday} between 0 and 6`),
    check(
      'shifts_hours_check',
      sql`0 <= ${t.start} and ${t.start} < ${t.end} and ${t.end} <= 1440`,
    ),
    foreignKey({
      name: 'shifts_staff_fk',
      columns: [t.workspaceId, t.staffId],
      foreignColumns: [staff.workspaceId, staff.id],
    }),
  ],
);

export const clients = pgTable(
  'clients',
  {
    workspaceId: workspaceId(),
    id: integer().notNull(),
    name: text().notNull(),
    phone: text().notNull(),
    note: text().notNull().default(''),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.id] }),
    index('clients_phone_idx').on(t.workspaceId, t.phone),
  ],
);

/**
 * The id is also the number printed on the booking. Two live bookings of
 * the same professional can never overlap: the exclusion constraint added
 * in the migrations makes Postgres refuse it, whoever writes.
 */
export const appointments = pgTable(
  'appointments',
  {
    workspaceId: workspaceId(),
    id: integer().notNull(),
    clientId: integer().notNull(),
    staffId: smallint().notNull(),
    serviceId: smallint().notNull(),
    startsAt: at('starts_at').notNull(),
    endsAt: at('ends_at').notNull(),
    status: text({ enum: APPOINTMENT_STATUSES }).notNull(),
    source: text({ enum: SOURCES }).notNull(),
    price: integer().notNull(),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.id] }),
    foreignKey({
      name: 'appointments_client_fk',
      columns: [t.workspaceId, t.clientId],
      foreignColumns: [clients.workspaceId, clients.id],
    }),
    foreignKey({
      name: 'appointments_staff_fk',
      columns: [t.workspaceId, t.staffId],
      foreignColumns: [staff.workspaceId, staff.id],
    }),
    foreignKey({
      name: 'appointments_service_fk',
      columns: [t.workspaceId, t.serviceId],
      foreignColumns: [services.workspaceId, services.id],
    }),
    check('appointments_time_check', sql`${t.startsAt} < ${t.endsAt}`),
    index('appointments_starts_idx').on(t.workspaceId, t.startsAt),
    index('appointments_client_idx').on(t.workspaceId, t.clientId),
  ],
);

/** Money in and out: charges for bookings, and expenses. */
export const payments = pgTable(
  'payments',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    workspaceId: workspaceId(),
    kind: text({ enum: ['sale', 'expense'] }).notNull(),
    appointmentId: integer(),
    concept: text().notNull().default(''),
    amount: integer().notNull(),
    method: text({ enum: PAYMENT_METHODS }).notNull(),
    at: at('at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'payments_appointment_fk',
      columns: [t.workspaceId, t.appointmentId],
      foreignColumns: [appointments.workspaceId, appointments.id],
    }),
    check('payments_amount_check', sql`${t.amount} > 0`),
    index('payments_at_idx').on(t.workspaceId, t.at),
  ],
);

/** The count of the cash drawer at the end of a day. */
export const closings = pgTable(
  'closings',
  {
    workspaceId: workspaceId(),
    day: date({ mode: 'string' }).notNull(),
    opening: integer().notNull(),
    expected: integer().notNull(),
    counted: integer().notNull(),
    closedAt: at('closed_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.day] })],
);

/** What the front desk did to bring a client back. */
export const followUps = pgTable(
  'follow_ups',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    workspaceId: workspaceId(),
    clientId: integer().notNull(),
    note: text().notNull(),
    at: at('at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'follow_ups_client_fk',
      columns: [t.workspaceId, t.clientId],
      foreignColumns: [clients.workspaceId, clients.id],
    }),
    index('follow_ups_client_idx').on(t.workspaceId, t.clientId),
  ],
);

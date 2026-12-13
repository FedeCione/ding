import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';
import writeXlsxFile, {
  type Cell,
  type FileContent,
  type Sheet,
} from 'write-excel-file/node';
import { addDays, dayOf, instantAt, minutesOf, type Day } from '@/domain/time';
import type { Locale } from '@/domain/types';
import { WORDS } from '@/i18n/words';
import { allClients } from './clients';
import * as t from './db/schema';
import type { Db } from './db/types';

const HEADERS = {
  es: {
    bookings: 'Reservas',
    cash: 'Caja',
    clients: 'Clientes',
    number: 'N.º',
    when: 'Fecha y hora',
    day: 'Último día',
    client: 'Cliente',
    phone: 'Teléfono',
    service: 'Servicio',
    staff: 'Profesional',
    status: 'Estado',
    source: 'Origen',
    price: 'Precio',
    paid: 'Cobrado',
    owed: 'Debe',
    kind: 'Tipo',
    concept: 'Concepto',
    method: 'Medio',
    amount: 'Importe',
    visits: 'Visitas',
    spent: 'Gastado',
    standing: 'Situación',
    dateFormat: 'dd/mm/yyyy hh:mm',
    dayFormat: 'dd/mm/yyyy',
  },
  en: {
    bookings: 'Bookings',
    cash: 'Cash',
    clients: 'Clients',
    number: 'No.',
    when: 'Date and time',
    day: 'Last visit',
    client: 'Client',
    phone: 'Phone',
    service: 'Service',
    staff: 'Staff',
    status: 'Status',
    source: 'Source',
    price: 'Price',
    paid: 'Paid',
    owed: 'Owed',
    kind: 'Type',
    concept: 'Concept',
    method: 'Method',
    amount: 'Amount',
    visits: 'Visits',
    spent: 'Spent',
    standing: 'Standing',
    dateFormat: 'mm/dd/yyyy h:mm AM/PM',
    dayFormat: 'mm/dd/yyyy',
  },
} as const;

const MONEY = '#,##0.00';

const header = (value: string): Cell => ({ value, fontWeight: 'bold' });
const text = (value: string | null): Cell => ({
  value: value ?? '',
  type: String,
});
const number = (value: number): Cell => ({ value, type: Number });
const amount = (cents: number): Cell => ({
  value: cents / 100,
  type: Number,
  format: MONEY,
});

/** Excel has no time zones: write the business's wall clock as UTC. */
const wallClock = (instant: Date, timeZone: string) =>
  instantAt(dayOf(instant, timeZone), minutesOf(instant, timeZone), 'UTC');

export async function exportSheets(
  db: Db,
  workspaceId: string,
  range: { from: Day; to: Day },
  locale: Locale,
): Promise<Sheet<FileContent>[]> {
  const h = HEADERS[locale];
  const words = WORDS[locale];
  const [business] = await db
    .select({ timeZone: t.workspaces.timeZone })
    .from(t.workspaces)
    .where(eq(t.workspaces.id, workspaceId));
  const { timeZone } = business;
  const start = instantAt(range.from, 0, timeZone);
  const end = instantAt(addDays(range.to, 1), 0, timeZone);
  const when = (instant: Date): Cell => ({
    value: wallClock(instant, timeZone),
    type: Date,
    format: h.dateFormat,
  });

  const [bookings, money, clients] = await Promise.all([
    db
      .select({
        id: t.appointments.id,
        startsAt: t.appointments.startsAt,
        client: t.clients.name,
        phone: t.clients.phone,
        service: t.services.name,
        staff: t.staff.name,
        status: t.appointments.status,
        source: t.appointments.source,
        price: t.appointments.price,
        paid: sql<number>`coalesce((
          select sum(${t.payments.amount}) from ${t.payments}
          where ${t.payments.workspaceId} = ${t.appointments.workspaceId}
            and ${t.payments.appointmentId} = ${t.appointments.id}
        ), 0)`.mapWith(Number),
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
          gte(t.appointments.startsAt, start),
          lt(t.appointments.startsAt, end),
        ),
      )
      .orderBy(asc(t.appointments.startsAt)),
    db
      .select({
        at: t.payments.at,
        kind: t.payments.kind,
        appointmentId: t.payments.appointmentId,
        concept: t.payments.concept,
        client: t.clients.name,
        method: t.payments.method,
        amount: t.payments.amount,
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
          gte(t.payments.at, start),
          lt(t.payments.at, end),
        ),
      )
      .orderBy(asc(t.payments.at)),
    allClients(db, workspaceId, end),
  ]);

  return [
    {
      sheet: h.bookings,
      stickyRowsCount: 1,
      columns: [8, 18, 24, 18, 22, 14, 12, 12, 12, 12, 12].map((width) => ({
        width,
      })),
      data: [
        [
          h.number,
          h.when,
          h.client,
          h.phone,
          h.service,
          h.staff,
          h.status,
          h.source,
          h.price,
          h.paid,
          h.owed,
        ].map(header),
        ...bookings.map((b) => [
          number(b.id),
          when(b.startsAt),
          text(b.client),
          text(b.phone),
          text(b.service),
          text(b.staff),
          text(words.status[b.status]),
          text(words.source[b.source]),
          amount(b.price),
          amount(b.paid),
          amount(
            b.status === 'done' || b.status === 'arrived'
              ? b.price - b.paid
              : 0,
          ),
        ]),
      ],
    },
    {
      sheet: h.cash,
      stickyRowsCount: 1,
      columns: [18, 10, 8, 28, 14, 12].map((width) => ({ width })),
      data: [
        [h.when, h.kind, h.number, h.concept, h.method, h.amount].map(header),
        ...money.map((m) => [
          when(m.at),
          text(words.kind[m.kind]),
          m.appointmentId === null ? text('') : number(m.appointmentId),
          text(m.kind === 'sale' ? m.client : m.concept),
          text(words.method[m.method]),
          amount(m.kind === 'sale' ? m.amount : -m.amount),
        ]),
      ],
    },
    {
      sheet: h.clients,
      stickyRowsCount: 1,
      columns: [8, 24, 18, 10, 14, 12, 20].map((width) => ({ width })),
      data: [
        [h.number, h.client, h.phone, h.visits, h.day, h.spent, h.standing].map(
          header,
        ),
        ...clients
          .toSorted((a, b) => a.id - b.id)
          .map((c) => [
            number(c.id),
            text(c.name),
            text(c.phone),
            number(c.visits),
            c.lastVisit
              ? {
                  value: instantAt(c.lastVisit, 0, 'UTC'),
                  type: Date,
                  format: h.dayFormat,
                }
              : text(''),
            amount(c.spent),
            text(words.standing[c.standing.kind]),
          ]),
      ],
    },
  ];
}

export async function exportWorkbook(
  db: Db,
  workspaceId: string,
  range: { from: Day; to: Day },
  locale: Locale,
): Promise<ArrayBuffer> {
  return writeXlsxFile(
    await exportSheets(db, workspaceId, range, locale),
  ).toArrayBuffer();
}

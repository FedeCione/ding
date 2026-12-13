import type { Shift } from '../availability';
import {
  addDays,
  dayOf,
  daysBetween,
  instantAt,
  weekdayOf,
  type Day,
} from '../time';
import {
  PAPERS,
  type AppointmentStatus,
  type BusinessType,
  type Locale,
  type Paper,
  type PaymentMethod,
  type Source,
} from '../types';
import { cashFloat, nicePrice, priceScale } from '../money';
import { createRandom } from './random';
import { FIRST_NAMES, LAST_NAMES, TEMPLATES } from './templates';

export interface SampleInput {
  type: BusinessType;
  locale: Locale;
  /** The visitor's present. Everything is dated around it. */
  asOf: Date;
  timeZone: string;
  seed: string;
}

export interface SampleStaff {
  id: number;
  name: string;
  title: string;
  paper: Paper;
  serviceIds: number[];
}

export interface SampleService {
  id: number;
  name: string;
  minutes: number;
  /** In cents, like every amount in the system. */
  price: number;
}

export interface SampleClient {
  id: number;
  name: string;
  phone: string;
  note: string;
  createdAt: Date;
}

export interface SampleAppointment {
  /** Also the number printed on the booking. */
  id: number;
  clientId: number;
  staffId: number;
  serviceId: number;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  source: Source;
  price: number;
  createdAt: Date;
}

export interface SamplePayment {
  kind: 'sale' | 'expense';
  appointmentId: number | null;
  concept: string;
  amount: number;
  method: PaymentMethod;
  at: Date;
}

export interface SampleClosing {
  day: Day;
  opening: number;
  expected: number;
  counted: number;
  closedAt: Date;
}

export interface Sample {
  staff: SampleStaff[];
  services: SampleService[];
  shifts: Shift[];
  clients: SampleClient[];
  appointments: SampleAppointment[];
  payments: SamplePayment[];
  closings: SampleClosing[];
}

/** Eight full weeks, so a report can compare a month with the one before. */
const DAYS_BACK = 56;
const DAYS_AHEAD = 13;
const FIRST_NUMBER = 1840;
const LAPSED_CLIENTS = 9;
/** What one professional does on a usual day. */
const VISITS_PER_DAY = 4.5;
const OWING = 4;
/** The landing page and the full system build the same business with it. */
export const SAMPLE_SEED = 'timbre';

const MINUTE = 60_000;
const HOUR = 60;

interface Regular {
  client: SampleClient;
  staffId: number;
  cadence: number;
  /** What this client usually asks for. */
  usual: SampleService;
  /** Days from today, so that comparing two of them costs nothing. */
  lastVisit: number | null;
}

/** Share of the bookings that bring someone new. */
const NEW_CLIENTS = 0.1;

export function buildSample(input: SampleInput): Sample {
  const { asOf, locale, timeZone, type } = input;
  const template = TEMPLATES[locale][type];
  const today = dayOf(asOf, timeZone);
  const scale = priceScale(timeZone);
  const float = cashFloat(timeZone);
  const random = createRandom(`${input.seed}/${type}/${locale}/${today}`);
  const offsetOf = (day: Day) => daysBetween(today, day);

  // Business hours never cross a clock change, which happens at night, so
  // each day needs the time zone only once.
  const noons = new Map<Day, number>();
  const at = (day: Day, minutes: number) => {
    let noon = noons.get(day);
    if (noon === undefined) {
      noon = +instantAt(day, 12 * HOUR, timeZone);
      noons.set(day, noon);
    }
    return new Date(noon + (minutes - 12 * HOUR) * MINUTE);
  };

  const services = template.services.map((service, index) => ({
    id: index + 1,
    name: service.name,
    minutes: service.minutes,
    price: nicePrice(service.price * scale) * 100,
  }));
  const staff = template.staff.map((person, index) => ({
    id: index + 1,
    name: person.name,
    title: person.title,
    paper: PAPERS[index],
    serviceIds: person.does.map((position) => position + 1),
  }));
  const shifts = buildShifts(staff, today, template.open, template.close);

  const weightOf = (service: SampleService) =>
    template.services[service.id - 1].weight;
  const doneBy = (person: SampleStaff) =>
    services.filter((service) => person.serviceIds.includes(service.id));

  const clients: SampleClient[] = [];
  const regulars: Regular[] = [];
  const names = new Set<string>();

  const addRegular = (
    staffId: number,
    joined: Day,
    lastVisit: number | null,
  ) => {
    const person = staff[staffId - 1];
    let name: string;
    do {
      name = `${random.pick(FIRST_NAMES[locale])} ${random.pick(LAST_NAMES[locale])}`;
    } while (names.has(name));
    names.add(name);
    const client: SampleClient = {
      id: clients.length + 1,
      name,
      // 555-0100 to 555-0199 are reserved for fiction.
      phone: `(${random.between(200, 899)}) 555-01${String(random.between(0, 99)).padStart(2, '0')}`,
      note: random.chance(0.35) ? random.pick(template.notes) : '',
      createdAt: at(joined, random.between(9, 17) * HOUR),
    };
    clients.push(client);
    const regular: Regular = {
      client,
      staffId,
      cadence: random.between(...template.cadence),
      usual: random.weighted(doneBy(person), weightOf),
      lastVisit,
    };
    regulars.push(regular);
    return regular;
  };

  const drafts: Omit<SampleAppointment, 'id'>[] = [];

  const book = (
    regular: Regular,
    service: SampleService,
    day: Day,
    start: number,
  ) => {
    const startsAt = at(day, start);
    const endsAt = new Date(+startsAt + service.minutes * MINUTE);
    const source: Source = random.chance(0.48) ? 'online' : 'desk';
    const takenBefore = random.between(2, 8 * 24) * HOUR * MINUTE;
    const status = statusOf(startsAt, endsAt, asOf, random.chance);
    drafts.push({
      clientId: regular.client.id,
      staffId: regular.staffId,
      serviceId: service.id,
      startsAt,
      endsAt,
      status,
      source,
      price: service.price,
      createdAt: new Date(Math.min(+startsAt, +asOf) - takenBefore),
    });
    regular.lastVisit = offsetOf(day);
  };

  // Regulars who came for a while and stopped: the ones worth a message.
  const start = addDays(today, -DAYS_BACK);
  const firstShift = (staffId: number, day: Day) =>
    shifts.find((s) => s.staffId === staffId && s.weekday === weekdayOf(day));
  const lapsedDays = new Set<string>();
  for (let i = 0; i < LAPSED_CLIENTS; i += 1) {
    const person = staff[i % staff.length];
    const cadence = random.between(16, 28);
    const visits = random.between(3, 5);
    const last = addDays(start, -random.between(2, 12));
    const joined = addDays(last, -cadence * (visits - 1));
    const regular = addRegular(person.id, joined, null);
    const usual = regular.usual;
    for (let visit = 0; visit < visits; visit += 1) {
      let day = addDays(joined, cadence * visit + random.between(-2, 2));
      while (
        day >= start ||
        !firstShift(person.id, day) ||
        lapsedDays.has(`${person.id}/${day}`)
      ) {
        day = addDays(day, -1);
      }
      lapsedDays.add(`${person.id}/${day}`);
      book(regular, usual, day, firstShift(person.id, day)!.start + HOUR);
    }
    regulars.pop();
  }

  // Enough regulars to fill a usual day, each one due on a different date.
  const usualCadence = (template.cadence[0] + template.cadence[1]) / 2;
  for (const person of staff) {
    const pool = Math.round(VISITS_PER_DAY * usualCadence * 0.75);
    for (let i = 0; i < pool; i += 1) {
      const ago = random.between(1, template.cadence[1]);
      addRegular(person.id, addDays(start, -ago - 30), -DAYS_BACK - ago);
    }
  }
  const dueBy = new Map(staff.map((person) => [person.id, [] as Regular[]]));
  for (const regular of regulars) dueBy.get(regular.staffId)!.push(regular);

  for (let offset = -DAYS_BACK; offset <= DAYS_AHEAD; offset += 1) {
    const day = addDays(today, offset);
    const load = loadOn(offset, weekdayOf(day));
    for (const shift of shifts) {
      if (shift.weekday !== weekdayOf(day)) continue;
      const person = staff[shift.staffId - 1];
      const options = doneBy(person);
      const free = freeWindow(offset, shift, random.between);

      let time = shift.start;
      while (time < shift.end) {
        const limit = free && time < free.end ? free.start : shift.end;
        const fitting = options.filter((o) => time + o.minutes <= limit);
        if (free && time >= free.start && time < free.end) {
          time = free.end;
          continue;
        }
        if (!fitting.length || !random.chance(load)) {
          time += 30;
          continue;
        }
        const due = dueBy
          .get(person.id)!
          .filter(
            (r) =>
              r.lastVisit === null || offset - r.lastVisit >= r.cadence * 0.85,
          );
        let regular: Regular;
        if (!due.length || random.chance(NEW_CLIENTS)) {
          regular = addRegular(person.id, day, null);
          dueBy.get(person.id)!.push(regular);
        } else {
          regular = random.pick(due);
        }
        const service =
          fitting.includes(regular.usual) && random.chance(0.75)
            ? regular.usual
            : random.weighted(fitting, weightOf);
        book(regular, service, day, time);
        time += service.minutes;
      }
    }
  }

  // Regulars who were not due during these weeks never show up, so they are
  // left out. The rest exist from the moment of their first booking.
  const renumbered = new Map<number, SampleClient>();
  for (const draft of drafts.toSorted((a, b) => +a.createdAt - +b.createdAt)) {
    let client = renumbered.get(draft.clientId);
    if (!client) {
      const original = clients[draft.clientId - 1];
      client = { ...original, id: renumbered.size + 1 };
      if (draft.createdAt < client.createdAt)
        client.createdAt = draft.createdAt;
      renumbered.set(draft.clientId, client);
    }
    draft.clientId = client.id;
  }

  const appointments = drafts
    .sort((a, b) => +a.createdAt - +b.createdAt || +a.startsAt - +b.startsAt)
    .map((draft, index) => ({ id: FIRST_NUMBER + index, ...draft }));

  const owing = new Set<number>();
  const recent = appointments.filter(
    (a) => a.status === 'done' && +asOf - +a.endsAt < 21 * 24 * HOUR * MINUTE,
  );
  while (owing.size < Math.min(OWING, recent.length)) {
    owing.add(random.pick(recent).id);
  }

  const payments: SamplePayment[] = appointments
    .filter((a) => a.status === 'done' && !owing.has(a.id))
    .map((a) => ({
      kind: 'sale',
      appointmentId: a.id,
      concept: '',
      amount: a.price,
      method: random.weighted(['cash', 'transfer', 'card'] as const, (m) =>
        m === 'cash' ? 35 : m === 'transfer' ? 40 : 25,
      ),
      at: new Date(Math.min(+a.endsAt + random.between(1, 8) * MINUTE, +asOf)),
    }));

  const cashByDay = new Map<Day, number>();
  for (const p of payments) {
    if (p.method !== 'cash') continue;
    const day = dayOf(p.at, timeZone);
    cashByDay.set(day, (cashByDay.get(day) ?? 0) + p.amount);
  }

  const closings: SampleClosing[] = [];
  for (let offset = -DAYS_BACK; offset <= 0; offset += 1) {
    const day = addDays(today, offset);
    if (!shifts.some((s) => s.weekday === weekdayOf(day))) continue;
    const cashSales = cashByDay.get(day) ?? 0;
    let expected = float + cashSales;

    if (random.chance(0.35)) {
      const { concept, amount } = random.pick(template.expenses);
      const spent = nicePrice(random.between(...amount) * scale) * 100;
      const when = at(day, random.between(10 * 60, 17 * 60));
      if (when <= asOf) {
        const inCash = spent <= cashSales / 2;
        if (inCash) expected -= spent;
        payments.push({
          kind: 'expense',
          appointmentId: null,
          concept,
          amount: spent,
          method: inCash ? 'cash' : 'transfer',
          at: when,
        });
      }
    }

    if (offset < 0) {
      const off = random.chance(0.12)
        ? random.pick([-5, -2, 1, 3]) * nicePrice(scale) * 100
        : 0;
      closings.push({
        day,
        opening: float,
        expected,
        counted: expected + off,
        closedAt: at(day, template.close * HOUR + 15),
      });
    }
  }

  return {
    staff,
    services,
    shifts,
    clients: [...renumbered.values()],
    appointments,
    payments,
    closings,
  };
}

/** Open six days a week. The closed one is never today nor tomorrow. */
function buildShifts(
  staff: SampleStaff[],
  today: Day,
  open: number,
  close: number,
): Shift[] {
  const weekday = weekdayOf(today);
  const closed = weekday === 6 || weekday === 0 ? (weekday + 4) % 7 : 0;
  const dayOff = [null, (weekday + 2) % 7, null, (weekday + 5) % 7];
  const hours = [
    [[open, close - 2]],
    [[open + 2, close]],
    [
      [open, 13],
      [14, close],
    ],
    [[open + 1, close - 1]],
  ];

  return staff.flatMap((person, index) =>
    [0, 1, 2, 3, 4, 5, 6]
      .filter((day) => day !== closed && day !== dayOff[index])
      .flatMap((day) =>
        hours[index].map(([from, to]) => ({
          staffId: person.id,
          weekday: day,
          start: from * HOUR,
          end: to * HOUR,
        })),
      ),
  );
}

/** How full a day is. Later weeks are busier, and so is the end of the week. */
function loadOn(offset: number, weekday: number): number {
  const ahead = [0.42, 0.33, 0.27, 0.22, 0.19, 0.16, 0.14];
  if (offset > 0) return ahead[offset - 1] ?? 0.08;
  const week = [0.42, 0.34, 0.34, 0.38, 0.42, 0.52, 0.55][weekday];
  return week * (1 + offset / 300);
}

/** Today and tomorrow everyone keeps a gap, so there is always room to book. */
function freeWindow(
  offset: number,
  shift: Shift,
  between: (min: number, max: number) => number,
) {
  const length = offset === 1 ? 150 : offset === 0 ? 60 : 0;
  if (!length || shift.end - shift.start < length) return null;
  const steps = Math.floor((shift.end - shift.start - length) / 30);
  const start = shift.start + between(0, steps) * 30;
  return { start, end: start + length };
}

function statusOf(
  startsAt: Date,
  endsAt: Date,
  asOf: Date,
  chance: (probability: number) => boolean,
): AppointmentStatus {
  const missed = chance(0.035);
  const cancelled = chance(0.045);
  if (startsAt > asOf) return 'booked';
  if (endsAt > asOf) return 'arrived';
  return missed ? 'no_show' : cancelled ? 'cancelled' : 'done';
}

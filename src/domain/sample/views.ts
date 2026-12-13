import type { AgendaDay } from '@/server/agenda';
import type { BookingContext } from '@/server/bookings';
import { openSlots } from '../availability';
import {
  addDays,
  dayOf,
  instantAt,
  weekdayOf,
  type Day,
  type Minutes,
} from '../time';
import { FREES_THE_TIME } from '../types';
import type { Sample, SampleAppointment } from './build';

/**
 * What the server would answer, computed from a sample in the browser. The
 * landing page uses it to run the demo without touching the database.
 */
export function sampleAgenda(
  sample: Sample,
  day: Day,
  timeZone: string,
  version = 1,
): AgendaDay {
  const clients = new Map(sample.clients.map((c) => [c.id, c]));
  const services = new Map(sample.services.map((s) => [s.id, s]));
  const paid = new Map<number, number>();
  for (const p of sample.payments) {
    if (p.appointmentId === null) continue;
    paid.set(p.appointmentId, (paid.get(p.appointmentId) ?? 0) + p.amount);
  }
  const shifts = sample.shifts.filter((s) => s.weekday === weekdayOf(day));
  const monday = addDays(day, -((weekdayOf(day) + 6) % 7));
  const live = sample.appointments.filter(
    (a) => !FREES_THE_TIME.includes(a.status),
  );

  return {
    day,
    version,
    open: shifts.length ? Math.min(...shifts.map((s) => s.start)) : 9 * 60,
    close: shifts.length ? Math.max(...shifts.map((s) => s.end)) : 18 * 60,
    staff: sample.staff.map(({ serviceIds: _, ...person }) => ({
      ...person,
      shifts: shifts
        .filter((s) => s.staffId === person.id)
        .map(({ start, end }) => ({ start, end })),
    })),
    appointments: sample.appointments
      .filter((a) => dayOf(a.startsAt, timeZone) === day)
      .toSorted((a, b) => +a.startsAt - +b.startsAt)
      .map((a) => {
        const client = clients.get(a.clientId)!;
        return {
          id: a.id,
          staffId: a.staffId,
          clientId: a.clientId,
          clientName: client.name,
          clientPhone: client.phone,
          serviceId: a.serviceId,
          serviceName: services.get(a.serviceId)!.name,
          startsAt: a.startsAt.toISOString(),
          endsAt: a.endsAt.toISOString(),
          status: a.status,
          source: a.source,
          price: a.price,
          owed:
            a.status === 'done' || a.status === 'arrived'
              ? a.price - (paid.get(a.id) ?? 0)
              : 0,
          createdAt: a.createdAt.toISOString(),
        };
      }),
    week: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      return {
        day: date,
        count: live.filter((a) => dayOf(a.startsAt, timeZone) === date).length,
      };
    }),
  };
}

export function sampleContext(
  sample: Sample,
  now: Date,
  timeZone: string,
  days = 14,
): BookingContext {
  const today = dayOf(now, timeZone);
  const end = instantAt(addDays(today, days), 0, timeZone);
  return {
    timeZone,
    now: now.toISOString(),
    days: Array.from({ length: days }, (_, i) => addDays(today, i)),
    services: sample.services.map((s) => ({
      id: s.id,
      name: s.name,
      minutes: s.minutes,
      price: s.price,
      staffIds: sample.staff
        .filter((person) => person.serviceIds.includes(s.id))
        .map((person) => person.id),
    })),
    staff: sample.staff.map(({ id, name, title, paper }) => ({
      id,
      name,
      title,
      paper,
    })),
    shifts: sample.shifts,
    busy: sample.appointments
      .filter(
        (a) =>
          !FREES_THE_TIME.includes(a.status) &&
          a.endsAt > now &&
          a.startsAt < end,
      )
      .map((a) => ({
        staffId: a.staffId,
        start: a.startsAt.toISOString(),
        end: a.endsAt.toISOString(),
      })),
  };
}

/** Books on a sample, as the server would, and returns the new sample. */
export function bookOnSample(
  sample: Sample,
  request: {
    serviceId: number;
    staffId: number | null;
    day: Day;
    start: Minutes;
    name: string;
    phone: string;
  },
  now: Date,
  timeZone: string,
): { sample: Sample; appointment: SampleAppointment } | null {
  const service = sample.services.find((s) => s.id === request.serviceId);
  if (!service) return null;
  const capable = sample.staff
    .filter((s) => s.serviceIds.includes(service.id))
    .map((s) => s.id);
  const slot = openSlots({
    day: request.day,
    timeZone,
    minutes: service.minutes,
    staffIds:
      request.staffId === null
        ? capable
        : capable.filter((id) => id === request.staffId),
    shifts: sample.shifts,
    busy: sample.appointments
      .filter((a) => !FREES_THE_TIME.includes(a.status))
      .map((a) => ({ staffId: a.staffId, start: a.startsAt, end: a.endsAt })),
    now,
  }).find((s) => s.start === request.start);
  if (!slot) return null;

  const clientId = Math.max(0, ...sample.clients.map((c) => c.id)) + 1;
  const startsAt = instantAt(request.day, request.start, timeZone);
  const appointment: SampleAppointment = {
    id: Math.max(0, ...sample.appointments.map((a) => a.id)) + 1,
    clientId,
    staffId: slot.staffIds[0],
    serviceId: service.id,
    startsAt,
    endsAt: new Date(+startsAt + service.minutes * 60_000),
    status: 'booked',
    source: 'online',
    price: service.price,
    createdAt: now,
  };
  return {
    appointment,
    sample: {
      ...sample,
      clients: [
        ...sample.clients,
        {
          id: clientId,
          name: request.name,
          phone: request.phone,
          note: '',
          createdAt: now,
        },
      ],
      appointments: [...sample.appointments, appointment],
    },
  };
}

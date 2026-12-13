import { openSlots } from '@/domain/availability';
import { buildSample } from '@/domain/sample/build';
import { makeTestDb } from '../db/testing';
import type { Db } from '../db/types';
import { createWorkspace, type NewWorkspace } from '../workspace';

export const TZ = 'America/Argentina/Buenos_Aires';
/** Saturday 15:00 in Buenos Aires. */
export const NOW = new Date('2026-12-12T18:00:00Z');

export const makeNewWorkspace = (
  changes: Partial<NewWorkspace> = {},
): NewWorkspace => ({
  type: 'salon',
  locale: 'es',
  name: null,
  timeZone: TZ,
  seed: 'tests',
  asOf: NOW,
  origin: null,
  ...changes,
});

// One database per test file: each test gets its own business in it.
let shared: Promise<Db> | undefined;

/** A new sample business, the database it lives in, and that sample. */
export async function makeBusiness(changes: Partial<NewWorkspace> = {}) {
  const input = makeNewWorkspace(changes);
  shared ??= makeTestDb();
  const db = await shared;
  const { id, slug } = await createWorkspace(db, input, NOW);
  return { db, id, slug, sample: buildSample(input), input };
}

/** The first free time on `day` for a service of the sample, if any. */
export function freeSlot(
  sample: ReturnType<typeof buildSample>,
  day: string,
  serviceId = sample.services[0].id,
) {
  const service = sample.services.find((s) => s.id === serviceId)!;
  const slot = openSlots({
    day,
    timeZone: TZ,
    minutes: service.minutes,
    staffIds: sample.staff
      .filter((s) => s.serviceIds.includes(service.id))
      .map((s) => s.id),
    shifts: sample.shifts,
    busy: sample.appointments
      .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
      .map((a) => ({ staffId: a.staffId, start: a.startsAt, end: a.endsAt })),
    now: NOW,
  })[0];
  return { serviceId, day, start: slot.start, staffId: slot.staffIds[0] };
}

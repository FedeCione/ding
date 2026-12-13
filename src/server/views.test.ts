import { describe, expect, it } from 'vitest';
import {
  sampleAgenda,
  bookOnSample,
  sampleContext,
} from '@/domain/sample/views';
import { addDays, dayOf } from '@/domain/time';
import { agendaDay } from './agenda';
import { bookingContext } from './bookings';
import { freeSlot, makeBusiness, NOW, TZ } from './testing/business';

const TODAY = dayOf(NOW, TZ);

describe('the landing page demo', () => {
  it('shows the same agenda the server would', async () => {
    const { db, id, sample } = await makeBusiness();

    const fromServer = await agendaDay(db, id, TODAY, NOW);
    const inBrowser = sampleAgenda(sample, TODAY, TZ, fromServer.version);

    expect(inBrowser).toEqual(fromServer);
  });

  it('offers the same free times the server would', async () => {
    const { db, id, sample } = await makeBusiness();

    const fromServer = await bookingContext(db, id, NOW);
    const inBrowser = sampleContext(sample, NOW, TZ);

    expect(inBrowser.services).toEqual(fromServer.services);
    expect(inBrowser.days).toEqual(fromServer.days);
    const byTime = (a: { start: string }, b: { start: string }) =>
      a.start.localeCompare(b.start);
    expect(inBrowser.busy.toSorted(byTime)).toEqual(
      fromServer.busy.toSorted(byTime),
    );
  });

  it('books a free time once, and refuses it the second time', async () => {
    const { sample } = await makeBusiness();
    const free = freeSlot(sample, addDays(TODAY, 1));
    const request = {
      ...free,
      staffId: null,
      name: 'Lucía Romero',
      phone: '(11) 5555-0199',
    };

    const first = bookOnSample(sample, request, NOW, TZ);

    expect(first?.appointment).toMatchObject({
      status: 'booked',
      source: 'online',
      id: Math.max(...sample.appointments.map((a) => a.id)) + 1,
    });
    expect(
      sampleAgenda(first!.sample, request.day, TZ).appointments.map(
        (a) => a.clientName,
      ),
    ).toContain('Lucía Romero');
    expect(
      bookOnSample(
        first!.sample,
        { ...request, staffId: free.staffId },
        NOW,
        TZ,
      ),
    ).toBeNull();
  });
});

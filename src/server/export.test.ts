import { describe, expect, it } from 'vitest';
import { addDays, dayOf } from '@/domain/time';
import { exportSheets, exportWorkbook } from './export';
import { makeBusiness, NOW, TZ } from './testing/business';

const TODAY = dayOf(NOW, TZ);

describe('export', () => {
  it('puts bookings, money and clients in three sheets, in the owner’s language', async () => {
    const { db, id, sample } = await makeBusiness();
    const from = addDays(TODAY, -6);
    const inRange = sample.appointments.filter((a) => {
      const day = dayOf(a.startsAt, TZ);
      return day >= from && day <= TODAY;
    });

    const sheets = await exportSheets(db, id, { from, to: TODAY }, 'es');

    expect(sheets.map((s) => s.sheet)).toEqual([
      'Reservas',
      'Caja',
      'Clientes',
    ]);
    const [bookings, cash, clients] = sheets;
    expect(bookings.data[0][0]).toMatchObject({ value: 'N.º' });
    expect(bookings.data).toHaveLength(inRange.length + 1);
    expect(cash.data.length).toBeGreaterThan(1);
    expect(clients.data).toHaveLength(sample.clients.length + 1);
    expect(bookings.stickyRowsCount).toBe(1);
  });

  it('writes local times and amounts in units, not cents', async () => {
    const { db, id, sample } = await makeBusiness();
    const first = sample.appointments.find(
      (a) => dayOf(a.startsAt, TZ) === TODAY,
    )!;

    const [bookings] = await exportSheets(
      db,
      id,
      { from: TODAY, to: TODAY },
      'en',
    );
    const row = bookings.data.find(
      (cells: unknown[]) => (cells[0] as { value: number }).value === first.id,
    )!;

    const when = (row[1] as { value: Date }).value;
    expect(when.getUTCHours()).toBe(
      Number(
        first.startsAt.toLocaleString('en-US', {
          timeZone: TZ,
          hour: 'numeric',
          hourCycle: 'h23',
        }),
      ),
    );
    expect(row).toContainEqual(
      expect.objectContaining({ value: first.price / 100 }),
    );
  });

  it('makes a real .xlsx file', async () => {
    const { db, id } = await makeBusiness();

    const file = Buffer.from(
      await exportWorkbook(db, id, { from: TODAY, to: TODAY }, 'es'),
    );

    expect(file.subarray(0, 2).toString()).toBe('PK');
    expect(file.includes('xl/worksheets/sheet3.xml')).toBe(true);
  });
});

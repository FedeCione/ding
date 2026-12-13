import { describe, expect, it } from 'vitest';
import { can } from './permissions';

describe('can', () => {
  it('lets the front desk run the day', () => {
    expect(can('desk', 'agenda')).toBe(true);
    expect(can('desk', 'bookings')).toBe(true);
    expect(can('desk', 'clients')).toBe(true);
    expect(can('desk', 'charge')).toBe(true);
    expect(can('desk', 'closeCash')).toBe(true);
  });

  it('keeps the numbers of the business for the owner', () => {
    expect(can('desk', 'reports')).toBe(false);
    expect(can('desk', 'export')).toBe(false);
    expect(can('desk', 'pastCash')).toBe(false);
    expect(can('desk', 'settings')).toBe(false);
    expect(can('owner', 'reports')).toBe(true);
    expect(can('owner', 'export')).toBe(true);
    expect(can('owner', 'settings')).toBe(true);
  });
});

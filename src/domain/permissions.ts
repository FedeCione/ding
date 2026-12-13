import type { Role } from './types';

const DESK = ['agenda', 'bookings', 'clients', 'charge', 'closeCash'] as const;
const OWNER_ONLY = ['reports', 'export', 'pastCash', 'settings'] as const;

export type Permission = (typeof DESK)[number] | (typeof OWNER_ONLY)[number];

const GRANTS: Record<Role, ReadonlySet<Permission>> = {
  desk: new Set(DESK),
  owner: new Set([...DESK, ...OWNER_ONLY]),
};

export function can(role: Role, permission: Permission): boolean {
  return GRANTS[role].has(permission);
}

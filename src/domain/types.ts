export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const BUSINESS_TYPES = ['salon', 'clinic', 'workshop', 'pets'] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const ROLES = ['owner', 'desk'] as const;
export type Role = (typeof ROLES)[number];

export const APPOINTMENT_STATUSES = [
  'booked',
  'arrived',
  'done',
  'cancelled',
  'no_show',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** A cancelled or missed booking frees its time for someone else. */
export const FREES_THE_TIME: readonly AppointmentStatus[] = [
  'cancelled',
  'no_show',
];

export const PAYMENT_METHODS = ['cash', 'transfer', 'card'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const SOURCES = ['desk', 'online'] as const;
export type Source = (typeof SOURCES)[number];

/** Each professional's bookings are printed on their own colour of paper. */
export const PAPERS = ['canary', 'pink', 'blue', 'green'] as const;
export type Paper = (typeof PAPERS)[number];

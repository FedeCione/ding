import type {
  AppointmentStatus,
  BusinessType,
  Locale,
  PaymentMethod,
  Source,
} from '@/domain/types';
import type { Standing } from '@/domain/standing';

/** The business's own vocabulary, shared by the screens and the exports. */
export interface Words {
  status: Record<AppointmentStatus, string>;
  method: Record<PaymentMethod, string>;
  source: Record<Source, string>;
  kind: Record<'sale' | 'expense', string>;
  standing: Record<Standing['kind'], string>;
  type: Record<BusinessType, string>;
}

export const WORDS: Record<Locale, Words> = {
  es: {
    status: {
      booked: 'Reservada',
      arrived: 'Llegó',
      done: 'Atendida',
      cancelled: 'Cancelada',
      no_show: 'No vino',
    },
    method: { cash: 'Efectivo', transfer: 'Transferencia', card: 'Tarjeta' },
    source: { desk: 'Recepción', online: 'En línea' },
    kind: { sale: 'Cobro', expense: 'Gasto' },
    standing: {
      new: 'Nuevo',
      booked: 'Con reserva',
      regular: 'Habitual',
      lapsed: 'Dejó de venir',
    },
    type: {
      salon: 'Peluquería',
      clinic: 'Consultorio',
      workshop: 'Taller',
      pets: 'Veterinaria',
    },
  },
  en: {
    status: {
      booked: 'Booked',
      arrived: 'Arrived',
      done: 'Done',
      cancelled: 'Cancelled',
      no_show: 'No-show',
    },
    method: { cash: 'Cash', transfer: 'Transfer', card: 'Card' },
    source: { desk: 'Front desk', online: 'Online' },
    kind: { sale: 'Payment', expense: 'Expense' },
    standing: {
      new: 'New',
      booked: 'Booked',
      regular: 'Regular',
      lapsed: 'Stopped coming',
    },
    type: {
      salon: 'Hair salon',
      clinic: 'Clinic',
      workshop: 'Garage',
      pets: 'Vet',
    },
  },
};

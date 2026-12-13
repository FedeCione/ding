'use client';

import { useRouter } from 'next/navigation';
import type { Currency } from '@/domain/money';
import type { Locale } from '@/domain/types';
import type { BookingContext } from '@/server/bookings';
import { BookingFlow, type FlowRequest } from '@/ui/BookingFlow';
import { publicBookAction } from '../../../actions';

/** The business's own booking page: what its clients open from the QR. */
export function PublicBooking({
  slug,
  context,
  businessName,
  locale,
  currency,
}: {
  slug: string;
  context: BookingContext;
  businessName: string;
  locale: Locale;
  currency: Currency;
}) {
  const router = useRouter();
  const book = async (request: FlowRequest) => {
    const result = await publicBookAction(slug, request);
    // Fetch the free times again, so a second booking sees the first one.
    if (result.ok) router.refresh();
    return result;
  };
  return (
    <BookingFlow
      context={context}
      businessName={businessName}
      locale={locale}
      currency={currency}
      onBook={book}
    />
  );
}

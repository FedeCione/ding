import type { Metadata } from 'next';
import { io } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { currencyFor } from '@/domain/money';
import { DICTIONARIES, fill, isLocale } from '@/i18n/ui';
import { bookingContext } from '@/server/bookings';
import { db } from '@/server/context';
import { findWorkspaceBySlug } from '@/server/workspace';
import { BellIcon } from '@/ui/icons';
import { PublicBooking } from './PublicBooking';

// Throwaway demo pages: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function BookingPage({ params }: PageProps<'/[lang]/r/[slug]'>) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-3 py-4 sm:py-8">
      <Suspense
        fallback={
          <div aria-busy="true" className="sheet min-h-[540px] rounded-[4px]" />
        }
      >
        <Booking params={params} />
      </Suspense>
    </main>
  );
}

async function Booking({
  params,
}: {
  params: PageProps<'/[lang]/r/[slug]'>['params'];
}) {
  const { lang, slug } = await params;
  if (!isLocale(lang) || slug.length > 20) notFound();
  const t = DICTIONARIES[lang];
  await io();
  const now = new Date();
  const workspace = await findWorkspaceBySlug(db, slug, now);

  if (!workspace) {
    return (
      <div className="sheet grid justify-items-center gap-4 rounded-[4px] px-6 py-12 text-center">
        <BellIcon className="size-10" />
        <p className="text-ink-2">{t.bookingPage.gone}</p>
        <Link
          href={`/${lang}`}
          className="bg-pen hover:bg-pen-deep rounded-[4px] px-4 py-2 font-semibold text-white"
        >
          {t.bookingPage.tryIt}
        </Link>
      </div>
    );
  }

  const context = await bookingContext(db, workspace.id, now);
  return (
    <>
      <p className="text-ink-2 mb-3 px-1 text-[13px] leading-snug">
        {fill(t.bookingPage.note, { business: workspace.name })}
      </p>
      <div className="sheet perforated min-h-[540px] overflow-hidden rounded-[4px]">
        <PublicBooking
          slug={workspace.slug}
          context={context}
          businessName={workspace.name}
          locale={lang}
          currency={currencyFor(workspace.timeZone)}
        />
      </div>
      <Link
        href={`/${lang}`}
        className="text-ink-3 hover:text-ink mt-4 inline-flex items-center gap-1.5 self-center text-[13px]"
      >
        <BellIcon className="size-4" />
        {t.booking.poweredBy}
      </Link>
    </>
  );
}

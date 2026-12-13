import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { currencyFor } from '@/domain/money';
import { addDays, dayOf } from '@/domain/time';
import { DICTIONARIES, isLocale } from '@/i18n/ui';
import { agendaDay } from '@/server/agenda';
import { bookingContext } from '@/server/bookings';
import { db, requireBusiness } from '@/server/context';
import { AgendaView } from './AgendaView';

export const metadata = { title: 'Agenda' };

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

export default async function AgendaPage({
  params,
  searchParams,
}: PageProps<'/[lang]/app/agenda'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Suspense
      fallback={
        <p className="text-ink-3 p-4">
          {DICTIONARIES[lang].common.tabs.agenda}…
        </p>
      }
    >
      <Agenda lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

async function Agenda({
  lang,
  searchParams,
}: {
  lang: 'es' | 'en';
  searchParams: PageProps<'/[lang]/app/agenda'>['searchParams'];
}) {
  const { workspace, now } = await requireBusiness(lang);
  const query = await searchParams;
  const today = dayOf(now, workspace.timeZone);
  const asked = isDay(query.day) ? query.day : today;
  // A year either way is plenty for a demo and keeps queries bounded.
  const day =
    asked < addDays(today, -366) || asked > addDays(today, 366) ? today : asked;
  const selected = Number(query.id) || null;

  const [agenda, context] = await Promise.all([
    agendaDay(db, workspace.id, day, now),
    bookingContext(db, workspace.id, now),
  ]);

  return (
    <AgendaView
      key={day}
      lang={lang}
      agenda={agenda}
      context={context}
      today={today}
      now={now.toISOString()}
      currency={currencyFor(workspace.timeZone)}
      initialSelected={selected}
    />
  );
}

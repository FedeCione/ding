import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { currencyFor, money } from '@/domain/money';
import { DICTIONARIES, fill, isLocale } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import { clientDetail } from '@/server/clients';
import { db, requireBusiness } from '@/server/context';
import { dayLabel, dayOfIso, relative, timeOf } from '@/ui/format';
import { ChevronIcon } from '@/ui/icons';
import { ClientEdit, FollowUpForm } from './ClientForms';

export const metadata = { title: 'Cliente' };

// The client's number is only known per request, so the whole card streams in.
export default function ClientPage({
  params,
}: PageProps<'/[lang]/app/clients/[id]'>) {
  return (
    <Suspense fallback={<div aria-busy="true" className="min-h-[60vh]" />}>
      <Client params={params} />
    </Suspense>
  );
}

async function Client({
  params,
}: {
  params: PageProps<'/[lang]/app/clients/[id]'>['params'];
}) {
  const { lang, id: raw } = await params;
  if (!isLocale(lang)) notFound();
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const { workspace, now } = await requireBusiness(lang);
  const card = await clientDetail(db, workspace.id, id, now);
  if (!card) notFound();
  const t = DICTIONARIES[lang];
  const words = WORDS[lang];
  const currency = currencyFor(workspace.timeZone);
  const tz = workspace.timeZone;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <Link
          href={`/${lang}/app/clients`}
          className="text-pen mb-2 inline-flex items-center gap-1 text-sm hover:underline"
        >
          <ChevronIcon direction="left" className="size-4" />
          {t.common.tabs.clients}
        </Link>
        <h1 className="condensed text-3xl leading-tight font-bold">
          {card.client.name}
        </h1>
        <p className="text-ink-2 mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="tabular-nums">{card.client.phone}</span>
          <span
            className={
              card.standing.kind === 'lapsed' ? 'text-brass font-semibold' : ''
            }
          >
            {words.standing[card.standing.kind]}
          </span>
          {card.standing.usualGap ? (
            <span>{fill(t.clients.every, { n: card.standing.usualGap })}</span>
          ) : null}
          {card.owed > 0 ? (
            <span className="text-numbering font-semibold">
              {fill(t.clients.owed, {
                amount: money(card.owed, lang, currency),
              })}
            </span>
          ) : null}
        </p>

        <h2 className="mt-6 mb-2 font-semibold">{t.clients.history}</h2>
        {card.history.length ? (
          <ol className="border-rule divide-rule-soft divide-y rounded-[3px] border">
            {card.history.map((visit) => (
              <li
                key={visit.id}
                className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-3 py-2 text-sm"
              >
                <span className="numbering w-14 text-[12px]">{visit.id}</span>
                <Link
                  href={`/${lang}/app/agenda?day=${dayOfIso(visit.startsAt, tz)}&id=${visit.id}`}
                  className="w-44 first-letter:uppercase hover:underline"
                >
                  {dayLabel(dayOfIso(visit.startsAt, tz), lang, 'short')},{' '}
                  {timeOf(visit.startsAt, tz, lang)}
                </Link>
                <span className="min-w-0 flex-1">
                  {visit.serviceName}{' '}
                  <span className="text-ink-3">{visit.staffName}</span>
                </span>
                <span className="text-ink-2 w-24">
                  {words.status[visit.status]}
                </span>
                <span className="w-24 text-right tabular-nums">
                  {money(visit.price, lang, currency)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-ink-3 text-sm">{t.clients.noHistory}</p>
        )}
      </div>

      <aside className="grid content-start gap-6">
        <ClientEdit lang={lang} client={card.client} />
        <section className="grid gap-2">
          <h2 className="font-semibold">{t.clients.followUps}</h2>
          {card.followUps.length ? (
            <ul className="grid gap-2 text-sm">
              {card.followUps.map((f, index) => (
                <li
                  key={index}
                  className="border-rule rounded-[3px] border px-3 py-2"
                >
                  <span className="block">{f.note}</span>
                  <span className="text-ink-3 text-[13px]">
                    {relative(f.at, now, lang)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3 text-sm">{t.clients.noFollowUps}</p>
          )}
          <FollowUpForm lang={lang} clientId={card.client.id} />
        </section>
      </aside>
    </div>
  );
}

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { can } from '@/domain/permissions';
import { currencyFor, money } from '@/domain/money';
import { dayOf } from '@/domain/time';
import { DICTIONARIES, fill, isLocale } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import { cashDay, pastClosings } from '@/server/cash';
import { db, requireBusiness } from '@/server/context';
import { dayLabel, dayOfIso, timeOf } from '@/ui/format';
import { ChargeButton, CloseForm, ExpenseForm } from './CashForms';

export const metadata = { title: 'Caja' };

export default async function CashPage({
  params,
}: PageProps<'/[lang]/app/cash'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Suspense
      fallback={
        <p className="text-ink-3 p-4">{DICTIONARIES[lang].common.tabs.cash}…</p>
      }
    >
      <Cash lang={lang} />
    </Suspense>
  );
}

async function Cash({ lang }: { lang: 'es' | 'en' }) {
  const { session, workspace, now } = await requireBusiness(lang);
  const t = DICTIONARIES[lang];
  const words = WORDS[lang];
  const tz = workspace.timeZone;
  const today = dayOf(now, tz);
  const currency = currencyFor(tz);
  const owner = can(session.role, 'pastCash');
  const [cash, closings] = await Promise.all([
    cashDay(db, workspace.id, today, now),
    owner ? pastClosings(db, workspace.id, 14) : Promise.resolve([]),
  ]);
  const m = (cents: number) => money(cents, lang, currency);
  const cashIn = cash.sales.find((s) => s.method === 'cash')?.amount ?? 0;
  const cashOut = cash.movements
    .filter((mv) => mv.kind === 'expense' && mv.method === 'cash')
    .reduce((sum, mv) => sum + mv.amount, 0);
  const taken = cash.sales.reduce((sum, s) => sum + s.amount, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid min-w-0 content-start gap-6">
        <section className="grid gap-5 sm:grid-cols-2">
          <div className="border-rule rounded-[3px] border p-4">
            <h1 className="text-ink-2 text-sm first-letter:uppercase">
              {t.cash.title}, {dayLabel(today, lang)}
            </h1>
            <p className="text-ink-3 mt-3 text-[13px]">{t.cash.shouldHold}</p>
            <p className="condensed text-[2.6rem] leading-none font-bold">
              {m(cash.expected)}
            </p>
            <dl className="text-ink-2 mt-4 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              <dt>{t.cash.opening}</dt>
              <dd className="text-right tabular-nums">{m(cash.opening)}</dd>
              <dt>{t.cash.cashIn}</dt>
              <dd className="text-right tabular-nums">+ {m(cashIn)}</dd>
              <dt>{t.cash.cashOut}</dt>
              <dd className="text-right tabular-nums">− {m(cashOut)}</dd>
            </dl>
          </div>
          <div className="border-rule rounded-[3px] border p-4">
            <h2 className="text-ink-2 text-sm">{t.cash.takenToday}</h2>
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-2 text-[15px]">
              {cash.sales.map((s) => (
                <div key={s.method} className="contents">
                  <dt>{words.method[s.method]}</dt>
                  <dd className="text-right tabular-nums">{m(s.amount)}</dd>
                </div>
              ))}
              <dt className="border-rule border-t pt-2 font-semibold">
                {t.cash.total}
              </dt>
              <dd className="border-rule border-t pt-2 text-right font-semibold tabular-nums">
                {m(taken)}
              </dd>
            </dl>
          </div>
        </section>

        <section>
          <h2 className="mb-2 font-semibold">
            {t.cash.toCharge}{' '}
            <span className="text-ink-3 font-normal">
              {cash.toCharge.length}
            </span>
          </h2>
          {cash.toCharge.length ? (
            <ul className="border-rule divide-rule-soft divide-y rounded-[3px] border">
              {cash.toCharge.map((visit) => (
                <li
                  key={visit.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 text-sm"
                >
                  <span className="numbering w-12 text-[12px]">{visit.id}</span>
                  <Link
                    href={`/${lang}/app/agenda?day=${dayOfIso(visit.startsAt, tz)}&id=${visit.id}`}
                    className="w-44 whitespace-nowrap first-letter:uppercase hover:underline"
                  >
                    {dayOfIso(visit.startsAt, tz) === today
                      ? t.common.today
                      : dayLabel(dayOfIso(visit.startsAt, tz), lang, 'short')}
                    , {timeOf(visit.startsAt, tz, lang)}
                  </Link>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{visit.clientName}</span>{' '}
                    <span className="text-ink-3">{visit.serviceName}</span>
                  </span>
                  <ChargeButton
                    lang={lang}
                    id={visit.id}
                    owed={visit.owed}
                    currency={currency}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3 text-sm">{t.cash.nothingToCharge}</p>
          )}
        </section>

        <section>
          <h2 className="mb-2 font-semibold">{t.cash.movements}</h2>
          {cash.movements.length ? (
            <ul className="border-rule divide-rule-soft divide-y rounded-[3px] border">
              {cash.movements.toReversed().map((mv, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-baseline gap-x-4 px-3 py-2 text-sm"
                >
                  <span className="text-ink-3 w-[4.5rem] whitespace-nowrap tabular-nums">
                    {timeOf(mv.at, tz, lang)}
                  </span>
                  <span className="min-w-0 flex-1">
                    {mv.kind === 'sale' ? (
                      <>
                        <span className="numbering mr-2 text-[12px]">
                          {mv.appointmentId}
                        </span>
                        {mv.clientName}
                      </>
                    ) : (
                      <span>
                        {words.kind.expense}: {mv.concept}
                      </span>
                    )}
                  </span>
                  <span className="text-ink-2 w-28">
                    {words.method[mv.method]}
                  </span>
                  <span
                    className={`w-28 text-right tabular-nums ${mv.kind === 'expense' ? 'text-numbering' : ''}`}
                  >
                    {mv.kind === 'expense' ? `− ${m(mv.amount)}` : m(mv.amount)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3 text-sm">{t.cash.noMovements}</p>
          )}
        </section>
      </div>

      <aside className="grid content-start gap-6">
        <CloseForm
          lang={lang}
          currency={currency}
          expected={cash.expected}
          closing={
            cash.closing
              ? {
                  ...cash.closing,
                  line: fill(t.cash.closedAt, {
                    time: timeOf(cash.closing.closedAt, tz, lang),
                    counted: m(cash.closing.counted),
                    expected: m(cash.closing.expected),
                  }),
                }
              : null
          }
        />
        <ExpenseForm lang={lang} />
        <section>
          <h2 className="mb-2 font-semibold">{t.cash.past}</h2>
          {owner ? (
            <table className="w-full text-sm">
              <thead className="text-ink-3 text-left text-[13px]">
                <tr>
                  <th className="py-1 font-medium">{t.cash.day}</th>
                  <th className="py-1 text-right font-medium">
                    {t.cash.countedColumn}
                  </th>
                  <th className="py-1 text-right font-medium">
                    {t.cash.difference}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-rule-soft divide-y">
                {closings.map((c) => (
                  <tr key={c.day}>
                    <td className="py-1.5 first-letter:uppercase">
                      {dayLabel(c.day, lang, 'short')}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {m(c.counted)}
                    </td>
                    <td
                      className={`py-1.5 text-right tabular-nums ${c.difference < 0 ? 'text-numbering font-semibold' : c.difference > 0 ? 'text-stamp font-semibold' : 'text-ink-3'}`}
                    >
                      {c.difference === 0
                        ? '0'
                        : `${c.difference > 0 ? '+' : '−'} ${m(Math.abs(c.difference))}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-ink-3 text-sm">{t.cash.ownerOnly}</p>
          )}
        </section>
      </aside>
    </div>
  );
}

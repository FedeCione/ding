import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { currencyFor, money } from '@/domain/money';
import { DICTIONARIES, fill, isLocale } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import { listClients, type ClientFilter } from '@/server/clients';
import { db, requireBusiness } from '@/server/context';
import { dayLabel, relative } from '@/ui/format';
import { SearchIcon } from '@/ui/icons';
import { WriteButton } from './WriteButton';

export const metadata = { title: 'Clientes' };

const FILTERS: ClientFilter[] = ['all', 'lapsed', 'new'];

export default async function ClientsPage({
  params,
  searchParams,
}: PageProps<'/[lang]/app/clients'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Suspense
      fallback={
        <p className="text-ink-3 p-4">
          {DICTIONARIES[lang].common.tabs.clients}…
        </p>
      }
    >
      <Clients lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

async function Clients({
  lang,
  searchParams,
}: {
  lang: 'es' | 'en';
  searchParams: PageProps<'/[lang]/app/clients'>['searchParams'];
}) {
  const { workspace, now } = await requireBusiness(lang);
  const t = DICTIONARIES[lang];
  const words = WORDS[lang];
  const query = await searchParams;
  const filter = FILTERS.find((f) => f === query.filter) ?? 'all';
  const q = typeof query.q === 'string' ? query.q.slice(0, 40) : '';
  const list = await listClients(db, workspace.id, { query: q, filter }, now);
  const currency = currencyFor(workspace.timeZone);
  const link = (next: ClientFilter) =>
    `/${lang}/app/clients?filter=${next}${q ? `&q=${encodeURIComponent(q)}` : ''}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <nav
          aria-label={t.common.tabs.clients}
          className="flex flex-wrap gap-1.5"
        >
          {FILTERS.map((option) => (
            <Link
              key={option}
              href={link(option)}
              aria-current={option === filter ? 'page' : undefined}
              className={`rounded-[3px] border px-3 py-1.5 text-[14px] ${
                option === filter
                  ? 'border-ink bg-ink font-semibold text-white'
                  : 'border-rule hover:border-pen'
              }`}
            >
              {t.clients.filters[option]}{' '}
              <span
                className={option === filter ? 'text-white/75' : 'text-ink-3'}
              >
                {list.counts[option]}
              </span>
            </Link>
          ))}
        </nav>
        <form className="flex gap-1.5" action={`/${lang}/app/clients`}>
          <input type="hidden" name="filter" value={filter} />
          <input
            name="q"
            defaultValue={q}
            placeholder={t.clients.search}
            aria-label={t.clients.search}
            className="border-rule-strong bg-sheet-sunk w-56 rounded-[3px] border px-2.5 py-1.5 text-[14px]"
          />
          <button
            type="submit"
            aria-label={t.clients.searchButton}
            className="border-rule-strong hover:border-pen rounded-[3px] border px-2.5"
          >
            <SearchIcon className="size-4" />
          </button>
        </form>
      </div>

      {filter === 'lapsed' ? (
        <p className="text-ink-2 mb-3 text-sm">{t.clients.lapsedHelp}</p>
      ) : null}

      {list.rows.length ? (
        <div className="border-rule overflow-x-auto rounded-[3px] border">
          <table className="w-full min-w-[720px] border-collapse text-[14px]">
            <thead className="bg-sheet-sunk text-ink-2 text-left text-[13px]">
              <tr>
                <th className="px-3 py-2 font-medium">{t.clients.client}</th>
                <th className="px-3 py-2 text-right font-medium">
                  {t.clients.visits}
                </th>
                <th className="px-3 py-2 font-medium">{t.clients.lastVisit}</th>
                <th className="px-3 py-2 text-right font-medium">
                  {t.clients.spent}
                </th>
                <th className="px-3 py-2 font-medium">
                  {filter === 'lapsed' ? '' : t.clients.nextBooking}
                </th>
              </tr>
            </thead>
            <tbody className="divide-rule-soft divide-y">
              {list.rows.map((row) => (
                <tr key={row.id} className="hover:bg-pen-wash/50">
                  <td className="px-3 py-2">
                    <Link
                      href={`/${lang}/app/clients/${row.id}`}
                      className="font-medium hover:underline"
                    >
                      {row.name}
                    </Link>
                    <span className="text-ink-3 block text-[13px] tabular-nums">
                      {row.phone}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.visits}
                  </td>
                  <td className="px-3 py-2">
                    {row.lastVisit
                      ? relative(`${row.lastVisit}T12:00:00Z`, now, lang)
                      : t.clients.never}
                    {row.standing.usualGap ? (
                      <span className="text-ink-3 block text-[13px]">
                        {fill(t.clients.every, { n: row.standing.usualGap })}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {money(row.spent, lang, currency)}
                  </td>
                  <td className="px-3 py-2">
                    {filter === 'lapsed' || row.standing.kind === 'lapsed' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {filter !== 'lapsed' ? (
                          <span className="text-brass text-[13px] font-medium">
                            {words.standing.lapsed}
                          </span>
                        ) : null}
                        <WriteButton
                          lang={lang}
                          clientId={row.id}
                          message={fill(t.clients.message, {
                            first: row.name.split(' ')[0],
                            weeks: Math.max(
                              1,
                              Math.round((row.standing.daysSince ?? 0) / 7),
                            ),
                            business: workspace.name,
                          })}
                          contacted={
                            row.contactedAt
                              ? fill(t.clients.contacted, {
                                  when: relative(row.contactedAt, now, lang),
                                })
                              : null
                          }
                        />
                      </div>
                    ) : row.nextBooking ? (
                      <span className="first-letter:uppercase">
                        {dayLabel(row.nextBooking, lang, 'short')}
                      </span>
                    ) : (
                      <span className="text-ink-4">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-ink-2 py-8 text-center">
          {q ? fill(t.clients.empty, { query: q }) : t.clients.noOne}
        </p>
      )}
      {list.total > list.rows.length ? (
        <p className="text-ink-3 mt-3 text-[13px]">
          {fill(t.clients.showing, {
            shown: list.rows.length,
            total: list.total,
          })}
        </p>
      ) : null}
    </div>
  );
}

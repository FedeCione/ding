import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { can } from '@/domain/permissions';
import { currencyFor, money } from '@/domain/money';
import { change } from '@/domain/report';
import type { Locale } from '@/domain/types';
import { DICTIONARIES, fill, isLocale } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import { loadReport } from '@/server/agenda';
import { db, requireBusiness } from '@/server/context';
import { count, localeTag, percent, timeLabel } from '@/ui/format';
import { DownloadIcon } from '@/ui/icons';

export const metadata = { title: 'Reportes' };

const PAPER: Record<string, string> = {
  canary: 'bg-canary',
  pink: 'bg-pink',
  blue: 'bg-blue',
  green: 'bg-green',
};
const HEAT = ['bg-heat-1', 'bg-heat-2', 'bg-heat-3', 'bg-heat-4', 'bg-heat-5'];

export default async function ReportsPage({
  params,
  searchParams,
}: PageProps<'/[lang]/app/reports'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Suspense
      fallback={
        <p className="text-ink-3 p-4">{DICTIONARIES[lang].reports.title}…</p>
      }
    >
      <Reports lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

const shortDate = (day: string, lang: Locale) =>
  new Intl.DateTimeFormat(localeTag(lang), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00Z`));

/** A focusable mark that explains itself on hover and on keyboard focus. */
function Tip({
  label,
  children,
  className = '',
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      tabIndex={0}
      aria-label={label}
      className={`group/tip relative outline-offset-1 ${className}`}
    >
      {children}
      <span
        role="tooltip"
        className="bg-ink pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden w-max max-w-[16rem] -translate-x-1/2 rounded-[3px] px-2 py-1 text-[12px] leading-snug text-white group-hover/tip:block group-focus/tip:block"
      >
        {label}
      </span>
    </span>
  );
}

function AsTable({
  label,
  head,
  rows,
}: {
  label: string;
  head: string[];
  rows: (string | number)[][];
}) {
  return (
    <details className="mt-3 text-sm">
      <summary className="text-pen cursor-pointer text-[13px] select-none">
        {label}
      </summary>
      <table className="mt-2 w-full text-left">
        <thead className="text-ink-3 text-[12px]">
          <tr>
            {head.map((h, i) => (
              <th
                key={h}
                className={`py-1 font-medium ${i ? 'text-right' : ''}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-rule-soft divide-y">
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, i) => (
                <td
                  key={i}
                  className={`py-1 ${i ? 'text-right tabular-nums' : ''}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

async function Reports({
  lang,
  searchParams,
}: {
  lang: 'es' | 'en';
  searchParams: PageProps<'/[lang]/app/reports'>['searchParams'];
}) {
  const { session, workspace, now } = await requireBusiness(lang);
  const t = DICTIONARIES[lang];
  if (!can(session.role, 'reports')) {
    return (
      <p className="text-ink-2 py-10 text-center">{t.reports.ownerOnly}</p>
    );
  }
  const words = WORDS[lang];
  const days = (await searchParams).days === '7' ? 7 : 28;
  const { report, staff, services } = await loadReport(
    db,
    workspace.id,
    days,
    now,
  );
  const currency = currencyFor(workspace.timeZone);
  const m = (cents: number) => money(cents, lang, currency);
  const pct = (share: number) =>
    `${percent(share, lang)}${lang === 'es' ? ' %' : '%'}`;
  const { totals, previous } = report;

  const kpis: {
    key: keyof typeof t.reports.kpis;
    value: string;
    delta: number | null;
    points?: boolean;
  }[] = [
    {
      key: 'sales',
      value: m(totals.sales),
      delta: change(totals.sales, previous.sales),
    },
    {
      key: 'visits',
      value: count(totals.visits, lang),
      delta: change(totals.visits, previous.visits),
    },
    {
      key: 'averageTicket',
      value: m(totals.averageTicket),
      delta: change(totals.averageTicket, previous.averageTicket),
    },
    {
      key: 'occupancy',
      value: pct(totals.occupancy),
      delta: (totals.occupancy - previous.occupancy) * 100,
      points: true,
    },
    {
      key: 'noShows',
      value: pct(totals.noShows),
      delta: (totals.noShows - previous.noShows) * 100,
      points: true,
    },
    {
      key: 'newClients',
      value: count(totals.newClients, lang),
      delta: change(totals.newClients, previous.newClients),
    },
  ];
  const deltaText = (delta: number | null, points?: boolean) => {
    if (delta === null) return t.reports.noPrevious;
    // Say "the same" rather than a signed zero once rounded for display.
    if (Math.round(Math.abs(delta) * (points ? 10 : 100)) === 0) {
      return fill(t.reports.same, { n: days });
    }
    const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
    const size = points
      ? `${percent(Math.abs(delta) / 100, lang, 1)} ${lang === 'es' ? 'p. p.' : 'pts'}`
      : pct(Math.abs(delta));
    return `${sign}${size} ${fill(t.reports.vsPrevious, { n: days })}`;
  };

  const weeklyMax = Math.max(...report.weekly.map((w) => w.sales), 1);
  const serviceMax = Math.max(...report.services.map((s) => s.sales), 1);
  const staffMax = Math.max(...report.staff.map((s) => s.sales), 1);
  const methodTotal = report.methods.reduce((sum, x) => sum + x.amount, 0) || 1;
  const serviceName = (id: number) =>
    services.find((s) => s.id === id)?.name ?? '';
  const person = (id: number) => staff.find((s) => s.id === id);
  const hours = [...new Set(report.heat.map((c) => c.hour))].sort(
    (a, b) => a - b,
  );
  const weekdays = [1, 2, 3, 4, 5, 6, 0];
  const weekdayName = (weekday: number) =>
    new Intl.DateTimeFormat(localeTag(lang), {
      weekday: 'short',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(2026, 0, 4 + weekday, 12)));

  return (
    <div className="grid grid-cols-1 gap-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="condensed text-2xl font-bold">{t.reports.title}</h1>
        <p className="text-ink-3 text-sm">
          {shortDate(report.from, lang)} – {shortDate(report.to, lang)}
        </p>
        <nav className="flex gap-1.5" aria-label={t.reports.title}>
          {[7, 28].map((option) => (
            <Link
              key={option}
              href={`/${lang}/app/reports?days=${option}`}
              aria-current={option === days ? 'page' : undefined}
              className={`rounded-[3px] border px-3 py-1.5 text-[14px] ${
                option === days
                  ? 'border-ink bg-ink font-semibold text-white'
                  : 'border-rule hover:border-pen'
              }`}
            >
              {option === 7 ? t.reports.period7 : t.reports.period28}
            </Link>
          ))}
        </nav>
        <a
          href={`/api/export?days=${days}&lang=${lang}`}
          className="border-rule-strong hover:border-pen ml-auto inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-[14px]"
          title={t.reports.exportHelp}
        >
          <DownloadIcon className="size-4" />
          {t.reports.export}
        </a>
      </div>

      <section
        aria-label={t.reports.title}
        className="grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-rule bg-rule md:grid-cols-3 xl:grid-cols-6"
      >
        {kpis.map((kpi) => (
          <div key={kpi.key} className="bg-sheet px-4 py-3">
            <p className="text-ink-2 text-[13px]">{t.reports.kpis[kpi.key]}</p>
            <p className="condensed mt-1 text-[1.6rem] leading-none font-bold sm:text-[1.9rem]">
              {kpi.value}
            </p>
            <p className="text-ink-3 mt-1.5 text-[12px] leading-snug">
              {deltaText(kpi.delta, kpi.points)}
            </p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-semibold">{t.reports.weekly}</h2>
          <div
            className="border-rule relative flex h-48 items-end gap-2 border-b pt-6"
            role="list"
          >
            {report.weekly.map((week, index) => {
              const last = index === report.weekly.length - 1;
              const label = `${fill(t.reports.weekOf, { from: shortDate(week.from, lang), to: shortDate(week.to, lang) })}: ${m(week.sales)}`;
              return (
                <div
                  key={week.from}
                  role="listitem"
                  className="flex h-full flex-1 flex-col items-center justify-end"
                >
                  {last ? (
                    <span className="text-ink mb-1 self-end text-[12px] font-semibold whitespace-nowrap tabular-nums">
                      {m(week.sales)}
                    </span>
                  ) : null}
                  <Tip label={label} className="flex w-full justify-center">
                    <span
                      className={`block w-full max-w-6 rounded-t-[4px] ${last ? 'bg-pen' : 'bg-heat-2'}`}
                      style={{
                        height: `${Math.max(2, (week.sales / weeklyMax) * 150)}px`,
                      }}
                    />
                  </Tip>
                </div>
              );
            })}
          </div>
          <div className="text-ink-3 mt-1 flex gap-2 text-[11px]">
            {report.weekly.map((week) => (
              <span key={week.from} className="flex-1 text-center">
                {shortDate(week.from, lang)}
              </span>
            ))}
          </div>
          <AsTable
            label={t.reports.table}
            head={[t.reports.week, t.reports.kpis.sales]}
            rows={report.weekly.map((w) => [
              `${shortDate(w.from, lang)} – ${shortDate(w.to, lang)}`,
              m(w.sales),
            ])}
          />
        </section>

        <section>
          <h2 className="mb-3 font-semibold">{t.reports.services}</h2>
          <ul className="grid gap-2">
            {report.services.map((s) => (
              <li
                key={s.serviceId}
                className="grid grid-cols-[minmax(7rem,10rem)_1fr] items-center gap-3 text-sm"
              >
                <span className="truncate">{serviceName(s.serviceId)}</span>
                <span className="flex items-center gap-2">
                  <Tip
                    label={`${serviceName(s.serviceId)}: ${m(s.sales)}, ${fill(t.reports.visitsCount, { n: s.visits })}`}
                    className="flex-1"
                  >
                    <span
                      className="bg-pen block h-4 rounded-r-[4px]"
                      style={{
                        width: `${Math.max(1, (s.sales / serviceMax) * 100)}%`,
                      }}
                    />
                  </Tip>
                  <span className="w-24 text-right tabular-nums">
                    {m(s.sales)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <AsTable
            label={t.reports.table}
            head={[
              t.agenda.service,
              t.reports.kpis.visits,
              t.reports.kpis.sales,
            ]}
            rows={report.services.map((s) => [
              serviceName(s.serviceId),
              s.visits,
              m(s.sales),
            ])}
          />
        </section>

        <section>
          <h2 className="mb-3 font-semibold">{t.reports.staff}</h2>
          <ul className="grid gap-3">
            {report.staff.map((s) => {
              const p = person(s.staffId);
              return (
                <li
                  key={s.staffId}
                  className="grid grid-cols-[minmax(7rem,10rem)_1fr] items-center gap-3 text-sm"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      aria-hidden
                      className={`border-rule size-3 shrink-0 rounded-[2px] border ${PAPER[p?.paper ?? 'canary']}`}
                    />
                    {p?.name}
                  </span>
                  <span className="grid gap-1">
                    <span className="flex items-center gap-2">
                      <Tip
                        label={`${p?.name}: ${m(s.sales)}`}
                        className="flex-1"
                      >
                        <span
                          className="bg-pen block h-4 rounded-r-[4px]"
                          style={{
                            width: `${Math.max(1, (s.sales / staffMax) * 100)}%`,
                          }}
                        />
                      </Tip>
                      <span className="w-24 text-right tabular-nums">
                        {m(s.sales)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="bg-sheet-sunk border-rule-soft block h-1.5 flex-1 overflow-hidden rounded-full border">
                        <span
                          className="bg-heat-3 block h-full"
                          style={{ width: `${s.occupancy * 100}%` }}
                        />
                      </span>
                      <span className="text-ink-3 w-24 text-right text-[12px]">
                        {fill(t.reports.busy, {
                          n: percent(s.occupancy, lang),
                        })}
                      </span>
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <AsTable
            label={t.reports.table}
            head={[
              t.agenda.staff,
              t.reports.kpis.visits,
              t.reports.kpis.sales,
              t.reports.kpis.occupancy,
            ]}
            rows={report.staff.map((s) => [
              person(s.staffId)?.name ?? '',
              s.visits,
              m(s.sales),
              pct(s.occupancy),
            ])}
          />
        </section>

        <section>
          <h2 className="mb-3 font-semibold">{t.reports.methods}</h2>
          <ul className="grid gap-2">
            {report.methods.map((x) => (
              <li
                key={x.method}
                className="grid grid-cols-[minmax(7rem,10rem)_1fr] items-center gap-3 text-sm"
              >
                <span>{words.method[x.method]}</span>
                <span className="flex items-center gap-2">
                  <Tip
                    label={`${words.method[x.method]}: ${m(x.amount)}, ${pct(x.amount / methodTotal)}`}
                    className="flex-1"
                  >
                    <span
                      className="bg-pen block h-4 rounded-r-[4px]"
                      style={{
                        width: `${Math.max(1, (x.amount / methodTotal) * 100)}%`,
                      }}
                    />
                  </Tip>
                  <span className="w-24 text-right tabular-nums">
                    {pct(x.amount / methodTotal)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-ink-2 mt-5 text-sm">
            {fill(t.reports.online, { n: percent(report.online, lang) })}
          </p>
        </section>
      </div>

      <section>
        <h2 className="font-semibold">{t.reports.heat}</h2>
        <p className="text-ink-3 mb-3 text-[13px]">{t.reports.heatHelp}</p>
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-[2px] text-[12px]">
            <thead>
              <tr>
                <th />
                {hours.map((hour) => (
                  <th
                    key={hour}
                    className="text-ink-3 px-0.5 font-normal tabular-nums"
                  >
                    {timeLabel(hour * 60, lang).replace(':00', '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weekdays.map((weekday) => (
                <tr key={weekday}>
                  <th className="text-ink-2 pr-2 text-left font-normal capitalize">
                    {weekdayName(weekday)}
                  </th>
                  {hours.map((hour) => {
                    const cell = report.heat.find(
                      (c) => c.weekday === weekday && c.hour === hour,
                    );
                    const share = cell?.share ?? null;
                    const label = `${weekdayName(weekday)} ${timeLabel(hour * 60, lang)}: ${share === null ? t.reports.closed : fill(t.reports.busy, { n: percent(share, lang) })}`;
                    return (
                      <td key={hour} className="p-0">
                        <Tip label={label} className="block">
                          <span
                            className={`block h-7 w-9 rounded-[2px] ${share === null ? 'hatched border-rule-soft border' : HEAT[Math.min(4, Math.floor(share * 5))]}`}
                          />
                        </Tip>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="text-ink-3 mt-2 flex flex-wrap items-center gap-2 text-[12px]">
          <span>{t.reports.less}</span>
          {HEAT.map((step) => (
            <span
              key={step}
              className={`block h-3 w-6 rounded-[2px] ${step}`}
            />
          ))}
          <span>{t.reports.more}</span>
          <span className="hatched border-rule-soft ml-4 block h-3 w-6 rounded-[2px] border" />
          <span>{t.reports.closed}</span>
        </div>
      </section>
    </div>
  );
}

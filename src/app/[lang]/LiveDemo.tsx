'use client';

import { useSearchParams } from 'next/navigation';
import {
  useActionState,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { currencyFor } from '@/domain/money';
import { buildSample, SAMPLE_SEED, type Sample } from '@/domain/sample/build';
import { TEMPLATES } from '@/domain/sample/templates';
import {
  bookOnSample,
  sampleAgenda,
  sampleContext,
} from '@/domain/sample/views';
import {
  addDays,
  dayOf,
  isTimeZone,
  minutesOf,
  weekdayOf,
  type Day,
} from '@/domain/time';
import { BUSINESS_TYPES, type BusinessType, type Locale } from '@/domain/types';
import { DICTIONARIES, fill } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import { AgendaBoard } from '@/ui/AgendaBoard';
import {
  BookingFlow,
  type FlowRequest,
  type FlowResult,
} from '@/ui/BookingFlow';
import { dayLabel, timeLabel } from '@/ui/format';
import { BellIcon } from '@/ui/icons';
import { startDemo, type StartState } from '../actions';

const FALLBACK_ZONE = 'America/Argentina/Buenos_Aires';
const subscribeNever = () => () => {};
const isType = (value: string | null): value is BusinessType =>
  (BUSINESS_TYPES as readonly (string | null)[]).includes(value);

interface Demo {
  sample: Sample;
  now: Date;
  timeZone: string;
  day: Day;
  highlight: number | null;
  booked: FlowRequest[];
  notice: string | null;
  rang: number;
}

/** Today if there is still work ahead, otherwise the next open day. */
function usefulDay(sample: Sample, now: Date, timeZone: string): Day {
  const today = dayOf(now, timeZone);
  for (let offset = 0; offset < 7; offset += 1) {
    const day = addDays(today, offset);
    const shifts = sample.shifts.filter((s) => s.weekday === weekdayOf(day));
    if (!shifts.length) continue;
    if (
      offset > 0 ||
      minutesOf(now, timeZone) < Math.max(...shifts.map((s) => s.end)) - 60
    ) {
      return day;
    }
  }
  return today;
}

function newDemo(type: BusinessType, locale: Locale): Demo {
  const now = new Date();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timeZone = zone && isTimeZone(zone) ? zone : FALLBACK_ZONE;
  const sample = buildSample({
    type,
    locale,
    asOf: now,
    timeZone,
    seed: SAMPLE_SEED,
  });
  return {
    sample,
    now,
    timeZone,
    day: usefulDay(sample, now, timeZone),
    highlight: null,
    booked: [],
    notice: null,
    rang: 0,
  };
}

export function LiveDemo({ locale }: { locale: Locale }) {
  const t = DICTIONARIES[locale];
  const search = useSearchParams();
  const personal = (search.get('negocio') ?? search.get('business') ?? '')
    .trim()
    .slice(0, 60);
  const askedType = search.get('rubro') ?? search.get('trade');
  const [type, setType] = useState<BusinessType>(
    isType(askedType) ? askedType : 'salon',
  );
  // The sample depends on the visitor's clock and time zone: browser only.
  const inBrowser = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const fresh = useMemo(
    () => (inBrowser ? newDemo(type, locale) : null),
    [inBrowser, type, locale],
  );
  const [played, setPlayed] = useState<{ base: Demo; demo: Demo } | null>(null);
  const demo = played && played.base === fresh ? played.demo : fresh;
  const [state, action, opening] = useActionState<StartState, FormData>(
    startDemo,
    null,
  );
  const desk = useRef<HTMLDivElement>(null);

  const name = personal || TEMPLATES[locale][type].name;
  const context = useMemo(
    () => (demo ? sampleContext(demo.sample, demo.now, demo.timeZone) : null),
    [demo],
  );
  const agenda = useMemo(
    () => (demo ? sampleAgenda(demo.sample, demo.day, demo.timeZone) : null),
    [demo],
  );

  async function book(request: FlowRequest): Promise<FlowResult> {
    if (!demo) return { ok: false, reason: 'failed' };
    const result = bookOnSample(demo.sample, request, demo.now, demo.timeZone);
    if (!result) return { ok: false, reason: 'taken' };
    const { appointment } = result;
    const service = demo.sample.services.find(
      (s) => s.id === appointment.serviceId,
    )!;
    setPlayed({
      base: fresh!,
      demo: {
        ...demo,
        sample: result.sample,
        day: request.day,
        highlight: appointment.id,
        booked: [...demo.booked, request].slice(-5),
        rang: demo.rang + 1,
        notice: fill(t.agenda.newOnlineDetail, {
          client: request.name,
          service: service.name,
          time: `${dayLabel(request.day, locale, 'short')}, ${timeLabel(request.start, locale)}`,
        }),
      },
    });
    return { ok: true, id: appointment.id, staffId: appointment.staffId };
  }

  const expired = search.get('expired') === '1';
  const error = state?.error
    ? t.common.errors[state.error]
    : expired
      ? t.common.errors.expired
      : null;
  const dayCount = agenda?.week.find((d) => d.day === agenda.day)?.count ?? 0;

  return (
    <div>
      <div className="border-rule flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b pb-0">
        <div>
          {personal ? (
            <p className="text-brass mb-2 text-sm font-semibold">
              {fill(t.landing.preparedFor, { name: personal })}
            </p>
          ) : null}
          <div
            role="group"
            aria-label={t.landing.trade}
            className="-mb-px flex flex-wrap gap-1"
          >
            {BUSINESS_TYPES.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={option === type}
                onClick={() => setType(option)}
                className={`rounded-t-[6px] border px-3.5 py-2 text-[15px] ${
                  option === type
                    ? 'border-rule border-b-sheet bg-sheet font-semibold'
                    : 'text-ink-2 hover:text-ink border-transparent hover:border-rule-soft'
                }`}
              >
                {WORDS[locale].type[option]}
              </button>
            ))}
          </div>
        </div>
        <form
          action={action}
          className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2"
        >
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="name" value={personal} />
          <input
            type="hidden"
            name="timeZone"
            value={demo?.timeZone ?? FALLBACK_ZONE}
          />
          <input
            type="hidden"
            name="bookings"
            value={JSON.stringify(demo?.booked ?? [])}
          />
          <button
            type="submit"
            disabled={opening}
            className="bg-pen hover:bg-pen-deep rounded-[4px] px-5 py-3 font-semibold text-white disabled:opacity-70"
          >
            {opening ? t.landing.opening : t.landing.openSystem}
          </button>
          <p className="text-ink-3 max-w-[22rem] text-[13px] leading-snug">
            {t.landing.openNote}
          </p>
          {error ? (
            <p role="alert" className="text-numbering w-full text-sm">
              {error}
            </p>
          ) : null}
        </form>
      </div>

      <div className="bg-sheet border-rule rounded-b-[3px] border border-t-0 px-3 pt-5 pb-4 sm:px-5">
        <p className="text-ink-2 mb-4 max-w-[46rem] text-[15px]">
          {t.landing.tryIt}
        </p>
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <figure className="mx-auto w-full max-w-[320px] lg:mx-0">
            <figcaption className="text-ink-3 mb-2 text-[13px]">
              {t.landing.phoneTitle}
            </figcaption>
            <div className="bg-ink shadow-lifted h-[600px] rounded-[38px] p-[9px]">
              <div className="bg-sheet flex h-full flex-col overflow-hidden rounded-[30px]">
                <div className="flex h-7 shrink-0 justify-center" aria-hidden>
                  <span className="bg-ink h-5 w-24 rounded-b-[12px]" />
                </div>
                {context && demo ? (
                  <BookingFlow
                    key={type}
                    context={context}
                    businessName={name}
                    locale={locale}
                    currency={currencyFor(demo.timeZone)}
                    prefill={{
                      name: t.booking.sampleName,
                      phone: t.booking.samplePhone,
                    }}
                    onBook={book}
                  />
                ) : null}
              </div>
            </div>
          </figure>

          <figure ref={desk} className="min-w-0">
            <figcaption className="text-ink-3 mb-2 text-[13px]">
              {t.landing.deskTitle}
            </figcaption>
            <div className="border-rule bg-sheet overflow-hidden rounded-[3px] border">
              <div className="border-rule flex items-center gap-3 border-b px-4 py-3">
                <BellIcon
                  key={demo?.rang}
                  className={`size-9 shrink-0 origin-[50%_85%] ${demo?.rang ? 'animate-ring' : ''}`}
                  title={t.agenda.newOnline}
                />
                <div className="min-w-0 flex-1">
                  <p className="condensed truncate text-lg leading-tight font-bold">
                    {name}
                  </p>
                  <p className="text-ink-3 text-[13px] first-letter:uppercase">
                    {agenda ? dayLabel(agenda.day, locale) : '\u00a0'}
                    {agenda
                      ? `, ${fill(t.agenda.bookings, { n: dayCount })}`
                      : null}
                  </p>
                </div>
              </div>
              <div aria-live="polite" className="empty:hidden">
                {demo?.notice ? (
                  <p
                    key={demo.rang}
                    className="bg-brass-wash border-rule animate-drop border-b px-4 py-2 text-sm"
                  >
                    <strong className="font-semibold">
                      {t.agenda.newOnline}:
                    </strong>{' '}
                    {demo.notice}
                  </p>
                ) : null}
              </div>
              {agenda && demo ? (
                <AgendaBoard
                  agenda={agenda}
                  timeZone={demo.timeZone}
                  locale={locale}
                  currency={currencyFor(demo.timeZone)}
                  now={demo.now}
                  rowHeight={40}
                  minColumn={132}
                  maxHeight="520px"
                  highlightId={demo.highlight}
                />
              ) : (
                <div className="h-[520px]" />
              )}
            </div>
          </figure>
        </div>
      </div>
    </div>
  );
}

/** Same footprint as the demo, before the browser builds the sample. */
export function DemoFallback({ locale }: { locale: Locale }) {
  const t = DICTIONARIES[locale];
  return (
    <div aria-hidden>
      <div className="border-rule flex min-h-[62px] items-end border-b" />
      <div className="bg-sheet border-rule rounded-b-[3px] border border-t-0 px-3 pt-5 pb-4 sm:px-5">
        <p className="text-ink-2 mb-4 text-[15px]">{t.landing.tryIt}</p>
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="bg-ink mx-auto h-[624px] w-full max-w-[320px] rounded-[38px] opacity-90 lg:mx-0" />
          <div className="border-rule h-[624px] rounded-[3px] border" />
        </div>
      </div>
    </div>
  );
}

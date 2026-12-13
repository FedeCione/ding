'use client';

import { useEffect, useRef, type MouseEvent } from 'react';
import { money, type Currency } from '@/domain/money';
import { dayOf, minutesOf, type Minutes } from '@/domain/time';
import type { Locale } from '@/domain/types';
import { DICTIONARIES, fill } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import type { AgendaAppointment, AgendaDay } from '@/server/agenda';
import { timeLabel } from './format';
import { PhoneIcon } from './icons';
import { Stamp } from './Stamp';

const PAPER: Record<string, string> = {
  canary: 'bg-canary',
  pink: 'bg-pink',
  blue: 'bg-blue',
  green: 'bg-green',
};
// English needs room for "AM" and "PM".
const GUTTER = { es: 56, en: 64 } as const;

export function AgendaBoard({
  agenda,
  timeZone,
  locale,
  currency,
  now,
  rowHeight = 48,
  minColumn = 150,
  maxHeight,
  highlightId = null,
  selectedId = null,
  onSelect,
  onPickTime,
}: {
  agenda: AgendaDay;
  timeZone: string;
  locale: Locale;
  currency: Currency;
  now: Date | null;
  /** Pixels for half an hour. */
  rowHeight?: number;
  minColumn?: number;
  maxHeight?: string;
  highlightId?: number | null;
  selectedId?: number | null;
  onSelect?: (appointment: AgendaAppointment) => void;
  onPickTime?: (staffId: number, start: Minutes) => void;
}) {
  const t = DICTIONARIES[locale];
  const words = WORDS[locale];
  const scroller = useRef<HTMLDivElement>(null);
  const perMinute = rowHeight / 30;
  const open = Math.floor(agenda.open / 60) * 60;
  const close = Math.ceil(agenda.close / 60) * 60;
  const height = (close - open) * perMinute;
  const hours = Array.from(
    { length: (close - open) / 60 },
    (_, i) => open + i * 60,
  );
  const isToday = now !== null && dayOf(now, timeZone) === agenda.day;
  const nowMinutes = isToday ? minutesOf(now, timeZone) : null;
  const showNow =
    nowMinutes !== null && nowMinutes >= open && nowMinutes <= close;
  const y = (minutes: Minutes) => (minutes - open) * perMinute;

  const arrived = highlightId
    ? agenda.appointments.some((a) => a.id === highlightId)
    : false;

  // Open on what matters: the new slip, or the present moment.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const target = highlightId
      ? agenda.appointments.find((a) => a.id === highlightId)
      : null;
    const minutes = target
      ? minutesOf(new Date(target.startsAt), timeZone)
      : nowMinutes;
    if (minutes === null) return;
    box.scrollTo({
      top: Math.max(0, y(minutes) - rowHeight * 2),
      behavior: target ? 'smooth' : 'auto',
    });
    // Scroll only when the day or the new slip changes (or that slip arrives
    // after a refresh), not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agenda.day, highlightId, arrived]);

  function pick(staffId: number, event: MouseEvent<HTMLDivElement>) {
    if (!onPickTime || event.target !== event.currentTarget) return;
    const box = event.currentTarget.getBoundingClientRect();
    const minutes =
      open + Math.floor((event.clientY - box.top) / perMinute / 15) * 15;
    onPickTime(staffId, minutes);
  }

  return (
    <div
      ref={scroller}
      className="relative overflow-auto overscroll-contain"
      style={{ maxHeight }}
    >
      <div
        className="grid"
        style={{
          gridTemplateColumns: `${GUTTER[locale]}px repeat(${agenda.staff.length}, minmax(${minColumn}px, 1fr))`,
          minWidth: GUTTER[locale] + agenda.staff.length * minColumn,
        }}
      >
        <div className="bg-sheet border-rule sticky top-0 left-0 z-30 border-b" />
        {agenda.staff.map((person) => (
          <div
            key={person.id}
            className="bg-sheet border-rule sticky top-0 z-20 flex items-center gap-2 border-b border-l px-3 py-2"
          >
            <span
              aria-hidden
              className={`border-rule size-3.5 shrink-0 rounded-[2px] border ${PAPER[person.paper]}`}
            />
            <span className="min-w-0">
              <span className="block truncate text-[14px] leading-tight font-semibold">
                {person.name}
              </span>
              <span className="text-ink-3 block truncate text-[12px] leading-tight">
                {person.shifts.length ? person.title : t.agenda.off}
              </span>
            </span>
          </div>
        ))}

        <div className="bg-sheet sticky left-0 z-10" style={{ height }}>
          {hours.map((hour) => (
            <span
              key={hour}
              className="text-ink-3 absolute right-2 -translate-y-1/2 text-[12px] whitespace-nowrap tabular-nums"
              style={{ top: y(hour) }}
            >
              {hour === open
                ? null
                : // Whole hours read better without ":00" in English.
                  timeLabel(hour, locale).replace(':00\u00a0', '\u00a0')}
            </span>
          ))}
          {showNow ? (
            <span
              className="bg-numbering absolute right-1 z-10 -translate-y-1/2 rounded-[2px] px-1 text-[11px] font-semibold whitespace-nowrap text-white tabular-nums"
              style={{ top: y(nowMinutes) }}
            >
              {timeLabel(nowMinutes, locale)}
            </span>
          ) : null}
        </div>

        {agenda.staff.map((person) => {
          const closedBlocks = gaps(person.shifts, open, close);
          return (
            <div
              key={person.id}
              onClick={(event) => pick(person.id, event)}
              className={`border-rule relative border-l ${onPickTime ? 'cursor-copy' : ''}`}
              style={{
                height,
                backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${rowHeight * 2 - 1}px, var(--color-rule-soft) ${rowHeight * 2 - 1}px ${rowHeight * 2}px), repeating-linear-gradient(to bottom, transparent 0 ${rowHeight - 1}px, rgb(31 42 68 / 0.035) ${rowHeight - 1}px ${rowHeight}px)`,
              }}
            >
              {closedBlocks.map(([from, to]) => (
                <div
                  key={from}
                  aria-hidden
                  className="hatched pointer-events-none absolute inset-x-0"
                  style={{ top: y(from), height: (to - from) * perMinute }}
                />
              ))}
              {showNow ? (
                <div
                  aria-hidden
                  className="bg-numbering pointer-events-none absolute inset-x-0 z-10 h-[1.5px]"
                  style={{ top: y(nowMinutes) }}
                />
              ) : null}
              {agenda.appointments
                .filter((a) => a.staffId === person.id)
                .map((a) => (
                  <Slip
                    key={a.id}
                    appointment={a}
                    paper={PAPER[person.paper]}
                    top={y(minutesOf(new Date(a.startsAt), timeZone))}
                    height={
                      ((+new Date(a.endsAt) - +new Date(a.startsAt)) / 60_000) *
                      perMinute
                    }
                    timeZone={timeZone}
                    locale={locale}
                    currency={currency}
                    labels={{
                      number: fill(t.agenda.number, { id: a.id }),
                      status: words.status[a.status],
                      online: t.agenda.online,
                      paid: t.agenda.paid,
                      owes: fill(t.agenda.owes, {
                        amount: money(a.owed, locale, currency),
                      }),
                    }}
                    isNew={a.id === highlightId}
                    selected={a.id === selectedId}
                    onSelect={onSelect}
                  />
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The closed stretches of a day, between and around someone's shifts. */
function gaps(
  shifts: { start: Minutes; end: Minutes }[],
  open: Minutes,
  close: Minutes,
) {
  const blocks: [Minutes, Minutes][] = [];
  let cursor = open;
  for (const shift of shifts.toSorted((a, b) => a.start - b.start)) {
    if (shift.start > cursor) blocks.push([cursor, shift.start]);
    cursor = Math.max(cursor, shift.end);
  }
  if (cursor < close) blocks.push([cursor, close]);
  return blocks;
}

function Slip({
  appointment: a,
  paper,
  top,
  height,
  timeZone,
  locale,
  labels,
  isNew,
  selected,
  onSelect,
}: {
  appointment: AgendaAppointment;
  paper: string;
  top: number;
  height: number;
  timeZone: string;
  locale: Locale;
  currency: Currency;
  labels: {
    number: string;
    status: string;
    online: string;
    paid: string;
    owes: string;
  };
  isNew: boolean;
  selected: boolean;
  onSelect?: (appointment: AgendaAppointment) => void;
}) {
  const from = timeLabel(minutesOf(new Date(a.startsAt), timeZone), locale);
  const to = timeLabel(minutesOf(new Date(a.endsAt), timeZone), locale);
  const gone = a.status === 'cancelled' || a.status === 'no_show';
  const paid = a.status === 'done' && a.owed <= 0;
  const owes = (a.status === 'done' || a.status === 'arrived') && a.owed > 0;
  const tall = height >= 54;
  const label = [
    labels.number,
    a.clientName,
    a.serviceName,
    `${from}–${to}`,
    labels.status,
    paid ? labels.paid : owes ? labels.owes : null,
    a.source === 'online' ? labels.online : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      onClick={() => onSelect?.(a)}
      aria-label={label}
      aria-pressed={selected}
      className={`group absolute inset-x-1 overflow-hidden rounded-[3px] border text-left transition-[box-shadow] ${paper} ${
        gone
          ? 'border-rule-strong border-dashed opacity-55'
          : 'border-rule shadow-slip'
      } ${a.status === 'arrived' ? 'border-l-pen border-l-[3px]' : ''} ${
        selected ? 'ring-pen z-20 ring-2' : 'hover:shadow-lifted hover:z-20'
      } ${isNew ? 'animate-drop ring-brass-bright z-20 ring-2' : ''}`}
      style={{ top: top + 1, height: Math.max(height - 2, 20) }}
    >
      <div
        className="perforated absolute inset-x-0 top-0 h-[4px]"
        aria-hidden
      />
      <div className="flex h-full flex-col px-2 pt-[5px] pb-0.5">
        <div className="flex items-start justify-between gap-1">
          <span
            className={`min-w-0 truncate text-[13px] leading-tight font-semibold ${gone ? 'line-through' : ''}`}
          >
            {a.clientName}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {a.source === 'online' ? (
              <PhoneIcon
                className="text-ink-2 size-3.5"
                title={labels.online}
              />
            ) : null}
            {paid && !tall ? (
              // A short slip has no room below, so the stamp takes the
              // number's place instead of covering it.
              <Stamp small>{labels.paid}</Stamp>
            ) : (
              <span className="numbering text-[11px] leading-tight">
                {a.id}
              </span>
            )}
          </span>
        </div>
        <span className="text-ink-2 truncate text-[12px] leading-tight">
          {tall ? a.serviceName : `${from} ${a.serviceName}`}
        </span>
        {tall ? (
          <span className="text-ink-2 text-[12px] leading-tight tabular-nums">
            {from}–{to}
          </span>
        ) : null}
        {tall && (gone || a.status === 'arrived') ? (
          <span
            className={`mt-auto text-[12px] leading-tight font-medium ${a.status === 'arrived' ? 'text-pen' : 'text-ink-2'}`}
          >
            {labels.status}
          </span>
        ) : null}
        {owes && tall ? (
          <span className="text-numbering mt-auto text-[12px] leading-tight font-semibold">
            {labels.owes}
          </span>
        ) : null}
      </div>
      {paid && tall ? (
        <span className="absolute right-1.5 bottom-1">
          <Stamp>{labels.paid}</Stamp>
        </span>
      ) : null}
    </button>
  );
}

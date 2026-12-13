'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { openSlots } from '@/domain/availability';
import { money, toCents, type Currency } from '@/domain/money';
import { addDays, weekdayOf, type Day, type Minutes } from '@/domain/time';
import {
  PAYMENT_METHODS,
  type AppointmentStatus,
  type Locale,
  type PaymentMethod,
} from '@/domain/types';
import { DICTIONARIES, fill } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import type { AgendaAppointment, AgendaDay } from '@/server/agenda';
import type { BookingContext } from '@/server/bookings';
import { AgendaBoard } from '@/ui/AgendaBoard';
import { ONLINE_EVENT, type OnlineNews } from '../ShellParts';
import { dayLabel, dayOfIso, localeTag, timeLabel, timeOf } from '@/ui/format';
import { ChevronIcon, PhoneIcon, PlusIcon } from '@/ui/icons';
import { Button, Choice, Field, Group, Notice, Panel } from '@/ui/kit';
import { Stamp } from '@/ui/Stamp';
import {
  bookAction,
  chargeAction,
  findClientsAction,
  moveAction,
  setStatusAction,
} from '../../../actions';

type Open =
  | { kind: 'slip'; id: number }
  | { kind: 'new'; staffId: number | null; start: Minutes | null }
  | null;

const PAPER: Record<string, string> = {
  canary: 'bg-canary',
  pink: 'bg-pink',
  blue: 'bg-blue',
  green: 'bg-green',
};

export function AgendaView({
  lang,
  agenda,
  context,
  today,
  now,
  currency,
  initialSelected,
}: {
  lang: Locale;
  agenda: AgendaDay;
  context: BookingContext;
  today: Day;
  now: string;
  currency: Currency;
  initialSelected: number | null;
}) {
  const t = DICTIONARIES[lang];
  const router = useRouter();
  const [open, setOpen] = useState<Open>(
    initialSelected ? { kind: 'slip', id: initialSelected } : null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  const selected =
    open?.kind === 'slip'
      ? (agenda.appointments.find((a) => a.id === open.id) ?? null)
      : null;
  const href = (day: Day) => `/${lang}/app/agenda?day=${day}`;

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    const landed = (event: Event) => {
      const news = (event as CustomEvent<OnlineNews>).detail;
      if (news.day === agenda.day) setFresh(news.id);
    };
    window.addEventListener(ONLINE_EVENT, landed);
    return () => window.removeEventListener(ONLINE_EVENT, landed);
  }, [agenda.day]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-1">
          <Link
            href={href(addDays(agenda.day, -1))}
            aria-label={t.agenda.previousDay}
            className="hover:bg-pen-wash rounded-[3px] p-1.5"
          >
            <ChevronIcon direction="left" className="size-5" />
          </Link>
          <h1 className="condensed min-w-[13ch] text-2xl font-bold first-letter:uppercase">
            {dayLabel(agenda.day, lang)}
          </h1>
          <Link
            href={href(addDays(agenda.day, 1))}
            aria-label={t.agenda.nextDay}
            className="hover:bg-pen-wash rounded-[3px] p-1.5"
          >
            <ChevronIcon className="size-5" />
          </Link>
        </div>
        {agenda.day !== today ? (
          <Link
            href={href(today)}
            className="text-pen text-sm underline-offset-2 hover:underline"
          >
            {t.agenda.goToday}
          </Link>
        ) : null}
        <Button
          tone="primary"
          className="ml-auto"
          onClick={() => setOpen({ kind: 'new', staffId: null, start: null })}
        >
          <PlusIcon className="size-4" />
          {t.agenda.newBooking}
        </Button>
      </div>

      <ol className="mb-4 grid grid-cols-7 gap-1">
        {agenda.week.map((entry) => {
          const active = entry.day === agenda.day;
          return (
            <li key={entry.day}>
              <Link
                href={href(entry.day)}
                aria-current={active ? 'date' : undefined}
                className={`flex flex-col items-center rounded-[3px] border py-1.5 text-[12px] leading-tight sm:flex-row sm:justify-center sm:gap-2 sm:text-[13px] ${
                  active
                    ? 'border-ink bg-ink text-white'
                    : 'border-rule hover:border-pen'
                }`}
              >
                <span
                  className={`capitalize ${entry.day === today && !active ? 'text-numbering font-semibold' : ''}`}
                >
                  {dayLabel(entry.day, lang, 'weekday')}{' '}
                  {Number(entry.day.slice(8))}
                </span>
                <span className={active ? 'text-white/80' : 'text-ink-3'}>
                  {entry.count}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      {message ? (
        <div className="mb-3">
          <Notice tone="done">{message}</Notice>
        </div>
      ) : null}

      <div
        className={`grid gap-4 ${open ? 'lg:grid-cols-[minmax(0,1fr)_380px]' : ''}`}
      >
        <div className="border-rule min-w-0 overflow-hidden rounded-[3px] border">
          <AgendaBoard
            agenda={agenda}
            timeZone={context.timeZone}
            locale={lang}
            currency={currency}
            now={new Date(now)}
            maxHeight="calc(100dvh - 250px)"
            highlightId={fresh}
            selectedId={selected?.id ?? null}
            onSelect={(a) => setOpen({ kind: 'slip', id: a.id })}
            onPickTime={(staffId, start) =>
              setOpen({ kind: 'new', staffId, start })
            }
          />
        </div>
        {open?.kind === 'slip' && selected ? (
          <div className="lg:sticky lg:top-3 lg:self-start">
            <SlipPanel
              key={selected.id}
              lang={lang}
              appointment={selected}
              agenda={agenda}
              context={context}
              currency={currency}
              onClose={() => setOpen(null)}
              onDone={(text) => setMessage(text)}
            />
          </div>
        ) : null}
        {open?.kind === 'new' ? (
          <div className="lg:sticky lg:top-3 lg:self-start">
            <NewBookingPanel
              lang={lang}
              context={context}
              currency={currency}
              day={agenda.day < today ? today : agenda.day}
              staffId={open.staffId}
              start={open.start}
              onClose={() => setOpen(null)}
              onBooked={(id, day) => {
                setOpen({ kind: 'slip', id });
                setFresh(id);
                setMessage(fill(t.agenda.booked, { id }));
                if (day !== agenda.day) router.push(`${href(day)}&id=${id}`);
              }}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function useErrors(lang: Locale) {
  const errors = DICTIONARIES[lang].common.errors as Record<string, string>;
  return (reason: string) => errors[reason] ?? errors.failed;
}

/** Amount typed by a person, prefilled the way their language writes it. */
const plainAmount = (cents: number, lang: Locale) =>
  new Intl.NumberFormat(localeTag(lang), { maximumFractionDigits: 2 }).format(
    cents / 100,
  );

function SlipPanel({
  lang,
  appointment: a,
  agenda,
  context,
  currency,
  onClose,
  onDone,
}: {
  lang: Locale;
  appointment: AgendaAppointment;
  agenda: AgendaDay;
  context: BookingContext;
  currency: Currency;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const t = DICTIONARIES[lang];
  const words = WORDS[lang];
  const explain = useErrors(lang);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'view' | 'charge' | 'move'>('view');
  const [justPaid, setJustPaid] = useState(false);
  const person = agenda.staff.find((s) => s.id === a.staffId);
  const due = a.status === 'done' || a.status === 'arrived' ? a.owed : a.price;
  const paid = a.status === 'done' && a.owed <= 0;
  const canCharge =
    (a.status === 'booked' || a.status === 'arrived' || a.status === 'done') &&
    due > 0;

  function run(
    action: () => Promise<{ ok: boolean; reason?: string }>,
    done?: () => void,
  ) {
    setError(null);
    start(async () => {
      const result = await action();
      if (result.ok) done?.();
      else setError(explain(result.reason ?? 'failed'));
    });
  }
  const status = (next: AppointmentStatus) =>
    run(
      () => setStatusAction({ id: a.id, status: next }),
      () =>
        onDone(
          `${fill(t.agenda.number, { id: a.id })}: ${words.status[next]}.`,
        ),
    );

  return (
    <Panel
      title={a.clientName}
      kicker={
        <p className="numbering text-[13px]">
          {fill(t.agenda.number, { id: a.id })}
        </p>
      }
      onClose={onClose}
      closeLabel={t.common.close}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-ink-3">{t.agenda.service}</dt>
        <dd>{a.serviceName}</dd>
        <dt className="text-ink-3">{t.agenda.staff}</dt>
        <dd className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={`border-rule size-3 rounded-[2px] border ${PAPER[person?.paper ?? 'canary']}`}
          />
          {person?.name}
        </dd>
        <dt className="text-ink-3">{t.agenda.time}</dt>
        <dd className="tabular-nums">
          {timeOf(a.startsAt, context.timeZone, lang)}–
          {timeOf(a.endsAt, context.timeZone, lang)}
        </dd>
        <dt className="text-ink-3">{t.agenda.price}</dt>
        <dd className="tabular-nums">{money(a.price, lang, currency)}</dd>
        <dt className="text-ink-3">{t.agenda.client}</dt>
        <dd>
          <Link
            href={`/${lang}/app/clients/${a.clientId}`}
            className="text-pen underline-offset-2 hover:underline"
          >
            {t.agenda.openCard}
          </Link>
          <span className="text-ink-3 block text-[13px] tabular-nums">
            {a.clientPhone}
          </span>
        </dd>
      </dl>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="border-rule rounded-[3px] border px-2 py-0.5 font-medium">
          {words.status[a.status]}
        </span>
        {a.source === 'online' ? (
          <span className="text-ink-2 inline-flex items-center gap-1">
            <PhoneIcon className="size-4" />
            {t.agenda.online}
          </span>
        ) : null}
        {paid ? <Stamp animate={justPaid}>{t.agenda.paid}</Stamp> : null}
        {(a.status === 'done' || a.status === 'arrived') && a.owed > 0 ? (
          <span className="text-numbering font-semibold">
            {fill(t.agenda.owed, { amount: money(a.owed, lang, currency) })}
          </span>
        ) : null}
      </div>

      {mode === 'view' ? (
        <div className="flex flex-wrap gap-2">
          {canCharge ? (
            <Button
              tone="primary"
              disabled={pending}
              onClick={() => setMode('charge')}
            >
              {t.agenda.charge}
            </Button>
          ) : null}
          {a.status === 'booked' ? (
            <>
              <Button disabled={pending} onClick={() => status('arrived')}>
                {t.agenda.arrived}
              </Button>
              <Button disabled={pending} onClick={() => setMode('move')}>
                {t.agenda.reschedule}
              </Button>
              <Button disabled={pending} onClick={() => status('no_show')}>
                {t.agenda.noShow}
              </Button>
            </>
          ) : null}
          {a.status === 'arrived' ||
          a.status === 'cancelled' ||
          a.status === 'no_show' ? (
            <Button disabled={pending} onClick={() => status('booked')}>
              {t.agenda.restore}
            </Button>
          ) : null}
          {a.status === 'booked' || a.status === 'arrived' ? (
            <Button
              tone="danger"
              disabled={pending}
              onClick={() => status('cancelled')}
            >
              {t.agenda.cancelBooking}
            </Button>
          ) : null}
        </div>
      ) : null}

      {mode === 'charge' ? (
        <ChargeForm
          lang={lang}
          due={due}
          currency={currency}
          pending={pending}
          onCancel={() => setMode('view')}
          onCharge={(amount, method) =>
            run(
              () => chargeAction({ id: a.id, amount, method }),
              () => {
                setMode('view');
                setJustPaid(true);
                onDone(
                  `${fill(t.agenda.number, { id: a.id })}: ${money(amount, lang, currency)}, ${words.method[method]}.`,
                );
              },
            )
          }
        />
      ) : null}

      {mode === 'move' ? (
        <MoveForm
          lang={lang}
          appointment={a}
          context={context}
          pending={pending}
          onCancel={() => setMode('view')}
          onMove={(to) =>
            run(
              () => moveAction({ id: a.id, ...to }),
              () => {
                setMode('view');
                onDone(
                  `${fill(t.agenda.number, { id: a.id })}: ${dayLabel(to.day, lang, 'short')}, ${timeLabel(to.start, lang)}.`,
                );
              },
            )
          }
        />
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}
    </Panel>
  );
}

function ChargeForm({
  lang,
  due,
  currency,
  pending,
  onCancel,
  onCharge,
}: {
  lang: Locale;
  due: number;
  currency: Currency;
  pending: boolean;
  onCancel: () => void;
  onCharge: (amount: number, method: PaymentMethod) => void;
}) {
  const t = DICTIONARIES[lang];
  const [text, setText] = useState(plainAmount(due, lang));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const amount = toCents(text);
  const valid = amount !== null && amount > 0 && amount <= due;
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onCharge(amount, method);
      }}
    >
      <Field
        label={t.agenda.amount}
        value={text}
        inputMode="decimal"
        onChange={(event) => setText(event.target.value)}
        error={
          amount !== null && amount > due ? t.common.errors.too_much : null
        }
        autoFocus
      />
      <Group label={t.agenda.method}>
        <div className="flex flex-wrap gap-1.5">
          {PAYMENT_METHODS.map((option) => (
            <Choice
              key={option}
              selected={option === method}
              onClick={() => setMethod(option)}
            >
              {WORDS[lang].method[option]}
            </Choice>
          ))}
        </div>
      </Group>
      <div className="flex gap-2">
        <Button type="submit" tone="primary" disabled={!valid || pending}>
          {fill(t.agenda.chargeAmount, {
            amount: valid ? money(amount, lang, currency) : '',
          })}
        </Button>
        <Button tone="quiet" onClick={onCancel}>
          {t.common.cancel}
        </Button>
      </div>
    </form>
  );
}

function freeTimes(
  context: BookingContext,
  serviceMinutes: number,
  staffIds: number[],
  day: Day,
  ignore?: { staffId: number; start: string },
) {
  return openSlots({
    day,
    timeZone: context.timeZone,
    minutes: serviceMinutes,
    staffIds,
    shifts: context.shifts,
    busy: context.busy
      .filter(
        (b) =>
          !(ignore && b.staffId === ignore.staffId && b.start === ignore.start),
      )
      .map((b) => ({
        staffId: b.staffId,
        start: new Date(b.start),
        end: new Date(b.end),
      })),
    now: new Date(context.now),
  });
}

function DayChoices({
  lang,
  context,
  day,
  onPick,
  opens,
}: {
  lang: Locale;
  context: BookingContext;
  day: Day;
  onPick: (day: Day) => void;
  opens: (day: Day) => boolean;
}) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {context.days.map((d) => (
        <Choice
          key={d}
          selected={d === day}
          disabled={!opens(d)}
          onClick={() => onPick(d)}
          className="shrink-0 capitalize"
        >
          {dayLabel(d, lang, 'weekday')} {Number(d.slice(8))}
        </Choice>
      ))}
    </div>
  );
}

function MoveForm({
  lang,
  appointment: a,
  context,
  pending,
  onCancel,
  onMove,
}: {
  lang: Locale;
  appointment: AgendaAppointment;
  context: BookingContext;
  pending: boolean;
  onCancel: () => void;
  onMove: (to: { day: Day; start: Minutes; staffId: number }) => void;
}) {
  const t = DICTIONARIES[lang];
  const service = context.services.find((s) => s.id === a.serviceId);
  const minutes = (+new Date(a.endsAt) - +new Date(a.startsAt)) / 60_000;
  const capable = service?.staffIds ?? [a.staffId];
  const [staffId, setStaffId] = useState(a.staffId);
  const [day, setDay] = useState<Day>(
    context.days.includes(dayOfIso(a.startsAt, context.timeZone))
      ? dayOfIso(a.startsAt, context.timeZone)
      : context.days[0],
  );
  const slots = freeTimes(context, minutes, [staffId], day, {
    staffId: a.staffId,
    start: a.startsAt,
  });
  const opens = (d: Day) =>
    context.shifts.some(
      (s) => s.staffId === staffId && s.weekday === weekdayOf(d),
    );
  return (
    <div className="grid gap-3">
      <Group label={t.agenda.staff}>
        <div className="flex flex-wrap gap-1.5">
          {context.staff
            .filter((s) => capable.includes(s.id))
            .map((s) => (
              <Choice
                key={s.id}
                selected={s.id === staffId}
                onClick={() => setStaffId(s.id)}
              >
                {s.name}
              </Choice>
            ))}
        </div>
      </Group>
      <Group label={t.agenda.newTime}>
        <DayChoices
          lang={lang}
          context={context}
          day={day}
          onPick={setDay}
          opens={opens}
        />
        {slots.length ? (
          <div className="grid grid-cols-4 gap-1.5">
            {slots.map((slot) => (
              <Choice
                key={slot.start}
                selected={false}
                disabled={pending}
                onClick={() => onMove({ day, start: slot.start, staffId })}
                className="tabular-nums"
              >
                {timeLabel(slot.start, lang)}
              </Choice>
            ))}
          </div>
        ) : (
          <p className="text-ink-3 text-sm">{t.agenda.noTimes}</p>
        )}
      </Group>
      <Button tone="quiet" onClick={onCancel} className="justify-self-start">
        {t.common.cancel}
      </Button>
    </div>
  );
}

function NewBookingPanel({
  lang,
  context,
  currency,
  day: initialDay,
  staffId: initialStaff,
  start: initialStart,
  onClose,
  onBooked,
}: {
  lang: Locale;
  context: BookingContext;
  currency: Currency;
  day: Day;
  staffId: number | null;
  start: Minutes | null;
  onClose: () => void;
  onBooked: (id: number, day: Day) => void;
}) {
  const t = DICTIONARIES[lang];
  const explain = useErrors(lang);
  const firstService =
    context.services.find(
      (s) => initialStaff === null || s.staffIds.includes(initialStaff),
    ) ?? context.services[0];
  const [serviceId, setServiceId] = useState(firstService.id);
  const [staffId, setStaffId] = useState<number | null>(initialStaff);
  const [day, setDay] = useState<Day>(
    context.days.includes(initialDay) ? initialDay : context.days[0],
  );
  const [start, setStart] = useState<Minutes | null>(initialStart);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<
    { id: number; name: string; phone: string }[]
  >([]);
  const [client, setClient] = useState<{ id: number; name: string } | null>(
    null,
  );
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const service = context.services.find((s) => s.id === serviceId)!;
  const staffIds =
    staffId === null
      ? service.staffIds
      : service.staffIds.filter((id) => id === staffId);
  const slots = useMemo(
    () => freeTimes(context, service.minutes, staffIds, day),
    // staffIds derives from these two.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [context, service, staffId, day],
  );
  const times =
    start !== null && !slots.some((s) => s.start === start)
      ? [{ start, staffIds: [] as number[] }, ...slots].sort(
          (a, b) => a.start - b.start,
        )
      : slots;
  const opens = (d: Day) =>
    context.shifts.some(
      (s) => staffIds.includes(s.staffId) && s.weekday === weekdayOf(d),
    );

  useEffect(() => {
    if (client || query.trim().length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      const rows = await findClientsAction(query);
      if (current) setFound(rows);
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, client]);

  const ready =
    start !== null &&
    (client !== null || (name.trim() && phone.replace(/\D/g, '').length >= 8));

  function submit() {
    if (!ready || start === null) return;
    setError(null);
    startTransition(async () => {
      const result = await bookAction({
        serviceId,
        staffId,
        day,
        start,
        client: client
          ? { id: client.id }
          : { name: name.trim(), phone: phone.trim() },
      });
      if (result.ok) onBooked(result.id, day);
      else setError(explain(result.reason));
    });
  }

  return (
    <Panel
      title={t.agenda.newBooking}
      onClose={onClose}
      closeLabel={t.common.close}
    >
      <Group label={t.agenda.client}>
        {client ? (
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{client.name}</span>
            <Button tone="quiet" onClick={() => setClient(null)}>
              {DICTIONARIES[lang].booking.change}
            </Button>
          </div>
        ) : (
          <div className="grid gap-2">
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (event.target.value.trim().length < 2) setFound([]);
              }}
              placeholder={t.agenda.findClient}
              aria-label={t.agenda.findClient}
              className="border-rule-strong bg-sheet-sunk rounded-[3px] border px-2.5 py-2 text-[15px]"
            />
            {found.length ? (
              <ul className="border-rule divide-rule-soft divide-y rounded-[3px] border">
                {found.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => setClient({ id: row.id, name: row.name })}
                      className="hover:bg-pen-wash flex w-full justify-between gap-2 px-2.5 py-1.5 text-left text-sm"
                    >
                      <span>{row.name}</span>
                      <span className="text-ink-3 tabular-nums">
                        {row.phone}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-ink-3 text-[13px]">{t.agenda.newClient}</p>
            <div className="grid grid-cols-2 gap-2">
              <Field
                label={t.clients.name}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
              />
              <Field
                label={t.clients.phone}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                maxLength={30}
              />
            </div>
          </div>
        )}
      </Group>

      <Group label={t.agenda.service}>
        <div className="flex flex-wrap gap-1.5">
          {context.services.map((s) => (
            <Choice
              key={s.id}
              selected={s.id === serviceId}
              onClick={() => {
                setServiceId(s.id);
                if (staffId !== null && !s.staffIds.includes(staffId))
                  setStaffId(null);
              }}
            >
              {s.name}
              <span className="ml-1 opacity-75">
                {money(s.price, lang, currency)}
              </span>
            </Choice>
          ))}
        </div>
      </Group>

      <Group label={t.agenda.staff}>
        <div className="flex flex-wrap gap-1.5">
          <Choice selected={staffId === null} onClick={() => setStaffId(null)}>
            {t.common.anyone}
          </Choice>
          {context.staff
            .filter((s) => service.staffIds.includes(s.id))
            .map((s) => (
              <Choice
                key={s.id}
                selected={s.id === staffId}
                onClick={() => setStaffId(s.id)}
              >
                {s.name}
              </Choice>
            ))}
        </div>
      </Group>

      <Group label={t.agenda.time}>
        <DayChoices
          lang={lang}
          context={context}
          day={day}
          opens={opens}
          onPick={(d) => {
            setDay(d);
            setStart(null);
          }}
        />
        {times.length ? (
          <div className="grid max-h-48 grid-cols-4 gap-1.5 overflow-y-auto">
            {times.map((slot) => (
              <Choice
                key={slot.start}
                selected={slot.start === start}
                onClick={() => setStart(slot.start)}
                className="tabular-nums"
              >
                {timeLabel(slot.start, lang)}
              </Choice>
            ))}
          </div>
        ) : (
          <p className="text-ink-3 text-sm">{t.agenda.noTimes}</p>
        )}
      </Group>

      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button tone="primary" disabled={!ready || pending} onClick={submit}>
        {pending ? t.booking.booking : t.booking.book}
      </Button>
    </Panel>
  );
}

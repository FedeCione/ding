'use client';

import { useMemo, useState, useTransition } from 'react';
import { openSlots } from '@/domain/availability';
import { money, type Currency } from '@/domain/money';
import { weekdayOf, type Day, type Minutes } from '@/domain/time';
import type { Locale } from '@/domain/types';
import { DICTIONARIES, fill } from '@/i18n/ui';
import type { BookingContext } from '@/server/bookings';
import { dayLabel, timeLabel } from './format';

export interface FlowRequest {
  serviceId: number;
  staffId: number | null;
  day: Day;
  start: Minutes;
  name: string;
  phone: string;
}

export type FlowResult =
  { ok: true; id: number; staffId: number } | { ok: false; reason: string };

type Step = 'service' | 'staff' | 'time' | 'details' | 'done';

const PAPER: Record<string, string> = {
  canary: 'bg-canary',
  pink: 'bg-pink',
  blue: 'bg-blue',
  green: 'bg-green',
};

export function BookingFlow({
  context,
  businessName,
  locale,
  currency,
  prefill,
  onBook,
}: {
  context: BookingContext;
  businessName: string;
  locale: Locale;
  currency: Currency;
  prefill?: { name: string; phone: string };
  onBook: (request: FlowRequest) => Promise<FlowResult>;
}) {
  const t = DICTIONARIES[locale];
  const [step, setStep] = useState<Step>('service');
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [staffId, setStaffId] = useState<number | null>(null);
  const [day, setDay] = useState<Day>(context.days[0]);
  const [start, setStart] = useState<Minutes | null>(null);
  const [name, setName] = useState(prefill?.name ?? '');
  const [phone, setPhone] = useState(prefill?.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: number; staffId: number } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();

  const service = context.services.find((s) => s.id === serviceId) ?? null;
  const staffName = (id: number | null) =>
    context.staff.find((s) => s.id === id)?.name ?? t.common.anyone;
  const capable = service
    ? context.staff.filter((s) => service.staffIds.includes(s.id))
    : [];
  const wanted = staffId === null ? capable.map((s) => s.id) : [staffId];
  const busy = useMemo(
    () =>
      context.busy.map((b) => ({
        staffId: b.staffId,
        start: new Date(b.start),
        end: new Date(b.end),
      })),
    [context.busy],
  );
  const now = useMemo(() => new Date(context.now), [context.now]);
  const slotsOn = (date: Day) =>
    service
      ? openSlots({
          day: date,
          timeZone: context.timeZone,
          minutes: service.minutes,
          staffIds: wanted,
          shifts: context.shifts,
          busy,
          now,
        })
      : [];
  const opens = (date: Day) =>
    context.shifts.some(
      (s) => s.weekday === weekdayOf(date) && wanted.includes(s.staffId),
    );
  const slots = slotsOn(day);

  function pickService(id: number) {
    const chosen = context.services.find((s) => s.id === id)!;
    setServiceId(id);
    setStaffId(null);
    setStart(null);
    const firstOpen = context.days.find(
      (d) =>
        openSlots({
          day: d,
          timeZone: context.timeZone,
          minutes: chosen.minutes,
          staffIds: chosen.staffIds,
          shifts: context.shifts,
          busy,
          now,
        }).length > 0,
    );
    setDay(firstOpen ?? context.days[0]);
    setStep(chosen.staffIds.length > 1 ? 'staff' : 'time');
  }

  function submit() {
    if (!service || start === null) return;
    if (!name.trim()) return setError(t.booking.nameError);
    if (phone.replace(/\D/g, '').length < 8)
      return setError(t.booking.phoneError);
    setError(null);
    startTransition(async () => {
      const result = await onBook({
        serviceId: service.id,
        staffId,
        day,
        start,
        name: name.trim(),
        phone: phone.trim(),
      });
      if (result.ok) {
        setDone({ id: result.id, staffId: result.staffId });
        setStep('done');
      } else {
        const errors = t.common.errors as Record<string, string>;
        setError(errors[result.reason] ?? t.common.errors.failed);
        if (result.reason === 'taken' || result.reason === 'unavailable') {
          setStart(null);
          setStep('time');
        }
      }
    });
  }

  function restart() {
    setStep('service');
    setServiceId(null);
    setStaffId(null);
    setStart(null);
    setDone(null);
    setError(null);
  }

  const chosen = (label: string, value: string, back: Step) => (
    <div className="border-rule-soft flex items-baseline justify-between gap-3 border-b py-2 text-sm">
      <span className="text-ink-3 shrink-0">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right font-medium">
        {value}
      </span>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setStep(back);
        }}
        className="text-pen shrink-0 text-[13px] underline-offset-2 hover:underline"
      >
        {t.booking.change}
      </button>
    </div>
  );

  return (
    <div className="flex h-full flex-col">
      <header className="border-rule-soft border-b px-4 pt-3 pb-3">
        <p className="condensed text-lg leading-tight font-bold">
          {businessName}
        </p>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-4">
        {step !== 'service' && step !== 'done' && service ? (
          <div className="mb-3">
            {chosen(
              t.agenda.service,
              `${service.name}, ${money(service.price, locale, currency)}`,
              'service',
            )}
            {step !== 'staff' && capable.length > 1
              ? chosen(t.agenda.staff, staffName(staffId), 'staff')
              : null}
            {step === 'details' && start !== null
              ? chosen(
                  t.agenda.time,
                  `${dayLabel(day, locale, 'short')}, ${timeLabel(start, locale)}`,
                  'time',
                )
              : null}
          </div>
        ) : null}

        {step === 'service' ? (
          <section aria-labelledby="pick-service">
            <h3 id="pick-service" className="mb-2 text-[15px] font-semibold">
              {t.booking.pickService}
            </h3>
            <ul className="divide-rule-soft border-rule divide-y rounded-[3px] border">
              {context.services.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => pickService(s.id)}
                    className="hover:bg-pen-wash flex w-full items-baseline justify-between gap-3 px-3 py-2.5 text-left"
                  >
                    <span>
                      <span className="block font-medium">{s.name}</span>
                      <span className="text-ink-3 text-[13px]">
                        {fill(t.common.minutes, { n: s.minutes })}
                      </span>
                    </span>
                    <span className="tabular-nums">
                      {money(s.price, locale, currency)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {step === 'staff' ? (
          <section aria-labelledby="pick-staff">
            <h3 id="pick-staff" className="mb-2 text-[15px] font-semibold">
              {t.booking.pickStaff}
            </h3>
            <ul className="grid gap-2">
              {[null, ...capable.map((s) => s.id)].map((id) => {
                const person = context.staff.find((s) => s.id === id);
                return (
                  <li key={id ?? 'any'}>
                    <button
                      type="button"
                      onClick={() => {
                        setStaffId(id);
                        setStart(null);
                        setStep('time');
                      }}
                      className="border-rule hover:border-pen flex w-full items-center gap-3 rounded-[3px] border px-3 py-2.5 text-left"
                    >
                      <span
                        aria-hidden
                        className={`border-rule size-4 shrink-0 rounded-[2px] border ${person ? PAPER[person.paper] : 'bg-sheet-sunk'}`}
                      />
                      <span>
                        <span className="block font-medium">
                          {person?.name ?? t.common.anyone}
                        </span>
                        {person ? (
                          <span className="text-ink-3 text-[13px]">
                            {person.title}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {step === 'time' ? (
          <section aria-labelledby="pick-time">
            <h3 id="pick-time" className="mb-2 text-[15px] font-semibold">
              {t.booking.pickTime}
            </h3>
            <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1">
              {context.days.map((d) => {
                const open = opens(d);
                const active = d === day;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={!open}
                    aria-pressed={active}
                    onClick={() => {
                      setDay(d);
                      setStart(null);
                    }}
                    className={`flex w-12 shrink-0 flex-col items-center rounded-[3px] border py-1.5 text-[13px] leading-tight ${
                      active
                        ? 'border-pen bg-pen text-white'
                        : open
                          ? 'border-rule hover:border-pen'
                          : 'border-rule-soft text-ink-4 hatched'
                    }`}
                  >
                    <span className="capitalize">
                      {dayLabel(d, locale, 'weekday')}
                    </span>
                    <span className="text-[17px] font-semibold tabular-nums">
                      {Number(d.slice(8))}
                    </span>
                  </button>
                );
              })}
            </div>
            {slots.length ? (
              <div className="grid grid-cols-4 gap-1.5">
                {slots.map((slot) => (
                  <button
                    key={slot.start}
                    type="button"
                    onClick={() => {
                      setStart(slot.start);
                      setStep('details');
                    }}
                    className="border-rule hover:border-pen hover:bg-pen-wash rounded-[3px] border py-2 text-[14px] tabular-nums"
                  >
                    {timeLabel(slot.start, locale)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-ink-3 text-sm">
                {opens(day) ? t.booking.noSlots : t.booking.closed}
              </p>
            )}
          </section>
        ) : null}

        {step === 'details' ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            className="grid gap-3"
            noValidate
          >
            <h3 className="text-[15px] font-semibold">
              {t.booking.yourDetails}
            </h3>
            <label className="grid gap-1 text-sm">
              <span className="text-ink-2">{t.booking.name}</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                maxLength={60}
                className="border-rule-strong bg-sheet-sunk rounded-[3px] border px-3 py-2"
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="text-ink-2">{t.booking.phone}</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                autoComplete="tel"
                maxLength={30}
                className="border-rule-strong bg-sheet-sunk rounded-[3px] border px-3 py-2 tabular-nums"
              />
            </label>
            <button
              type="submit"
              disabled={pending}
              className="bg-pen hover:bg-pen-deep mt-1 rounded-[4px] px-4 py-2.5 font-semibold text-white disabled:opacity-70"
            >
              {pending ? t.booking.booking : t.booking.book}
            </button>
          </form>
        ) : null}

        {error ? (
          <p role="alert" className="text-numbering mt-3 text-sm">
            {error}
          </p>
        ) : null}

        {step === 'done' && done && service && start !== null ? (
          <div className="bg-canary border-rule animate-drop relative rounded-[3px] border px-4 pt-5 pb-4">
            <div
              className="perforated absolute inset-x-0 top-0 h-[5px]"
              aria-hidden
            />
            <p className="numbering text-right text-[15px]">
              {fill(t.agenda.number, { id: done.id })}
            </p>
            <p className="condensed text-xl font-bold">{t.booking.confirmed}</p>
            <p className="text-ink-2 mt-1 text-sm">
              {fill(t.booking.confirmedDetail, {
                service: service.name,
                staff: staffName(done.staffId),
                day: dayLabel(day, locale, 'long'),
                time: timeLabel(start, locale),
              })}
            </p>
            <button
              type="button"
              onClick={restart}
              className="text-pen mt-3 text-sm font-medium underline-offset-2 hover:underline"
            >
              {t.booking.another}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

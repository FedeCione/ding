'use client';

import { useState, useTransition } from 'react';
import { money, toCents, type Currency } from '@/domain/money';
import {
  PAYMENT_METHODS,
  type Locale,
  type PaymentMethod,
} from '@/domain/types';
import { DICTIONARIES, fill } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import { localeTag } from '@/ui/format';
import { Button, Choice, Field, Group, Notice } from '@/ui/kit';
import {
  addExpenseAction,
  chargeAction,
  closeDayAction,
} from '../../../actions';

const plain = (cents: number, lang: Locale) =>
  new Intl.NumberFormat(localeTag(lang), { maximumFractionDigits: 2 }).format(
    cents / 100,
  );

function useExplain(lang: Locale) {
  const errors = DICTIONARIES[lang].common.errors as Record<string, string>;
  return (reason: string) => errors[reason] ?? errors.failed;
}

export function ChargeButton({
  lang,
  id,
  owed,
  currency,
}: {
  lang: Locale;
  id: number;
  owed: number;
  currency: Currency;
}) {
  const t = DICTIONARIES[lang];
  const explain = useExplain(lang);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <span className="flex items-center gap-3">
        <span className="text-numbering font-semibold tabular-nums">
          {money(owed, lang, currency)}
        </span>
        <Button onClick={() => setOpen(true)}>{t.agenda.charge}</Button>
      </span>
    );
  }
  return (
    <span className="flex w-full flex-wrap items-center justify-end gap-1.5">
      {PAYMENT_METHODS.map((option) => (
        <Choice
          key={option}
          selected={option === method}
          onClick={() => setMethod(option)}
        >
          {WORDS[lang].method[option]}
        </Choice>
      ))}
      <Button
        tone="primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await chargeAction({ id, amount: owed, method });
            if (!result.ok) setError(explain(result.reason));
          })
        }
      >
        {fill(t.agenda.chargeAmount, { amount: money(owed, lang, currency) })}
      </Button>
      <Button tone="quiet" onClick={() => setOpen(false)}>
        {t.common.cancel}
      </Button>
      {error ? (
        <span className="text-numbering w-full text-right text-[13px]">
          {error}
        </span>
      ) : null}
    </span>
  );
}

export function ExpenseForm({ lang }: { lang: Locale }) {
  const t = DICTIONARIES[lang];
  const explain = useExplain(lang);
  const [concept, setConcept] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cents = toCents(amount);
  const valid = concept.trim().length > 0 && cents !== null && cents > 0;
  return (
    <form
      className="border-rule grid gap-3 rounded-[3px] border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        start(async () => {
          const result = await addExpenseAction({
            concept,
            amount: cents,
            method,
          });
          if (result.ok) {
            setConcept('');
            setAmount('');
            setError(null);
          } else setError(explain(result.reason));
        });
      }}
    >
      <h2 className="font-semibold">{t.cash.expense}</h2>
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
        <Field
          label={t.cash.concept}
          value={concept}
          placeholder={t.cash.conceptPlaceholder}
          onChange={(e) => setConcept(e.target.value)}
          maxLength={80}
        />
        <Field
          label={t.agenda.amount}
          value={amount}
          inputMode="decimal"
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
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
      <Button
        type="submit"
        disabled={!valid || pending}
        className="justify-self-start"
      >
        {t.cash.record}
      </Button>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </form>
  );
}

export function CloseForm({
  lang,
  currency,
  expected,
  closing,
}: {
  lang: Locale;
  currency: Currency;
  expected: number;
  closing: { counted: number; expected: number; line: string } | null;
}) {
  const t = DICTIONARIES[lang];
  const explain = useExplain(lang);
  // Follows what the drawer should hold until someone types their own count.
  const [typed, setTyped] = useState<string | null>(null);
  const counted = typed ?? plain(expected, lang);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cents = toCents(counted);

  if (closing) {
    const difference = closing.counted - closing.expected;
    const amount = money(Math.abs(difference), lang, currency);
    return (
      <section className="border-rule grid gap-2 rounded-[3px] border p-3">
        <h2 className="font-semibold">{t.cash.closeTitle}</h2>
        <Notice tone={difference === 0 ? 'done' : 'error'}>
          {difference === 0
            ? t.cash.balanced
            : fill(difference > 0 ? t.cash.over : t.cash.short, { amount })}
        </Notice>
        <p className="text-ink-3 text-[13px]">{closing.line}</p>
      </section>
    );
  }
  return (
    <form
      className="border-rule grid gap-3 rounded-[3px] border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (cents === null) return;
        start(async () => {
          const result = await closeDayAction({ counted: cents });
          if (!result.ok) setError(explain(result.reason));
        });
      }}
    >
      <h2 className="font-semibold">{t.cash.closeTitle}</h2>
      <Field
        label={t.cash.counted}
        value={counted}
        inputMode="decimal"
        onChange={(e) => setTyped(e.target.value)}
      />
      <Button
        type="submit"
        tone="primary"
        disabled={cents === null || pending}
        className="justify-self-start"
      >
        {t.cash.closeButton}
      </Button>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </form>
  );
}

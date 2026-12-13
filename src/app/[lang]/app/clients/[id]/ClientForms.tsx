'use client';

import { useState, useTransition } from 'react';
import type { Locale } from '@/domain/types';
import { DICTIONARIES } from '@/i18n/ui';
import { Button, Field, Notice } from '@/ui/kit';
import { addFollowUpAction, updateClientAction } from '../../../../actions';

export function ClientEdit({
  lang,
  client,
}: {
  lang: Locale;
  client: { id: number; name: string; phone: string; note: string };
}) {
  const t = DICTIONARIES[lang];
  const errors = t.common.errors as Record<string, string>;
  const [name, setName] = useState(client.name);
  const [phone, setPhone] = useState(client.phone);
  const [note, setNote] = useState(client.note);
  const [result, setResult] = useState<{
    tone: 'done' | 'error';
    text: string;
  } | null>(null);
  const [pending, start] = useTransition();
  const changed =
    name !== client.name || phone !== client.phone || note !== client.note;

  return (
    <form
      className="border-rule grid gap-3 rounded-[3px] border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const done = await updateClientAction({
            clientId: client.id,
            name,
            phone,
            note,
          });
          setResult(
            done.ok
              ? { tone: 'done', text: t.common.saved }
              : {
                  tone: 'error',
                  text:
                    done.reason === 'taken'
                      ? t.clients.phoneTaken
                      : (errors[done.reason] ?? errors.failed),
                },
          );
        });
      }}
    >
      <h2 className="font-semibold">{t.clients.edit}</h2>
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
      <label className="grid gap-1 text-[13px]">
        <span className="text-ink-2">{t.clients.note}</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t.clients.notePlaceholder}
          maxLength={300}
          rows={3}
          className="border-rule-strong bg-sheet-sunk rounded-[3px] border px-2.5 py-2 text-[15px]"
        />
      </label>
      <Button
        type="submit"
        tone="primary"
        disabled={!changed || pending}
        className="justify-self-start"
      >
        {pending ? t.common.saving : t.common.save}
      </Button>
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
    </form>
  );
}

export function FollowUpForm({
  lang,
  clientId,
}: {
  lang: Locale;
  clientId: number;
}) {
  const t = DICTIONARIES[lang];
  const [note, setNote] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!note.trim()) return;
        start(async () => {
          const done = await addFollowUpAction({ clientId, note });
          if (done.ok) setNote('');
        });
      }}
    >
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        aria-label={t.clients.followUps}
        placeholder={t.clients.followUpPlaceholder}
        maxLength={200}
        rows={2}
        className="border-rule-strong bg-sheet-sunk rounded-[3px] border px-2.5 py-2 text-[15px]"
      />
      <Button
        type="submit"
        disabled={!note.trim() || pending}
        className="justify-self-start"
      >
        {t.clients.addFollowUp}
      </Button>
    </form>
  );
}

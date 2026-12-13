'use client';

import { useState, useTransition } from 'react';
import type { Locale } from '@/domain/types';
import { DICTIONARIES } from '@/i18n/ui';
import { CopyIcon } from '@/ui/icons';
import { addFollowUpAction } from '../../../actions';

/** Copies a message ready to paste in WhatsApp, and notes the follow-up. */
export function WriteButton({
  lang,
  clientId,
  message,
  contacted,
}: {
  lang: Locale;
  clientId: number;
  message: string;
  contacted: string | null;
}) {
  const t = DICTIONARIES[lang];
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        title={message}
        onClick={() =>
          start(async () => {
            const copied = await navigator.clipboard.writeText(message).then(
              () => true,
              () => false,
            );
            // Only note the follow-up once the message is really on the clipboard.
            if (!copied) return setState('manual');
            const result = await addFollowUpAction({
              clientId,
              note: t.clients.followUpNote,
            });
            if (result.ok) setState('copied');
          })
        }
        className="border-rule-strong hover:border-pen inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-1 text-[13px]"
      >
        <CopyIcon className="size-3.5" />
        {t.clients.write}
      </button>
      <span className="text-ink-3 text-[13px]" aria-live="polite">
        {state === 'copied'
          ? t.clients.messageCopied
          : state === 'manual'
            ? t.clients.copyFailed
            : contacted}
      </span>
      {state === 'manual' ? (
        <textarea
          readOnly
          value={message}
          rows={3}
          onFocus={(event) => event.currentTarget.select()}
          className="border-rule-strong bg-sheet-sunk w-full rounded-[3px] border px-2.5 py-2 text-[13px]"
        />
      ) : null}
    </span>
  );
}

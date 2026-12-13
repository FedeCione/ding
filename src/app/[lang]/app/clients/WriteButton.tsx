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
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        title={message}
        onClick={() =>
          start(async () => {
            await navigator.clipboard.writeText(message).catch(() => undefined);
            const result = await addFollowUpAction({
              clientId,
              note: t.clients.followUpNote,
            });
            if (result.ok) setDone(true);
          })
        }
        className="border-rule-strong hover:border-pen inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-1 text-[13px]"
      >
        <CopyIcon className="size-3.5" />
        {t.clients.write}
      </button>
      <span className="text-ink-3 text-[13px]" aria-live="polite">
        {done ? t.clients.messageCopied : contacted}
      </span>
    </span>
  );
}

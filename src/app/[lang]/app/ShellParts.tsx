'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import type { Locale, Role } from '@/domain/types';
import { DICTIONARIES, fill } from '@/i18n/ui';
import { dayLabel, dayOfIso, timeOf } from '@/ui/format';
import { BellIcon, CopyIcon } from '@/ui/icons';
import type { LatestOnline } from '@/server/agenda';
import { switchRoleAction } from '../../actions';

/** Fired when someone books online, so every part of the screen can react. */
export const ONLINE_EVENT = 'timbre:online';
export interface OnlineNews {
  id: number;
  day: string;
}

const TABS = ['agenda', 'clients', 'cash', 'reports'] as const;

export function Tabs({ lang, role }: { lang: Locale; role: Role }) {
  const t = DICTIONARIES[lang];
  const pathname = usePathname();
  return (
    <nav
      aria-label={t.common.tabs.agenda}
      className="-mb-px flex gap-1 overflow-x-auto"
    >
      {TABS.map((tab) => {
        const href = `/${lang}/app/${tab}`;
        const active = pathname.startsWith(href);
        const locked = tab === 'reports' && role !== 'owner';
        return (
          <Link
            key={tab}
            href={href}
            aria-current={active ? 'page' : undefined}
            title={locked ? t.reports.ownerOnly : undefined}
            className={`shrink-0 rounded-t-[6px] border px-4 py-2 text-[15px] ${
              active
                ? 'border-rule border-b-sheet bg-sheet relative z-10 font-semibold'
                : 'bg-counter-deep text-ink-2 hover:text-ink border-transparent'
            } ${locked ? 'opacity-60' : ''}`}
          >
            {t.common.tabs[tab]}
          </Link>
        );
      })}
    </nav>
  );
}

export function RoleSwitch({ lang, role }: { lang: Locale; role: Role }) {
  const t = DICTIONARIES[lang];
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <span className="text-ink-3 hidden sm:inline">{t.common.viewAs}</span>
      <div
        role="group"
        aria-label={t.common.viewAs}
        className={`border-rule-strong flex rounded-[4px] border p-0.5 ${pending ? 'opacity-60' : ''}`}
      >
        {(['owner', 'desk'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === role}
            disabled={pending}
            onClick={() => start(() => switchRoleAction(option))}
            className={`rounded-[3px] px-2.5 py-1 ${
              option === role
                ? 'bg-ink font-semibold text-white'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            {t.common.roles[option]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BookingPageButton({
  lang,
  url,
  qr,
}: {
  lang: Locale;
  url: string;
  qr: ReactNode;
}) {
  const t = DICTIONARIES[lang];
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !box.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    // Whoever scanned the code wants to see their booking land.
    const landed = () => setOpen(false);
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', close);
    window.addEventListener(ONLINE_EVENT, landed);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('pointerdown', close);
      window.removeEventListener(ONLINE_EVENT, landed);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="border-rule-strong hover:border-pen rounded-[4px] border px-3 py-1.5 text-[13px] font-medium"
      >
        {t.common.bookingPage}
      </button>
      {open ? (
        <div className="bg-sheet border-rule shadow-lifted absolute right-0 z-50 mt-2 w-[min(19rem,calc(100vw-1.5rem))] rounded-[4px] border p-4">
          <p className="text-ink-2 mb-3 text-sm leading-snug">
            {t.common.bookingPageHelp}
          </p>
          <div className="mx-auto mb-3 w-40">{qr}</div>
          <p className="bg-sheet-sunk text-ink-2 mb-3 truncate rounded-[3px] px-2 py-1.5 text-[13px]">
            {url}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="border-rule-strong hover:border-pen flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-[13px]"
            >
              <CopyIcon className="size-4" />
              {copied ? t.common.copied : t.common.copyLink}
            </button>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="bg-pen hover:bg-pen-deep flex-1 rounded-[4px] px-3 py-1.5 text-center text-[13px] font-semibold text-white"
            >
              {t.common.open}
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const EVERY_MS = 2500;
/** A screen nobody touches for this long stops asking, so the database can sleep. */
const IDLE_MS = 10 * 60 * 1000;
const WAKE_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

/**
 * Asks every few seconds whether the business changed. When it did, the
 * screen reloads its data; when a customer booked online, the bell rings.
 */
export function LiveBell({
  lang,
  version,
  latest,
  timeZone,
}: {
  lang: Locale;
  version: number;
  latest: LatestOnline | null;
  timeZone: string;
}) {
  const t = DICTIONARIES[lang];
  const router = useRouter();
  const seen = useRef({ version, latestId: latest?.id ?? 0 });
  const [ring, setRing] = useState<{
    count: number;
    news: LatestOnline | null;
  }>({
    count: 0,
    news: null,
  });

  useEffect(() => {
    seen.current.version = Math.max(seen.current.version, version);
  }, [version]);

  useEffect(() => {
    let stopped = false;
    let lastActive = Date.now();
    const awake = () => {
      const idle = Date.now() - lastActive > IDLE_MS;
      lastActive = Date.now();
      // Back from a pause: catch up at once instead of on the next tick.
      if (idle) void check();
    };
    async function check() {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastActive > IDLE_MS) return;
      try {
        const response = await fetch('/api/live', { cache: 'no-store' });
        if (!response.ok) return;
        const body: { version: number; latest: LatestOnline | null } =
          await response.json();
        if (stopped) return;
        if (body.latest && body.latest.id > seen.current.latestId) {
          const news = body.latest;
          seen.current.latestId = news.id;
          setRing((r) => ({ count: r.count + 1, news }));
          window.dispatchEvent(
            new CustomEvent<OnlineNews>(ONLINE_EVENT, {
              detail: { id: news.id, day: dayOfIso(news.startsAt, timeZone) },
            }),
          );
        }
        if (body.version !== seen.current.version) {
          seen.current.version = body.version;
          router.refresh();
        }
      } catch {
        // Offline for a moment: the next tick tries again.
      }
    }
    const timer = setInterval(check, EVERY_MS);
    for (const name of WAKE_EVENTS) {
      window.addEventListener(name, awake, { passive: true });
    }
    document.addEventListener('visibilitychange', awake);
    return () => {
      stopped = true;
      clearInterval(timer);
      for (const name of WAKE_EVENTS) window.removeEventListener(name, awake);
      document.removeEventListener('visibilitychange', awake);
    };
  }, [router, timeZone]);

  useEffect(() => {
    if (!ring.news) return;
    const timer = setTimeout(
      () => setRing((r) => ({ ...r, news: null })),
      9000,
    );
    return () => clearTimeout(timer);
  }, [ring.news]);

  return (
    <div className="relative">
      <BellIcon
        key={ring.count}
        className={`size-8 origin-[50%_85%] ${ring.count ? 'animate-ring' : ''}`}
        title={t.agenda.newOnline}
      />
      <div
        aria-live="polite"
        className="fixed inset-x-3 bottom-3 z-50 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:bottom-auto sm:mt-2 sm:w-80"
      >
        {ring.news ? (
          <Link
            href={`/${lang}/app/agenda?day=${dayOfIso(ring.news.startsAt, timeZone)}&id=${ring.news.id}`}
            className="bg-brass-wash border-brass-bright shadow-lifted animate-drop block rounded-[4px] border px-4 py-3 text-sm"
          >
            <strong className="block font-semibold">
              {t.agenda.newOnline}
            </strong>
            {fill(t.agenda.newOnlineDetail, {
              client: ring.news.clientName,
              service: ring.news.serviceName,
              time: `${dayLabel(dayOfIso(ring.news.startsAt, timeZone), lang, 'short')}, ${timeOf(ring.news.startsAt, timeZone, lang)}`,
            })}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

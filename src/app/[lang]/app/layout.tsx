import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { addDays, dayOf } from '@/domain/time';
import { DICTIONARIES, fill, isLocale } from '@/i18n/ui';
import { WORDS } from '@/i18n/words';
import { latestOnline } from '@/server/agenda';
import { db, requireBusiness, siteOrigin } from '@/server/context';
import { dayLabel } from '@/ui/format';
import { BellIcon } from '@/ui/icons';
import { Qr } from '@/ui/Qr';
import { BookingPageButton, LiveBell, RoleSwitch, Tabs } from './ShellParts';

export default async function AppLayout({
  children,
  params,
}: LayoutProps<'/[lang]/app'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <div className="mx-auto max-w-[1440px] px-3 sm:px-5">
      <Suspense fallback={<div className="h-[104px]" />}>
        <Header lang={lang} />
      </Suspense>
      <main className="sheet min-h-[70vh] rounded-tl-none p-3 sm:p-5">
        {children}
      </main>
      <Suspense fallback={<div className="h-14" />}>
        <Footer lang={lang} />
      </Suspense>
    </div>
  );
}

async function Header({ lang }: { lang: 'es' | 'en' }) {
  const { session, workspace } = await requireBusiness(lang);
  const t = DICTIONARIES[lang];
  const url = `${await siteOrigin()}/${lang}/r/${workspace.slug}`;
  const latest = await latestOnline(db, workspace.id);
  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-3 pb-3">
        <Link
          href={`/${lang}`}
          className="flex items-center gap-1.5"
          aria-label="Timbre"
        >
          <BellIcon className="size-6" />
          <span className="condensed hidden text-lg font-extrabold sm:inline">
            Timbre
          </span>
        </Link>
        <div className="border-rule min-w-0 border-l pl-4">
          <p className="condensed truncate text-xl leading-tight font-bold">
            {workspace.name}
          </p>
          <p className="text-ink-3 text-[13px] leading-tight">
            {WORDS[lang].type[workspace.type]}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <LiveBell
            lang={lang}
            version={workspace.version}
            latest={latest}
            timeZone={workspace.timeZone}
          />
          <BookingPageButton
            lang={lang}
            url={url}
            qr={
              <Qr value={url} label={t.common.bookingPage} className="w-full" />
            }
          />
          <RoleSwitch lang={lang} role={session.role} />
        </div>
      </header>
      <Tabs lang={lang} role={session.role} />
    </>
  );
}

async function Footer({ lang }: { lang: 'es' | 'en' }) {
  const { workspace } = await requireBusiness(lang);
  const t = DICTIONARIES[lang];
  const until = addDays(dayOf(workspace.expiresAt, workspace.timeZone), 0);
  return (
    <footer className="text-ink-3 flex flex-wrap justify-between gap-2 py-4 text-[13px]">
      <p>{fill(t.common.sampleNote, { date: dayLabel(until, lang) })}</p>
      <Link
        href={`/${t.common.otherLocale}/app`}
        className="hover:text-pen underline-offset-2 hover:underline"
      >
        {t.common.language}
      </Link>
    </footer>
  );
}

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { DICTIONARIES, isLocale } from '@/i18n/ui';
import { BellIcon } from '@/ui/icons';
import { DemoFallback, LiveDemo } from './LiveDemo';

export default async function Landing({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = DICTIONARIES[lang];
  const tabs = t.common.tabs;
  const features = [
    { name: tabs.agenda, text: t.landing.features.agenda },
    { name: tabs.clients, text: t.landing.features.clients },
    { name: tabs.cash, text: t.landing.features.cash },
    { name: tabs.reports, text: t.landing.features.reports },
  ];

  return (
    <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
      <header className="flex items-center justify-between py-4">
        <p className="flex items-center gap-2">
          <BellIcon className="size-7" />
          <span className="condensed text-2xl font-extrabold tracking-tight">
            Timbre
          </span>
          <span className="border-rule-strong text-ink-2 rounded-[3px] border px-1.5 text-[12px] font-medium">
            {t.common.demo}
          </span>
        </p>
        <Link
          href={`/${t.common.otherLocale}`}
          hrefLang={t.common.otherLocale}
          className="text-ink-2 hover:text-pen text-sm underline-offset-2 hover:underline"
        >
          {t.common.language}
        </Link>
      </header>

      <section className="grid gap-x-10 gap-y-4 pt-6 pb-8 lg:grid-cols-[7fr_5fr] lg:items-end lg:pt-12">
        <h1 className="condensed text-[clamp(2.6rem,6.4vw,5rem)] leading-[0.94] font-extrabold tracking-[-0.015em] text-balance">
          {t.landing.headline}
        </h1>
        <p className="text-ink-2 max-w-[34rem] text-lg leading-relaxed text-pretty">
          {t.landing.lead}
        </p>
      </section>

      <Suspense fallback={<DemoFallback locale={lang} />}>
        <LiveDemo locale={lang} />
      </Suspense>

      <section
        className="border-rule mt-16 border-t pt-10"
        aria-labelledby="inside"
      >
        <h2 id="inside" className="condensed mb-6 text-3xl font-bold">
          {t.landing.inside}
        </h2>
        <dl className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <div key={feature.name}>
              <dt className="border-ink mb-2 inline-block rounded-t-[6px] border-x border-t px-3 pt-1 pb-0.5 font-semibold">
                {feature.name}
              </dt>
              <dd className="border-ink text-ink-2 border-t pt-3 leading-relaxed">
                {feature.text}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-12 grid gap-8 lg:grid-cols-2">
          <p className="text-ink-2 max-w-[38rem] leading-relaxed">
            {t.landing.roles}
          </p>
          <div className="max-w-[38rem]">
            <h2 className="mb-1 font-semibold">{t.landing.fit}</h2>
            <p className="text-ink-2 leading-relaxed">{t.landing.fitText}</p>
          </div>
        </div>
      </section>

      <footer className="text-ink-3 border-rule mt-16 border-t py-6 text-sm">
        {t.landing.footer}
      </footer>
    </div>
  );
}

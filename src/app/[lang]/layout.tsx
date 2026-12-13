import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import { notFound } from 'next/navigation';
import { LOCALES } from '@/domain/types';
import { DICTIONARIES, isLocale } from '@/i18n/ui';
import '../globals.css';

// Archivo, by Omnibus-Type of Buenos Aires: its width axis gives the
// condensed headings of a printed form and a roomy text for reading.
const archivo = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-archivo',
  display: 'swap',
});

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({
  params,
}: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = DICTIONARIES[lang];
  return {
    title: { default: t.meta.title, template: '%s · Timbre' },
    description: t.meta.description,
    alternates: { languages: { es: '/es', en: '/en' } },
  };
}

export const viewport: Viewport = {
  themeColor: '#e4e8ec',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({
  children,
  params,
}: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html lang={lang} className={archivo.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}

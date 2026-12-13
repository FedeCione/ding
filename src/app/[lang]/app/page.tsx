import { redirect } from 'next/navigation';

export default async function AppHome({ params }: PageProps<'/[lang]/app'>) {
  const { lang } = await params;
  redirect(`/${lang}/app/agenda`);
}

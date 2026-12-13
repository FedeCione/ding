import { NextResponse, type NextRequest } from 'next/server';

const LOCALES = ['es', 'en'];

/** Spanish unless the browser prefers English over it. */
function preferred(header: string | null): string {
  const ranked = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag, q] = part.trim().split(';q=');
      return { lang: tag.slice(0, 2).toLowerCase(), q: q ? Number(q) : 1 };
    })
    .filter((entry) => LOCALES.includes(entry.lang))
    .sort((a, b) => b.q - a.q);
  return ranked[0]?.lang ?? 'es';
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split('/')[1];
  if (LOCALES.includes(first)) return;
  const url = request.nextUrl.clone();
  url.pathname = `/${preferred(request.headers.get('accept-language'))}${pathname === '/' ? '' : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything but Next's own files, the API and files with an extension.
  matcher: ['/((?!_next|api|.*\\..*).*)'],
};

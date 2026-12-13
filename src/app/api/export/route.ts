import { NextResponse, type NextRequest } from 'next/server';
import { can } from '@/domain/permissions';
import { addDays, dayOf } from '@/domain/time';
import { currentBusiness, db } from '@/server/context';
import { exportWorkbook } from '@/server/export';

/** The owner downloads the period's bookings, till and clients as Excel. */
export async function GET(request: NextRequest) {
  const business = await currentBusiness();
  if (!business) return NextResponse.json({ expired: true }, { status: 401 });
  if (!can(business.session.role, 'export')) {
    return NextResponse.json({ forbidden: true }, { status: 403 });
  }
  const days = request.nextUrl.searchParams.get('days') === '7' ? 7 : 28;
  const lang = request.nextUrl.searchParams.get('lang') === 'en' ? 'en' : 'es';
  const to = dayOf(business.now, business.workspace.timeZone);
  const from = addDays(to, -(days - 1));
  const file = await exportWorkbook(
    db,
    business.workspace.id,
    { from, to },
    lang,
  );
  const name = `timbre-${from}-${to}.xlsx`;
  return new NextResponse(file, {
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}

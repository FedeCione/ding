import { NextResponse } from 'next/server';
import { latestOnline } from '@/server/agenda';
import { currentBusiness, db } from '@/server/context';

/** Open screens ask every few seconds whether something changed. */
export async function GET() {
  const business = await currentBusiness();
  if (!business) return NextResponse.json({ expired: true }, { status: 401 });
  const latest = await latestOnline(db, business.workspace.id);
  return NextResponse.json(
    { version: business.workspace.version, latest },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

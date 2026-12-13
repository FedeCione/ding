import 'server-only';
import { io } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { cache } from 'react';
import type { Locale } from '@/domain/types';
import { db } from './db/client';
import { readSession, SESSION_COOKIE, type Session } from './session';
import {
  findWorkspace,
  keepAlive,
  LIFETIME_MS,
  type Workspace,
} from './workspace';

export { db };

export function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error('SESSION_SECRET must be set, at least 32 characters long.');
  }
  return value;
}

export async function currentSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Everything below depends on the moment of the request, never a prerender.
  await io();
  return readSession(token, secret(), new Date());
}

export interface Business {
  session: Session;
  workspace: Workspace;
  now: Date;
}

/** The visitor's business and role, read once per request. */
export const currentBusiness = cache(async (): Promise<Business | null> => {
  const session = await currentSession();
  const now = new Date();
  const workspace = session
    ? await findWorkspace(db, session.workspaceId, now)
    : null;
  if (!session || !workspace) return null;
  // Coming back keeps the business alive; at most one write an hour.
  if (+workspace.expiresAt - +now < LIFETIME_MS - 60 * 60 * 1000) {
    after(() => keepAlive(db, workspace.id, new Date()));
  }
  return { session, workspace, now };
});

/** The visitor's business and role, or back to the start if there is none. */
export async function requireBusiness(locale: Locale): Promise<Business> {
  const business = await currentBusiness();
  if (!business) redirect(`/${locale}?expired=1`);
  return business;
}

/** The visitor's address as the platform reports it, for rate limits only. */
export async function visitorAddress(): Promise<string> {
  const list = (await headers()).get('x-forwarded-for') ?? '';
  return list.split(',')[0]?.trim() || 'local';
}

/** Where this site is served from, to print links and QR codes to it. */
export async function siteOrigin(): Promise<string> {
  const list = await headers();
  const host =
    list.get('x-forwarded-host') ?? list.get('host') ?? 'localhost:3000';
  const proto =
    list.get('x-forwarded-proto') ??
    (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

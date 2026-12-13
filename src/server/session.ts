import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { ROLES, type Role } from '@/domain/types';

export interface Session {
  workspaceId: string;
  role: Role;
}

export const SESSION_COOKIE = 'timbre';
/** Matches how long an unused business lives, plus room to come back. */
export const SESSION_DAYS = 7;

const payload = z.object({
  workspaceId: z.uuid(),
  role: z.enum(ROLES),
});
const key = (secret: string) => new TextEncoder().encode(secret);

export async function signSession(
  session: Session,
  secret: string,
  now: Date,
): Promise<string> {
  const issued = Math.floor(+now / 1000);
  return new SignJWT({ ...session })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(issued)
    .setExpirationTime(issued + SESSION_DAYS * 24 * 60 * 60)
    .sign(key(secret));
}

export async function readSession(
  token: string | undefined,
  secret: string,
  now: Date,
): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload: claims } = await jwtVerify(token, key(secret), {
      algorithms: ['HS256'],
      currentDate: now,
    });
    const parsed = payload.safeParse(claims);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** A keyed hash of the visitor's address: enough to limit, useless to track. */
export async function originOf(
  address: string,
  secret: string,
): Promise<string> {
  const hmac = await crypto.subtle.importKey(
    'raw',
    key(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signed = await crypto.subtle.sign('HMAC', hmac, key(address));
  return Buffer.from(signed).toString('hex').slice(0, 32);
}

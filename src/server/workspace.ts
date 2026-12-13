import { and, count, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { currencyFor } from '@/domain/money';
import { buildSample, type SampleInput } from '@/domain/sample/build';
import { TEMPLATES } from '@/domain/sample/templates';
import * as t from './db/schema';
import type { Db } from './db/types';

export interface NewWorkspace extends SampleInput {
  /** The visitor's own business name, from a personal link. */
  name: string | null;
  origin: string | null;
}

export type Workspace = typeof t.workspaces.$inferSelect;

/** Unused businesses are forgotten three days after the last visit. */
export const LIFETIME_MS = 3 * 24 * 60 * 60 * 1000;
const BATCH = 800;
const SLUG_LETTERS = 'abcdefghijkmnopqrstuvwxyz23456789';

function newSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return [...bytes].map((b) => SLUG_LETTERS[b % SLUG_LETTERS.length]).join('');
}

async function insertInBatches<T>(rows: T[], insert: (part: T[]) => unknown) {
  for (let i = 0; i < rows.length; i += BATCH) {
    await insert(rows.slice(i, i + BATCH));
  }
}

export async function createWorkspace(
  db: Db,
  input: NewWorkspace,
  now: Date,
): Promise<{ id: string; slug: string }> {
  const sample = buildSample(input);
  const template = TEMPLATES[input.locale][input.type];

  return db.transaction(async (tx) => {
    const [workspace] = await tx
      .insert(t.workspaces)
      .values({
        slug: newSlug(),
        name: input.name?.trim() || template.name,
        type: input.type,
        locale: input.locale,
        timeZone: input.timeZone,
        currency: currencyFor(input.timeZone),
        lastAppointment: sample.appointments.at(-1)?.id ?? 0,
        lastClient: sample.clients.length,
        origin: input.origin,
        createdAt: now,
        expiresAt: new Date(+now + LIFETIME_MS),
      })
      .returning({ id: t.workspaces.id, slug: t.workspaces.slug });
    const workspaceId = workspace.id;
    const mine = <T extends object>(rows: T[]) =>
      rows.map((row) => ({ ...row, workspaceId }));

    await tx
      .insert(t.staff)
      .values(mine(sample.staff.map(({ serviceIds: _, ...person }) => person)));
    await tx.insert(t.services).values(mine(sample.services));
    await tx.insert(t.staffServices).values(
      mine(
        sample.staff.flatMap((person) =>
          person.serviceIds.map((serviceId) => ({
            staffId: person.id,
            serviceId,
          })),
        ),
      ),
    );
    await tx.insert(t.shifts).values(mine(sample.shifts));
    await insertInBatches(mine(sample.clients), (part) =>
      tx.insert(t.clients).values(part),
    );
    await insertInBatches(mine(sample.appointments), (part) =>
      tx.insert(t.appointments).values(part),
    );
    await insertInBatches(mine(sample.payments), (part) =>
      tx.insert(t.payments).values(part),
    );
    await tx.insert(t.closings).values(mine(sample.closings));

    return workspace;
  });
}

/** The business, unless it expired. */
export async function findWorkspace(
  db: Db,
  id: string,
  now: Date,
): Promise<Workspace | null> {
  const [workspace] = await db
    .select()
    .from(t.workspaces)
    .where(and(eq(t.workspaces.id, id), gte(t.workspaces.expiresAt, now)));
  return workspace ?? null;
}

export async function findWorkspaceBySlug(
  db: Db,
  slug: string,
  now: Date,
): Promise<Workspace | null> {
  const [workspace] = await db
    .select()
    .from(t.workspaces)
    .where(and(eq(t.workspaces.slug, slug), gte(t.workspaces.expiresAt, now)));
  return workspace ?? null;
}

/** A visit keeps the business alive for another full lifetime. */
export async function keepAlive(db: Db, id: string, now: Date) {
  await db
    .update(t.workspaces)
    .set({ expiresAt: new Date(+now + LIFETIME_MS) })
    .where(eq(t.workspaces.id, id));
}

/** Deletes a few expired businesses, everything in them included. */
export async function purgeExpired(db: Db, now: Date, limit = 20) {
  const expired = db
    .select({ id: t.workspaces.id })
    .from(t.workspaces)
    .where(lt(t.workspaces.expiresAt, now))
    .limit(limit);
  await db.delete(t.workspaces).where(inArray(t.workspaces.id, expired));
}

export async function recentlyCreatedBy(
  db: Db,
  origin: string,
  since: Date,
): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(t.workspaces)
    .where(
      and(eq(t.workspaces.origin, origin), gte(t.workspaces.createdAt, since)),
    );
  return row.n;
}

/**
 * Locks the business for one change and moves its version, so screens that
 * show it know they must reload. Every write goes through here.
 */
export async function bumpVersion(db: Db, workspaceId: string) {
  const [row] = await db
    .update(t.workspaces)
    .set({ version: sql`${t.workspaces.version} + 1` })
    .where(eq(t.workspaces.id, workspaceId))
    .returning({
      version: t.workspaces.version,
      lastAppointment: t.workspaces.lastAppointment,
      lastClient: t.workspaces.lastClient,
      timeZone: t.workspaces.timeZone,
    });
  return row ?? null;
}

import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from './schema';
import type { Db } from './types';

/** A real Postgres in memory, with every migration applied. */
export async function makeTestDb(): Promise<Db> {
  const client = await PGlite.create({ extensions: { btree_gist } });
  const db = drizzle({ client, schema, casing: 'snake_case' });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return db;
}

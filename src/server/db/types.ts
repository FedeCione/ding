import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from './schema';

/** The app's database, or an in-memory one in the tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

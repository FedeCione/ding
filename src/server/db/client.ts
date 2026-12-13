import 'server-only';
import { attachDatabasePool } from '@vercel/functions';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import type { Db } from './types';

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
// Closes idle connections before Vercel suspends the function.
attachDatabasePool(pool);

export const db: Db = drizzle({ client: pool, schema, casing: 'snake_case' });

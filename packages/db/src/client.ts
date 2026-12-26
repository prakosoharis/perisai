import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { Pool } from '@neondatabase/serverless';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import * as schema from './schema';

export type Schema = typeof schema;
export type Db = PgDatabase<PgQueryResultHKT, Schema>;

export interface DbHandle {
  db: Db;
  driver: 'neon' | 'pglite';
  close: () => Promise<void>;
}

/**
 * Opens the database named by `url`.
 * - `postgres://…` / `postgresql://…`: Neon (serverless driver, works on Vercel)
 * - `pglite://memory`: in-process Postgres in memory (tests)
 * - `pglite://./path`: in-process Postgres stored in a folder (local dev without Neon)
 */
export function createDb(url: string): DbHandle {
  if (url.startsWith('pglite://')) {
    const location = url.slice('pglite://'.length);
    const inMemory = location === 'memory' || location === '';
    if (!inMemory) mkdirSync(location, { recursive: true });
    const client = inMemory ? new PGlite() : new PGlite(location);
    const db = drizzlePglite({ client, schema }) as unknown as Db;
    return { db, driver: 'pglite', close: () => client.close() };
  }
  const pool = new Pool({ connectionString: url });
  const db = drizzleNeon({ client: pool, schema }) as unknown as Db;
  return { db, driver: 'neon', close: () => pool.end() };
}

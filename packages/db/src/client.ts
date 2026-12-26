import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { Pool as NeonPool } from '@neondatabase/serverless';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import pg from 'pg';
import * as schema from './schema';

export type Schema = typeof schema;
export type Db = PgDatabase<PgQueryResultHKT, Schema>;

export interface DbHandle {
  db: Db;
  driver: 'neon' | 'pg' | 'pglite';
  close: () => Promise<void>;
}

/** True when the URL points at Neon (served over WebSockets by the serverless driver). */
export function isNeonUrl(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith('.neon.tech');
  } catch {
    return false;
  }
}

/**
 * Opens the database named by `url`.
 * - `postgres://…@….neon.tech/…`: Neon (serverless driver, works on Vercel)
 * - any other `postgres://…`: plain Postgres over TCP (local Docker, see compose.yaml)
 * - `pglite://memory`: in-process Postgres in memory (tests)
 * - `pglite://./path`: in-process Postgres stored in a folder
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
  if (isNeonUrl(url)) {
    const pool = new NeonPool({ connectionString: url });
    const db = drizzleNeon({ client: pool, schema }) as unknown as Db;
    return { db, driver: 'neon', close: () => pool.end() };
  }
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  const db = drizzlePg({ client: pool, schema }) as unknown as Db;
  return { db, driver: 'pg', close: () => pool.end() };
}

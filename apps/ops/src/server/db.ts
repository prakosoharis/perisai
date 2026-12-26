import 'server-only';
import { createDb, type DbHandle } from '@perisai/db';
import { env } from './env';

const globalForDb = globalThis as unknown as { perisaiDb?: DbHandle };

/** One database handle per server process (and per hot reload in dev). */
export function getDbHandle(): DbHandle {
  globalForDb.perisaiDb ??= createDb(env.databaseUrl);
  return globalForDb.perisaiDb;
}

export function getDb() {
  return getDbHandle().db;
}

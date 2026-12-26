import { createDb } from '../client';
import { runMigrations } from '../migrate';
import { cliDatabaseUrl } from './target';

const handle = createDb(cliDatabaseUrl());
await runMigrations(handle);
await handle.close();
console.log('Migrations applied.');

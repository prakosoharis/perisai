import { createDb } from '../client';
import { runMigrations } from '../migrate';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error('Set DATABASE_URL (or DATABASE_URL_UNPOOLED) in .env first.');
  process.exit(1);
}
const handle = createDb(url);
await runMigrations(handle);
await handle.close();
console.log('Migrations applied.');

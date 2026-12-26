import { createDb } from '../client';
import { seedDemo } from '../seed';
import { cliDatabaseUrl } from './target';

const url = cliDatabaseUrl();
const password = process.env.DEMO_PASSWORD;
if (!password) {
  console.error('Set DEMO_PASSWORD in .env first.');
  process.exit(1);
}
const handle = createDb(url);
await seedDemo(handle.db, { password });
await handle.close();
console.log('Demo data seeded.');

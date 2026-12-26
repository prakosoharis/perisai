import { createDb } from '../client';
import { seedDemo } from '../seed';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const password = process.env.DEMO_PASSWORD;
if (!url || !password) {
  console.error('Set DATABASE_URL and DEMO_PASSWORD in .env first.');
  process.exit(1);
}
const handle = createDb(url);
await seedDemo(handle.db, { password });
await handle.close();
console.log('Demo data seeded.');

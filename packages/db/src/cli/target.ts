import { isNeonUrl } from '../client';

/**
 * Picks the database the CLI scripts work on.
 * - default: the local database in DATABASE_URL. A Neon URL is refused here, so a
 *   plain `pnpm db:seed` can never reset the demo database, whatever else is in .env.
 * - `--neon`: the Neon database (NEON_DATABASE_URL, the direct connection string)
 */
export function cliDatabaseUrl(): string {
  const neon = process.argv.includes('--neon');
  const url = neon ? process.env.NEON_DATABASE_URL : process.env.DATABASE_URL;
  if (!url) {
    console.error(
      neon
        ? 'Set NEON_DATABASE_URL (Neon direct connection string) in .env first.'
        : 'Set DATABASE_URL in .env first (see .env.example).',
    );
    process.exit(1);
  }
  if (!neon && isNeonUrl(url)) {
    console.error(
      `DATABASE_URL points at Neon (${describe(url)}). Use pnpm db:migrate:neon or pnpm db:seed:neon for Neon.`,
    );
    process.exit(1);
  }
  console.log(`Database: ${describe(url)}`);
  return url;
}

/** Host and database name only, never the credentials. */
function describe(url: string): string {
  if (url.startsWith('pglite://')) return url;
  try {
    const u = new URL(url);
    return `${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
  } catch {
    return '(unparseable URL)';
  }
}

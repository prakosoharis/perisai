import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SAMPLE_PREFIX } from '@perisai/db';
import { get, put } from '@vercel/blob';

export interface StoredFile {
  body: Uint8Array | ReadableStream<Uint8Array>;
  contentType: string;
}

interface PhotoStore {
  put(pathname: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(pathname: string): Promise<StoredFile | null>;
}

/** Vercel Blob in private mode: files are never reachable by URL, only through this API. */
function blobStore(token: string): PhotoStore {
  return {
    async put(pathname, bytes, contentType) {
      await put(pathname, Buffer.from(bytes), {
        access: 'private',
        contentType,
        token,
        allowOverwrite: true,
      });
    },
    async get(pathname) {
      const result = await get(pathname, { access: 'private', token });
      if (!result || result.statusCode !== 200) return null;
      return { body: result.stream, contentType: result.blob.contentType };
    },
  };
}

/** Local development: files in .data/uploads at the repo root (git-ignored). */
function fileStore(dir: string): PhotoStore {
  const full = (p: string) => path.join(dir, p.replace(/\.\.+/g, ''));
  return {
    async put(pathname, bytes, contentType) {
      await mkdir(path.dirname(full(pathname)), { recursive: true });
      await writeFile(full(pathname), bytes);
      await writeFile(`${full(pathname)}.type`, contentType);
    },
    async get(pathname) {
      try {
        const [body, contentType] = await Promise.all([
          readFile(full(pathname)),
          readFile(`${full(pathname)}.type`, 'utf8'),
        ]);
        return { body: new Uint8Array(body), contentType };
      } catch {
        return null;
      }
    },
  };
}

/** Tests: kept in memory for the life of the process. */
function memoryStore(): PhotoStore {
  const files = new Map<string, StoredFile & { body: Uint8Array }>();
  return {
    async put(pathname, bytes, contentType) {
      files.set(pathname, { body: bytes, contentType });
    },
    async get(pathname) {
      return files.get(pathname) ?? null;
    },
  };
}

const globalStore = globalThis as unknown as { perisaiPhotoStore?: PhotoStore };

function store(): PhotoStore {
  if (!globalStore.perisaiPhotoStore) {
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    globalStore.perisaiPhotoStore = token
      ? blobStore(token)
      : process.env.PHOTO_STORE === 'memory'
        ? memoryStore()
        : fileStore(process.env.PHOTO_DIR ?? path.resolve(process.cwd(), '../../.data/uploads'));
  }
  return globalStore.perisaiPhotoStore;
}

export async function savePhoto(
  pathname: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  await store().put(pathname, bytes, contentType);
}

/** Where a seeded job's sample photo is served from (a public drawing, not a real photo), or null for a real one. */
export function samplePhotoUrl(pathname: string): string | null {
  if (!pathname.startsWith(SAMPLE_PREFIX)) return null;
  const file = pathname.slice(SAMPLE_PREFIX.length);
  return /^[a-z]+\.jpg$/.test(file) ? `/sample-photos/${file}` : null;
}

/** Reads a real photo from private storage. */
export async function loadPhoto(pathname: string): Promise<StoredFile | null> {
  return store().get(pathname);
}

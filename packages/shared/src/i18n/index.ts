import { en } from './en';

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type StringKey = Leaves<typeof en>;

const dictionaries = { en } as const;
let current: keyof typeof dictionaries = 'en';

export function setLanguage(lang: keyof typeof dictionaries): void {
  current = lang;
}

/** Looks up a UI string and fills `{placeholders}`: t('client.hello', { name: 'Sofia' }). */
export function t(key: StringKey, vars: Record<string, string | number> = {}): string {
  let node: unknown = dictionaries[current];
  for (const part of key.split('.')) node = (node as Record<string, unknown>)[part];
  return String(node).replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

export { en };

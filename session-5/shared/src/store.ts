import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// All agents of session 5 share this folder. Plain JSON, synchronous fs, nothing more.
export const dataDir = join(import.meta.dirname, '..', '..', 'data');

function fileFor(name: string): string {
  const file = join(dataDir, `${name}.json`);
  if (!existsSync(file)) {
    copyFileSync(join(dataDir, 'seed', `${name}.json`), file);
  }
  return file;
}

export function load<T>(name: string): T {
  return JSON.parse(readFileSync(fileFor(name), 'utf8')) as T;
}

export function save(name: string, value: unknown): void {
  writeFileSync(fileFor(name), `${JSON.stringify(value, null, 2)}\n`);
}

export function reset(name: string): void {
  copyFileSync(join(dataDir, 'seed', `${name}.json`), join(dataDir, `${name}.json`));
}

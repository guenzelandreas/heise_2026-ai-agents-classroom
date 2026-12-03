import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export type SqlValue = string | number | null;

/** All SQL of the app goes through this interface, so a wrapper can observe every statement. */
export interface Database {
  all<T>(sql: string, params?: readonly SqlValue[]): T[];
  get<T>(sql: string, params?: readonly SqlValue[]): T | undefined;
  /** Returns the number of changed rows. */
  run(sql: string, params?: readonly SqlValue[]): number;
  /** Runs `work` in a transaction: commits if it returns, rolls back if it throws. */
  transaction<T>(work: () => T): T;
  close(): void;
}

const SCHEMA_FILE = fileURLToPath(new URL('../../db/schema.sql', import.meta.url));
const DEFAULT_PATH = fileURLToPath(new URL('../../data/practice.db', import.meta.url));

/** Opens (or creates) the SQLite database and applies `db/schema.sql`. Pass ':memory:' for tests. */
export function openDatabase(path = DEFAULT_PATH): Database {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const sqlite = new DatabaseSync(path);
  sqlite.exec(readFileSync(SCHEMA_FILE, 'utf8'));
  // SQLite's lower() only folds ASCII letters; this one also folds Ü, É, and the like.
  sqlite.function('unicode_lower', { deterministic: true }, (text) =>
    typeof text === 'string' ? text.toLowerCase() : text,
  );

  return {
    all<T>(sql: string, params: readonly SqlValue[] = []) {
      return sqlite.prepare(sql).all(...params) as T[];
    },
    get<T>(sql: string, params: readonly SqlValue[] = []) {
      return sqlite.prepare(sql).get(...params) as T | undefined;
    },
    run(sql, params = []) {
      return Number(sqlite.prepare(sql).run(...params).changes);
    },
    transaction(work) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = work();
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    close() {
      sqlite.close();
    },
  };
}

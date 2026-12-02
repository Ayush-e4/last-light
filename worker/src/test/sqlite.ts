/**
 * A D1-shaped database over Node's built-in SQLite, with the real migrations applied, so tests
 * exercise the actual SQL without the Workers runtime.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Database, Statement } from '../database';

const MIGRATIONS = join(import.meta.dirname, '..', '..', 'migrations');

class SqliteStatement implements Statement {
  constructor(
    readonly sqlite: DatabaseSync,
    readonly sql: string,
    readonly values: SQLInputValue[] = [],
  ) {}

  bind(...values: (string | number | null)[]): Statement {
    return new SqliteStatement(this.sqlite, this.sql, values);
  }

  async all<Row>(): Promise<{ results: Row[] }> {
    const rows = this.sqlite.prepare(this.sql).all(...this.values);
    return { results: rows.map((row) => ({ ...row }) as Row) };
  }

  async first<Row>(): Promise<Row | null> {
    const row = this.sqlite.prepare(this.sql).get(...this.values);
    return row ? ({ ...row } as Row) : null;
  }

  async run(): Promise<unknown> {
    return this.sqlite.prepare(this.sql).run(...this.values);
  }
}

/** A fresh in-memory database with every migration applied. */
export function testDatabase(): Database & { sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    sqlite.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  return {
    sqlite,
    prepare: (sql) => new SqliteStatement(sqlite, sql),
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

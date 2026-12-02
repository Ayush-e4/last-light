/**
 * The slice of Cloudflare D1 the API uses. D1 satisfies it as is; tests run the same queries
 * against Node's built-in SQLite through a small adapter.
 */
export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  all<Row>(): Promise<{ results: Row[] }>;
  first<Row>(): Promise<Row | null>;
  run(): Promise<unknown>;
}

export interface Database {
  prepare(sql: string): Statement;
  /** Runs [statements] in order, atomically. */
  batch(statements: Statement[]): Promise<unknown[]>;
}

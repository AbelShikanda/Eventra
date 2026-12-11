import { getSqlite, schedulePersist } from "./client";

export type SqlParam = string | number | null | Uint8Array;

export function rawAll<T = Record<string, unknown>>(
  sql: string,
  params: SqlParam[] = [],
): T[] {
  const stmt = getSqlite().prepare(sql);
  try {
    if (params.length) stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function rawGet<T = Record<string, unknown>>(
  sql: string,
  params: SqlParam[] = [],
): T | null {
  const rows = rawAll<T>(sql, params);
  return rows[0] ?? null;
}

export function rawRun(sql: string, params: SqlParam[] = []): void {
  getSqlite().run(sql, params);
  schedulePersist();
}

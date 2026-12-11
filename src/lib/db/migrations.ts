import initSqlJs from "sql.js";
import initSql from "../../../drizzle/0000_harsh_masque.sql?raw";
import eventMenuItems from "../../../drizzle/0001_supreme_warlock.sql?raw";
import contracts from "../../../drizzle/0002_ambitious_blue_marvel.sql?raw";

type SqliteDb = InstanceType<Awaited<ReturnType<typeof initSqlJs>>["Database"]>;

export interface Migration {
  id: string;
  name: string;
  sql: string;
}

/**
 * Versioned migration history. Each entry is applied once and recorded in
 * __migrations. Add new entries as the schema evolves — never edit applied
 * migrations.
 */
export const migrations: Migration[] = [
  { id: "0000_init", name: "Initial schema", sql: initSql },
  { id: "0001_event_menu_items", name: "Event menu selections", sql: eventMenuItems },
  { id: "0002_contracts", name: "Client contracts", sql: contracts },
];

export interface MigrationResult {
  applied: string[];
  fresh: boolean;
}

export function runMigrations(database: SqliteDb): MigrationResult {
  database.run(
    "CREATE TABLE IF NOT EXISTS __migrations (id text PRIMARY KEY NOT NULL, applied_at text NOT NULL);",
  );

  const existing = database.exec("SELECT id FROM __migrations;");
  const appliedIds = new Set<string>(
    existing.length ? (existing[0].values.map((r) => String(r[0])) as string[]) : [],
  );

  let anyPending = false;
  const applied: string[] = [];

  for (const migration of migrations) {
    if (appliedIds.has(migration.id)) continue;
    anyPending = true;
    const statements = migration.sql
      .split(/-->\s*statement-breakpoint/)
      .map((s) => s.trim())
      .filter(Boolean);

    database.run("BEGIN;");
    try {
      for (const statement of statements) {
        database.run(statement);
      }
      database.run(
        "INSERT INTO __migrations (id, applied_at) VALUES (?, ?);",
        [migration.id, new Date().toISOString()],
      );
      database.run("COMMIT;");
      applied.push(migration.id);
    } catch (error) {
      database.run("ROLLBACK;");
      throw new Error(
        `Migration ${migration.id} failed: ${(error as Error).message}`,
      );
    }
  }

  return { applied, fresh: appliedIds.size === 0 && anyPending };
}

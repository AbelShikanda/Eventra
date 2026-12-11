import initSqlJs from "sql.js";
import { drizzle, type SQLJsDatabase } from "drizzle-orm/sql-js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import * as schema from "./schema";
import { runMigrations } from "./migrations";
import { ensureDefaults, seedDemoData } from "./seed";

export type AppDatabase = SQLJsDatabase<typeof schema>;
export type SqliteDb = InstanceType<Awaited<ReturnType<typeof initSqlJs>>["Database"]>;

const IDB_NAME = "eventra-local";
const IDB_STORE = "sqlite";
const IDB_KEY = "main-database";

let sqlite: SqliteDb | null = null;
let database: AppDatabase | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let persistEnabled = false;
let initPromise: Promise<AppDatabase> | null = null;

/* ------------------------------- IndexedDB ------------------------------- */

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 2);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(IDB_STORE)) {
        idb.createObjectStore(IDB_STORE);
      }
      if (!idb.objectStoreNames.contains("files")) {
        idb.createObjectStore("files");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(store: string, key: string): Promise<T | null> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(store, "readonly");
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(store: string, key: string, value: unknown): Promise<void> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ------------------------------- Lifecycle ------------------------------- */

export function getDb(): AppDatabase {
  if (!database) throw new Error("Database is not initialised yet");
  return database;
}

export function getSqlite(): SqliteDb {
  if (!sqlite) throw new Error("Database is not initialised yet");
  return sqlite;
}

export function initDatabase(): Promise<AppDatabase> {
  if (!initPromise) {
    initPromise = initialiseDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function initialiseDatabase(): Promise<AppDatabase> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const persisted = await idbGet<ArrayBuffer>(IDB_STORE, IDB_KEY);
  sqlite = persisted
    ? new SQL.Database(new Uint8Array(persisted))
    : new SQL.Database();

  sqlite.run("PRAGMA foreign_keys = ON;");
  const result = runMigrations(sqlite);
  database = drizzle(sqlite, { schema });

  ensureDefaults(database, result.fresh);

  const demoMode = readSetting(database, "demoMode", "true");
  const hasEvents = database.select({ id: schema.events.id }).from(schema.events).all();
  if (result.fresh && demoMode === "true" && hasEvents.length === 0) {
    seedDemoData(database);
  }

  if (demoMode === "true") {
    const selected = readSetting(database, "selectedOrganizationId", "");
    if (selected) {
      const org = database
        .select()
        .from(schema.organizations)
        .where(eq(schema.organizations.id, selected))
        .get();
      const allEvents = database.select().from(schema.events).all();
      const orgHasEvents = allEvents.some((e) => e.organizationId === selected);
      if (org?.name === "Aurora Events Co." && !orgHasEvents && allEvents.length > 0) {
        database
          .update(schema.settings)
          .set({ value: "", updatedAt: new Date().toISOString() })
          .where(eq(schema.settings.key, "selectedOrganizationId"))
          .run();
      }
    }
  }

  persistEnabled = true;
  await persistNow();
  return database;
}

export function schedulePersist(): void {
  if (!persistEnabled) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void persistNow();
  }, 250);
}

export async function persistNow(): Promise<void> {
  if (!sqlite) return;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  const bytes = sqlite.export();
  await idbPut(
    IDB_STORE,
    IDB_KEY,
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
}

/* -------------------------------- Helpers -------------------------------- */

function readSetting(db: AppDatabase, key: string, fallback: string): string {
  const rows = db
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, key))
    .all();
  return rows[0]?.value ?? fallback;
}

// local import to avoid circular deps at module top-level
import { eq } from "drizzle-orm";

export function getSetting(key: string, fallback = ""): string {
  if (!database) return fallback;
  return readSetting(database, key, fallback);
}

export function setSetting(key: string, value: string): void {
  if (!database) return;
  database
    .insert(schema.settings)
    .values({ key, value, updatedAt: new Date().toISOString() })
    .onConflictDoUpdate({
      target: schema.settings.key,
      set: { value, updatedAt: new Date().toISOString() },
    })
    .run();
  schedulePersist();
}

/* --------------------------------- Files --------------------------------- */

export async function storeFile(key: string, blob: Blob): Promise<string> {
  await idbPut("files", key, blob);
  return key;
}

export async function getFile(key: string): Promise<Blob | null> {
  return idbGet<Blob>("files", key);
}

export async function deleteFile(key: string): Promise<void> {
  const idb = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction("files", "readwrite");
    tx.objectStore("files").delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* -------------------------------- Backups -------------------------------- */

export async function exportBackup(): Promise<Blob> {
  if (!sqlite) throw new Error("Database not ready");
  const bytes = sqlite.export();
  return new Blob([bytes as unknown as BlobPart], {
    type: "application/x-sqlite3",
  });
}

export async function restoreBackup(file: File): Promise<void> {
  const buffer = await file.arrayBuffer();
  await idbPut(IDB_STORE, IDB_KEY, buffer);
}

export async function resetLocalDatabase(): Promise<void> {
  const idb = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction([IDB_STORE, "files"], "readwrite");
    tx.objectStore(IDB_STORE).delete(IDB_KEY);
    tx.objectStore("files").clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function clearDemoData(): number {
  if (!sqlite) throw new Error("Database not ready");
  const tables = sqlite.exec(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
  );
  let deleted = 0;
  for (const row of tables[0]?.values ?? []) {
    const name = String(row[0]);
    if (name === "__migrations" || name === "settings") continue;
    const info = sqlite.exec(`PRAGMA table_info("${name}")`);
    const columns = (info[0]?.values ?? []).map((c) => String(c[1]));
    if (!columns.includes("is_demo")) continue;
    sqlite.run(`DELETE FROM "${name}" WHERE is_demo = 1`);
    deleted += sqlite.getRowsModified();
  }
  setSetting("demoMode", "false");
  schedulePersist();
  return deleted;
}

export async function storageEstimate(): Promise<{
  usage: number;
  quota: number;
}> {
  if (navigator.storage?.estimate) {
    const est = await navigator.storage.estimate();
    return { usage: est.usage ?? 0, quota: est.quota ?? 0 };
  }
  return { usage: 0, quota: 0 };
}

export { schema };

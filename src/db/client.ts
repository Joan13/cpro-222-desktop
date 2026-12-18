import Database from '@tauri-apps/plugin-sql';
import { SQLITE_DB_URL } from '../config/env';
import { runMigrations } from './migrations';

let dbInstance: Database | null = null;
let dbInitPromise: Promise<Database | null> | null = null;

/**
 * Returns true when running inside the Tauri native desktop WebView.
 */
export const isTauriRuntime = (): boolean => {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as Record<string, unknown>).__TAURI_INTERNALS__)
  );
};

/**
 * Opens (or returns the singleton) local SQLite connection to `assemble.db`,
 * enforces WAL + foreign keys, and runs versioned migrations automatically.
 * Returns null gracefully when running in a plain browser (`vite dev` outside Tauri).
 */
export const getDb = async (): Promise<Database | null> => {
  if (!isTauriRuntime()) {
    return null;
  }

  if (dbInstance) {
    return dbInstance;
  }

  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      const db = await Database.load(SQLITE_DB_URL);
      await db.execute('PRAGMA journal_mode = WAL;');
      await db.execute('PRAGMA synchronous = NORMAL;');
      await db.execute('PRAGMA foreign_keys = ON;');
      await runMigrations(db);
      dbInstance = db;
      return db;
    })().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }

  return dbInitPromise;
};

/**
 * Closes the active SQLite connection (used during full reset or backup restore).
 */
export const closeDb = async (): Promise<void> => {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
    dbInitPromise = null;
  }
};

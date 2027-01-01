import { createWebStorageSqliteAdapter } from './webStorageAdapter';

export type SqlParam = string | number | null | Uint8Array;

export interface SqlRunResult {
  changes: number;
  lastInsertRowId?: number;
}

/**
 * Adaptador SQLite desacoplado de la plataforma.
 * En iOS/Android usa `expo-sqlite`; en pruebas automatizadas de Node.js
 * permite ejecutar el mismo SQL real contra `node:sqlite` en memoria.
 */
export interface DatabaseAdapter {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: SqlParam[]): Promise<SqlRunResult>;
  getFirstAsync<T = Record<string, unknown>>(
    sql: string,
    params?: SqlParam[]
  ): Promise<T | null>;
  getAllAsync<T = Record<string, unknown>>(
    sql: string,
    params?: SqlParam[]
  ): Promise<T[]>;
  withTransactionAsync<T>(task: () => Promise<T>): Promise<T>;
  closeAsync?(): Promise<void>;
}

/**
 * Implementación para Expo / iOS / Android usando `expo-sqlite`.
 * En vista previa Web (`Platform.OS === 'web'`) utiliza el adaptador persistente en `localStorage`.
 */
export async function createExpoSqliteAdapter(
  dbName: string = 'pulso.db'
): Promise<DatabaseAdapter> {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    return createWebStorageSqliteAdapter();
  }

  const SQLite = await import('expo-sqlite');
  const db = await SQLite.openDatabaseAsync(dbName);

  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  return {
    async execAsync(sql: string): Promise<void> {
      await db.execAsync(sql);
    },
    async runAsync(sql: string, params: SqlParam[] = []): Promise<SqlRunResult> {
      const result = await db.runAsync(sql, ...params);
      return {
        changes: result.changes,
        lastInsertRowId: result.lastInsertRowId,
      };
    },
    async getFirstAsync<T>(
      sql: string,
      params: SqlParam[] = []
    ): Promise<T | null> {
      const row = await db.getFirstAsync<T>(sql, ...params);
      return row ?? null;
    },
    async getAllAsync<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      return db.getAllAsync<T>(sql, ...params);
    },
    async withTransactionAsync<T>(task: () => Promise<T>): Promise<T> {
      let output!: T;
      await db.withTransactionAsync(async () => {
        output = await task();
      });
      return output;
    },
    async closeAsync(): Promise<void> {
      await db.closeAsync();
    },
  };
}

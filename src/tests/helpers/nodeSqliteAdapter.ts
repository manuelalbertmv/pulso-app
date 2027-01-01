import { DatabaseSync } from 'node:sqlite';
import { DatabaseAdapter, SqlParam, SqlRunResult } from '../../database';

/**
 * Adaptador real de SQLite sobre `node:sqlite` (Node 24+) en memoria
 * para ejecutar todas las migraciones, índices, claves foráneas y repositorios
 * reales de PULSO durante la suite de pruebas automatizadas.
 */
export function createNodeMemorySqliteAdapter(): DatabaseAdapter {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');

  return {
    async execAsync(sql: string): Promise<void> {
      db.exec(sql);
    },
    async runAsync(sql: string, params: SqlParam[] = []): Promise<SqlRunResult> {
      const stmt = db.prepare(sql);
      const res = stmt.run(...params);
      return {
        changes: Number(res.changes ?? 0),
        lastInsertRowId:
          res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : undefined,
      };
    },
    async getFirstAsync<T>(
      sql: string,
      params: SqlParam[] = []
    ): Promise<T | null> {
      const stmt = db.prepare(sql);
      const row = stmt.get(...params);
      return (row as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const stmt = db.prepare(sql);
      return stmt.all(...params) as T[];
    },
    async withTransactionAsync<T>(task: () => Promise<T>): Promise<T> {
      db.exec('BEGIN');
      try {
        const out = await task();
        db.exec('COMMIT');
        return out;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    async closeAsync(): Promise<void> {
      db.close();
    },
  };
}

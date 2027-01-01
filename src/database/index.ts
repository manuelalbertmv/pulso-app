import { createExpoSqliteAdapter, DatabaseAdapter } from './adapter';
import { runMigrations } from './schema';
import { seedInitialDatabase } from './seed';

let databaseInstance: DatabaseAdapter | null = null;
let initPromise: Promise<DatabaseAdapter> | null = null;

export async function initializeDatabase(
  customAdapter?: DatabaseAdapter
): Promise<DatabaseAdapter> {
  if (customAdapter) {
    await runMigrations(customAdapter);
    await seedInitialDatabase(customAdapter);
    databaseInstance = customAdapter;
    return customAdapter;
  }

  if (databaseInstance) {
    return databaseInstance;
  }

  if (!initPromise) {
    initPromise = (async () => {
      const adapter = await createExpoSqliteAdapter('pulso.db');
      await runMigrations(adapter);
      await seedInitialDatabase(adapter);
      databaseInstance = adapter;
      return adapter;
    })();
  }

  return initPromise;
}

export function getDatabase(): DatabaseAdapter {
  if (!databaseInstance) {
    throw new Error(
      'La base de datos SQLite de PULSO no ha sido inicializada. Llama a initializeDatabase() primero.'
    );
  }
  return databaseInstance;
}

export function resetDatabaseInstance(): void {
  databaseInstance = null;
  initPromise = null;
}

export * from './adapter';
export * from './schema';
export * from './seed';

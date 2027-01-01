import { DEFAULT_APP_SETTINGS, DEFAULT_CATEGORIES } from '../models';
import { DatabaseAdapter } from './adapter';

/**
 * Inserta las 7 categorías iniciales obligatorias de PULSO y la configuración
 * base si aún no existen. Es 100% idempotente.
 */
export async function seedInitialDatabase(db: DatabaseAdapter): Promise<void> {
  const now = new Date().toISOString();

  for (const category of DEFAULT_CATEGORIES) {
    await db.runAsync(
      `INSERT OR IGNORE INTO categories
        (id, name, color, icon, description, sort_order, is_system, notion_page_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        category.id!,
        category.name,
        category.color,
        category.icon,
        category.description ?? '',
        category.sortOrder ?? 0,
        category.isSystem ? 1 : 0,
        category.notionPageId ?? null,
        now,
        now,
      ]
    );
  }

  await db.runAsync(
    `INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    ['app_settings', JSON.stringify(DEFAULT_APP_SETTINGS), now]
  );
}

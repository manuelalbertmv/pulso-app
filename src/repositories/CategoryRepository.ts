import { DatabaseAdapter } from '../database';
import {
  Category,
  CategoryWithStats,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '../models';
import { isOverdue } from '../utils/date';
import { generateId } from '../utils/id';

interface CategoryRow {
  id: string;
  name: string;
  color: string;
  icon: string;
  description: string;
  sort_order: number;
  is_system: number;
  notion_page_id: string | null;
  created_at: string;
  updated_at: string;
}

interface ActivityStatRow {
  category_id: string;
  status: string;
  due_date: string | null;
  scheduled_time: string | null;
}

function mapRow(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    description: row.description,
    sortOrder: row.sort_order,
    isSystem: row.is_system === 1,
    notionPageId: row.notion_page_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CategoryRepository {
  constructor(private readonly db: DatabaseAdapter) {}

  async findAll(): Promise<Category[]> {
    const rows = await this.db.getAllAsync<CategoryRow>(
      'SELECT * FROM categories ORDER BY sort_order ASC, name ASC'
    );
    return rows.map(mapRow);
  }

  async findAllWithStats(now: Date = new Date()): Promise<CategoryWithStats[]> {
    const categories = await this.findAll();
    const activityRows = await this.db.getAllAsync<ActivityStatRow>(
      'SELECT category_id, status, due_date, scheduled_time FROM activities WHERE deleted_at IS NULL'
    );

    return categories.map((cat) => {
      const catActs = activityRows.filter((r) => r.category_id === cat.id);
      const completedCount = catActs.filter((r) => r.status === 'completed').length;
      const pendingActs = catActs.filter(
        (r) => r.status !== 'completed' && r.status !== 'cancelled'
      );
      const overdueCount = pendingActs.filter((r) =>
        isOverdue(r.due_date, r.status, now, r.scheduled_time)
      ).length;

      return {
        ...cat,
        pendingCount: pendingActs.length,
        completedCount,
        overdueCount,
        totalCount: catActs.length,
      };
    });
  }

  async findById(id: string): Promise<Category | null> {
    const row = await this.db.getFirstAsync<CategoryRow>(
      'SELECT * FROM categories WHERE id = ?',
      [id]
    );
    return row ? mapRow(row) : null;
  }

  async create(input: CreateCategoryInput): Promise<Category> {
    const now = new Date().toISOString();
    const id = input.id ?? generateId('cat');
    const existing = await this.findAll();
    const sortOrder = input.sortOrder ?? existing.length;

    await this.db.runAsync(
      `INSERT INTO categories
        (id, name, color, icon, description, sort_order, is_system, notion_page_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        input.color,
        input.icon,
        input.description?.trim() ?? '',
        sortOrder,
        input.isSystem ? 1 : 0,
        input.notionPageId ?? null,
        now,
        now,
      ]
    );

    const created = await this.findById(id);
    if (!created) throw new Error('No se pudo crear la categoría.');
    return created;
  }

  async update(id: string, input: UpdateCategoryInput): Promise<Category> {
    const existing = await this.findById(id);
    if (!existing) throw new Error(`Categoría no encontrada: ${id}`);

    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE categories SET
        name = ?,
        color = ?,
        icon = ?,
        description = ?,
        sort_order = ?,
        notion_page_id = ?,
        updated_at = ?
      WHERE id = ?`,
      [
        input.name !== undefined ? input.name.trim() : existing.name,
        input.color ?? existing.color,
        input.icon ?? existing.icon,
        input.description !== undefined
          ? input.description.trim()
          : existing.description,
        input.sortOrder ?? existing.sortOrder,
        input.notionPageId !== undefined
          ? input.notionPageId
          : existing.notionPageId,
        now,
        id,
      ]
    );

    const updated = await this.findById(id);
    if (!updated) throw new Error('No se pudo actualizar la categoría.');
    return updated;
  }

  async reorder(orderedIds: string[]): Promise<void> {
    const now = new Date().toISOString();
    await this.db.withTransactionAsync(async () => {
      for (let index = 0; index < orderedIds.length; index++) {
        await this.db.runAsync(
          'UPDATE categories SET sort_order = ?, updated_at = ? WHERE id = ?',
          [index, now, orderedIds[index]]
        );
      }
    });
  }

  async delete(id: string, fallbackCategoryId: string = 'cat-otros'): Promise<void> {
    if (id === fallbackCategoryId) {
      throw new Error('No es posible eliminar la categoría de respaldo "Otros".');
    }
    const now = new Date().toISOString();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        'UPDATE activities SET category_id = ?, updated_at = ? WHERE category_id = ?',
        [fallbackCategoryId, now, id]
      );
      await this.db.runAsync('DELETE FROM categories WHERE id = ?', [id]);
    });
  }

  async upsertFromBackup(category: Category): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO categories
        (id, name, color, icon, description, sort_order, is_system, notion_page_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        category.id,
        category.name,
        category.color,
        category.icon,
        category.description,
        category.sortOrder,
        category.isSystem ? 1 : 0,
        category.notionPageId,
        category.createdAt,
        category.updatedAt,
      ]
    );
  }
}

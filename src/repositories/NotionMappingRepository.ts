import { DatabaseAdapter } from '../database';
import { NotionPageMapping } from '../models';
import { generateId } from '../utils/id';

interface MappingRow {
  id: string;
  notion_page_id: string;
  notion_page_title: string;
  category_id: string;
  last_synced_at: string | null;
  enabled: number;
  created_at: string;
  updated_at: string;
}

function mapRow(row: MappingRow): NotionPageMapping {
  return {
    id: row.id,
    notionPageId: row.notion_page_id,
    notionPageTitle: row.notion_page_title,
    categoryId: row.category_id,
    lastSyncedAt: row.last_synced_at,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class NotionMappingRepository {
  constructor(private readonly db: DatabaseAdapter) {}

  async findAll(): Promise<NotionPageMapping[]> {
    const rows = await this.db.getAllAsync<MappingRow>(
      'SELECT * FROM notion_page_mappings ORDER BY notion_page_title ASC'
    );
    return rows.map(mapRow);
  }

  async findByCategoryId(categoryId: string): Promise<NotionPageMapping | null> {
    const row = await this.db.getFirstAsync<MappingRow>(
      'SELECT * FROM notion_page_mappings WHERE category_id = ? AND enabled = 1 LIMIT 1',
      [categoryId]
    );
    return row ? mapRow(row) : null;
  }

  async findByNotionPageId(notionPageId: string): Promise<NotionPageMapping | null> {
    const row = await this.db.getFirstAsync<MappingRow>(
      'SELECT * FROM notion_page_mappings WHERE notion_page_id = ?',
      [notionPageId]
    );
    return row ? mapRow(row) : null;
  }

  async upsertMapping(input: {
    notionPageId: string;
    notionPageTitle: string;
    categoryId: string;
    enabled?: boolean;
  }): Promise<NotionPageMapping> {
    const now = new Date().toISOString();
    const existing = await this.findByNotionPageId(input.notionPageId);

    if (existing) {
      await this.db.runAsync(
        `UPDATE notion_page_mappings
         SET notion_page_title = ?, category_id = ?, enabled = ?, updated_at = ?
         WHERE id = ?`,
        [
          input.notionPageTitle,
          input.categoryId,
          input.enabled === false ? 0 : 1,
          now,
          existing.id,
        ]
      );
      return (await this.findByNotionPageId(input.notionPageId))!;
    }

    const id = generateId('nmap');
    await this.db.runAsync(
      `INSERT INTO notion_page_mappings
        (id, notion_page_id, notion_page_title, category_id, last_synced_at, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`,
      [
        id,
        input.notionPageId,
        input.notionPageTitle,
        input.categoryId,
        input.enabled === false ? 0 : 1,
        now,
        now,
      ]
    );

    return (await this.findByNotionPageId(input.notionPageId))!;
  }

  async updateLastSynced(notionPageId: string, timestamp: string): Promise<void> {
    await this.db.runAsync(
      'UPDATE notion_page_mappings SET last_synced_at = ?, updated_at = ? WHERE notion_page_id = ?',
      [timestamp, timestamp, notionPageId]
    );
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM notion_page_mappings WHERE id = ?', [id]);
  }
}

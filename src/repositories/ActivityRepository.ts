import { DatabaseAdapter, SqlParam } from '../database';
import {
  Activity,
  ActivityFilter,
  ActivityPriority,
  ActivityStatus,
  CreateActivityInput,
  DEFAULT_REMINDER_CONFIG,
  NotionBlockType,
  PRIORITY_WEIGHT,
  ReminderConfig,
  SyncState,
  UpdateActivityInput,
} from '../models';
import { generateId } from '../utils/id';

interface ActivityRow {
  id: string;
  title: string;
  description: string;
  category_id: string;
  project_name: string | null;
  client_id: string | null;
  priority: ActivityPriority;
  status: ActivityStatus;
  created_at: string;
  due_date: string | null;
  scheduled_time: string | null;
  reminder_config: string;
  updated_at: string;
  completed_at: string | null;
  deleted_at: string | null;
  notion_block_id: string | null;
  notion_page_id: string | null;
  notion_block_type: NotionBlockType | null;
  notion_last_edited_time: string | null;
  last_synced_at: string | null;
  sync_state: SyncState;
  local_version: number;
}

function parseReminderConfig(raw: string): ReminderConfig {
  try {
    const parsed = JSON.parse(raw) as Partial<ReminderConfig>;
    return {
      ...DEFAULT_REMINDER_CONFIG,
      ...parsed,
      repeatDays: Array.isArray(parsed.repeatDays)
        ? parsed.repeatDays
        : DEFAULT_REMINDER_CONFIG.repeatDays,
    };
  } catch {
    return { ...DEFAULT_REMINDER_CONFIG };
  }
}

function mapRowToActivity(row: ActivityRow): Activity {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    categoryId: row.category_id,
    projectName: row.project_name,
    clientId: row.client_id,
    priority: row.priority,
    status: row.status,
    createdAt: row.created_at,
    dueDate: row.due_date,
    scheduledTime: row.scheduled_time,
    reminderConfig: parseReminderConfig(row.reminder_config),
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    deletedAt: row.deleted_at,
    notionBlockId: row.notion_block_id,
    notionPageId: row.notion_page_id,
    notionBlockType: row.notion_block_type,
    notionLastEditedTime: row.notion_last_edited_time,
    lastSyncedAt: row.last_synced_at,
    syncState: row.sync_state,
    localVersion: row.local_version,
  };
}

export class ActivityRepository {
  constructor(private readonly db: DatabaseAdapter) {}

  async create(input: CreateActivityInput): Promise<Activity> {
    const now = new Date().toISOString();
    const id = input.id ?? generateId('act');
    const reminderConfig: ReminderConfig = {
      ...DEFAULT_REMINDER_CONFIG,
      ...input.reminderConfig,
    };
    const status: ActivityStatus = input.status ?? 'pending';
    const completedAt = status === 'completed' ? now : null;

    await this.db.runAsync(
      `INSERT INTO activities (
        id, title, description, category_id, project_name, client_id,
        priority, status, created_at, due_date, scheduled_time,
        reminder_config, updated_at, completed_at, deleted_at,
        notion_block_id, notion_page_id, notion_block_type,
        notion_last_edited_time, last_synced_at, sync_state, local_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 1)`,
      [
        id,
        input.title.trim(),
        input.description?.trim() ?? '',
        input.categoryId,
        input.projectName ?? null,
        input.clientId ?? null,
        input.priority ?? 'normal',
        status,
        now,
        input.dueDate ?? null,
        input.scheduledTime ?? null,
        JSON.stringify(reminderConfig),
        now,
        completedAt,
        input.notionBlockId ?? null,
        input.notionPageId ?? null,
        input.notionBlockType ?? null,
        input.notionLastEditedTime ?? null,
        input.syncState === 'synced' ? now : null,
        input.syncState ?? 'pending',
      ]
    );

    const created = await this.findById(id);
    if (!created) {
      throw new Error('No se pudo leer la actividad recién creada.');
    }
    return created;
  }

  async findById(id: string): Promise<Activity | null> {
    const row = await this.db.getFirstAsync<ActivityRow>(
      'SELECT * FROM activities WHERE id = ?',
      [id]
    );
    return row ? mapRowToActivity(row) : null;
  }

  async findByNotionBlockId(notionBlockId: string): Promise<Activity | null> {
    const row = await this.db.getFirstAsync<ActivityRow>(
      'SELECT * FROM activities WHERE notion_block_id = ?',
      [notionBlockId]
    );
    return row ? mapRowToActivity(row) : null;
  }

  async findAll(filter: ActivityFilter = {}): Promise<Activity[]> {
    const clauses: string[] = [];
    const params: SqlParam[] = [];

    if (!filter.includeDeleted) {
      clauses.push('deleted_at IS NULL');
    }
    if (filter.categoryId) {
      clauses.push('category_id = ?');
      params.push(filter.categoryId);
    }
    if (filter.clientId) {
      clauses.push('client_id = ?');
      params.push(filter.clientId);
    }
    if (filter.priority) {
      clauses.push('priority = ?');
      params.push(filter.priority);
    }
    if (filter.status === 'active') {
      clauses.push("status NOT IN ('completed', 'cancelled')");
    } else if (filter.status) {
      clauses.push('status = ?');
      params.push(filter.status);
    }
    if (filter.search && filter.search.trim().length > 0) {
      const pattern = `%${filter.search.trim()}%`;
      clauses.push('(title LIKE ? OR description LIKE ? OR project_name LIKE ?)');
      params.push(pattern, pattern, pattern);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await this.db.getAllAsync<ActivityRow>(
      `SELECT * FROM activities ${whereSql}`,
      params
    );

    const items = rows.map(mapRowToActivity);
    const dir = filter.sortDirection === 'desc' ? -1 : 1;
    const sortBy = filter.sortBy ?? 'dueDate';

    items.sort((a, b) => {
      switch (sortBy) {
        case 'priority':
          return (PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]) * dir;
        case 'title':
          return a.title.localeCompare(b.title, 'es') * dir;
        case 'createdAt':
          return a.createdAt.localeCompare(b.createdAt) * dir;
        case 'updatedAt':
          return a.updatedAt.localeCompare(b.updatedAt) * dir;
        case 'dueDate':
        default: {
          const dateA = a.dueDate ?? '9999-12-31';
          const dateB = b.dueDate ?? '9999-12-31';
          const cmp = dateA.localeCompare(dateB);
          if (cmp !== 0) return cmp * dir;
          return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        }
      }
    });

    return items;
  }

  async update(
    id: string,
    input: UpdateActivityInput,
    options: { bumpVersion?: boolean; updatedAt?: string } = {}
  ): Promise<Activity> {
    const existing = await this.findById(id);
    if (!existing) {
      throw new Error(`Actividad no encontrada: ${id}`);
    }

    const now = options.updatedAt ?? new Date().toISOString();
    const nextStatus = input.status ?? existing.status;
    let nextCompletedAt =
      input.completedAt !== undefined ? input.completedAt : existing.completedAt;

    if (input.status === 'completed' && !nextCompletedAt) {
      nextCompletedAt = now;
    } else if (input.status && input.status !== 'completed') {
      nextCompletedAt = null;
    }

    const nextReminder: ReminderConfig = input.reminderConfig
      ? { ...existing.reminderConfig, ...input.reminderConfig }
      : existing.reminderConfig;

    const nextVersion =
      options.bumpVersion === false
        ? existing.localVersion
        : existing.localVersion + 1;

    await this.db.runAsync(
      `UPDATE activities SET
        title = ?,
        description = ?,
        category_id = ?,
        project_name = ?,
        client_id = ?,
        priority = ?,
        status = ?,
        due_date = ?,
        scheduled_time = ?,
        reminder_config = ?,
        updated_at = ?,
        completed_at = ?,
        notion_block_id = ?,
        notion_page_id = ?,
        notion_block_type = ?,
        notion_last_edited_time = ?,
        last_synced_at = ?,
        sync_state = ?,
        local_version = ?
      WHERE id = ?`,
      [
        input.title !== undefined ? input.title.trim() : existing.title,
        input.description !== undefined ? input.description.trim() : existing.description,
        input.categoryId ?? existing.categoryId,
        input.projectName !== undefined ? input.projectName : existing.projectName,
        input.clientId !== undefined ? input.clientId : existing.clientId,
        input.priority ?? existing.priority,
        nextStatus,
        input.dueDate !== undefined ? input.dueDate : existing.dueDate,
        input.scheduledTime !== undefined ? input.scheduledTime : existing.scheduledTime,
        JSON.stringify(nextReminder),
        now,
        nextCompletedAt,
        input.notionBlockId !== undefined ? input.notionBlockId : existing.notionBlockId,
        input.notionPageId !== undefined ? input.notionPageId : existing.notionPageId,
        input.notionBlockType !== undefined
          ? input.notionBlockType
          : existing.notionBlockType,
        input.notionLastEditedTime !== undefined
          ? input.notionLastEditedTime
          : existing.notionLastEditedTime,
        input.lastSyncedAt !== undefined ? input.lastSyncedAt : existing.lastSyncedAt,
        input.syncState ?? existing.syncState,
        nextVersion,
        id,
      ]
    );

    const updated = await this.findById(id);
    if (!updated) {
      throw new Error('No se pudo leer la actividad actualizada.');
    }
    return updated;
  }

  async softDelete(id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE activities SET deleted_at = ?, updated_at = ?, sync_state = 'pending' WHERE id = ?`,
      [now, now, id]
    );
  }

  async hardDelete(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM activities WHERE id = ?', [id]);
  }

  async upsertFromBackup(activity: Activity): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO activities (
        id, title, description, category_id, project_name, client_id,
        priority, status, created_at, due_date, scheduled_time,
        reminder_config, updated_at, completed_at, deleted_at,
        notion_block_id, notion_page_id, notion_block_type,
        notion_last_edited_time, last_synced_at, sync_state, local_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        activity.id,
        activity.title,
        activity.description,
        activity.categoryId,
        activity.projectName,
        activity.clientId,
        activity.priority,
        activity.status,
        activity.createdAt,
        activity.dueDate,
        activity.scheduledTime,
        JSON.stringify(activity.reminderConfig),
        activity.updatedAt,
        activity.completedAt,
        activity.deletedAt,
        activity.notionBlockId,
        activity.notionPageId,
        activity.notionBlockType,
        activity.notionLastEditedTime,
        activity.lastSyncedAt,
        activity.syncState,
        activity.localVersion,
      ]
    );
  }
}

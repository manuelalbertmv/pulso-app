import { DatabaseAdapter } from '../database';
import { SyncLogEntry, SyncOperationType, SyncQueueItem } from '../models';
import { generateId } from '../utils/id';

interface SyncQueueRow {
  id: string;
  entity_type: 'activity' | 'category';
  entity_id: string;
  operation: SyncOperationType;
  payload: string;
  attempts: number;
  max_attempts: number;
  next_retry_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

interface SyncLogRow {
  id: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  details: string | null;
  created_at: string;
}

function mapRow(row: SyncQueueRow): SyncQueueItem {
  return {
    id: row.id,
    entityType: row.entity_type,
    entityId: row.entity_id,
    operation: row.operation,
    payload: row.payload,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    nextRetryAt: row.next_retry_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SyncQueueRepository {
  constructor(private readonly db: DatabaseAdapter) {}

  /**
   * Encola una operación deduplicando mutaciones pendientes sobre la misma entidad
   * para evitar envíos redundantes o duplicados en Notion.
   */
  async enqueue(
    entityType: 'activity' | 'category',
    entityId: string,
    operation: SyncOperationType,
    payload: Record<string, unknown>
  ): Promise<SyncQueueItem> {
    const now = new Date().toISOString();
    const existing = await this.db.getFirstAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE entity_type = ? AND entity_id = ? ORDER BY created_at DESC LIMIT 1`,
      [entityType, entityId]
    );

    if (existing) {
      // Si estaba pendiente de 'create' y llega 'update' o 'complete', mantenemos 'create' con el payload más reciente
      const mergedOp: SyncOperationType =
        existing.operation === 'create' &&
        (operation === 'update' || operation === 'complete')
          ? 'create'
          : operation;

      // Si era un 'create' que aún no subió y ahora se elimina, retiramos de la cola directamente
      if (existing.operation === 'create' && operation === 'delete') {
        await this.remove(existing.id);
        return mapRow({ ...existing, operation: 'delete', updated_at: now });
      }

      await this.db.runAsync(
        `UPDATE sync_queue
         SET operation = ?, payload = ?, next_retry_at = NULL, updated_at = ?
         WHERE id = ?`,
        [mergedOp, JSON.stringify(payload), now, existing.id]
      );
      const updated = await this.db.getFirstAsync<SyncQueueRow>(
        'SELECT * FROM sync_queue WHERE id = ?',
        [existing.id]
      );
      return mapRow(updated!);
    }

    const id = generateId('sq');
    await this.db.runAsync(
      `INSERT INTO sync_queue
        (id, entity_type, entity_id, operation, payload, attempts, max_attempts, next_retry_at, last_error, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, 5, NULL, NULL, ?, ?)`,
      [id, entityType, entityId, operation, JSON.stringify(payload), now, now]
    );

    const created = await this.db.getFirstAsync<SyncQueueRow>(
      'SELECT * FROM sync_queue WHERE id = ?',
      [id]
    );
    return mapRow(created!);
  }

  async listReady(now: Date = new Date()): Promise<SyncQueueItem[]> {
    const nowIso = now.toISOString();
    const rows = await this.db.getAllAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue
       WHERE attempts < max_attempts
         AND (next_retry_at IS NULL OR next_retry_at <= ?)
       ORDER BY created_at ASC`,
      [nowIso]
    );
    return rows.map(mapRow);
  }

  async listAll(): Promise<SyncQueueItem[]> {
    const rows = await this.db.getAllAsync<SyncQueueRow>(
      'SELECT * FROM sync_queue ORDER BY created_at ASC'
    );
    return rows.map(mapRow);
  }

  async countPending(): Promise<number> {
    const row = await this.db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM sync_queue'
    );
    return row?.count ?? 0;
  }

  async markAttemptFailed(
    id: string,
    errorMessage: string,
    baseDelayMs: number = 30_000
  ): Promise<void> {
    const existing = await this.db.getFirstAsync<SyncQueueRow>(
      'SELECT * FROM sync_queue WHERE id = ?',
      [id]
    );
    if (!existing) return;

    const nextAttempts = existing.attempts + 1;
    const backoffMs = Math.min(baseDelayMs * Math.pow(2, nextAttempts - 1), 30 * 60_000);
    const nextRetryAt = new Date(Date.now() + backoffMs).toISOString();
    const now = new Date().toISOString();

    await this.db.runAsync(
      `UPDATE sync_queue
       SET attempts = ?, next_retry_at = ?, last_error = ?, updated_at = ?
       WHERE id = ?`,
      [nextAttempts, nextRetryAt, errorMessage, now, id]
    );
  }

  async resetFailedRetries(): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      'UPDATE sync_queue SET attempts = 0, next_retry_at = NULL, updated_at = ?',
      [now]
    );
  }

  async remove(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM sync_queue WHERE id = ?', [id]);
  }

  async addLog(
    level: 'info' | 'warn' | 'error',
    message: string,
    details?: string | null
  ): Promise<void> {
    const id = generateId('slog');
    await this.db.runAsync(
      'INSERT INTO sync_logs (id, level, message, details, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, level, message, details ?? null, new Date().toISOString()]
    );
    // Mantener últimos 100 registros
    await this.db.runAsync(
      `DELETE FROM sync_logs WHERE id NOT IN (
        SELECT id FROM sync_logs ORDER BY created_at DESC LIMIT 100
      )`
    );
  }

  async listLogs(limit: number = 30): Promise<SyncLogEntry[]> {
    const rows = await this.db.getAllAsync<SyncLogRow>(
      'SELECT * FROM sync_logs ORDER BY created_at DESC LIMIT ?',
      [limit]
    );
    return rows.map((r) => ({
      id: r.id,
      level: r.level,
      message: r.message,
      details: r.details,
      createdAt: r.created_at,
    }));
  }
}

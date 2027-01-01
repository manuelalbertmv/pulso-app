import { DatabaseAdapter } from '../database';
import {
  Activity,
  ConflictResolutionStrategy,
  RemoteNotionActivitySnapshot,
  SyncConflict,
} from '../models';
import { generateId } from '../utils/id';

interface SyncConflictRow {
  id: string;
  activity_id: string;
  notion_block_id: string;
  local_snapshot: string;
  remote_snapshot: string;
  detected_at: string;
  resolved_at: string | null;
  resolution: ConflictResolutionStrategy | null;
}

function mapRow(row: SyncConflictRow): SyncConflict {
  return {
    id: row.id,
    activityId: row.activity_id,
    notionBlockId: row.notion_block_id,
    localSnapshot: JSON.parse(row.local_snapshot) as Activity,
    remoteSnapshot: JSON.parse(row.remote_snapshot) as RemoteNotionActivitySnapshot,
    detectedAt: row.detected_at,
    resolvedAt: row.resolved_at,
    resolution: row.resolution,
  };
}

export class ConflictRepository {
  constructor(private readonly db: DatabaseAdapter) {}

  async recordConflict(
    activity: Activity,
    remoteSnapshot: RemoteNotionActivitySnapshot
  ): Promise<SyncConflict> {
    const existing = await this.db.getFirstAsync<SyncConflictRow>(
      'SELECT * FROM sync_conflicts WHERE activity_id = ? AND resolved_at IS NULL',
      [activity.id]
    );
    const now = new Date().toISOString();

    if (existing) {
      await this.db.runAsync(
        `UPDATE sync_conflicts
         SET local_snapshot = ?, remote_snapshot = ?, detected_at = ?
         WHERE id = ?`,
        [
          JSON.stringify(activity),
          JSON.stringify(remoteSnapshot),
          now,
          existing.id,
        ]
      );
      const updated = await this.db.getFirstAsync<SyncConflictRow>(
        'SELECT * FROM sync_conflicts WHERE id = ?',
        [existing.id]
      );
      return mapRow(updated!);
    }

    const id = generateId('conf');
    await this.db.runAsync(
      `INSERT INTO sync_conflicts
        (id, activity_id, notion_block_id, local_snapshot, remote_snapshot, detected_at, resolved_at, resolution)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
      [
        id,
        activity.id,
        remoteSnapshot.notionBlockId,
        JSON.stringify(activity),
        JSON.stringify(remoteSnapshot),
        now,
      ]
    );

    const created = await this.db.getFirstAsync<SyncConflictRow>(
      'SELECT * FROM sync_conflicts WHERE id = ?',
      [id]
    );
    return mapRow(created!);
  }

  async findUnresolved(): Promise<SyncConflict[]> {
    const rows = await this.db.getAllAsync<SyncConflictRow>(
      'SELECT * FROM sync_conflicts WHERE resolved_at IS NULL ORDER BY detected_at DESC'
    );
    return rows.map(mapRow);
  }

  async findById(id: string): Promise<SyncConflict | null> {
    const row = await this.db.getFirstAsync<SyncConflictRow>(
      'SELECT * FROM sync_conflicts WHERE id = ?',
      [id]
    );
    return row ? mapRow(row) : null;
  }

  async markResolved(
    id: string,
    resolution: ConflictResolutionStrategy
  ): Promise<void> {
    await this.db.runAsync(
      'UPDATE sync_conflicts SET resolved_at = ?, resolution = ? WHERE id = ?',
      [new Date().toISOString(), resolution, id]
    );
  }
}

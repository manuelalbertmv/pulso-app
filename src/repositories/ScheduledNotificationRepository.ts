import { DatabaseAdapter } from '../database';

export interface ScheduledNotificationRecord {
  notificationId: string;
  activityId: string | null;
  kind: 'activity_reminder' | 'daily_summary';
  fireAt: string;
  createdAt: string;
}

interface Row {
  notification_id: string;
  activity_id: string | null;
  kind: 'activity_reminder' | 'daily_summary';
  fire_at: string;
  created_at: string;
}

function mapRow(r: Row): ScheduledNotificationRecord {
  return {
    notificationId: r.notification_id,
    activityId: r.activity_id,
    kind: r.kind,
    fireAt: r.fire_at,
    createdAt: r.created_at,
  };
}

export class ScheduledNotificationRepository {
  constructor(private readonly db: DatabaseAdapter) {}

  async save(record: Omit<ScheduledNotificationRecord, 'createdAt'>): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO scheduled_notifications
        (notification_id, activity_id, kind, fire_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [
        record.notificationId,
        record.activityId,
        record.kind,
        record.fireAt,
        new Date().toISOString(),
      ]
    );
  }

  async findByActivityId(activityId: string): Promise<ScheduledNotificationRecord[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM scheduled_notifications WHERE activity_id = ? ORDER BY fire_at ASC',
      [activityId]
    );
    return rows.map(mapRow);
  }

  async findByKind(
    kind: 'activity_reminder' | 'daily_summary'
  ): Promise<ScheduledNotificationRecord[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM scheduled_notifications WHERE kind = ? ORDER BY fire_at ASC',
      [kind]
    );
    return rows.map(mapRow);
  }

  async findAll(): Promise<ScheduledNotificationRecord[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM scheduled_notifications ORDER BY fire_at ASC'
    );
    return rows.map(mapRow);
  }

  async deleteByNotificationId(notificationId: string): Promise<void> {
    await this.db.runAsync(
      'DELETE FROM scheduled_notifications WHERE notification_id = ?',
      [notificationId]
    );
  }

  async deleteByActivityId(activityId: string): Promise<void> {
    await this.db.runAsync(
      'DELETE FROM scheduled_notifications WHERE activity_id = ?',
      [activityId]
    );
  }

  async clearAll(): Promise<void> {
    await this.db.runAsync('DELETE FROM scheduled_notifications');
  }
}

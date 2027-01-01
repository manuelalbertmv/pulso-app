export type ActivityStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'postponed'
  | 'cancelled';

export type ActivityPriority = 'low' | 'normal' | 'high' | 'urgent';

export type SyncState =
  | 'synced'
  | 'syncing'
  | 'pending'
  | 'offline'
  | 'error'
  | 'conflict';

export type NotionBlockType =
  | 'to_do'
  | 'bulleted_list_item'
  | 'numbered_list_item'
  | 'paragraph';

export interface ReminderConfig {
  enabled: boolean;
  /** Hora de inicio en formato 24h HH:mm (ej. "08:00") */
  startTime: string;
  /** Hora de fin en formato 24h HH:mm (ej. "20:00") */
  endTime: string;
  /** Intervalo de repetición en minutos (ej. 240 = cada 4 horas) */
  intervalMinutes: number;
  /** Días de la semana 0 (Dom) a 6 (Sáb) */
  repeatDays: number[];
  /** Prioridad opcional para escalar la persistencia del recordatorio */
  priorityOverride?: ActivityPriority;
}

export interface Activity {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  projectName: string | null;
  clientId: string | null;
  priority: ActivityPriority;
  status: ActivityStatus;
  createdAt: string;
  dueDate: string | null;
  scheduledTime: string | null;
  reminderConfig: ReminderConfig;
  updatedAt: string;
  completedAt: string | null;
  deletedAt: string | null;
  notionBlockId: string | null;
  notionPageId: string | null;
  notionBlockType: NotionBlockType | null;
  notionLastEditedTime: string | null;
  lastSyncedAt: string | null;
  syncState: SyncState;
  localVersion: number;
}

export interface CreateActivityInput {
  id?: string;
  title: string;
  description?: string;
  categoryId: string;
  projectName?: string | null;
  clientId?: string | null;
  priority?: ActivityPriority;
  status?: ActivityStatus;
  dueDate?: string | null;
  scheduledTime?: string | null;
  reminderConfig?: Partial<ReminderConfig>;
  notionBlockId?: string | null;
  notionPageId?: string | null;
  notionBlockType?: NotionBlockType | null;
  notionLastEditedTime?: string | null;
  syncState?: SyncState;
}

export interface UpdateActivityInput {
  title?: string;
  description?: string;
  categoryId?: string;
  projectName?: string | null;
  clientId?: string | null;
  priority?: ActivityPriority;
  status?: ActivityStatus;
  dueDate?: string | null;
  scheduledTime?: string | null;
  reminderConfig?: Partial<ReminderConfig>;
  completedAt?: string | null;
  notionBlockId?: string | null;
  notionPageId?: string | null;
  notionBlockType?: NotionBlockType | null;
  notionLastEditedTime?: string | null;
  lastSyncedAt?: string | null;
  syncState?: SyncState;
}

export interface ActivityFilter {
  categoryId?: string | null;
  clientId?: string | null;
  priority?: ActivityPriority | null;
  status?: ActivityStatus | 'active' | null;
  search?: string;
  sortBy?: 'dueDate' | 'priority' | 'updatedAt' | 'createdAt' | 'title';
  sortDirection?: 'asc' | 'desc';
  includeDeleted?: boolean;
}

export const DEFAULT_REMINDER_CONFIG: ReminderConfig = {
  enabled: false,
  startTime: '08:00',
  endTime: '20:00',
  intervalMinutes: 240,
  repeatDays: [0, 1, 2, 3, 4, 5, 6],
};

export const ACTIVITY_STATUS_LABELS: Record<ActivityStatus, string> = {
  pending: 'Pendiente',
  in_progress: 'En progreso',
  completed: 'Completada',
  postponed: 'Pospuesta',
  cancelled: 'Cancelada',
};

export const ACTIVITY_PRIORITY_LABELS: Record<ActivityPriority, string> = {
  low: 'Baja',
  normal: 'Normal',
  high: 'Alta',
  urgent: 'Urgente',
};

export const PRIORITY_WEIGHT: Record<ActivityPriority, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

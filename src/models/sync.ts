import { Activity, ActivityStatus, NotionBlockType } from './activity';

export type SyncOperationType = 'create' | 'update' | 'complete' | 'delete';

export type GlobalSyncStatus =
  | 'synced'
  | 'syncing'
  | 'pending'
  | 'offline'
  | 'error';

export type ConflictResolutionStrategy = 'keep_local' | 'keep_remote' | 'merge';

export interface SyncQueueItem {
  id: string;
  entityType: 'activity' | 'category';
  entityId: string;
  operation: SyncOperationType;
  payload: string; // JSON serializado
  attempts: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RemoteNotionActivitySnapshot {
  notionBlockId: string;
  notionPageId: string;
  blockType: NotionBlockType;
  title: string;
  checked: boolean;
  status: ActivityStatus;
  lastEditedTime: string;
}

export interface SyncConflict {
  id: string;
  activityId: string;
  notionBlockId: string;
  localSnapshot: Activity;
  remoteSnapshot: RemoteNotionActivitySnapshot;
  detectedAt: string;
  resolvedAt: string | null;
  resolution: ConflictResolutionStrategy | null;
}

export interface NotionPageMapping {
  id: string;
  notionPageId: string;
  notionPageTitle: string;
  categoryId: string;
  lastSyncedAt: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotionImportPreviewItem {
  notionBlockId: string;
  notionPageId: string;
  notionPageTitle: string;
  blockType: NotionBlockType;
  title: string;
  checked: boolean;
  suggestedStatus: ActivityStatus;
  suggestedCategoryId: string;
  lastEditedTime: string;
  alreadyLinkedActivityId: string | null;
  selected: boolean;
}

export interface SyncRunResult {
  pushedCount: number;
  pulledCount: number;
  conflictsDetected: number;
  errors: string[];
  status: GlobalSyncStatus;
  timestamp: string;
}

export interface SyncLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  details: string | null;
  createdAt: string;
}

export const GLOBAL_SYNC_STATUS_LABELS: Record<GlobalSyncStatus, string> = {
  synced: 'Sincronizado',
  syncing: 'Sincronizando',
  pending: 'Pendiente',
  offline: 'Sin conexión',
  error: 'Error de sincronización',
};

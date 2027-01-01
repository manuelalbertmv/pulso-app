import {
  Activity,
  ConflictResolutionStrategy,
  GlobalSyncStatus,
  NotionImportPreviewItem,
  RemoteNotionActivitySnapshot,
  SyncRunResult,
} from '../models';
import {
  ActivityRepository,
  CategoryRepository,
  ConflictRepository,
  NotionMappingRepository,
  SyncQueueRepository,
} from '../repositories';
import {
  buildImportPreviewItems,
  NotionGateway,
  NotionPageSummary,
  ParsedNotionBlock,
} from '../integrations/notion';

export interface NetworkStatusProvider {
  isOnline(): Promise<boolean>;
}

export function createExpoNetworkProvider(): NetworkStatusProvider {
  return {
    async isOnline(): Promise<boolean> {
      try {
        const Network = await import('expo-network');
        const state = await Network.getNetworkStateAsync();
        return Boolean(state.isConnected && state.isInternetReachable !== false);
      } catch {
        return false;
      }
    },
  };
}

/**
 * Motor de sincronización bidireccional independiente (Offline-first).
 * - Nunca bloquea operaciones locales.
 * - Mantiene cola persistente en SQLite con reintentos exponenciales.
 * - Detecta conflictos reales cuando tanto local como Notion cambian antes de sincronizar.
 * - Jamás elimina ni reorganiza bloques originales en Notion sin autorización explícita.
 */
export class SyncEngine {
  private isRunning = false;

  constructor(
    private readonly activityRepo: ActivityRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly queueRepo: SyncQueueRepository,
    private readonly conflictRepo: ConflictRepository,
    private readonly mappingRepo: NotionMappingRepository,
    private readonly notion: NotionGateway,
    private readonly network: NetworkStatusProvider
  ) {}

  async computeGlobalStatus(): Promise<GlobalSyncStatus> {
    if (this.isRunning) return 'syncing';
    const online = await this.network.isOnline();
    if (!online) return 'offline';

    const unresolvedConflicts = await this.conflictRepo.findUnresolved();
    if (unresolvedConflicts.length > 0) return 'error';

    const queue = await this.queueRepo.listAll();
    if (queue.some((item) => item.attempts >= item.maxAttempts)) {
      return 'error';
    }
    if (queue.length > 0) return 'pending';
    return 'synced';
  }

  /**
   * Genera la vista previa de importación de una página de Notion sin escribir en SQLite.
   */
  async previewPageImport(
    page: NotionPageSummary,
    overrideCategoryId?: string
  ): Promise<NotionImportPreviewItem[]> {
    const [rawBlocks, categories, existingActivities] = await Promise.all([
      this.notion.listRawPageBlocks(page.id),
      this.categoryRepo.findAll(),
      this.activityRepo.findAll({ includeDeleted: true }),
    ]);

    return buildImportPreviewItems(
      page.id,
      page.title,
      rawBlocks,
      categories,
      existingActivities,
      overrideCategoryId
    );
  }

  /**
   * Importa los elementos seleccionados desde la vista previa, guarda el mapeo
   * página ↔ categoría y evita duplicados usando `notionBlockId`.
   */
  async commitPageImport(
    page: NotionPageSummary,
    categoryId: string,
    selectedItems: NotionImportPreviewItem[]
  ): Promise<{ importedCount: number; skippedDuplicates: number }> {
    await this.mappingRepo.upsertMapping({
      notionPageId: page.id,
      notionPageTitle: page.title,
      categoryId,
      enabled: true,
    });

    let importedCount = 0;
    let skippedDuplicates = 0;

    for (const item of selectedItems) {
      if (!item.selected) continue;

      const existing = await this.activityRepo.findByNotionBlockId(
        item.notionBlockId
      );
      if (existing) {
        skippedDuplicates += 1;
        continue;
      }

      await this.activityRepo.create({
        title: item.title,
        categoryId,
        status: item.suggestedStatus,
        priority: 'normal',
        notionBlockId: item.notionBlockId,
        notionPageId: item.notionPageId,
        notionBlockType: item.blockType,
        notionLastEditedTime: item.lastEditedTime,
        syncState: 'synced',
      });
      importedCount += 1;
    }

    await this.mappingRepo.updateLastSynced(page.id, new Date().toISOString());
    await this.queueRepo.addLog(
      'info',
      `Importación desde "${page.title}" completada`,
      `Importadas: ${importedCount}, duplicados omitidos: ${skippedDuplicates}`
    );

    return { importedCount, skippedDuplicates };
  }

  /**
   * Ejecuta un ciclo completo de sincronización (Push → Pull incremental).
   */
  async syncNow(now: Date = new Date()): Promise<SyncRunResult> {
    const timestamp = now.toISOString();

    if (this.isRunning) {
      return {
        pushedCount: 0,
        pulledCount: 0,
        conflictsDetected: 0,
        errors: [],
        status: 'syncing',
        timestamp,
      };
    }

    const online = await this.network.isOnline();
    if (!online) {
      return {
        pushedCount: 0,
        pulledCount: 0,
        conflictsDetected: 0,
        errors: [],
        status: 'offline',
        timestamp,
      };
    }

    const authenticated = await this.notion.isAuthenticated();
    if (!authenticated) {
      const pending = await this.queueRepo.countPending();
      return {
        pushedCount: 0,
        pulledCount: 0,
        conflictsDetected: 0,
        errors: [],
        status: pending > 0 ? 'pending' : 'synced',
        timestamp,
      };
    }

    this.isRunning = true;
    let pushedCount = 0;
    let pulledCount = 0;
    let conflictsDetected = 0;
    const errors: string[] = [];

    try {
      // 1) PUSH: procesar cola local hacia Notion
      const readyQueue = await this.queueRepo.listReady(now);

      for (const item of readyQueue) {
        if (item.entityType !== 'activity') {
          await this.queueRepo.remove(item.id);
          continue;
        }

        try {
          const pushed = await this.processActivityPush(
            item.entityId,
            item.operation
          );
          if (pushed === 'conflict') {
            conflictsDetected += 1;
            await this.queueRepo.remove(item.id);
          } else {
            if (pushed === 'pushed') pushedCount += 1;
            await this.queueRepo.remove(item.id);
          }
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Error desconocido al sincronizar';
          errors.push(message);
          await this.queueRepo.markAttemptFailed(item.id, message);
          await this.queueRepo.addLog('error', `Fallo en push (${item.operation})`, message);
        }
      }

      // 2) PULL: leer páginas mapeadas de Notion y detectar cambios/conflictos
      const mappings = (await this.mappingRepo.findAll()).filter((m) => m.enabled);

      for (const mapping of mappings) {
        try {
          const remoteBlocks = await this.notion.listParsedPageBlocks(
            mapping.notionPageId
          );
          for (const block of remoteBlocks) {
            const outcome = await this.reconcileRemoteBlock(
              block,
              mapping.categoryId
            );
            if (outcome === 'pulled') pulledCount += 1;
            if (outcome === 'conflict') conflictsDetected += 1;
          }
          await this.mappingRepo.updateLastSynced(mapping.notionPageId, timestamp);
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : 'Error al leer página de Notion';
          errors.push(message);
          await this.queueRepo.addLog(
            'error',
            `Error en pull de "${mapping.notionPageTitle}"`,
            message
          );
        }
      }

      const finalStatus = await this.computeGlobalStatus();
      await this.queueRepo.addLog(
        errors.length > 0 ? 'warn' : 'info',
        'Ciclo de sincronización finalizado',
        `Push: ${pushedCount}, Pull: ${pulledCount}, Conflictos: ${conflictsDetected}`
      );

      return {
        pushedCount,
        pulledCount,
        conflictsDetected,
        errors,
        status: errors.length > 0 && finalStatus === 'synced' ? 'error' : finalStatus,
        timestamp,
      };
    } finally {
      this.isRunning = false;
    }
  }

  private async processActivityPush(
    activityId: string,
    operation: string
  ): Promise<'pushed' | 'skipped' | 'conflict'> {
    const activity = await this.activityRepo.findById(activityId);
    if (!activity) return 'skipped';

    // Política de seguridad: jamás eliminar bloques originales de Notion sin autorización explícita
    if (operation === 'delete' || activity.deletedAt) {
      await this.queueRepo.addLog(
        'info',
        `Actividad eliminada localmente (${activity.title}); bloque original en Notion conservado intacto.`
      );
      return 'skipped';
    }

    const isCompleted = activity.status === 'completed';

    // Si ya tiene bloque vinculado en Notion, comprobar primero conflictos remotos
    if (activity.notionBlockId && activity.notionPageId) {
      const remote = await this.notion.getBlock(
        activity.notionBlockId,
        activity.notionPageId
      );

      if (remote && this.hasRemoteChanged(activity, remote)) {
        // Conflicto bidireccional: cambió localmente (está en cola) Y cambió en Notion
        if (this.contentDiffers(activity, remote)) {
          await this.recordConflict(activity, remote);
          return 'conflict';
        }
      }

      const updated = await this.notion.updateBlock(
        activity.notionBlockId,
        activity.notionPageId,
        activity.notionBlockType ?? 'to_do',
        activity.title,
        isCompleted
      );

      await this.activityRepo.update(
        activity.id,
        {
          notionLastEditedTime: updated.lastEditedTime,
          lastSyncedAt: new Date().toISOString(),
          syncState: 'synced',
        },
        { bumpVersion: false, updatedAt: activity.updatedAt }
      );
      return 'pushed';
    }

    // Nueva actividad local: buscar página de Notion mapeada a su categoría
    const mapping = await this.mappingRepo.findByCategoryId(activity.categoryId);
    if (!mapping) {
      // Categoría sin página de Notion vinculada: mantener offline sin error
      await this.activityRepo.update(
        activity.id,
        { syncState: 'synced', lastSyncedAt: new Date().toISOString() },
        { bumpVersion: false, updatedAt: activity.updatedAt }
      );
      return 'skipped';
    }

    const created = await this.notion.appendTodoBlock(
      mapping.notionPageId,
      activity.title,
      isCompleted
    );

    await this.activityRepo.update(
      activity.id,
      {
        notionBlockId: created.notionBlockId,
        notionPageId: created.notionPageId,
        notionBlockType: created.blockType,
        notionLastEditedTime: created.lastEditedTime,
        lastSyncedAt: new Date().toISOString(),
        syncState: 'synced',
      },
      { bumpVersion: false, updatedAt: activity.updatedAt }
    );

    return 'pushed';
  }

  private async reconcileRemoteBlock(
    remote: ParsedNotionBlock,
    categoryId: string
  ): Promise<'pulled' | 'conflict' | 'unchanged'> {
    const existing = await this.activityRepo.findByNotionBlockId(
      remote.notionBlockId
    );

    if (!existing) {
      await this.activityRepo.create({
        title: remote.title,
        categoryId,
        status: remote.checked ? 'completed' : 'pending',
        priority: 'normal',
        notionBlockId: remote.notionBlockId,
        notionPageId: remote.notionPageId,
        notionBlockType: remote.blockType,
        notionLastEditedTime: remote.lastEditedTime,
        syncState: 'synced',
      });
      return 'pulled';
    }

    if (existing.deletedAt || existing.syncState === 'conflict') {
      return 'unchanged';
    }

    const remoteChanged = this.hasRemoteChanged(existing, remote);
    if (!remoteChanged) {
      return 'unchanged';
    }

    const localChanged = this.hasLocalChangedSinceSync(existing);

    if (localChanged && this.contentDiffers(existing, remote)) {
      await this.recordConflict(existing, remote);
      return 'conflict';
    }

    if (!this.contentDiffers(existing, remote)) {
      await this.activityRepo.update(
        existing.id,
        {
          notionLastEditedTime: remote.lastEditedTime,
          lastSyncedAt: new Date().toISOString(),
          syncState: 'synced',
        },
        { bumpVersion: false, updatedAt: existing.updatedAt }
      );
      return 'unchanged';
    }

    // Solo Notion cambió → actualizar PULSO de forma segura
    const nextStatus =
      remote.blockType === 'to_do'
        ? remote.checked
          ? 'completed'
          : existing.status === 'completed'
            ? 'pending'
            : existing.status
        : existing.status;

    const syncedNow = new Date().toISOString();
    await this.activityRepo.update(
      existing.id,
      {
        title: remote.title,
        status: nextStatus,
        notionLastEditedTime: remote.lastEditedTime,
        lastSyncedAt: syncedNow,
        syncState: 'synced',
      },
      { bumpVersion: false, updatedAt: syncedNow }
    );
    return 'pulled';
  }

  private hasRemoteChanged(
    local: Activity,
    remote: ParsedNotionBlock
  ): boolean {
    if (!local.notionLastEditedTime) return true;
    return remote.lastEditedTime !== local.notionLastEditedTime;
  }

  private hasLocalChangedSinceSync(local: Activity): boolean {
    if (local.syncState === 'pending' || local.syncState === 'conflict') {
      return true;
    }
    if (!local.lastSyncedAt) return true;
    return new Date(local.updatedAt).getTime() > new Date(local.lastSyncedAt).getTime();
  }

  private contentDiffers(local: Activity, remote: ParsedNotionBlock): boolean {
    const titleDiffers = local.title.trim() !== remote.title.trim();
    if (remote.blockType === 'to_do') {
      const localCompleted = local.status === 'completed';
      return titleDiffers || localCompleted !== remote.checked;
    }
    return titleDiffers;
  }

  private async recordConflict(
    local: Activity,
    remote: ParsedNotionBlock
  ): Promise<void> {
    const snapshot: RemoteNotionActivitySnapshot = {
      notionBlockId: remote.notionBlockId,
      notionPageId: remote.notionPageId,
      blockType: remote.blockType,
      title: remote.title,
      checked: remote.checked,
      status: remote.checked ? 'completed' : 'pending',
      lastEditedTime: remote.lastEditedTime,
    };

    await this.conflictRepo.recordConflict(local, snapshot);
    await this.activityRepo.update(
      local.id,
      { syncState: 'conflict' },
      { bumpVersion: false, updatedAt: local.updatedAt }
    );
    await this.queueRepo.addLog(
      'warn',
      `Conflicto detectado en "${local.title}"`,
      'Se conservaron ambas versiones (PULSO y Notion) para resolución manual.'
    );
  }

  /**
   * Resuelve un conflicto conservando la versión elegida por el usuario sin pérdida silenciosa.
   */
  async resolveConflict(
    conflictId: string,
    strategy: ConflictResolutionStrategy,
    mergedData?: { title: string; status?: Activity['status'] }
  ): Promise<Activity> {
    const conflict = await this.conflictRepo.findById(conflictId);
    if (!conflict) {
      throw new Error(`Conflicto no encontrado: ${conflictId}`);
    }

    const now = new Date().toISOString();
    let updated: Activity;

    if (strategy === 'keep_remote') {
      updated = await this.activityRepo.update(
        conflict.activityId,
        {
          title: conflict.remoteSnapshot.title,
          status: conflict.remoteSnapshot.status,
          notionLastEditedTime: conflict.remoteSnapshot.lastEditedTime,
          lastSyncedAt: now,
          syncState: 'synced',
        },
        { bumpVersion: false, updatedAt: now }
      );
    } else if (strategy === 'keep_local') {
      updated = await this.activityRepo.update(
        conflict.activityId,
        {
          notionLastEditedTime: conflict.remoteSnapshot.lastEditedTime,
          syncState: 'pending',
        },
        { bumpVersion: true }
      );
      await this.queueRepo.enqueue('activity', updated.id, 'update', {
        title: updated.title,
        status: updated.status,
      });
    } else {
      const nextTitle = mergedData?.title?.trim() || conflict.localSnapshot.title;
      const nextStatus = mergedData?.status ?? conflict.localSnapshot.status;
      updated = await this.activityRepo.update(
        conflict.activityId,
        {
          title: nextTitle,
          status: nextStatus,
          notionLastEditedTime: conflict.remoteSnapshot.lastEditedTime,
          syncState: 'pending',
        },
        { bumpVersion: true }
      );
      await this.queueRepo.enqueue('activity', updated.id, 'update', {
        title: updated.title,
        status: updated.status,
      });
    }

    await this.conflictRepo.markResolved(conflictId, strategy);
    await this.queueRepo.addLog(
      'info',
      `Conflicto resuelto (${strategy})`,
      `Actividad: ${updated.title}`
    );

    return updated;
  }
}

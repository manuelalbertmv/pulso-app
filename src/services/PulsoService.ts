import { CURRENT_SCHEMA_VERSION, DatabaseAdapter } from '../database';
import {
  Activity,
  ActivityFilter,
  AppSettings,
  Category,
  CategoryWithStats,
  Client,
  ClientWithStats,
  ConflictResolutionStrategy,
  CreateActivityInput,
  CreateCategoryInput,
  CreateClientInput,
  DailySummary,
  GlobalSyncStatus,
  NotionImportPreviewItem,
  NotionPageMapping,
  SyncConflict,
  SyncLogEntry,
  SyncRunResult,
  UpdateActivityInput,
  UpdateCategoryInput,
  UpdateClientInput,
  WeeklySummary,
} from '../models';
import {
  ActivityRepository,
  CategoryRepository,
  ClientRepository,
  ConflictRepository,
  NotionMappingRepository,
  ScheduledNotificationRepository,
  SettingsRepository,
  SyncQueueRepository,
} from '../repositories';
import {
  extractUpcomingReminderPreviews,
  NotificationDriver,
  ReminderManager,
} from '../notifications';
import { NotionGateway, NotionPageSummary } from '../integrations/notion';
import { NetworkStatusProvider, SyncEngine } from '../sync';
import {
  addDays,
  buildDailySummary,
  buildWeeklySummary,
  parseBackup,
  serializeBackup,
  toLocalDateIso,
} from '../utils';

export interface PulsoServiceDeps {
  db: DatabaseAdapter;
  notificationDriver: NotificationDriver;
  notionGateway: NotionGateway;
  networkProvider: NetworkStatusProvider;
}

/**
 * Fachada principal de casos de uso de PULSO.
 * Garantiza operación 100% offline-first: toda acción local actualiza SQLite,
 * reprograma o cancela notificaciones nativas iOS y encola la mutación de sincronización
 * sin bloquear jamás la interfaz esperando a Notion.
 */
export class PulsoService {
  readonly activities: ActivityRepository;
  readonly categories: CategoryRepository;
  readonly clients: ClientRepository;
  readonly syncQueue: SyncQueueRepository;
  readonly conflicts: ConflictRepository;
  readonly notionMappings: NotionMappingRepository;
  readonly settings: SettingsRepository;
  readonly scheduledNotifications: ScheduledNotificationRepository;
  readonly reminders: ReminderManager;
  readonly syncEngine: SyncEngine;
  readonly notion: NotionGateway;

  constructor(deps: PulsoServiceDeps) {
    this.activities = new ActivityRepository(deps.db);
    this.categories = new CategoryRepository(deps.db);
    this.clients = new ClientRepository(deps.db);
    this.syncQueue = new SyncQueueRepository(deps.db);
    this.conflicts = new ConflictRepository(deps.db);
    this.notionMappings = new NotionMappingRepository(deps.db);
    this.settings = new SettingsRepository(deps.db);
    this.scheduledNotifications = new ScheduledNotificationRepository(deps.db);
    this.notion = deps.notionGateway;

    this.reminders = new ReminderManager(
      deps.notificationDriver,
      this.activities,
      this.categories,
      this.settings,
      this.scheduledNotifications
    );

    this.syncEngine = new SyncEngine(
      this.activities,
      this.categories,
      this.syncQueue,
      this.conflicts,
      this.notionMappings,
      deps.notionGateway,
      deps.networkProvider
    );
  }

  // --- ACTIVIDADES (100% offline-first) ---

  async listActivities(filter?: ActivityFilter): Promise<Activity[]> {
    return this.activities.findAll(filter);
  }

  async getActivity(id: string): Promise<Activity | null> {
    return this.activities.findById(id);
  }

  async createActivity(input: CreateActivityInput): Promise<Activity> {
    if (!input.title || !input.title.trim()) {
      throw new Error('El título de la actividad es obligatorio.');
    }

    const created = await this.activities.create({
      ...input,
      syncState: 'pending',
    });

    await this.syncQueue.enqueue('activity', created.id, 'create', {
      title: created.title,
      status: created.status,
      categoryId: created.categoryId,
    });

    await this.reminders.reconcileSchedule();
    return created;
  }

  async updateActivity(
    id: string,
    input: UpdateActivityInput
  ): Promise<Activity> {
    const updated = await this.activities.update(id, {
      ...input,
      syncState: 'pending',
    });

    await this.syncQueue.enqueue('activity', updated.id, 'update', {
      title: updated.title,
      status: updated.status,
      categoryId: updated.categoryId,
    });

    if (updated.status === 'completed' || updated.status === 'cancelled') {
      await this.reminders.cancelActivityReminders(updated.id);
    }
    await this.reminders.reconcileSchedule();
    return updated;
  }

  async completeActivity(id: string): Promise<Activity> {
    const completed = await this.activities.update(id, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      syncState: 'pending',
    });

    // Cancelar inmediatamente todas las notificaciones pendientes asociadas
    await this.reminders.cancelActivityReminders(id);

    // Encolar operación de completado para Notion
    await this.syncQueue.enqueue('activity', completed.id, 'complete', {
      title: completed.title,
      status: 'completed',
    });

    // Reconstruir ventana deslizante para aprovechar los slots liberados en iOS
    await this.reminders.reconcileSchedule();
    return completed;
  }

  async reopenActivity(id: string): Promise<Activity> {
    const reopened = await this.activities.update(id, {
      status: 'pending',
      completedAt: null,
      syncState: 'pending',
    });

    await this.syncQueue.enqueue('activity', reopened.id, 'update', {
      title: reopened.title,
      status: 'pending',
    });

    await this.reminders.reconcileSchedule();
    return reopened;
  }

  async postponeActivity(id: string, minutes: number = 30): Promise<Activity> {
    const activity = await this.activities.update(id, {
      status: 'postponed',
      syncState: 'pending',
    });

    await this.reminders.scheduleSnooze(activity, minutes);
    await this.syncQueue.enqueue('activity', activity.id, 'update', {
      title: activity.title,
      status: 'postponed',
    });
    return activity;
  }

  async deleteActivity(id: string): Promise<void> {
    await this.reminders.cancelActivityReminders(id);
    await this.activities.softDelete(id);
    await this.syncQueue.enqueue('activity', id, 'delete', { deleted: true });
    await this.reminders.reconcileSchedule();
  }

  // --- CATEGORÍAS ---

  async listCategoriesWithStats(now: Date = new Date()): Promise<CategoryWithStats[]> {
    return this.categories.findAllWithStats(now);
  }

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    if (!input.name.trim()) throw new Error('El nombre de la categoría es obligatorio.');
    return this.categories.create(input);
  }

  async updateCategory(id: string, input: UpdateCategoryInput): Promise<Category> {
    return this.categories.update(id, input);
  }

  async reorderCategories(orderedIds: string[]): Promise<void> {
    return this.categories.reorder(orderedIds);
  }

  async deleteCategory(id: string): Promise<void> {
    return this.categories.delete(id, 'cat-otros');
  }

  // --- CLIENTES ---

  async listClientsWithStats(now: Date = new Date()): Promise<ClientWithStats[]> {
    return this.clients.findAllWithStats(now);
  }

  async createClient(input: CreateClientInput): Promise<Client> {
    if (!input.name.trim()) throw new Error('El nombre del cliente es obligatorio.');
    return this.clients.create(input);
  }

  async updateClient(id: string, input: UpdateClientInput): Promise<Client> {
    return this.clients.update(id, input);
  }

  async deleteClient(id: string): Promise<void> {
    return this.clients.delete(id);
  }

  // --- RESÚMENES DIARIO Y SEMANAL ---

  async getDailySummary(now: Date = new Date()): Promise<DailySummary> {
    const [activities, categories] = await Promise.all([
      this.activities.findAll(),
      this.categories.findAll(),
    ]);
    const upcoming = extractUpcomingReminderPreviews(activities, categories, now, 6);
    return buildDailySummary(activities, categories, upcoming, now);
  }

  async getWeeklySummary(now: Date = new Date()): Promise<WeeklySummary> {
    const [activities, categories] = await Promise.all([
      this.activities.findAll(),
      this.categories.findAll(),
    ]);
    return buildWeeklySummary(activities, categories, now);
  }

  // --- CONFIGURACIÓN ---

  async getSettings(): Promise<AppSettings> {
    return this.settings.getSettings();
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const next = await this.settings.updateSettings(patch);
    if (patch.dailySummary) {
      await this.reminders.reconcileSchedule();
    }
    return next;
  }

  // --- NOTION Y SINCRONIZACIÓN ---

  async getSyncStatus(): Promise<{
    status: GlobalSyncStatus;
    pendingQueueCount: number;
    unresolvedConflicts: SyncConflict[];
    mappings: NotionPageMapping[];
    logs: SyncLogEntry[];
  }> {
    const [status, pendingQueueCount, unresolvedConflicts, mappings, logs] =
      await Promise.all([
        this.syncEngine.computeGlobalStatus(),
        this.syncQueue.countPending(),
        this.conflicts.findUnresolved(),
        this.notionMappings.findAll(),
        this.syncQueue.listLogs(25),
      ]);
    return { status, pendingQueueCount, unresolvedConflicts, mappings, logs };
  }

  async listAuthorizedNotionPages(): Promise<NotionPageSummary[]> {
    return this.notion.searchAuthorizedPages();
  }

  async previewNotionImport(
    page: NotionPageSummary,
    overrideCategoryId?: string
  ): Promise<NotionImportPreviewItem[]> {
    return this.syncEngine.previewPageImport(page, overrideCategoryId);
  }

  async commitNotionImport(
    page: NotionPageSummary,
    categoryId: string,
    selectedItems: NotionImportPreviewItem[]
  ): Promise<{ importedCount: number; skippedDuplicates: number }> {
    const result = await this.syncEngine.commitPageImport(
      page,
      categoryId,
      selectedItems
    );
    await this.reminders.reconcileSchedule();
    return result;
  }

  async syncWithNotion(): Promise<SyncRunResult> {
    const result = await this.syncEngine.syncNow();
    await this.reminders.reconcileSchedule();
    return result;
  }

  async resolveSyncConflict(
    conflictId: string,
    strategy: ConflictResolutionStrategy,
    mergedData?: { title: string; status?: Activity['status'] }
  ): Promise<Activity> {
    const resolved = await this.syncEngine.resolveConflict(
      conflictId,
      strategy,
      mergedData
    );
    await this.reminders.reconcileSchedule();
    return resolved;
  }

  // --- COPIAS DE SEGURIDAD LOCALES ---

  async exportBackupJson(): Promise<string> {
    const [categories, clients, activities, notionMappings, settings] =
      await Promise.all([
        this.categories.findAll(),
        this.clients.findAll(),
        this.activities.findAll({ includeDeleted: true }),
        this.notionMappings.findAll(),
        this.settings.getSettings(),
      ]);

    return serializeBackup({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      app: 'PULSO',
      data: {
        categories,
        clients,
        activities,
        notionMappings,
        settings,
      },
    });
  }

  async restoreBackupJson(rawJson: string): Promise<{ restoredActivities: number }> {
    const backup = parseBackup(rawJson);

    for (const cat of backup.data.categories) {
      await this.categories.upsertFromBackup(cat);
    }
    for (const cli of backup.data.clients ?? []) {
      await this.clients.upsertFromBackup(cli);
    }
    for (const act of backup.data.activities) {
      await this.activities.upsertFromBackup(act);
    }
    if (backup.data.settings) {
      await this.settings.updateSettings(backup.data.settings);
    }

    await this.reminders.reconcileSchedule();
    return { restoredActivities: backup.data.activities.length };
  }

  /**
   * Carga explícita de datos de demostración solicitada por el usuario desde Configuración.
   * Nunca se ejecuta automáticamente sin consentimiento para no mezclar datos reales con ficticios.
   */
  async loadDemoDataset(now: Date = new Date()): Promise<void> {
    const today = toLocalDateIso(now);
    const tomorrow = toLocalDateIso(addDays(now, 1));
    const yesterday = toLocalDateIso(addDays(now, -1));

    const client = await this.createClient({
      name: 'Elena Morales (Demo)',
      company: 'Estudio Nébula',
      email: 'elena@nebula.example',
      phone: '+34 600 123 456',
      notes: 'Cliente de demostración para probar seguimiento comercial en PULSO.',
      status: 'active',
    });

    const samples: CreateActivityInput[] = [
      {
        title: '[Demo] Revisar arquitectura del proyecto cliente',
        description: 'Validar entregas del sprint y confirmar hitos antes del comité.',
        categoryId: 'cat-clientes',
        clientId: client.id,
        projectName: 'Portal Nébula',
        priority: 'urgent',
        dueDate: today,
        scheduledTime: '11:00',
        reminderConfig: {
          enabled: true,
          startTime: '08:00',
          endTime: '20:00',
          intervalMinutes: 240,
          repeatDays: [0, 1, 2, 3, 4, 5, 6],
        },
      },
      {
        title: '[Demo] Entregar práctica de sistemas distribuidos',
        description: 'Subir informe final y repositorio verificado al campus virtual.',
        categoryId: 'cat-universidad',
        priority: 'high',
        dueDate: yesterday,
        scheduledTime: '18:00',
        reminderConfig: {
          enabled: true,
          startTime: '09:00',
          endTime: '21:00',
          intervalMinutes: 180,
          repeatDays: [1, 2, 3, 4, 5],
        },
      },
      {
        title: '[Demo] Configurar respaldo automático PostgreSQL en Debian 13',
        description: 'Programar timer de systemd + pg_dump cifrado con retención de 14 días.',
        categoryId: 'cat-comandos',
        projectName: 'Servidor Debian',
        priority: 'high',
        dueDate: today,
        scheduledTime: '16:30',
        reminderConfig: {
          enabled: true,
          startTime: '10:00',
          endTime: '18:00',
          intervalMinutes: 240,
          repeatDays: [0, 1, 2, 3, 4, 5, 6],
        },
      },
      {
        title: '[Demo] Preparar propuesta comercial Q1',
        description: 'Actualizar alcance, cronograma y estimación de horas.',
        categoryId: 'cat-empresa',
        priority: 'normal',
        dueDate: tomorrow,
        scheduledTime: '10:00',
      },
      {
        title: '[Demo] Comprar filtro de agua y organizar escritorio',
        description: 'Revisar suministros semanales del hogar.',
        categoryId: 'cat-hogar',
        priority: 'low',
        dueDate: tomorrow,
      },
      {
        title: '[Demo] Diseñar widgets de pantalla de bloqueo para PULSO',
        description: 'Explorar WidgetKit y métricas rápidas de pendientes.',
        categoryId: 'cat-proyectos',
        projectName: 'PULSO v1.1',
        priority: 'normal',
        dueDate: today,
      },
    ];

    for (const item of samples) {
      await this.createActivity(item);
    }
  }
}

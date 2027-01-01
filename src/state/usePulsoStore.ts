import { create } from 'zustand';
import {
  Activity,
  ActivityFilter,
  AppSettings,
  CategoryWithStats,
  ClientWithStats,
  ConflictResolutionStrategy,
  CreateActivityInput,
  CreateCategoryInput,
  CreateClientInput,
  DailySummary,
  DEFAULT_APP_SETTINGS,
  GlobalSyncStatus,
  NotionPageMapping,
  SyncConflict,
  SyncLogEntry,
  UpdateActivityInput,
  UpdateCategoryInput,
  UpdateClientInput,
  WeeklySummary,
} from '../models';
import { getPulsoService, PulsoService } from '../services';

export interface PulsoState {
  isBootstrapped: boolean;
  isLoading: boolean;
  errorMessage: string | null;

  activities: Activity[];
  categories: CategoryWithStats[];
  clients: ClientWithStats[];
  dailySummary: DailySummary | null;
  weeklySummary: WeeklySummary | null;
  settings: AppSettings;

  syncStatus: GlobalSyncStatus;
  pendingSyncCount: number;
  unresolvedConflicts: SyncConflict[];
  notionMappings: NotionPageMapping[];
  syncLogs: SyncLogEntry[];
  lastSyncAt: string | null;

  activeFilter: ActivityFilter;

  bootstrap: () => Promise<void>;
  refreshAll: () => Promise<void>;
  setFilter: (patch: Partial<ActivityFilter>) => void;
  resetFilter: () => void;

  createActivity: (input: CreateActivityInput) => Promise<Activity>;
  updateActivity: (id: string, input: UpdateActivityInput) => Promise<Activity>;
  toggleCompleteActivity: (id: string) => Promise<void>;
  postponeActivity: (id: string, minutes?: number) => Promise<void>;
  deleteActivity: (id: string) => Promise<void>;

  createCategory: (input: CreateCategoryInput) => Promise<void>;
  updateCategory: (id: string, input: UpdateCategoryInput) => Promise<void>;
  reorderCategories: (orderedIds: string[]) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  createClient: (input: CreateClientInput) => Promise<void>;
  updateClient: (id: string, input: UpdateClientInput) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  syncNow: () => Promise<void>;
  resolveConflict: (
    conflictId: string,
    strategy: ConflictResolutionStrategy,
    mergedData?: { title: string; status?: Activity['status'] }
  ) => Promise<void>;
  loadDemoDataset: () => Promise<void>;
  clearError: () => void;
}

const DEFAULT_FILTER: ActivityFilter = {
  categoryId: null,
  clientId: null,
  priority: null,
  status: 'active',
  search: '',
  sortBy: 'dueDate',
  sortDirection: 'asc',
};

async function withService<T>(fn: (service: PulsoService) => Promise<T>): Promise<T> {
  const service = await getPulsoService();
  return fn(service);
}

export const usePulsoStore = create<PulsoState>((set, get) => ({
  isBootstrapped: false,
  isLoading: false,
  errorMessage: null,

  activities: [],
  categories: [],
  clients: [],
  dailySummary: null,
  weeklySummary: null,
  settings: DEFAULT_APP_SETTINGS,

  syncStatus: 'synced',
  pendingSyncCount: 0,
  unresolvedConflicts: [],
  notionMappings: [],
  syncLogs: [],
  lastSyncAt: null,

  activeFilter: DEFAULT_FILTER,

  bootstrap: async () => {
    if (get().isBootstrapped) return;
    set({ isLoading: true, errorMessage: null });
    try {
      const service = await getPulsoService();
      await service.reminders.initialize().catch(() => false);
      await get().refreshAll();
      set({ isBootstrapped: true, isLoading: false });
    } catch (err) {
      set({
        isLoading: false,
        errorMessage:
          err instanceof Error
            ? err.message
            : 'No se pudo inicializar la base de datos local.',
      });
    }
  },

  refreshAll: async () => {
    try {
      const service = await getPulsoService();
      const [
        activities,
        categories,
        clients,
        dailySummary,
        weeklySummary,
        settings,
        syncInfo,
      ] = await Promise.all([
        service.listActivities(),
        service.listCategoriesWithStats(),
        service.listClientsWithStats(),
        service.getDailySummary(),
        service.getWeeklySummary(),
        service.getSettings(),
        service.getSyncStatus(),
      ]);

      set({
        activities,
        categories,
        clients,
        dailySummary,
        weeklySummary,
        settings,
        syncStatus: syncInfo.status,
        pendingSyncCount: syncInfo.pendingQueueCount,
        unresolvedConflicts: syncInfo.unresolvedConflicts,
        notionMappings: syncInfo.mappings,
        syncLogs: syncInfo.logs,
      });
    } catch (err) {
      set({
        errorMessage:
          err instanceof Error ? err.message : 'Error al refrescar los datos locales.',
      });
    }
  },

  setFilter: (patch) =>
    set((state) => ({
      activeFilter: { ...state.activeFilter, ...patch },
    })),

  resetFilter: () => set({ activeFilter: DEFAULT_FILTER }),

  createActivity: async (input) => {
    const created = await withService((s) => s.createActivity(input));
    await get().refreshAll();
    return created;
  },

  updateActivity: async (id, input) => {
    const updated = await withService((s) => s.updateActivity(id, input));
    await get().refreshAll();
    return updated;
  },

  toggleCompleteActivity: async (id) => {
    const existing = get().activities.find((a) => a.id === id);
    if (!existing) return;
    if (existing.status === 'completed') {
      await withService((s) => s.reopenActivity(id));
    } else {
      await withService((s) => s.completeActivity(id));
    }
    await get().refreshAll();
  },

  postponeActivity: async (id, minutes = 30) => {
    await withService((s) => s.postponeActivity(id, minutes));
    await get().refreshAll();
  },

  deleteActivity: async (id) => {
    await withService((s) => s.deleteActivity(id));
    await get().refreshAll();
  },

  createCategory: async (input) => {
    await withService((s) => s.createCategory(input));
    await get().refreshAll();
  },

  updateCategory: async (id, input) => {
    await withService((s) => s.updateCategory(id, input));
    await get().refreshAll();
  },

  reorderCategories: async (orderedIds) => {
    await withService((s) => s.reorderCategories(orderedIds));
    await get().refreshAll();
  },

  deleteCategory: async (id) => {
    await withService((s) => s.deleteCategory(id));
    await get().refreshAll();
  },

  createClient: async (input) => {
    await withService((s) => s.createClient(input));
    await get().refreshAll();
  },

  updateClient: async (id, input) => {
    await withService((s) => s.updateClient(id, input));
    await get().refreshAll();
  },

  deleteClient: async (id) => {
    await withService((s) => s.deleteClient(id));
    await get().refreshAll();
  },

  updateSettings: async (patch) => {
    await withService((s) => s.updateSettings(patch));
    await get().refreshAll();
  },

  syncNow: async () => {
    set({ syncStatus: 'syncing' });
    try {
      const result = await withService((s) => s.syncWithNotion());
      set({
        syncStatus: result.status,
        lastSyncAt: result.timestamp,
      });
      await get().refreshAll();
    } catch (err) {
      set({
        syncStatus: 'error',
        errorMessage:
          err instanceof Error
            ? err.message
            : 'No se pudo completar la sincronización.',
      });
    }
  },

  resolveConflict: async (conflictId, strategy, mergedData) => {
    await withService((s) =>
      s.resolveSyncConflict(conflictId, strategy, mergedData)
    );
    await get().refreshAll();
  },

  loadDemoDataset: async () => {
    await withService((s) => s.loadDemoDataset());
    await get().refreshAll();
  },

  clearError: () => set({ errorMessage: null }),
}));

import { useEffect } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useMutation, useQuery } from '@tanstack/react-query';
import { getPulsoService } from '../services';
import { usePulsoStore } from '../state';
import { NotionPageSummary } from '../integrations/notion';

/**
 * Reconcilia los recordatorios locales y dispara sincronización no bloqueante
 * al volver a primer plano (incluyendo recuperación tras reinicio de iOS).
 */
export function useAppLifecycleSync() {
  const settings = usePulsoStore((s) => s.settings);
  const refreshAll = usePulsoStore((s) => s.refreshAll);
  const syncNow = usePulsoStore((s) => s.syncNow);

  useEffect(() => {
    let lastState: AppStateStatus = (AppState.currentState ?? 'active') as AppStateStatus;
    const sub = AppState.addEventListener('change', async (nextState) => {
      if (lastState !== 'active' && nextState === 'active') {
        try {
          const service = await getPulsoService();
          await service.reminders.reconcileSchedule();
          await refreshAll();
          if (settings.autoSyncOnForeground && settings.notionConnected) {
            void syncNow();
          }
        } catch {
          // Nunca interrumpir al usuario si falla en segundo plano
        }
      }
      lastState = nextState;
    });

    return () => sub.remove();
  }, [refreshAll, settings.autoSyncOnForeground, settings.notionConnected, syncNow]);
}

/**
 * Consulta páginas autorizadas de Notion vía TanStack Query (operación remota no bloqueante).
 */
export function useAuthorizedNotionPages(enabled: boolean) {
  return useQuery<NotionPageSummary[]>({
    queryKey: ['notion', 'authorized-pages'],
    enabled,
    staleTime: 60_000,
    retry: 1,
    queryFn: async () => {
      const service = await getPulsoService();
      return service.listAuthorizedNotionPages();
    },
  });
}

export function useNotionSyncMutation() {
  const syncNow = usePulsoStore((s) => s.syncNow);
  return useMutation({
    mutationFn: async () => {
      await syncNow();
    },
  });
}

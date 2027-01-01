import { Activity } from '../models';
import {
  ActivityRepository,
  CategoryRepository,
  ScheduledNotificationRepository,
  SettingsRepository,
} from '../repositories';
import {
  buildRollingNotificationPlan,
  PULSO_SAFE_SCHEDULING_BUDGET,
  RollingNotificationPlan,
} from './calculator';
import {
  NOTIFICATION_ACTIONS,
  NOTIFICATION_CATEGORY_ACTIVITY,
  NOTIFICATION_CATEGORY_DAILY_SUMMARY,
  NotificationDriver,
} from './driver';

export interface NotificationActionHandlers {
  onCompleteActivity: (activityId: string) => Promise<void>;
  onSnoozeActivity: (activityId: string, minutes: number) => Promise<void>;
  onOpenActivity: (activityId: string) => void;
  onOpenDailySummary: () => void;
}

export interface ReconcileResult {
  scheduledCount: number;
  dailySummaryScheduled: boolean;
  plan: RollingNotificationPlan;
}

export class ReminderManager {
  constructor(
    private readonly driver: NotificationDriver,
    private readonly activityRepo: ActivityRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly settingsRepo: SettingsRepository,
    private readonly scheduledRepo: ScheduledNotificationRepository
  ) {}

  async initialize(): Promise<boolean> {
    await this.driver.configureCategories();
    const granted = await this.driver.requestPermissions();
    if (granted) {
      await this.reconcileSchedule();
    }
    return granted;
  }

  /**
   * Reconstruye la programación deslizante respetando el límite real de iOS (<= 60 slots).
   * Se ejecuta al abrir la app, volver a primer plano, tras reiniciar el teléfono
   * o al modificar reglas de recordatorios.
   */
  async reconcileSchedule(
    now: Date = new Date(),
    budget: number = PULSO_SAFE_SCHEDULING_BUDGET
  ): Promise<ReconcileResult> {
    const [activities, categories, settings] = await Promise.all([
      this.activityRepo.findAll(),
      this.categoryRepo.findAll(),
      this.settingsRepo.getSettings(),
    ]);

    const plan = buildRollingNotificationPlan(
      activities,
      categories,
      settings.dailySummary,
      now,
      budget
    );

    // Cancelar programación previa para evitar huérfanas y respetar el límite de iOS
    await this.driver.cancelAll();
    await this.scheduledRepo.clearAll();

    let scheduledCount = 0;

    if (plan.dailySummary) {
      const id = await this.driver.schedule({
        title: plan.dailySummary.title,
        body: plan.dailySummary.body,
        fireAt: plan.dailySummary.fireAt,
        categoryIdentifier: NOTIFICATION_CATEGORY_DAILY_SUMMARY,
        data: {
          kind: 'daily_summary',
          route: '/daily-summary',
        },
      });
      await this.scheduledRepo.save({
        notificationId: id,
        activityId: null,
        kind: 'daily_summary',
        fireAt: plan.dailySummary.fireAt.toISOString(),
      });
      scheduledCount += 1;
    }

    for (const reminder of plan.activityReminders) {
      const id = await this.driver.schedule({
        title: reminder.title,
        body: reminder.body,
        fireAt: reminder.fireAt,
        categoryIdentifier: NOTIFICATION_CATEGORY_ACTIVITY,
        data: {
          kind: 'activity_reminder',
          activityId: reminder.activityId,
          route: `/activity/${reminder.activityId}`,
        },
      });
      await this.scheduledRepo.save({
        notificationId: id,
        activityId: reminder.activityId,
        kind: 'activity_reminder',
        fireAt: reminder.fireAt.toISOString(),
      });
      scheduledCount += 1;
    }

    return {
      scheduledCount,
      dailySummaryScheduled: Boolean(plan.dailySummary),
      plan,
    };
  }

  /**
   * Cancela inmediatamente todas las notificaciones pendientes asociadas a una actividad
   * (por ejemplo, al completarla, cancelarla o eliminarla).
   */
  async cancelActivityReminders(activityId: string): Promise<number> {
    const records = await this.scheduledRepo.findByActivityId(activityId);
    for (const rec of records) {
      await this.driver.cancel(rec.notificationId);
      await this.scheduledRepo.deleteByNotificationId(rec.notificationId);
    }
    return records.length;
  }

  /**
   * Programa un recordatorio puntual de posponer (snooze) sin esperar al ciclo completo.
   */
  async scheduleSnooze(
    activity: Activity,
    minutes: number = 30,
    now: Date = new Date()
  ): Promise<string> {
    const fireAt = new Date(now.getTime() + minutes * 60_000);
    const id = await this.driver.schedule({
      title: `Recordatorio pospuesto · ${activity.title}`,
      body: `Retoma esta actividad (pospuesta ${minutes} min).`,
      fireAt,
      categoryIdentifier: NOTIFICATION_CATEGORY_ACTIVITY,
      data: {
        kind: 'activity_reminder',
        activityId: activity.id,
        snoozed: true,
        route: `/activity/${activity.id}`,
      },
    });

    await this.scheduledRepo.save({
      notificationId: id,
      activityId: activity.id,
      kind: 'activity_reminder',
      fireAt: fireAt.toISOString(),
    });

    return id;
  }

  /**
   * Programa una notificación local de prueba a los pocos segundos para verificar
   * permisos, sonido, banner y acciones rápidas directamente en el dispositivo.
   */
  async scheduleTestNotification(
    delaySeconds: number = 5,
    now: Date = new Date()
  ): Promise<{ id: string; scheduledTotal: number }> {
    const granted = await this.driver.requestPermissions();
    if (!granted) {
      throw new Error(
        'Activa las notificaciones de PULSO en Ajustes de iOS para probar alertas locales.'
      );
    }
    await this.driver.configureCategories();

    const fireAt = new Date(now.getTime() + Math.max(2, delaySeconds) * 1000);
    const id = await this.driver.schedule({
      title: 'PULSO · Prueba de recordatorio local',
      body: 'Tus alertas locales iOS están activas y funcionan sin conexión.',
      fireAt,
      categoryIdentifier: NOTIFICATION_CATEGORY_DAILY_SUMMARY,
      data: {
        kind: 'daily_summary',
        route: '/daily-summary',
      },
    });
    const allIds = await this.driver.getAllScheduledIds();
    return { id, scheduledTotal: allIds.length };
  }

  async getScheduledCount(): Promise<number> {
    const ids = await this.driver.getAllScheduledIds();
    return ids.length;
  }

  async handleActionResponse(
    actionIdentifier: string,
    data: Record<string, unknown>,
    handlers: NotificationActionHandlers
  ): Promise<void> {
    const activityId =
      typeof data.activityId === 'string' ? data.activityId : null;
    const kind = typeof data.kind === 'string' ? data.kind : null;

    if (actionIdentifier === NOTIFICATION_ACTIONS.COMPLETE && activityId) {
      await handlers.onCompleteActivity(activityId);
      return;
    }

    if (actionIdentifier === NOTIFICATION_ACTIONS.SNOOZE_30 && activityId) {
      await handlers.onSnoozeActivity(activityId, 30);
      return;
    }

    if (
      actionIdentifier === NOTIFICATION_ACTIONS.OPEN_DAILY_SUMMARY ||
      kind === 'daily_summary'
    ) {
      handlers.onOpenDailySummary();
      return;
    }

    if (activityId) {
      handlers.onOpenActivity(activityId);
    }
  }
}

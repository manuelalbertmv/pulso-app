import {
  Activity,
  ACTIVITY_PRIORITY_LABELS,
  Category,
  DailySummaryConfig,
  PRIORITY_WEIGHT,
  ScheduledReminderPreview,
} from '../models';
import { addDays, parseLocalDateIso, parseTimeHHMM } from '../utils/date';
import { buildDailySummary, isActiveActivity } from '../utils/summary';

/**
 * iOS impone un límite estricto de 64 notificaciones locales pendientes por app.
 * Reservamos 4 slots de seguridad para snooze inmediato o reprogramación concurrente.
 */
export const IOS_MAX_PENDING_NOTIFICATIONS = 64;
export const PULSO_SAFE_SCHEDULING_BUDGET = 60;

export interface PlannedActivityNotification {
  kind: 'activity_reminder';
  activityId: string;
  activityTitle: string;
  categoryName: string;
  categoryColor: string;
  priority: Activity['priority'];
  fireAt: Date;
  title: string;
  body: string;
}

export interface PlannedDailySummaryNotification {
  kind: 'daily_summary';
  fireAt: Date;
  title: string;
  body: string;
}

export interface RollingNotificationPlan {
  dailySummary: PlannedDailySummaryNotification | null;
  activityReminders: PlannedActivityNotification[];
  totalCount: number;
}

/**
 * Calcula las ocurrencias de notificación de una actividad:
 * 1) Si tiene `scheduledTime` (hora programada), SIEMPRE programa un aviso exacto en `dueDate + scheduledTime`
 *    (o hoy si no tiene fecha límite), incluso si los recordatorios repetitivos están apagados.
 * 2) Si `reminderConfig.enabled` está activo, añade además las repeticiones periódicas dentro de la ventana
 *    (ej. startTime="08:00", endTime="20:00", intervalMinutes=240 → 08:00, 12:00, 16:00, 20:00) hasta completar.
 */
export function computeUpcomingOccurrences(
  activity: Activity,
  now: Date = new Date(),
  horizonDays: number = 7
): Date[] {
  if (!isActiveActivity(activity)) return [];

  const seenMinuteKeys = new Set<number>();
  const occurrences: Date[] = [];

  const addIfFuture = (date: Date) => {
    if (date.getTime() <= now.getTime()) return;
    const minuteKey = Math.floor(date.getTime() / 60_000);
    if (seenMinuteKeys.has(minuteKey)) return;
    seenMinuteKeys.add(minuteKey);
    occurrences.push(date);
  };

  // 1) Aviso exacto por hora programada (`dueDate` + `scheduledTime`)
  if (activity.scheduledTime && /^\d{1,2}:\d{2}$/.test(activity.scheduledTime.trim())) {
    const baseDay = activity.dueDate
      ? parseLocalDateIso(activity.dueDate)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const { hours, minutes } = parseTimeHHMM(activity.scheduledTime.trim());
    const exactDate = new Date(
      baseDay.getFullYear(),
      baseDay.getMonth(),
      baseDay.getDate(),
      hours,
      minutes,
      0,
      0
    );
    const maxExactHorizonMs = Math.max(horizonDays, 30) * 24 * 60 * 60 * 1000;
    if (exactDate.getTime() - now.getTime() <= maxExactHorizonMs) {
      addIfFuture(exactDate);
    }
  }

  // 2) Recordatorios repetitivos persistentes (si están habilitados)
  const cfg = activity.reminderConfig;
  if (cfg.enabled) {
    const intervalMinutes = Math.max(15, Math.floor(cfg.intervalMinutes || 240));
    const { hours: startH, minutes: startM } = parseTimeHHMM(cfg.startTime);
    const { hours: endH, minutes: endM } = parseTimeHHMM(cfg.endTime);

    const startTotalMinutes = startH * 60 + startM;
    const endTotalMinutes = Math.max(startTotalMinutes, endH * 60 + endM);

    const repeatDaySet = new Set(
      cfg.repeatDays.length > 0 ? cfg.repeatDays : [0, 1, 2, 3, 4, 5, 6]
    );

    for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
      const dayDate = addDays(
        new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0),
        dayOffset
      );
      if (!repeatDaySet.has(dayDate.getDay())) continue;

      for (
        let minuteOfDay = startTotalMinutes;
        minuteOfDay <= endTotalMinutes;
        minuteOfDay += intervalMinutes
      ) {
        const h = Math.floor(minuteOfDay / 60);
        const m = minuteOfDay % 60;
        const fireDate = new Date(
          dayDate.getFullYear(),
          dayDate.getMonth(),
          dayDate.getDate(),
          h,
          m,
          0,
          0
        );

        addIfFuture(fireDate);
      }
    }
  }

  occurrences.sort((a, b) => a.getTime() - b.getTime());
  return occurrences;
}

export function computeNextDailySummaryTime(
  timeHHMM: string,
  now: Date = new Date()
): Date {
  const { hours, minutes } = parseTimeHHMM(timeHHMM);
  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    0,
    0
  );
  if (candidate.getTime() <= now.getTime()) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate;
}

/**
 * Construye el plan deslizante respetando el presupuesto seguro de iOS (<= 60 slots).
 * Prioriza:
 *  1) Resumen diario (1 slot reservado si está activo)
 *  2) Próximas ocurrencias cronológicas, desempatando por prioridad (Urgente > Alta > Normal > Baja)
 */
export function buildRollingNotificationPlan(
  activities: Activity[],
  categories: Category[],
  dailySummaryConfig: DailySummaryConfig,
  now: Date = new Date(),
  maxBudget: number = PULSO_SAFE_SCHEDULING_BUDGET
): RollingNotificationPlan {
  const clampedBudget = Math.min(maxBudget, IOS_MAX_PENDING_NOTIFICATIONS);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  let dailySummary: PlannedDailySummaryNotification | null = null;
  let remainingSlots = clampedBudget;

  if (dailySummaryConfig.enabled && remainingSlots > 0) {
    const summary = buildDailySummary(activities, categories, [], now);
    dailySummary = {
      kind: 'daily_summary',
      fireAt: computeNextDailySummaryTime(dailySummaryConfig.time, now),
      title: summary.notificationTitle,
      body: summary.notificationBody,
    };
    remainingSlots -= 1;
  }

  const candidates: PlannedActivityNotification[] = [];

  for (const activity of activities) {
    const occurrences = computeUpcomingOccurrences(activity, now, 7);
    if (occurrences.length === 0) continue;

    const category = categoryMap.get(activity.categoryId);
    const categoryName = category?.name ?? 'General';
    const categoryColor = category?.color ?? '#8B5CF6';
    const effectivePriority =
      activity.reminderConfig.priorityOverride ?? activity.priority;

    for (const fireAt of occurrences) {
      const priorityLabel = ACTIVITY_PRIORITY_LABELS[effectivePriority];
      candidates.push({
        kind: 'activity_reminder',
        activityId: activity.id,
        activityTitle: activity.title,
        categoryName,
        categoryColor,
        priority: effectivePriority,
        fireAt,
        title:
          effectivePriority === 'urgent'
            ? `Urgente · ${activity.title}`
            : activity.title,
        body: `${categoryName} · Prioridad ${priorityLabel}${
          activity.description ? ` — ${activity.description.slice(0, 90)}` : ''
        }`,
      });
    }
  }

  candidates.sort((a, b) => {
    const timeDiff = a.fireAt.getTime() - b.fireAt.getTime();
    if (timeDiff !== 0) return timeDiff;
    return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
  });

  const selectedReminders = candidates.slice(0, remainingSlots);

  return {
    dailySummary,
    activityReminders: selectedReminders,
    totalCount: selectedReminders.length + (dailySummary ? 1 : 0),
  };
}

export function extractUpcomingReminderPreviews(
  activities: Activity[],
  categories: Category[],
  now: Date = new Date(),
  limit: number = 6
): ScheduledReminderPreview[] {
  const plan = buildRollingNotificationPlan(
    activities,
    categories,
    { enabled: false, time: '07:30', includeCategoryBreakdown: false, includeOverdueAlert: false },
    now,
    limit
  );

  return plan.activityReminders.map((r) => ({
    activityId: r.activityId,
    activityTitle: r.activityTitle,
    categoryName: r.categoryName,
    categoryColor: r.categoryColor,
    fireAt: r.fireAt.toISOString(),
    priority: r.priority,
  }));
}

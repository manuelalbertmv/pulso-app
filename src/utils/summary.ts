import {
  Activity,
  Category,
  CategorySummaryItem,
  DailySummary,
  PRIORITY_WEIGHT,
  ScheduledReminderPreview,
  WeeklyDayBucket,
  WeeklySummary,
} from '../models';
import {
  addDays,
  getStartOfWeek,
  getWeekdayShortSpanish,
  isDueToday,
  isOverdue,
  toLocalDateIso,
} from './date';

export function isActiveActivity(activity: Activity): boolean {
  return (
    !activity.deletedAt &&
    activity.status !== 'completed' &&
    activity.status !== 'cancelled'
  );
}

export function buildDailySummary(
  activities: Activity[],
  categories: Category[],
  upcomingReminders: ScheduledReminderPreview[] = [],
  now: Date = new Date()
): DailySummary {
  const dateIso = toLocalDateIso(now);
  const live = activities.filter((a) => !a.deletedAt);
  const active = live.filter(isActiveActivity);

  const completedToday = live.filter(
    (a) =>
      a.status === 'completed' &&
      a.completedAt &&
      toLocalDateIso(new Date(a.completedAt)) === dateIso
  );

  const overdueActivities = active
    .filter((a) => isOverdue(a.dueDate, a.status, now, a.scheduledTime))
    .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);

  const priorityActivities = active
    .filter((a) => a.priority === 'urgent' || a.priority === 'high')
    .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);

  const todayActivities = active
    .filter((a) => isDueToday(a.dueDate, now))
    .sort((a, b) => {
      const timeA = a.scheduledTime ?? '23:59';
      const timeB = b.scheduledTime ?? '23:59';
      return timeA.localeCompare(timeB);
    });

  const byCategory: CategorySummaryItem[] = categories
    .map((cat) => {
      const catLive = live.filter((a) => a.categoryId === cat.id);
      const catActive = catLive.filter(isActiveActivity);
      const catCompleted = catLive.filter((a) => a.status === 'completed');
      const catOverdue = catActive.filter((a) =>
        isOverdue(a.dueDate, a.status, now, a.scheduledTime)
      );
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        color: cat.color,
        icon: cat.icon,
        pendingCount: catActive.length,
        overdueCount: catOverdue.length,
        completedCount: catCompleted.length,
      };
    })
    .sort((a, b) => b.pendingCount - a.pendingCount);

  const totalDenominator = active.length + completedToday.length;
  const completionRate =
    totalDenominator > 0 ? completedToday.length / totalDenominator : 1;

  const { title, body } = formatDailySummaryNotification(
    active.length,
    byCategory,
    priorityActivities.length,
    overdueActivities.length
  );

  return {
    dateIso,
    totalPending: active.length,
    totalCompletedToday: completedToday.length,
    overdueCount: overdueActivities.length,
    highPriorityCount: priorityActivities.length,
    scheduledTodayCount: todayActivities.length,
    completionRate,
    overdueActivities,
    priorityActivities,
    todayActivities,
    byCategory,
    upcomingReminders,
    notificationTitle: title,
    notificationBody: body,
  };
}

export function formatDailySummaryNotification(
  totalPending: number,
  byCategory: CategorySummaryItem[],
  highPriorityCount: number,
  overdueCount: number
): { title: string; body: string } {
  if (totalPending === 0) {
    return {
      title: 'PULSO — Resumen diario',
      body: 'Buenos días. No tienes actividades pendientes por ahora. Excelente día para avanzar en tus objetivos.',
    };
  }

  const lines: string[] = [
    `Buenos días. Hoy tienes ${totalPending} ${
      totalPending === 1 ? 'actividad pendiente' : 'actividades pendientes'
    }:`,
  ];

  const nonEmptyCategories = byCategory.filter((c) => c.pendingCount > 0).slice(0, 5);
  for (const cat of nonEmptyCategories) {
    lines.push(`• ${cat.pendingCount} de ${cat.categoryName.toLowerCase()}`);
  }

  const alerts: string[] = [];
  if (highPriorityCount > 0) {
    alerts.push(
      `${highPriorityCount} ${
        highPriorityCount === 1 ? 'actividad prioritaria' : 'actividades prioritarias'
      }`
    );
  }
  if (overdueCount > 0) {
    alerts.push(`${overdueCount} ${overdueCount === 1 ? 'atrasada' : 'atrasadas'}`);
  }
  if (alerts.length > 0) {
    lines.push(`Tienes ${alerts.join(' y ')}.`);
  }

  return {
    title: 'PULSO — Resumen diario',
    body: lines.join('\n'),
  };
}

export function buildWeeklySummary(
  activities: Activity[],
  categories: Category[],
  now: Date = new Date()
): WeeklySummary {
  const startOfWeek = getStartOfWeek(now);
  const endOfWeek = addDays(startOfWeek, 6);
  const startDateIso = toLocalDateIso(startOfWeek);
  const endDateIso = toLocalDateIso(endOfWeek);

  const live = activities.filter((a) => !a.deletedAt);
  const dailyBuckets: WeeklyDayBucket[] = [];

  for (let i = 0; i < 7; i++) {
    const dayDate = addDays(startOfWeek, i);
    const iso = toLocalDateIso(dayDate);

    const completedCount = live.filter(
      (a) =>
        a.status === 'completed' &&
        a.completedAt &&
        toLocalDateIso(new Date(a.completedAt)) === iso
    ).length;

    const scheduledCount = live.filter((a) => a.dueDate?.slice(0, 10) === iso).length;

    const overdueCount = live.filter(
      (a) =>
        isActiveActivity(a) &&
        a.dueDate?.slice(0, 10) === iso &&
        isOverdue(a.dueDate, a.status, now, a.scheduledTime)
    ).length;

    dailyBuckets.push({
      dateIso: iso,
      dayLabel: getWeekdayShortSpanish(dayDate.getDay()),
      completedCount,
      scheduledCount,
      overdueCount,
    });
  }

  const totalCompleted = dailyBuckets.reduce((acc, d) => acc + d.completedCount, 0);
  const totalPending = live.filter(isActiveActivity).length;
  const totalOverdue = live.filter(
    (a) => isActiveActivity(a) && isOverdue(a.dueDate, a.status, now, a.scheduledTime)
  ).length;

  const byCategory: CategorySummaryItem[] = categories
    .map((cat) => {
      const catLive = live.filter((a) => a.categoryId === cat.id);
      const catActive = catLive.filter(isActiveActivity);
      const catCompleted = catLive.filter(
        (a) =>
          a.status === 'completed' &&
          a.completedAt &&
          toLocalDateIso(new Date(a.completedAt)) >= startDateIso &&
          toLocalDateIso(new Date(a.completedAt)) <= endDateIso
      );
      const catOverdue = catActive.filter((a) =>
        isOverdue(a.dueDate, a.status, now, a.scheduledTime)
      );
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        color: cat.color,
        icon: cat.icon,
        pendingCount: catActive.length,
        overdueCount: catOverdue.length,
        completedCount: catCompleted.length,
      };
    })
    .sort((a, b) => b.pendingCount + b.completedCount - (a.pendingCount + a.completedCount));

  const denominator = totalCompleted + totalPending;
  const completionRate = denominator > 0 ? totalCompleted / denominator : 1;

  return {
    startDateIso,
    endDateIso,
    totalCompleted,
    totalPending,
    totalOverdue,
    completionRate,
    mostActiveCategory: byCategory[0] ?? null,
    dailyBuckets,
    byCategory,
  };
}

import {
  Activity,
  ACTIVITY_PRIORITY_LABELS,
  ACTIVITY_STATUS_LABELS,
  ReminderConfig,
} from '../models';
import { formatDateSpanishShort, isOverdue } from '../utils/date';
import { theme } from '../theme';

export function getPriorityColor(priority: Activity['priority']): string {
  return theme.semantic.priority[priority];
}

export function getPriorityLabel(priority: Activity['priority']): string {
  return ACTIVITY_PRIORITY_LABELS[priority];
}

export function getStatusLabel(status: Activity['status']): string {
  return ACTIVITY_STATUS_LABELS[status];
}

export function formatReminderScheduleLabel(config: ReminderConfig): string | null {
  if (!config.enabled) return null;
  const hours = config.intervalMinutes / 60;
  const intervalLabel =
    config.intervalMinutes < 60
      ? `c/${config.intervalMinutes}m`
      : Number.isInteger(hours)
        ? `c/${hours}h`
        : `c/${hours.toFixed(1)}h`;
  return `${config.startTime}–${config.endTime} · ${intervalLabel}`;
}

export function getActivityDueMeta(
  activity: Activity,
  now: Date = new Date()
): { label: string; isLate: boolean; color: string } {
  const late = isOverdue(activity.dueDate, activity.status, now, activity.scheduledTime);
  if (!activity.dueDate) {
    return {
      label: 'Sin fecha límite',
      isLate: false,
      color: theme.semantic.text.muted,
    };
  }
  const datePart = formatDateSpanishShort(activity.dueDate);
  const timePart = activity.scheduledTime ? ` · ${activity.scheduledTime}` : '';
  return {
    label: `${datePart}${timePart}`,
    isLate: late,
    color: late ? theme.semantic.text.danger : theme.semantic.text.secondary,
  };
}

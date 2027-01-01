import { Activity } from './activity';

export interface CategorySummaryItem {
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  pendingCount: number;
  overdueCount: number;
  completedCount: number;
}

export interface ScheduledReminderPreview {
  activityId: string;
  activityTitle: string;
  categoryName: string;
  categoryColor: string;
  fireAt: string; // ISO
  priority: Activity['priority'];
}

export interface DailySummary {
  dateIso: string; // YYYY-MM-DD
  totalPending: number;
  totalCompletedToday: number;
  overdueCount: number;
  highPriorityCount: number;
  scheduledTodayCount: number;
  completionRate: number; // 0..1
  overdueActivities: Activity[];
  priorityActivities: Activity[];
  todayActivities: Activity[];
  byCategory: CategorySummaryItem[];
  upcomingReminders: ScheduledReminderPreview[];
  notificationTitle: string;
  notificationBody: string;
}

export interface WeeklyDayBucket {
  dateIso: string;
  dayLabel: string;
  completedCount: number;
  scheduledCount: number;
  overdueCount: number;
}

export interface WeeklySummary {
  startDateIso: string;
  endDateIso: string;
  totalCompleted: number;
  totalPending: number;
  totalOverdue: number;
  completionRate: number;
  mostActiveCategory: CategorySummaryItem | null;
  dailyBuckets: WeeklyDayBucket[];
  byCategory: CategorySummaryItem[];
}

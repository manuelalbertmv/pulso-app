export const NOTIFICATION_CATEGORY_ACTIVITY = 'pulso_activity_reminder';
export const NOTIFICATION_CATEGORY_DAILY_SUMMARY = 'pulso_daily_summary';

export const NOTIFICATION_ACTIONS = {
  COMPLETE: 'COMPLETE_ACTIVITY',
  SNOOZE_30: 'SNOOZE_30',
  OPEN_ACTIVITY: 'OPEN_ACTIVITY',
  OPEN_DAILY_SUMMARY: 'OPEN_DAILY_SUMMARY',
} as const;

export interface ScheduleLocalNotificationInput {
  title: string;
  body: string;
  fireAt: Date;
  categoryIdentifier: string;
  data: Record<string, unknown>;
}

export interface ScheduledNativeNotification {
  id: string;
  fireAt: Date;
  title: string;
  body: string;
  categoryIdentifier: string;
  data: Record<string, unknown>;
}

/**
 * Driver de notificaciones desacoplado de la plataforma.
 * En dispositivo real delega a `expo-notifications` (iOS UNUserNotificationCenter).
 * En pruebas automatizadas usa una implementación en memoria verificable.
 */
export interface NotificationDriver {
  requestPermissions(): Promise<boolean>;
  configureCategories(): Promise<void>;
  schedule(input: ScheduleLocalNotificationInput): Promise<string>;
  cancel(notificationId: string): Promise<void>;
  cancelAll(): Promise<void>;
  getAllScheduledIds(): Promise<string[]>;
}

export function createExpoNotificationDriver(): NotificationDriver {
  const isWeb = typeof window !== 'undefined' && typeof document !== 'undefined';

  if (isWeb) {
    const webScheduled = new Map<string, ScheduleLocalNotificationInput>();
    let webSeq = 0;
    return {
      async requestPermissions(): Promise<boolean> {
        return true;
      },
      async configureCategories(): Promise<void> {
        // Las categorías nativas de notificación se registran en iOS/Android
      },
      async schedule(input: ScheduleLocalNotificationInput): Promise<string> {
        webSeq += 1;
        const id = `web_notif_${webSeq}`;
        webScheduled.set(id, input);
        return id;
      },
      async cancel(notificationId: string): Promise<void> {
        webScheduled.delete(notificationId);
      },
      async cancelAll(): Promise<void> {
        webScheduled.clear();
      },
      async getAllScheduledIds(): Promise<string[]> {
        return Array.from(webScheduled.keys());
      },
    };
  }

  return {
    async requestPermissions(): Promise<boolean> {
      const Notifications = await import('expo-notifications');
      const existing = await Notifications.getPermissionsAsync();
      if (existing.status === 'granted') return true;
      const requested = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      return requested.status === 'granted';
    },

    async configureCategories(): Promise<void> {
      const Notifications = await import('expo-notifications');
      const { Platform } = await import('react-native');

      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        }),
      });

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('pulso-reminders', {
          name: 'Recordatorios de PULSO',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 200, 120, 200],
          lightColor: '#8B5CF6',
        });
      }

      await Notifications.setNotificationCategoryAsync(
        NOTIFICATION_CATEGORY_ACTIVITY,
        [
          {
            identifier: NOTIFICATION_ACTIONS.COMPLETE,
            buttonTitle: 'Completar',
            options: { opensAppToForeground: false },
          },
          {
            identifier: NOTIFICATION_ACTIONS.SNOOZE_30,
            buttonTitle: 'Posponer 30 min',
            options: { opensAppToForeground: false },
          },
          {
            identifier: NOTIFICATION_ACTIONS.OPEN_ACTIVITY,
            buttonTitle: 'Abrir actividad',
            options: { opensAppToForeground: true },
          },
        ]
      );

      await Notifications.setNotificationCategoryAsync(
        NOTIFICATION_CATEGORY_DAILY_SUMMARY,
        [
          {
            identifier: NOTIFICATION_ACTIONS.OPEN_DAILY_SUMMARY,
            buttonTitle: 'Abrir resumen',
            options: { opensAppToForeground: true },
          },
        ]
      );
    },

    async schedule(input: ScheduleLocalNotificationInput): Promise<string> {
      const Notifications = await import('expo-notifications');
      const secondsFromNow = Math.max(
        2,
        Math.round((input.fireAt.getTime() - Date.now()) / 1000)
      );

      return Notifications.scheduleNotificationAsync({
        content: {
          title: input.title,
          body: input.body,
          sound: true,
          categoryIdentifier: input.categoryIdentifier,
          data: input.data,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: secondsFromNow,
          repeats: false,
        },
      });
    },

    async cancel(notificationId: string): Promise<void> {
      const Notifications = await import('expo-notifications');
      await Notifications.cancelScheduledNotificationAsync(notificationId);
    },

    async cancelAll(): Promise<void> {
      const Notifications = await import('expo-notifications');
      await Notifications.cancelAllScheduledNotificationsAsync();
    },

    async getAllScheduledIds(): Promise<string[]> {
      const Notifications = await import('expo-notifications');
      const items = await Notifications.getAllScheduledNotificationsAsync();
      return items.map((i) => i.identifier);
    },
  };
}

export type AnimationIntensity = 'full' | 'subtle' | 'reduced';

export interface DailySummaryConfig {
  enabled: boolean;
  /** Hora en formato HH:mm, ej. "07:30" */
  time: string;
  includeCategoryBreakdown: boolean;
  includeOverdueAlert: boolean;
}

export interface AppSettings {
  userName: string;
  animationIntensity: AnimationIntensity;
  glassBlurEnabled: boolean;
  hapticsEnabled: boolean;
  defaultReminderStartTime: string;
  defaultReminderEndTime: string;
  defaultReminderIntervalMinutes: number;
  dailySummary: DailySummaryConfig;
  notionConnected: boolean;
  notionWorkspaceName: string | null;
  notionWorkspaceId: string | null;
  autoSyncOnForeground: boolean;
  oauthProxyUrl: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  userName: 'Manuel',
  animationIntensity: 'full',
  glassBlurEnabled: true,
  hapticsEnabled: true,
  defaultReminderStartTime: '08:00',
  defaultReminderEndTime: '20:00',
  defaultReminderIntervalMinutes: 240,
  dailySummary: {
    enabled: true,
    time: '07:30',
    includeCategoryBreakdown: true,
    includeOverdueAlert: true,
  },
  notionConnected: false,
  notionWorkspaceName: null,
  notionWorkspaceId: null,
  autoSyncOnForeground: true,
  oauthProxyUrl: process.env.EXPO_PUBLIC_OAUTH_PROXY_URL ?? 'https://pulso-oauth.tu-dominio.com',
};

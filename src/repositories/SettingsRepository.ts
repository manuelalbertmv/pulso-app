import { DatabaseAdapter } from '../database';
import { AppSettings, DEFAULT_APP_SETTINGS } from '../models';

interface SettingRow {
  key: string;
  value: string;
  updated_at: string;
}

export class SettingsRepository {
  constructor(private readonly db: DatabaseAdapter) {}

  async getSettings(): Promise<AppSettings> {
    const row = await this.db.getFirstAsync<SettingRow>(
      'SELECT * FROM app_settings WHERE key = ?',
      ['app_settings']
    );
    if (!row) {
      return { ...DEFAULT_APP_SETTINGS };
    }
    try {
      const parsed = JSON.parse(row.value) as Partial<AppSettings>;
      return {
        ...DEFAULT_APP_SETTINGS,
        ...parsed,
        dailySummary: {
          ...DEFAULT_APP_SETTINGS.dailySummary,
          ...(parsed.dailySummary ?? {}),
        },
      };
    } catch {
      return { ...DEFAULT_APP_SETTINGS };
    }
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings();
    const next: AppSettings = {
      ...current,
      ...patch,
      dailySummary: patch.dailySummary
        ? { ...current.dailySummary, ...patch.dailySummary }
        : current.dailySummary,
    };

    const now = new Date().toISOString();
    await this.db.runAsync(
      'INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
      ['app_settings', JSON.stringify(next), now]
    );

    return next;
  }
}

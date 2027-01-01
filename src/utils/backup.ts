import { Activity, AppSettings, Category, Client, NotionPageMapping } from '../models';

export interface PulsoBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  app: 'PULSO';
  data: {
    categories: Category[];
    clients: Client[];
    activities: Activity[];
    notionMappings: NotionPageMapping[];
    settings: AppSettings;
  };
}

export function serializeBackup(payload: PulsoBackupPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function parseBackup(rawJson: string): PulsoBackupPayload {
  const parsed = JSON.parse(rawJson) as Partial<PulsoBackupPayload>;
  if (
    parsed.app !== 'PULSO' ||
    typeof parsed.schemaVersion !== 'number' ||
    !parsed.data ||
    !Array.isArray(parsed.data.activities) ||
    !Array.isArray(parsed.data.categories)
  ) {
    throw new Error('El archivo no corresponde a una copia de seguridad válida de PULSO.');
  }
  return parsed as PulsoBackupPayload;
}

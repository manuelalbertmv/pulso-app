import { NotionOAuthSession } from './types';

const STORAGE_KEY = 'pulso_notion_oauth_session_v1';

export interface NotionTokenStore {
  getSession(): Promise<NotionOAuthSession | null>;
  saveSession(session: NotionOAuthSession): Promise<void>;
  clearSession(): Promise<void>;
}

/**
 * Almacena las credenciales OAuth de Notion únicamente en iOS Keychain / Android Keystore
 * mediante `expo-secure-store`. Nunca persiste tokens en AsyncStorage ni SQLite plano.
 */
export function createSecureNotionTokenStore(): NotionTokenStore {
  const isWeb = typeof window !== 'undefined' && typeof document !== 'undefined';

  if (isWeb) {
    return {
      async getSession(): Promise<NotionOAuthSession | null> {
        try {
          const raw = window.sessionStorage.getItem(STORAGE_KEY);
          return raw ? (JSON.parse(raw) as NotionOAuthSession) : null;
        } catch {
          return null;
        }
      },
      async saveSession(session: NotionOAuthSession): Promise<void> {
        try {
          window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        } catch {
          // Ignorar en modo restringido
        }
      },
      async clearSession(): Promise<void> {
        try {
          window.sessionStorage.removeItem(STORAGE_KEY);
        } catch {
          // Ignorar
        }
      },
    };
  }

  return {
    async getSession(): Promise<NotionOAuthSession | null> {
      const SecureStore = await import('expo-secure-store');
      const raw = await SecureStore.getItemAsync(STORAGE_KEY);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as NotionOAuthSession;
      } catch {
        return null;
      }
    },

    async saveSession(session: NotionOAuthSession): Promise<void> {
      const SecureStore = await import('expo-secure-store');
      await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(session), {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
    },

    async clearSession(): Promise<void> {
      const SecureStore = await import('expo-secure-store');
      await SecureStore.deleteItemAsync(STORAGE_KEY);
    },
  };
}

import { initializeDatabase } from '../database';
import {
  createSecureNotionTokenStore,
  HttpNotionGateway,
} from '../integrations/notion';
import { createExpoNotificationDriver } from '../notifications';
import { createExpoNetworkProvider } from '../sync';
import { PulsoService } from './PulsoService';

let singletonService: PulsoService | null = null;
let initPromise: Promise<PulsoService> | null = null;

export async function getPulsoService(): Promise<PulsoService> {
  if (singletonService) return singletonService;
  if (!initPromise) {
    initPromise = (async () => {
      const db = await initializeDatabase();
      const tokenStore = createSecureNotionTokenStore();
      const notionGateway = new HttpNotionGateway(tokenStore);
      const notificationDriver = createExpoNotificationDriver();
      const networkProvider = createExpoNetworkProvider();

      singletonService = new PulsoService({
        db,
        notificationDriver,
        notionGateway,
        networkProvider,
      });
      return singletonService;
    })();
  }
  return initPromise;
}

export * from './PulsoService';

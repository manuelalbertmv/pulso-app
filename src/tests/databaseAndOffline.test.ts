import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { initializeDatabase, resetDatabaseInstance } from '../database';
import { PulsoService } from '../services';
import { createNodeMemorySqliteAdapter } from './helpers/nodeSqliteAdapter';
import {
  ControllableNetworkProvider,
  InMemoryNotificationDriver,
  InMemoryNotionGateway,
} from './helpers/testDoubles';

describe('PULSO — Base de datos SQLite y operación 100% Offline', () => {
  let service: PulsoService;
  let network: ControllableNetworkProvider;
  let notifDriver: InMemoryNotificationDriver;

  beforeEach(async () => {
    resetDatabaseInstance();
    const db = await initializeDatabase(createNodeMemorySqliteAdapter());
    network = new ControllableNetworkProvider();
    network.online = false; // Forzar entorno completamente SIN conexión
    notifDriver = new InMemoryNotificationDriver();
    const notion = new InMemoryNotionGateway();
    notion.authenticated = false;

    service = new PulsoService({
      db,
      notificationDriver: notifDriver,
      notionGateway: notion,
      networkProvider: network,
    });
  });

  afterEach(() => {
    resetDatabaseInstance();
  });

  it('inicializa las 7 categorías por defecto idempotente y ordenadamente', async () => {
    const categories = await service.listCategoriesWithStats();
    expect(categories).toHaveLength(7);
    expect(categories.map((c) => c.name)).toEqual([
      'Empresa',
      'Clientes',
      'Universidad',
      'Hogar',
      'Proyectos personales',
      'Comandos técnicos',
      'Otros',
    ]);
  });

  it('permite crear, editar, completar, posponer, consultar y eliminar actividades sin internet', async () => {
    const created = await service.createActivity({
      title: 'Revisar arquitectura offline',
      description: 'Validar SQLite local',
      categoryId: 'cat-empresa',
      priority: 'high',
      dueDate: '2026-12-31',
      scheduledTime: '14:00',
    });

    expect(created.id).toBeTruthy();
    expect(created.syncState).toBe('pending');

    const edited = await service.updateActivity(created.id, {
      title: 'Revisar arquitectura offline-first v2',
      priority: 'urgent',
    });
    expect(edited.title).toBe('Revisar arquitectura offline-first v2');
    expect(edited.priority).toBe('urgent');
    expect(edited.localVersion).toBe(2);

    const postponed = await service.postponeActivity(created.id, 45);
    expect(postponed.status).toBe('postponed');

    const completed = await service.completeActivity(created.id);
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).toBeTruthy();

    await service.deleteActivity(created.id);
    const activeList = await service.listActivities();
    expect(activeList.find((a) => a.id === created.id)).toBeUndefined();
  });

  it('gestiona categorías (crear, editar, reordenar y eliminar reasignando a Otros)', async () => {
    const custom = await service.createCategory({
      name: 'Salud',
      color: '#34D399',
      icon: 'fitness-outline',
      description: 'Entrenamiento y consultas',
    });

    const act = await service.createActivity({
      title: 'Control anual',
      categoryId: custom.id,
    });

    await service.updateCategory(custom.id, { name: 'Salud y Bienestar' });
    const allBefore = await service.listCategoriesWithStats();
    expect(allBefore.find((c) => c.id === custom.id)?.name).toBe(
      'Salud y Bienestar'
    );

    // Reordenar poniendo la nueva al inicio
    const reordered = [
      custom.id,
      ...allBefore.filter((c) => c.id !== custom.id).map((c) => c.id),
    ];
    await service.reorderCategories(reordered);
    const afterReorder = await service.listCategoriesWithStats();
    expect(afterReorder[0].id).toBe(custom.id);

    // Eliminar reasignando actividades a cat-otros
    await service.deleteCategory(custom.id);
    const reloadedAct = await service.getActivity(act.id);
    expect(reloadedAct?.categoryId).toBe('cat-otros');
  });

  it('registra clientes y calcula estadísticas de actividades vinculadas', async () => {
    const client = await service.createClient({
      name: 'Carlos Ruiz',
      company: 'InnovaTech',
      email: 'carlos@innovatech.test',
    });

    await service.createActivity({
      title: 'Enviar propuesta final',
      categoryId: 'cat-clientes',
      clientId: client.id,
      dueDate: '2026-12-31',
    });
    const doneAct = await service.createActivity({
      title: 'Reunión inicial',
      categoryId: 'cat-clientes',
      clientId: client.id,
    });
    await service.completeActivity(doneAct.id);

    const clients = await service.listClientsWithStats(new Date('2026-12-31T10:00:00'));
    expect(clients).toHaveLength(1);
    expect(clients[0].pendingCount).toBe(1);
    expect(clients[0].completedCount).toBe(1);
    expect(clients[0].nextActionTitle).toBe('Enviar propuesta final');
  });

  it('exporta y restaura copias de seguridad JSON completas preservando persistencia', async () => {
    await service.createActivity({
      title: 'Actividad persistente',
      categoryId: 'cat-proyectos',
      priority: 'high',
    });

    const backupJson = await service.exportBackupJson();

    // Nueva base de datos limpia simulando reinstalación
    resetDatabaseInstance();
    const freshDb = await initializeDatabase(createNodeMemorySqliteAdapter());
    const restoredService = new PulsoService({
      db: freshDb,
      notificationDriver: new InMemoryNotificationDriver(),
      notionGateway: new InMemoryNotionGateway(),
      networkProvider: network,
    });

    const res = await restoredService.restoreBackupJson(backupJson);
    expect(res.restoredActivities).toBe(1);

    const list = await restoredService.listActivities();
    expect(list[0].title).toBe('Actividad persistente');
  });
});

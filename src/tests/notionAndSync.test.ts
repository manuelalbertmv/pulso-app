import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { initializeDatabase, resetDatabaseInstance } from '../database';
import {
  parseNotionBlocks,
  RawNotionBlock,
  suggestCategoryForNotionPage,
} from '../integrations/notion';
import { PulsoService } from '../services';
import { createNodeMemorySqliteAdapter } from './helpers/nodeSqliteAdapter';
import {
  ControllableNetworkProvider,
  InMemoryNotificationDriver,
  InMemoryNotionGateway,
} from './helpers/testDoubles';

describe('PULSO — Integración Notion, Sync Engine, Recuperación Offline y Conflictos', () => {
  let service: PulsoService;
  let notion: InMemoryNotionGateway;
  let network: ControllableNetworkProvider;

  const PAGE_UNI = {
    id: 'page_uni_001',
    title: 'Universidad',
    url: 'https://notion.so/uni',
    lastEditedTime: '2026-12-30T10:00:00.000Z',
  };

  beforeEach(async () => {
    resetDatabaseInstance();
    const db = await initializeDatabase(createNodeMemorySqliteAdapter());
    notion = new InMemoryNotionGateway();
    network = new ControllableNetworkProvider();

    notion.pages = [PAGE_UNI];
    notion.blocksByPage.set(PAGE_UNI.id, [
      {
        id: 'blk_1',
        type: 'to_do',
        last_edited_time: '2026-12-30T10:00:00.000Z',
        to_do: { rich_text: [{ plain_text: 'Estudiar examen de redes' }], checked: false },
      },
      {
        id: 'blk_2',
        type: 'bulleted_list_item',
        last_edited_time: '2026-12-30T10:00:00.000Z',
        bulleted_list_item: { rich_text: [{ plain_text: '[x] Entregar laboratorio 3' }] },
      },
      {
        id: 'blk_3',
        type: 'numbered_list_item',
        last_edited_time: '2026-12-30T10:00:00.000Z',
        numbered_list_item: { rich_text: [{ plain_text: 'Preparar diapositivas tesis' }] },
      },
      {
        id: 'blk_empty',
        type: 'paragraph',
        last_edited_time: '2026-12-30T10:00:00.000Z',
        paragraph: { rich_text: [{ plain_text: '   ' }] },
      },
    ]);

    service = new PulsoService({
      db,
      notificationDriver: new InMemoryNotificationDriver(),
      notionGateway: notion,
      networkProvider: network,
    });
  });

  afterEach(() => {
    resetDatabaseInstance();
  });

  it('parsea páginas no estructuradas (to_do, viñetas, numeradas, párrafos) y sugiere la categoría correcta', async () => {
    const raw = await notion.listRawPageBlocks(PAGE_UNI.id);
    const parsed = parseNotionBlocks(PAGE_UNI.id, raw);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toMatchObject({ blockType: 'to_do', checked: false });
    expect(parsed[1]).toMatchObject({
      blockType: 'bulleted_list_item',
      title: 'Entregar laboratorio 3',
      checked: true,
    });
    expect(parsed[2]).toMatchObject({ blockType: 'numbered_list_item', checked: false });

    const categories = await service.categories.findAll();
    expect(suggestCategoryForNotionPage('Universidad', categories)).toBe('cat-universidad');
    expect(suggestCategoryForNotionPage('Comandos técnicos', categories)).toBe('cat-comandos');
    expect(suggestCategoryForNotionPage('Proyectos personales', categories)).toBe('cat-proyectos');
    expect(suggestCategoryForNotionPage('Hogar', categories)).toBe('cat-hogar');
    expect(suggestCategoryForNotionPage('Empresa', categories)).toBe('cat-empresa');
  });

  it('importa con vista previa, vincula bloques persistentes y evita duplicados', async () => {
    const preview = await service.previewNotionImport(PAGE_UNI);
    expect(preview).toHaveLength(3);
    expect(preview.every((p) => p.suggestedCategoryId === 'cat-universidad')).toBe(true);

    const first = await service.commitNotionImport(PAGE_UNI, 'cat-universidad', preview);
    expect(first.importedCount).toBe(3);
    expect(first.skippedDuplicates).toBe(0);

    // Reimportar los mismos bloques jamás duplica
    const secondPreview = await service.previewNotionImport(PAGE_UNI);
    const forcedSelection = secondPreview.map((i) => ({ ...i, selected: true }));
    const second = await service.commitNotionImport(
      PAGE_UNI,
      'cat-universidad',
      forcedSelection
    );
    expect(second.importedCount).toBe(0);
    expect(second.skippedDuplicates).toBe(3);
  });

  it('encola cambios sin conexión y sincroniza bidireccionalmente al recuperar red (Push + Pull)', async () => {
    const preview = await service.previewNotionImport(PAGE_UNI);
    await service.commitNotionImport(PAGE_UNI, 'cat-universidad', preview);

    // Desconectar red
    network.online = false;

    const newLocal = await service.createActivity({
      title: 'Investigar algoritmos de consenso',
      categoryId: 'cat-universidad',
    });

    const offlineSync = await service.syncWithNotion();
    expect(offlineSync.status).toBe('offline');
    expect(await service.syncQueue.countPending()).toBe(1);

    // Recuperar red → Push a Notion crea el bloque y guarda notionBlockId
    network.online = true;
    const onlineSync = await service.syncWithNotion();
    expect(onlineSync.pushedCount).toBe(1);
    expect(await service.syncQueue.countPending()).toBe(0);

    const linked = await service.getActivity(newLocal.id);
    expect(linked?.notionBlockId).toBeTruthy();
    expect(linked?.syncState).toBe('synced');

    // Editar en Notion → Pull actualiza PULSO
    const remoteBlocks = notion.blocksByPage.get(PAGE_UNI.id)!;
    const targetBlock = remoteBlocks.find((b) => b.id === linked!.notionBlockId)!;
    targetBlock.to_do!.checked = true;
    targetBlock.last_edited_time = new Date(Date.now() + 5000).toISOString();

    const pullSync = await service.syncWithNotion();
    expect(pullSync.pulledCount).toBe(1);
    expect((await service.getActivity(newLocal.id))?.status).toBe('completed');
  });

  it('detecta conflictos cuando PULSO y Notion cambian antes de sincronizar y permite resolver sin pérdida silenciosa', async () => {
    const preview = await service.previewNotionImport(PAGE_UNI);
    await service.commitNotionImport(PAGE_UNI, 'cat-universidad', preview);

    const activities = await service.listActivities();
    const target = activities.find((a) => a.notionBlockId === 'blk_1')!;

    // 1) Cambio local offline
    network.online = false;
    await service.updateActivity(target.id, {
      title: 'Estudiar examen de redes (versión PULSO)',
    });

    // 2) Cambio simultáneo en Notion
    const remoteBlocks = notion.blocksByPage.get(PAGE_UNI.id) as RawNotionBlock[];
    const remoteBlk = remoteBlocks.find((b) => b.id === 'blk_1')!;
    remoteBlk.to_do!.rich_text = [
      { plain_text: 'Estudiar examen de redes (versión Notion)' },
    ];
    remoteBlk.last_edited_time = new Date(Date.now() + 10_000).toISOString();

    // 3) Al volver conexión, debe detectar conflicto y NO sobrescribir silenciosamente
    network.online = true;
    const syncRes = await service.syncWithNotion();
    expect(syncRes.conflictsDetected).toBe(1);

    const unresolved = await service.conflicts.findUnresolved();
    expect(unresolved).toHaveLength(1);
    expect(unresolved[0].localSnapshot.title).toBe(
      'Estudiar examen de redes (versión PULSO)'
    );
    expect(unresolved[0].remoteSnapshot.title).toBe(
      'Estudiar examen de redes (versión Notion)'
    );

    // 4) Resolver eligiendo fusión personalizada
    const resolved = await service.resolveSyncConflict(unresolved[0].id, 'merge', {
      title: 'Estudiar examen de redes (versión final fusionada)',
    });
    expect(resolved.title).toBe('Estudiar examen de redes (versión final fusionada)');
    expect(await service.conflicts.findUnresolved()).toHaveLength(0);

    // 5) Siguiente sincronización empuja la resolución a Notion limpiamente
    const afterResolve = await service.syncWithNotion();
    expect(afterResolve.pushedCount).toBe(1);
    expect(remoteBlk.to_do!.rich_text[0].plain_text).toBe(
      'Estudiar examen de redes (versión final fusionada)'
    );
  });

  it('conserva intactos los bloques originales de Notion al eliminar una actividad localmente', async () => {
    const preview = await service.previewNotionImport(PAGE_UNI);
    await service.commitNotionImport(PAGE_UNI, 'cat-universidad', preview);

    const target = (await service.listActivities()).find(
      (a) => a.notionBlockId === 'blk_1'
    )!;

    await service.deleteActivity(target.id);
    await service.syncWithNotion();

    const remoteBlocks = notion.blocksByPage.get(PAGE_UNI.id)!;
    expect(remoteBlocks.find((b) => b.id === 'blk_1')).toBeDefined();
  });
});

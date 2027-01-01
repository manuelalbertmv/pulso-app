import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { initializeDatabase, resetDatabaseInstance } from '../database';
import {
  buildRollingNotificationPlan,
  computeUpcomingOccurrences,
  IOS_MAX_PENDING_NOTIFICATIONS,
  NOTIFICATION_ACTIONS,
  PULSO_SAFE_SCHEDULING_BUDGET,
} from '../notifications';
import { PulsoService } from '../services';
import { createNodeMemorySqliteAdapter } from './helpers/nodeSqliteAdapter';
import {
  ControllableNetworkProvider,
  InMemoryNotificationDriver,
  InMemoryNotionGateway,
} from './helpers/testDoubles';

describe('PULSO — Recordatorios Persistentes iOS y Resumen Diario', () => {
  let service: PulsoService;
  let notifDriver: InMemoryNotificationDriver;

  beforeEach(async () => {
    resetDatabaseInstance();
    const db = await initializeDatabase(createNodeMemorySqliteAdapter());
    notifDriver = new InMemoryNotificationDriver();
    const network = new ControllableNetworkProvider();
    network.online = false;

    service = new PulsoService({
      db,
      notificationDriver: notifDriver,
      notionGateway: new InMemoryNotionGateway(),
      networkProvider: network,
    });
  });

  afterEach(() => {
    resetDatabaseInstance();
  });

  it('programa recordatorios repetitivos exactos (08:00, 12:00, 16:00, 20:00) mientras la actividad esté pendiente', async () => {
    const act = await service.createActivity({
      title: 'Revisar proyecto de cliente',
      categoryId: 'cat-clientes',
      priority: 'urgent',
      reminderConfig: {
        enabled: true,
        startTime: '08:00',
        endTime: '20:00',
        intervalMinutes: 240,
        repeatDays: [0, 1, 2, 3, 4, 5, 6],
      },
    });

    const referenceNow = new Date(2026, 11, 31, 7, 0, 0); // 31 dic 07:00 local
    const occurrences = computeUpcomingOccurrences(act, referenceNow, 1);

    expect(occurrences.map((d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)).toEqual([
      '08:00',
      '12:00',
      '16:00',
      '20:00',
    ]);
  });

  it('cancela todas las notificaciones asociadas al completar la actividad', async () => {
    const act = await service.createActivity({
      title: 'Pagar factura de servidor',
      categoryId: 'cat-empresa',
      priority: 'high',
      reminderConfig: {
        enabled: true,
        startTime: '08:00',
        endTime: '20:00',
        intervalMinutes: 120,
        repeatDays: [0, 1, 2, 3, 4, 5, 6],
      },
    });

    const beforeRecords = await service.scheduledNotifications.findByActivityId(act.id);
    expect(beforeRecords.length).toBeGreaterThan(0);

    await service.completeActivity(act.id);

    const afterRecords = await service.scheduledNotifications.findByActivityId(act.id);
    expect(afterRecords).toHaveLength(0);

    const remainingForActivity = Array.from(notifDriver.scheduled.values()).filter(
      (n) => n.data.activityId === act.id
    );
    expect(remainingForActivity).toHaveLength(0);
  });

  it('respeta estrictamente el límite real de iOS (<= 60 slots dentro del máximo de 64) y reserva 1 slot para el resumen diario', async () => {
    // Crear 15 actividades con recordatorios cada hora (generarían > 1000 ocurrencias en 7 días)
    for (let i = 0; i < 15; i++) {
      await service.createActivity({
        title: `Actividad intensiva ${i + 1}`,
        categoryId: 'cat-empresa',
        priority: i === 0 ? 'urgent' : 'normal',
        reminderConfig: {
          enabled: true,
          startTime: '08:00',
          endTime: '20:00',
          intervalMinutes: 60,
          repeatDays: [0, 1, 2, 3, 4, 5, 6],
        },
      });
    }

    const activities = await service.listActivities();
    const categories = await service.categories.findAll();
    const settings = await service.getSettings();

    const plan = buildRollingNotificationPlan(
      activities,
      categories,
      settings.dailySummary,
      new Date(2026, 11, 31, 6, 0, 0)
    );

    expect(plan.totalCount).toBeLessThanOrEqual(PULSO_SAFE_SCHEDULING_BUDGET);
    expect(plan.totalCount).toBeLessThanOrEqual(IOS_MAX_PENDING_NOTIFICATIONS);
    expect(plan.dailySummary).not.toBeNull();
    // La primera ocurrencia a las 08:00 debe priorizar la actividad urgente
    expect(plan.activityReminders[0].priority).toBe('urgent');
  });

  it('genera el texto del resumen diario con desglose por categoría, prioritarias y atrasadas', async () => {
    const now = new Date(2026, 11, 31, 7, 0, 0);

    await service.createActivity({
      title: 'Entrega atrasada',
      categoryId: 'cat-universidad',
      priority: 'urgent',
      dueDate: '2026-12-30',
    });
    await service.createActivity({
      title: 'Reunión empresa',
      categoryId: 'cat-empresa',
      priority: 'high',
      dueDate: '2026-12-31',
    });
    await service.createActivity({
      title: 'Llamada cliente',
      categoryId: 'cat-clientes',
      priority: 'normal',
      dueDate: '2026-12-31',
    });

    const summary = await service.getDailySummary(now);
    expect(summary.totalPending).toBe(3);
    expect(summary.overdueCount).toBe(1);
    expect(summary.highPriorityCount).toBe(2);
    expect(summary.notificationBody).toContain('Hoy tienes 3 actividades pendientes');
    expect(summary.notificationBody).toContain('2 actividades prioritarias');
    expect(summary.notificationBody).toContain('1 atrasada');
  });

  it('procesa acciones rápidas de notificación (Completar y Posponer)', async () => {
    const act = await service.createActivity({
      title: 'Revisar logs de respaldo',
      categoryId: 'cat-comandos',
      priority: 'high',
    });

    let completedTriggered = false;
    let openedSummary = false;

    await service.reminders.handleActionResponse(
      NOTIFICATION_ACTIONS.COMPLETE,
      { activityId: act.id },
      {
        onCompleteActivity: async (id) => {
          await service.completeActivity(id);
          completedTriggered = true;
        },
        onSnoozeActivity: async () => {},
        onOpenActivity: () => {},
        onOpenDailySummary: () => {
          openedSummary = true;
        },
      }
    );

    expect(completedTriggered).toBe(true);
    expect((await service.getActivity(act.id))?.status).toBe('completed');

    await service.reminders.handleActionResponse(
      NOTIFICATION_ACTIONS.OPEN_DAILY_SUMMARY,
      { kind: 'daily_summary' },
      {
        onCompleteActivity: async () => {},
        onSnoozeActivity: async () => {},
        onOpenActivity: () => {},
        onOpenDailySummary: () => {
          openedSummary = true;
        },
      }
    );
    expect(openedSummary).toBe(true);
  });

  it('cuenta actividades completadas usando la fecha local (incluso cuando UTC ya cambió al día siguiente)', async () => {
    const localEvening = new Date(2026, 11, 31, 22, 30, 0); // 31 dic 22:30 hora local
    const act = await service.createActivity({
      title: 'Completada tarde en la noche',
      categoryId: 'cat-empresa',
      dueDate: '2026-12-31',
    });

    await service.activities.update(act.id, {
      status: 'completed',
      completedAt: localEvening.toISOString(),
    });

    const daily = await service.getDailySummary(localEvening);
    expect(daily.totalCompletedToday).toBe(1);
    expect(daily.completionRate).toBe(1);

    const weekly = await service.getWeeklySummary(localEvening);
    const dec31Bucket = weekly.dailyBuckets.find((b) => b.dateIso === '2026-12-31');
    expect(dec31Bucket?.completedCount).toBe(1);
  });

  it('programa una notificación puntual exacta cuando se define fecha y hora programada aunque los recordatorios repetitivos estén apagados', async () => {
    const act = await service.createActivity({
      title: 'Llamada importante',
      categoryId: 'cat-clientes',
      priority: 'high',
      dueDate: '2027-01-01',
      scheduledTime: '14:30',
      reminderConfig: {
        enabled: false,
        startTime: '08:00',
        endTime: '20:00',
        intervalMinutes: 240,
        repeatDays: [0, 1, 2, 3, 4, 5, 6],
      },
    });

    const referenceNow = new Date(2027, 0, 1, 13, 0, 0); // 1 ene 13:00 local
    const occurrences = computeUpcomingOccurrences(act, referenceNow, 1);

    expect(occurrences).toHaveLength(1);
    expect(occurrences[0].getHours()).toBe(14);
    expect(occurrences[0].getMinutes()).toBe(30);
  });

  it('combina y deduplica la hora programada exacta con los recordatorios persistentes sin duplicar horarios', async () => {
    const act = await service.createActivity({
      title: 'Entrega de propuesta',
      categoryId: 'cat-empresa',
      priority: 'urgent',
      dueDate: '2027-01-01',
      scheduledTime: '13:30',
      reminderConfig: {
        enabled: true,
        startTime: '08:00',
        endTime: '20:00',
        intervalMinutes: 240,
        repeatDays: [0, 1, 2, 3, 4, 5, 6],
      },
    });

    const referenceNow = new Date(2027, 0, 1, 11, 0, 0); // 1 ene 11:00 local
    const occurrences = computeUpcomingOccurrences(act, referenceNow, 1);

    expect(
      occurrences.map(
        (d) =>
          `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      )
    ).toEqual(['12:00', '13:30', '16:00', '20:00']);
  });
});

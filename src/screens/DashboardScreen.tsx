import React, { useMemo } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { FluidEntrance, FluidPressable } from '../animations';
import {
  ActivityCard,
  GlassButton,
  ObsidianBackdrop,
  ObsidianGlassCard,
  ProgressRing,
  SyncStatusPill,
} from '../components';
import { ROUTES } from '../navigation';
import { usePulsoStore } from '../state';
import { theme } from '../theme';
import {
  formatDateSpanishLong,
  formatIsoTimeLocal,
  getSpanishGreeting,
} from '../utils';

export function DashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const {
    activities,
    categories,
    dailySummary,
    settings,
    syncStatus,
    pendingSyncCount,
    unresolvedConflicts,
    isLoading,
    refreshAll,
    syncNow,
    toggleCompleteActivity,
    postponeActivity,
    setFilter,
  } = usePulsoStore();

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const greeting = getSpanishGreeting();
  const dateLabel = formatDateSpanishLong();

  const priorityOrOverdue = useMemo(() => {
    if (!dailySummary) return [];
    const seen = new Set<string>();
    const combined = [
      ...dailySummary.overdueActivities,
      ...dailySummary.priorityActivities,
    ].filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    return combined.slice(0, 4);
  }, [dailySummary]);

  const upcomingActivities = useMemo(() => {
    if (!dailySummary) return [];
    if (dailySummary.todayActivities.length > 0) {
      return dailySummary.todayActivities.slice(0, 4);
    }
    return activities
      .filter((a) => a.status !== 'completed' && a.status !== 'cancelled')
      .slice(0, 4);
  }, [activities, dailySummary]);

  const handleSyncPress = () => {
    if (unresolvedConflicts.length > 0) {
      router.push(ROUTES.CONFLICT_RESOLVER);
      return;
    }
    void syncNow();
  };

  return (
    <ObsidianBackdrop>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 128,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => {
              void refreshAll();
            }}
            tintColor={theme.semantic.accent.highlight}
          />
        }
      >
        {/* Cabecera */}
        <FluidEntrance index={0} distance={10}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={styles.dateText}>{dateLabel}</Text>
              <Text style={styles.greetingText}>
                {greeting}, {settings.userName || 'PULSO'}
              </Text>
            </View>
            <SyncStatusPill
              status={syncStatus}
              pendingCount={pendingSyncCount}
              conflictCount={unresolvedConflicts.length}
              onPress={handleSyncPress}
            />
          </View>
        </FluidEntrance>

        {/* Alerta de conflictos de Notion si existen */}
        {unresolvedConflicts.length > 0 ? (
          <Pressable
            onPress={() => router.push(ROUTES.CONFLICT_RESOLVER)}
            style={styles.conflictBannerWrap}
          >
            <ObsidianGlassCard variant="elevated" active padding={14}>
              <View style={styles.conflictRow}>
                <Ionicons
                  name="git-compare-outline"
                  size={20}
                  color={theme.semantic.accent.highlight}
                />
                <View style={styles.conflictCopy}>
                  <Text style={styles.conflictTitle}>
                    {unresolvedConflicts.length}{' '}
                    {unresolvedConflicts.length === 1
                      ? 'conflicto con Notion pendiente'
                      : 'conflictos con Notion pendientes'}
                  </Text>
                  <Text style={styles.conflictSub}>
                    Revisa ambas versiones antes de sincronizar. Ningún dato fue sobrescrito.
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={theme.semantic.text.secondary}
                />
              </View>
            </ObsidianGlassCard>
          </Pressable>
        ) : null}

        {/* Tarjeta Hero Obsidian Glass */}
        <FluidEntrance index={1} distance={16}>
          <ObsidianGlassCard variant="hero" pulseBorder style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroCopy}>
              <Text style={styles.heroSubtitle}>Pulso del día</Text>
              <Text style={styles.heroCount}>
                {dailySummary?.totalPending ?? 0}
                <Text style={styles.heroCountLabel}>
                  {(dailySummary?.totalPending ?? 0) === 1
                    ? ' pendiente'
                    : ' pendientes'}
                </Text>
              </Text>
              <Text style={styles.heroMeta}>
                {dailySummary?.scheduledTodayCount ?? 0} para hoy ·{' '}
                {dailySummary?.totalCompletedToday ?? 0}{' '}
                {(dailySummary?.totalCompletedToday ?? 0) === 1
                  ? 'completada'
                  : 'completadas'}
              </Text>
            </View>
            <ProgressRing
              progress={dailySummary?.completionRate ?? 1}
              size={84}
              strokeWidth={7}
              label="Hoy"
            />
          </View>

          <View style={styles.heroMetricsGrid}>
            <View style={styles.metricCell}>
              <Text style={styles.metricValue}>
                {dailySummary?.highPriorityCount ?? 0}
              </Text>
              <Text style={styles.metricLabel}>Prioritarias</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricCell}>
              <Text
                style={[
                  styles.metricValue,
                  (dailySummary?.overdueCount ?? 0) > 0 && {
                    color: theme.semantic.text.danger,
                  },
                ]}
              >
                {dailySummary?.overdueCount ?? 0}
              </Text>
              <Text style={styles.metricLabel}>Atrasadas</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricCell}>
              <Text style={styles.metricValue}>
                {dailySummary?.upcomingReminders.length ?? 0}
              </Text>
              <Text style={styles.metricLabel}>Recordatorios</Text>
            </View>
          </View>

          <View style={styles.heroActions}>
            <GlassButton
              label="Nueva actividad"
              icon="add"
              compact
              onPress={() => router.push(ROUTES.ACTIVITY_EDITOR)}
              style={styles.heroActionFlex}
            />
            <GlassButton
              label="Resumen"
              variant="secondary"
              icon="stats-chart-outline"
              compact
              onPress={() => router.push(ROUTES.DAILY_SUMMARY)}
              style={styles.heroActionSecondary}
            />
          </View>
          </ObsidianGlassCard>
        </FluidEntrance>

        {/* Prioritarias y Atrasadas */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Enfoque prioritario</Text>
          <Pressable
            onPress={() => {
              setFilter({ status: 'active', priority: 'urgent', categoryId: null });
              router.push(ROUTES.TABS_ACTIVITIES);
            }}
            hitSlop={8}
          >
            <Text style={styles.sectionLink}>Ver todas</Text>
          </Pressable>
        </View>

        {priorityOrOverdue.length === 0 ? (
          <ObsidianGlassCard variant="subtle" padding={16} style={styles.emptyCard}>
            <View style={styles.emptyRow}>
              <Ionicons
                name="shield-checkmark-outline"
                size={22}
                color={theme.semantic.text.success}
              />
              <View style={styles.emptyTextCol}>
                <Text style={styles.emptyTitle}>Sin urgencias ni atrasos</Text>
                <Text style={styles.emptyDesc}>
                  Crea una actividad o importa tus páginas de Notion para comenzar.
                </Text>
              </View>
            </View>
          </ObsidianGlassCard>
        ) : (
          priorityOrOverdue.map((item) => (
            <ActivityCard
              key={item.id}
              activity={item}
              category={categoryMap.get(item.categoryId)}
              onPress={(act) =>
                router.push({
                  pathname: ROUTES.ACTIVITY_EDITOR,
                  params: { id: act.id },
                })
              }
              onToggleComplete={(id) => {
                void toggleCompleteActivity(id);
              }}
              onPostpone={(id) => {
                void postponeActivity(id, 30);
              }}
            />
          ))
        )}

        {/* Categorías */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Categorías</Text>
          <Pressable
            onPress={() => router.push(ROUTES.CATEGORY_MANAGER)}
            hitSlop={8}
          >
            <Text style={styles.sectionLink}>Gestionar</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoriesFullBleed}
          contentContainerStyle={styles.categoriesScroll}
        >
          {categories.map((cat, idx) => (
            <FluidEntrance key={cat.id} index={idx + 2} distance={12}>
              <FluidPressable
                onPress={() => {
                  setFilter({ categoryId: cat.id, status: 'active', priority: null });
                  router.push(ROUTES.TABS_ACTIVITIES);
                }}
                scaleTo={0.96}
                haptic="selection"
                style={styles.categoryTileWrap}
              >
                <ObsidianGlassCard variant="default" padding={14} style={styles.categoryTile}>
                  <View style={styles.categoryTop}>
                    <View
                      style={[
                        styles.categoryIconBox,
                        { backgroundColor: `${cat.color}26`, borderColor: `${cat.color}55` },
                      ]}
                    >
                      <Ionicons
                        name={cat.icon as keyof typeof Ionicons.glyphMap}
                        size={18}
                        color={cat.color}
                      />
                    </View>
                    <Text style={styles.categoryCount}>{cat.pendingCount}</Text>
                  </View>
                  <Text style={styles.categoryName} numberOfLines={1}>
                    {cat.name}
                  </Text>
                  <Text style={styles.categoryStats} numberOfLines={1}>
                    {cat.overdueCount > 0
                      ? `${cat.overdueCount} atrasadas`
                      : `${cat.completedCount} hechas`}
                  </Text>
                </ObsidianGlassCard>
              </FluidPressable>
            </FluidEntrance>
          ))}
        </ScrollView>

        {/* Próximos recordatorios persistentes */}
        {dailySummary && dailySummary.upcomingReminders.length > 0 ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Próximos recordatorios</Text>
              <Text style={styles.sectionMuted}>Locales iOS</Text>
            </View>
            <ObsidianGlassCard variant="default" padding={14} style={styles.remindersCard}>
              {dailySummary.upcomingReminders.slice(0, 4).map((rem, idx) => (
                <Pressable
                  key={`${rem.activityId}-${rem.fireAt}-${idx}`}
                  onPress={() =>
                    router.push({
                      pathname: ROUTES.ACTIVITY_EDITOR,
                      params: { id: rem.activityId },
                    })
                  }
                  style={[
                    styles.reminderRow,
                    idx > 0 && styles.reminderRowBorder,
                  ]}
                >
                  <View style={styles.reminderTimeBox}>
                    <Text style={styles.reminderTime}>
                      {formatIsoTimeLocal(rem.fireAt)}
                    </Text>
                  </View>
                  <View style={styles.reminderBody}>
                    <Text style={styles.reminderTitle} numberOfLines={1}>
                      {rem.activityTitle}
                    </Text>
                    <Text style={styles.reminderCat}>{rem.categoryName}</Text>
                  </View>
                  <Ionicons
                    name="notifications-outline"
                    size={16}
                    color={theme.semantic.accent.highlight}
                  />
                </Pressable>
              ))}
            </ObsidianGlassCard>
          </>
        ) : null}

        {/* Próximas actividades */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {dailySummary && dailySummary.todayActivities.length > 0
              ? 'Programadas para hoy'
              : 'Próximas actividades'}
          </Text>
          <Pressable
            onPress={() => {
              setFilter({ status: 'active', categoryId: null, priority: null });
              router.push(ROUTES.TABS_ACTIVITIES);
            }}
            hitSlop={8}
          >
            <Text style={styles.sectionLink}>Listado</Text>
          </Pressable>
        </View>

        {upcomingActivities.length === 0 ? (
          <ObsidianGlassCard variant="subtle" padding={18}>
            <Text style={styles.emptyTitle}>Tu jornada está despejada</Text>
            <Text style={styles.emptyDesc}>
              Añade una nueva actividad o sincroniza tus páginas de Notion desde Ajustes.
            </Text>
          </ObsidianGlassCard>
        ) : (
          upcomingActivities.map((item) => (
            <ActivityCard
              key={item.id}
              activity={item}
              category={categoryMap.get(item.categoryId)}
              onPress={(act) =>
                router.push({
                  pathname: ROUTES.ACTIVITY_EDITOR,
                  params: { id: act.id },
                })
              }
              onToggleComplete={(id) => {
                void toggleCompleteActivity(id);
              }}
              onPostpone={(id) => {
                void postponeActivity(id, 30);
              }}
            />
          ))
        )}
      </ScrollView>
    </ObsidianBackdrop>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
    gap: 10,
  },
  headerLeft: {
    flex: 1,
  },
  dateText: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.accent,
    marginBottom: 2,
  },
  greetingText: {
    ...theme.semantic.typography.title1,
    color: theme.semantic.text.primary,
  },
  conflictBannerWrap: {
    marginBottom: 14,
  },
  conflictRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  conflictCopy: {
    flex: 1,
  },
  conflictTitle: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
  },
  conflictSub: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 2,
  },
  heroCard: {
    marginBottom: 22,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  heroCopy: {
    flex: 1,
  },
  heroSubtitle: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.accent,
    marginBottom: 4,
  },
  heroCount: {
    ...theme.semantic.typography.metricLarge,
    color: theme.semantic.text.primary,
  },
  heroCountLabel: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.secondary,
    fontWeight: '500',
  },
  heroMeta: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 5,
  },
  heroMetricsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(9, 9, 13, 0.44)',
    borderWidth: 1,
    borderColor: 'rgba(196, 167, 255, 0.12)',
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(196, 167, 255, 0.14)',
  },
  metricValue: {
    ...theme.semantic.typography.metricMedium,
    color: theme.semantic.text.primary,
  },
  metricLabel: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.secondary,
    marginTop: 2,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  heroActionFlex: {
    flex: 1.35,
  },
  heroActionSecondary: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 11,
  },
  sectionTitle: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.primary,
  },
  sectionLink: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.accent,
  },
  sectionMuted: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.muted,
  },
  emptyCard: {
    marginBottom: 6,
  },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  emptyTextCol: {
    flex: 1,
  },
  emptyTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
  },
  emptyDesc: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 3,
  },
  categoriesFullBleed: {
    marginHorizontal: -18,
  },
  categoriesScroll: {
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 4,
  },
  categoryTileWrap: {
    width: 148,
  },
  categoryTile: {
    width: '100%',
  },
  categoryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  categoryIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryCount: {
    ...theme.semantic.typography.metricMedium,
    color: theme.semantic.text.primary,
  },
  categoryName: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
  },
  categoryStats: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 3,
  },
  remindersCard: {
    marginBottom: 6,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    gap: 12,
  },
  reminderRowBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(196, 167, 255, 0.10)',
  },
  reminderTimeBox: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(139, 92, 246, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.34)',
  },
  reminderTime: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.accent.highlight,
    fontVariant: ['tabular-nums'],
  },
  reminderBody: {
    flex: 1,
  },
  reminderTitle: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
  },
  reminderCat: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
  },
});

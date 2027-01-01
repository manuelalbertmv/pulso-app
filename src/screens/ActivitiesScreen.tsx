import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  Activity,
  ACTIVITY_PRIORITY_LABELS,
  ActivityPriority,
  ActivityStatus,
  PRIORITY_WEIGHT,
} from '../models';
import {
  ActivityCard,
  GlassButton,
  GlassChip,
  GlassInput,
  ObsidianBackdrop,
  ObsidianGlassCard,
} from '../components';
import { ROUTES } from '../navigation';
import { useFeedbackStore, usePulsoStore } from '../state';
import { theme } from '../theme';
import { toLocalDateIso } from '../utils';

const STATUS_OPTIONS: Array<{ value: ActivityStatus | 'active' | null; label: string }> = [
  { value: 'active', label: 'Activas' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'in_progress', label: 'En progreso' },
  { value: 'postponed', label: 'Pospuestas' },
  { value: 'completed', label: 'Completadas' },
  { value: null, label: 'Todas' },
];

const PRIORITY_OPTIONS: Array<{ value: ActivityPriority | null; label: string }> = [
  { value: null, label: 'Cualquier prioridad' },
  { value: 'urgent', label: ACTIVITY_PRIORITY_LABELS.urgent },
  { value: 'high', label: ACTIVITY_PRIORITY_LABELS.high },
  { value: 'normal', label: ACTIVITY_PRIORITY_LABELS.normal },
  { value: 'low', label: ACTIVITY_PRIORITY_LABELS.low },
];

const SORT_OPTIONS: Array<{
  value: 'dueDate' | 'priority' | 'updatedAt' | 'title';
  label: string;
}> = [
  { value: 'dueDate', label: 'Fecha' },
  { value: 'priority', label: 'Prioridad' },
  { value: 'updatedAt', label: 'Recientes' },
  { value: 'title', label: 'A–Z' },
];

export function ActivitiesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [quickTitle, setQuickTitle] = useState('');

  const {
    activities,
    categories,
    activeFilter,
    setFilter,
    resetFilter,
    createActivity,
    toggleCompleteActivity,
    postponeActivity,
  } = usePulsoStore();

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filteredActivities = useMemo(() => {
    const query = (activeFilter.search ?? '').trim().toLowerCase();
    const list = activities.filter((item) => {
      if (activeFilter.categoryId && item.categoryId !== activeFilter.categoryId) {
        return false;
      }
      if (activeFilter.priority && item.priority !== activeFilter.priority) {
        return false;
      }
      if (activeFilter.status === 'active') {
        if (item.status === 'completed' || item.status === 'cancelled') return false;
      } else if (activeFilter.status) {
        if (item.status !== activeFilter.status) return false;
      }
      if (query) {
        const hay = `${item.title} ${item.description} ${item.projectName ?? ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const sortBy = activeFilter.sortBy ?? 'dueDate';
    list.sort((a, b) => {
      if (sortBy === 'priority') {
        return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      }
      if (sortBy === 'updatedAt') {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title, 'es');
      }
      const dA = a.dueDate ?? '9999-12-31';
      const dB = b.dueDate ?? '9999-12-31';
      const cmp = dA.localeCompare(dB);
      if (cmp !== 0) return cmp;
      return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    });

    return list;
  }, [activities, activeFilter]);

  const showToast = useFeedbackStore((s) => s.showToast);

  const handleQuickAdd = async () => {
    const clean = quickTitle.trim();
    if (!clean) return;
    await createActivity({
      title: clean,
      categoryId: activeFilter.categoryId ?? categories[0]?.id ?? 'cat-otros',
      priority: activeFilter.priority ?? 'normal',
      dueDate: toLocalDateIso(),
    });
    setQuickTitle('');
    showToast('Actividad creada para hoy', 'success');
  };

  const renderItem = useCallback(
    ({ item }: { item: Activity }) => (
      <ActivityCard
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
    ),
    [categoryMap, postponeActivity, router, toggleCompleteActivity]
  );

  const hasCustomFilter = Boolean(
    activeFilter.categoryId ||
      activeFilter.priority ||
      activeFilter.search ||
      activeFilter.status !== 'active'
  );

  return (
    <ObsidianBackdrop>
      <FlatList
        data={filteredActivities}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 128,
          },
        ]}
        ListHeaderComponent={
          <View style={styles.headerContainer}>
            <View style={styles.titleRow}>
              <View>
                <Text style={styles.title}>Actividades</Text>
                <Text style={styles.subtitle}>
                  {filteredActivities.length}{' '}
                  {filteredActivities.length === 1 ? 'resultado' : 'resultados'}
                </Text>
              </View>
              <GlassButton
                label="Nueva"
                icon="add"
                compact
                onPress={() =>
                  router.push({
                    pathname: ROUTES.ACTIVITY_EDITOR,
                    params: activeFilter.categoryId
                      ? { categoryId: activeFilter.categoryId }
                      : undefined,
                  })
                }
              />
            </View>

            {/* Creación rápida offline (una sola superficie Obsidian Glass sin doble borde) */}
            <ObsidianGlassCard variant="elevated" padding={8} style={styles.quickCard}>
              <View style={styles.quickRow}>
                <Ionicons
                  name="flash-outline"
                  size={18}
                  color={theme.semantic.accent.highlight}
                  style={styles.quickIcon}
                />
                <TextInput
                  value={quickTitle}
                  onChangeText={setQuickTitle}
                  placeholder="Añadir actividad rápida para hoy..."
                  placeholderTextColor={theme.semantic.text.muted}
                  selectionColor={theme.semantic.accent.primary}
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    void handleQuickAdd();
                  }}
                  style={styles.quickTextInput}
                />
                <Pressable
                  onPress={() => {
                    void handleQuickAdd();
                  }}
                  disabled={!quickTitle.trim()}
                  accessibilityRole="button"
                  accessibilityLabel="Crear actividad rápida"
                  style={[
                    styles.quickAddBtn,
                    !quickTitle.trim() && styles.quickAddBtnDisabled,
                  ]}
                >
                  <Ionicons
                    name="arrow-up"
                    size={19}
                    color={theme.semantic.text.primary}
                  />
                </Pressable>
              </View>
            </ObsidianGlassCard>

            {/* Buscador */}
            <GlassInput
              value={activeFilter.search ?? ''}
              onChangeText={(text) => setFilter({ search: text })}
              placeholder="Buscar por título, descripción o proyecto..."
              leftIcon="search-outline"
              containerStyle={styles.searchWrap}
            />

            {/* Categorías (scroll de borde a borde sin recorte interno) */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.fullBleedScroll}
              contentContainerStyle={styles.chipsRow}
            >
              <GlassChip
                label="Todas"
                selected={!activeFilter.categoryId}
                onPress={() => setFilter({ categoryId: null })}
              />
              {categories.map((cat) => (
                <GlassChip
                  key={cat.id}
                  label={cat.name}
                  color={cat.color}
                  badgeCount={cat.pendingCount}
                  selected={activeFilter.categoryId === cat.id}
                  onPress={() =>
                    setFilter({
                      categoryId:
                        activeFilter.categoryId === cat.id ? null : cat.id,
                    })
                  }
                />
              ))}
            </ScrollView>

            {/* Estado */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.fullBleedScroll}
              contentContainerStyle={styles.chipsRow}
            >
              {STATUS_OPTIONS.map((opt) => (
                <GlassChip
                  key={String(opt.value)}
                  label={opt.label}
                  selected={activeFilter.status === opt.value}
                  onPress={() => setFilter({ status: opt.value })}
                />
              ))}
            </ScrollView>

            {/* Prioridad + Ordenamiento */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.fullBleedScroll}
              contentContainerStyle={styles.chipsRow}
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <GlassChip
                  key={String(opt.value)}
                  label={opt.label}
                  selected={activeFilter.priority === opt.value}
                  onPress={() => setFilter({ priority: opt.value })}
                />
              ))}
            </ScrollView>

            <View style={styles.sortBar}>
              <Text style={styles.sortLabel}>Ordenar:</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.sortChips}
              >
                {SORT_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => setFilter({ sortBy: opt.value })}
                    style={[
                      styles.sortPill,
                      activeFilter.sortBy === opt.value && styles.sortPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.sortPillText,
                        activeFilter.sortBy === opt.value &&
                          styles.sortPillTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              {hasCustomFilter ? (
                <Pressable onPress={resetFilter} hitSlop={8}>
                  <Text style={styles.clearLink}>Limpiar</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          <ObsidianGlassCard variant="subtle" padding={22} style={styles.emptyCard}>
            <Ionicons
              name="sparkles-outline"
              size={28}
              color={theme.semantic.accent.highlight}
              style={styles.emptyIcon}
            />
            <Text style={styles.emptyTitle}>No hay actividades en esta vista</Text>
            <Text style={styles.emptyDesc}>
              Ajusta los filtros o escribe arriba para crear una actividad local de inmediato.
            </Text>
          </ObsidianGlassCard>
        }
      />
    </ObsidianBackdrop>
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingHorizontal: 18,
  },
  headerContainer: {
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    ...theme.semantic.typography.title1,
    color: theme.semantic.text.primary,
  },
  subtitle: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 2,
  },
  quickCard: {
    marginBottom: 10,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickIcon: {
    marginLeft: 6,
  },
  quickTextInput: {
    flex: 1,
    minHeight: 42,
    ...theme.semantic.typography.body,
    color: theme.semantic.text.primary,
    paddingHorizontal: 4,
  },
  quickAddBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.semantic.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAddBtnDisabled: {
    opacity: 0.4,
  },
  searchWrap: {
    marginBottom: 10,
  },
  fullBleedScroll: {
    marginHorizontal: -18,
  },
  chipsRow: {
    gap: 8,
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  sortBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    marginBottom: 6,
  },
  sortLabel: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.muted,
  },
  sortChips: {
    gap: 6,
  },
  sortPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  sortPillActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.25)',
    borderWidth: 1,
    borderColor: theme.semantic.border.luminous,
  },
  sortPillText: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
  },
  sortPillTextActive: {
    color: theme.semantic.text.primary,
  },
  clearLink: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.accent,
  },
  emptyCard: {
    alignItems: 'center',
    marginTop: 12,
  },
  emptyIcon: {
    marginBottom: 8,
  },
  emptyTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
    textAlign: 'center',
  },
  emptyDesc: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    textAlign: 'center',
    marginTop: 4,
  },
});

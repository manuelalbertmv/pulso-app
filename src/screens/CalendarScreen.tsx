import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { FluidEntrance } from '../animations';
import {
  ActivityCard,
  FluidSegmentedControl,
  GlassButton,
  ObsidianBackdrop,
  ObsidianGlassCard,
} from '../components';
import { ROUTES } from '../navigation';
import { usePulsoStore } from '../state';
import { theme } from '../theme';
import {
  addDays,
  formatDateSpanishShort,
  getMonthCalendarMatrix,
  getMonthTitleSpanish,
  getStartOfWeek,
  isOverdue,
  parseLocalDateIso,
  toLocalDateIso,
} from '../utils';

const WEEKDAY_HEADERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function CalendarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const todayIso = toLocalDateIso();

  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);
  const [cursorDate, setCursorDate] = useState<Date>(new Date());

  const { activities, categories, toggleCompleteActivity, postponeActivity } =
    usePulsoStore();

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const activitiesByDate = useMemo(() => {
    const map = new Map<string, typeof activities>();
    for (const act of activities) {
      if (!act.dueDate) continue;
      const key = act.dueDate.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(act);
      map.set(key, list);
    }
    return map;
  }, [activities]);

  const overdueList = useMemo(
    () =>
      activities.filter((a) =>
        isOverdue(a.dueDate, a.status, new Date(), a.scheduledTime)
      ),
    [activities]
  );

  const selectedDayActivities = useMemo(
    () => activitiesByDate.get(selectedIso) ?? [],
    [activitiesByDate, selectedIso]
  );

  const displayedDays = useMemo(() => {
    if (viewMode === 'week') {
      const start = getStartOfWeek(parseLocalDateIso(selectedIso));
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    return getMonthCalendarMatrix(
      cursorDate.getFullYear(),
      cursorDate.getMonth()
    );
  }, [cursorDate, selectedIso, viewMode]);

  const stepMonth = (delta: number) => {
    const next = new Date(
      cursorDate.getFullYear(),
      cursorDate.getMonth() + delta,
      1
    );
    setCursorDate(next);
  };

  return (
    <ObsidianBackdrop>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 128,
          },
        ]}
      >
        {/* Cabecera */}
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Calendario</Text>
            <Text style={styles.subtitle}>
              {getMonthTitleSpanish(
                cursorDate.getFullYear(),
                cursorDate.getMonth()
              )}
            </Text>
          </View>
          <FluidSegmentedControl
            compact
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'month', label: 'Mes' },
              { value: 'week', label: 'Semana' },
            ]}
          />
        </View>

        {/* Calendario Obsidian Glass */}
        <FluidEntrance index={1} distance={14}>
          <ObsidianGlassCard variant="elevated" active padding={14} style={styles.calCard}>
          {viewMode === 'month' ? (
            <View style={styles.monthNav}>
              <Pressable
                onPress={() => stepMonth(-1)}
                hitSlop={10}
                style={styles.navIconBtn}
              >
                <Ionicons
                  name="chevron-back"
                  size={18}
                  color={theme.semantic.text.primary}
                />
              </Pressable>
              <Pressable
                onPress={() => {
                  setCursorDate(new Date());
                  setSelectedIso(todayIso);
                }}
              >
                <Text style={styles.monthNavTitle}>
                  {getMonthTitleSpanish(
                    cursorDate.getFullYear(),
                    cursorDate.getMonth()
                  )}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => stepMonth(1)}
                hitSlop={10}
                style={styles.navIconBtn}
              >
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={theme.semantic.text.primary}
                />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.weekdayRow}>
            {WEEKDAY_HEADERS.map((label) => (
              <Text key={label} style={styles.weekdayCell}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {displayedDays.map((dateObj) => {
              const iso = toLocalDateIso(dateObj);
              const isSelected = iso === selectedIso;
              const isToday = iso === todayIso;
              const inCurrentMonth =
                viewMode === 'week' ||
                dateObj.getMonth() === cursorDate.getMonth();
              const dayItems = activitiesByDate.get(iso) ?? [];
              const nowRef = new Date();
              const hasOverdue = dayItems.some((a) =>
                isOverdue(a.dueDate, a.status, nowRef, a.scheduledTime)
              );
              const hasActive = dayItems.some(
                (a) => a.status !== 'completed' && a.status !== 'cancelled'
              );

              return (
                <Pressable
                  key={iso}
                  onPress={() => setSelectedIso(iso)}
                  style={[
                    styles.dayCell,
                    isSelected && styles.dayCellSelected,
                    isToday && !isSelected && styles.dayCellToday,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayNumber,
                      !inCurrentMonth && styles.dayNumberMuted,
                      isSelected && styles.dayNumberSelected,
                    ]}
                  >
                    {dateObj.getDate()}
                  </Text>
                  <View style={styles.dotRow}>
                    {hasOverdue ? (
                      <View
                        style={[
                          styles.dayDot,
                          { backgroundColor: theme.semantic.text.danger },
                        ]}
                      />
                    ) : hasActive ? (
                      <View
                        style={[
                          styles.dayDot,
                          { backgroundColor: theme.semantic.accent.highlight },
                        ]}
                      />
                    ) : dayItems.length > 0 ? (
                      <View
                        style={[
                          styles.dayDot,
                          { backgroundColor: theme.semantic.text.success },
                        ]}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          </ObsidianGlassCard>
        </FluidEntrance>

        {/* Actividades del día seleccionado */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {formatDateSpanishShort(selectedIso)} ({selectedDayActivities.length})
          </Text>
          <GlassButton
            label="Programar"
            icon="add"
            compact
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: ROUTES.ACTIVITY_EDITOR,
                params: { dueDate: selectedIso },
              })
            }
          />
        </View>

        {selectedDayActivities.length === 0 ? (
          <ObsidianGlassCard variant="subtle" padding={18} style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Sin actividades para este día</Text>
            <Text style={styles.emptyDesc}>
              Usa “Programar” para asignar una actividad con fecha límite en {selectedIso}.
            </Text>
          </ObsidianGlassCard>
        ) : (
          selectedDayActivities.map((item) => (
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

        {/* Atrasadas */}
        {overdueList.length > 0 ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.semantic.text.danger }]}>
                Atrasadas ({overdueList.length})
              </Text>
            </View>
            {overdueList.map((item) => (
              <ActivityCard
                key={`overdue-${item.id}`}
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
            ))}
          </>
        ) : null}
      </ScrollView>
    </ObsidianBackdrop>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 18,
  },
  headerRow: {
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
    color: theme.semantic.text.accent,
  },
  modeToggle: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(23, 21, 31, 0.85)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  modeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  modeBtnActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.34)',
  },
  modeText: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
  },
  modeTextActive: {
    color: theme.semantic.text.primary,
  },
  calCard: {
    marginBottom: 18,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  navIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  monthNavTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekdayCell: {
    flex: 1,
    textAlign: 'center',
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.muted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    marginVertical: 1,
  },
  dayCellSelected: {
    backgroundColor: theme.semantic.accent.primary,
  },
  dayCellToday: {
    borderWidth: 1,
    borderColor: theme.semantic.border.active,
    backgroundColor: 'rgba(139, 92, 246, 0.14)',
  },
  dayNumber: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
    fontVariant: ['tabular-nums'],
  },
  dayNumberMuted: {
    color: theme.semantic.text.muted,
    opacity: 0.45,
  },
  dayNumberSelected: {
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dotRow: {
    height: 6,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 6,
  },
  sectionTitle: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.primary,
  },
  emptyCard: {
    marginBottom: 14,
  },
  emptyTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
  },
  emptyDesc: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 4,
  },
});

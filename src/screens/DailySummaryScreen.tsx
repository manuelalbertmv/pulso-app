import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { FluidEntrance } from '../animations';
import {
  FluidSegmentedControl,
  ObsidianBackdrop,
  ObsidianGlassCard,
  ProgressRing,
} from '../components';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

export function DailySummaryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'daily' | 'weekly'>('daily');

  const { dailySummary, weeklySummary } = usePulsoStore();

  const maxBucket = Math.max(
    1,
    ...(weeklySummary?.dailyBuckets.map((b) =>
      Math.max(b.completedCount, b.scheduledCount)
    ) ?? [1])
  );

  return (
    <ObsidianBackdrop>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 36,
          },
        ]}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.backBtn}
          >
            <Ionicons
              name="chevron-back"
              size={22}
              color={theme.semantic.text.primary}
            />
          </Pressable>
          <Text style={styles.title}>Resumen de actividad</Text>
          <View style={styles.spacer} />
        </View>

        {/* Selector Diario / Semanal */}
        <FluidSegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'daily', label: 'Resumen diario' },
            { value: 'weekly', label: 'Resumen semanal' },
          ]}
          style={{ marginBottom: 16 }}
        />

        {tab === 'daily' && dailySummary ? (
          <FluidEntrance key="daily-panel" index={0} distance={12}>
            <ObsidianGlassCard variant="hero" pulseBorder style={styles.card}>
              <View style={styles.summaryHero}>
                <View style={styles.summaryCopy}>
                  <Text style={styles.heroLabel}>Panorama de hoy</Text>
                  <Text style={styles.heroBig}>
                    {dailySummary.totalPending}{' '}
                    {dailySummary.totalPending === 1 ? 'pendiente' : 'pendientes'}
                  </Text>
                  <Text style={styles.heroSub}>
                    {dailySummary.highPriorityCount} prioritarias ·{' '}
                    {dailySummary.overdueCount} atrasadas ·{' '}
                    {dailySummary.totalCompletedToday} hechas hoy
                  </Text>
                </View>
                <ProgressRing
                  progress={dailySummary.completionRate}
                  size={78}
                  strokeWidth={7}
                />
              </View>
            </ObsidianGlassCard>

            <ObsidianGlassCard variant="default" style={styles.card}>
              <Text style={styles.sectionTitle}>Vista previa de notificación diaria</Text>
              <View style={styles.notifPreview}>
                <Text style={styles.notifTitle}>
                  {dailySummary.notificationTitle}
                </Text>
                <Text style={styles.notifBody}>
                  {dailySummary.notificationBody}
                </Text>
              </View>
            </ObsidianGlassCard>

            <ObsidianGlassCard variant="default" style={styles.card}>
              <Text style={styles.sectionTitle}>Por categoría</Text>
              {dailySummary.byCategory.map((cat) => (
                <View key={cat.categoryId} style={styles.catRow}>
                  <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                  <Text style={styles.catName}>{cat.categoryName}</Text>
                  <Text style={styles.catNumbers}>
                    {cat.pendingCount} pend.
                    {cat.overdueCount > 0 ? ` · ${cat.overdueCount} atras.` : ''}
                  </Text>
                </View>
              ))}
            </ObsidianGlassCard>
          </FluidEntrance>
        ) : null}

        {tab === 'weekly' && weeklySummary ? (
          <FluidEntrance key="weekly-panel" index={0} distance={12}>
            <ObsidianGlassCard variant="hero" pulseBorder style={styles.card}>
              <View style={styles.summaryHero}>
                <View style={styles.summaryCopy}>
                  <Text style={styles.heroLabel}>
                    Semana {weeklySummary.startDateIso} → {weeklySummary.endDateIso}
                  </Text>
                  <Text style={styles.heroBig}>
                    {weeklySummary.totalCompleted}{' '}
                    {weeklySummary.totalCompleted === 1
                      ? 'completada'
                      : 'completadas'}
                  </Text>
                  <Text style={styles.heroSub}>
                    {weeklySummary.totalPending} activas ·{' '}
                    {weeklySummary.totalOverdue} atrasadas
                  </Text>
                </View>
                <ProgressRing
                  progress={weeklySummary.completionRate}
                  size={78}
                  strokeWidth={7}
                />
              </View>
            </ObsidianGlassCard>

            <ObsidianGlassCard variant="default" style={styles.card}>
              <Text style={styles.sectionTitle}>Ritmo semanal</Text>
              <View style={styles.chartRow}>
                {weeklySummary.dailyBuckets.map((bucket) => {
                  const completedHeight = Math.max(
                    6,
                    Math.round((bucket.completedCount / maxBucket) * 90)
                  );
                  return (
                    <View key={bucket.dateIso} style={styles.barCol}>
                      <Text style={styles.barValue}>{bucket.completedCount}</Text>
                      <View style={styles.barTrack}>
                        <View
                          style={[styles.barFill, { height: completedHeight }]}
                        />
                      </View>
                      <Text style={styles.barLabel}>{bucket.dayLabel}</Text>
                    </View>
                  );
                })}
              </View>
            </ObsidianGlassCard>

            <ObsidianGlassCard variant="default" style={styles.card}>
              <Text style={styles.sectionTitle}>Balance por categoría</Text>
              {weeklySummary.byCategory.map((cat) => (
                <View key={cat.categoryId} style={styles.catRow}>
                  <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                  <Text style={styles.catName}>{cat.categoryName}</Text>
                  <Text style={styles.catNumbers}>
                    {cat.completedCount} hechas · {cat.pendingCount} pend.
                  </Text>
                </View>
              ))}
            </ObsidianGlassCard>
          </FluidEntrance>
        ) : null}
      </ScrollView>
    </ObsidianBackdrop>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(32, 27, 43, 0.85)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  title: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.primary,
  },
  spacer: {
    width: 40,
  },
  segmentWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    backgroundColor: 'rgba(23, 21, 31, 0.85)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
    marginBottom: 16,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  segmentActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.30)',
    borderWidth: 1,
    borderColor: theme.semantic.border.active,
  },
  segmentText: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.secondary,
  },
  segmentTextActive: {
    color: theme.semantic.text.primary,
  },
  card: {
    marginBottom: 14,
  },
  summaryHero: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryCopy: {
    flex: 1,
  },
  heroLabel: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.accent,
  },
  heroBig: {
    ...theme.semantic.typography.title1,
    color: theme.semantic.text.primary,
    marginTop: 4,
  },
  heroSub: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 4,
  },
  sectionTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
    marginBottom: 10,
  },
  notifPreview: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(9, 9, 13, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(196, 167, 255, 0.16)',
  },
  notifTitle: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.accent.highlight,
    marginBottom: 5,
  },
  notifBody: {
    ...theme.semantic.typography.body,
    color: theme.semantic.text.primary,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(196, 167, 255, 0.08)',
  },
  catDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    marginRight: 10,
  },
  catName: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
    flex: 1,
  },
  catNumbers: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    fontVariant: ['tabular-nums'],
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 136,
    paddingTop: 12,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
  },
  barValue: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.secondary,
    marginBottom: 4,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    width: 22,
    height: 90,
    borderRadius: 11,
    backgroundColor: 'rgba(196, 167, 255, 0.10)',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 11,
    backgroundColor: theme.semantic.accent.primary,
  },
  barLabel: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.muted,
    marginTop: 6,
  },
});

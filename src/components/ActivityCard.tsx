import React, { useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable, {
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Activity, Category } from '../models';
import {
  formatReminderScheduleLabel,
  getActivityDueMeta,
  getPriorityColor,
  getPriorityLabel,
} from '../presentation';
import {
  MOTION_EASING,
  MOTION_SPRING,
  triggerHaptic,
  useMotionPreferences,
} from '../animations';
import { useFeedbackStore, usePulsoStore } from '../state';
import { theme } from '../theme';
import { ObsidianGlassCard } from './ObsidianGlassCard';

interface ActivityCardProps {
  activity: Activity;
  category?: Category;
  onPress: (activity: Activity) => void;
  onToggleComplete: (activityId: string) => void;
  onPostpone?: (activityId: string) => void;
}

export const ActivityCard = React.memo(function ActivityCard({
  activity,
  category,
  onPress,
  onToggleComplete,
  onPostpone,
}: ActivityCardProps) {
  const settings = usePulsoStore((s) => s.settings);
  const showToast = useFeedbackStore((s) => s.showToast);
  const { isReduced } = useMotionPreferences(settings.animationIntensity);

  const isCompleted = activity.status === 'completed';
  const priorityColor = getPriorityColor(activity.priority);
  const dueMeta = getActivityDueMeta(activity);
  const reminderLabel =
    formatReminderScheduleLabel(activity.reminderConfig) ??
    (activity.scheduledTime ? `Aviso ${activity.scheduledTime}` : null);

  const swipeableRef = useRef<SwipeableMethods | null>(null);
  const cardScale = useSharedValue(1);
  const checkScale = useSharedValue(1);
  const burstScale = useSharedValue(0.6);
  const burstOpacity = useSharedValue(0);
  const cardOpacity = useSharedValue(isCompleted ? 0.72 : 1);

  useEffect(() => {
    cardOpacity.set(
      isReduced
        ? isCompleted
          ? 0.72
          : 1
        : withTiming(isCompleted ? 0.72 : 1, {
            duration: 220,
            easing: MOTION_EASING.easeOut,
          })
    );
  }, [cardOpacity, isCompleted, isReduced]);

  const checkAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.get() }],
  }));

  const burstAnimStyle = useAnimatedStyle(() => ({
    opacity: burstOpacity.get(),
    transform: [{ scale: burstScale.get() }],
  }));

  const cardMotionStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.get(),
    transform: [{ scale: cardScale.get() }],
  }));

  const handleCardPressIn = () => {
    if (!isReduced) {
      cardScale.set(
        withTiming(0.982, { duration: 110, easing: MOTION_EASING.easeOut })
      );
    }
  };

  const handleCardPressOut = () => {
    if (!isReduced) {
      cardScale.set(withSpring(1, MOTION_SPRING.momentum));
    }
  };

  const handleToggle = () => {
    void triggerHaptic(isCompleted ? 'light' : 'success', settings.hapticsEnabled);

    if (!isReduced) {
      checkScale.set(
        withSequence(
          withTiming(0.82, { duration: 80, easing: MOTION_EASING.easeOut }),
          withSpring(1.14, MOTION_SPRING.momentum),
          withSpring(1, MOTION_SPRING.default)
        )
      );

      if (!isCompleted) {
        burstScale.set(0.7);
        burstOpacity.set(0.85);
        burstScale.set(
          withTiming(1.95, { duration: 380, easing: MOTION_EASING.easeOut })
        );
        burstOpacity.set(
          withTiming(0, { duration: 380, easing: MOTION_EASING.easeOut })
        );
      }
    }

    onToggleComplete(activity.id);
    showToast(
      isCompleted ? 'Actividad reabierta' : 'Actividad completada',
      isCompleted ? 'info' : 'success'
    );
  };

  const handlePostpone = () => {
    if (!onPostpone) return;
    void triggerHaptic('light', settings.hapticsEnabled);
    onPostpone(activity.id);
    showToast('Recordatorio pospuesto 30 min', 'info');
  };

  const cardBody = (
    <Animated.View style={[styles.cardSpacing, cardMotionStyle]}>
      <ObsidianGlassCard
        variant={
          activity.priority === 'urgent' && !isCompleted ? 'elevated' : 'default'
        }
        active={activity.priority === 'urgent' && !isCompleted}
        padding={14}
      >
        {/* Controles hermanos (sin botones anidados en DOM ni conflicto de gestos iOS) */}
        <View style={styles.row}>
          <Pressable
            onPress={handleToggle}
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isCompleted }}
            accessibilityLabel={
              isCompleted ? 'Marcar como pendiente' : 'Completar actividad'
            }
            style={styles.checkTouchArea}
          >
            <Animated.View
              pointerEvents="none"
              style={[styles.burstRing, burstAnimStyle]}
            />
            <Animated.View
              style={[
                styles.checkCircle,
                {
                  borderColor: isCompleted
                    ? theme.semantic.text.success
                    : priorityColor,
                },
                isCompleted && styles.checkCircleDone,
                checkAnimStyle,
              ]}
            >
              {isCompleted ? (
                <Ionicons
                  name="checkmark"
                  size={15}
                  color={theme.primitive.color.obsidianBlack}
                />
              ) : null}
            </Animated.View>
          </Pressable>

          <Pressable
            onPress={() => onPress(activity)}
            onPressIn={handleCardPressIn}
            onPressOut={handleCardPressOut}
            accessibilityRole="button"
            accessibilityLabel={`Abrir actividad ${activity.title}`}
            style={styles.content}
          >
            <View style={styles.titleRow}>
              <Text
                style={[styles.title, isCompleted && styles.titleCompleted]}
                numberOfLines={2}
              >
                {activity.title}
              </Text>
              {activity.notionBlockId ? (
                <Ionicons
                  name="link-outline"
                  size={14}
                  color={theme.semantic.text.accent}
                  style={styles.notionIcon}
                />
              ) : null}
            </View>

            {activity.description ? (
              <Text style={styles.description} numberOfLines={1}>
                {activity.description}
              </Text>
            ) : null}

            <View style={styles.metaRow}>
              {category ? (
                <View style={styles.metaPill}>
                  <View
                    style={[styles.catDot, { backgroundColor: category.color }]}
                  />
                  <Text style={styles.metaText} numberOfLines={1}>
                    {category.name}
                  </Text>
                </View>
              ) : null}

              <View style={styles.metaPill}>
                <View
                  style={[styles.priorityDot, { backgroundColor: priorityColor }]}
                />
                <Text style={[styles.metaText, { color: priorityColor }]}>
                  {getPriorityLabel(activity.priority)}
                </Text>
              </View>

              {activity.dueDate ? (
                <View style={styles.metaInline}>
                  <Ionicons
                    name={dueMeta.isLate ? 'warning-outline' : 'calendar-outline'}
                    size={12}
                    color={dueMeta.color}
                  />
                  <Text style={[styles.metaText, { color: dueMeta.color }]}>
                    {dueMeta.label}
                  </Text>
                </View>
              ) : null}

              {reminderLabel && !isCompleted ? (
                <View style={styles.reminderBadge}>
                  <Ionicons
                    name="notifications-outline"
                    size={12}
                    color={theme.semantic.accent.highlight}
                  />
                  <Text style={styles.reminderText}>{reminderLabel}</Text>
                </View>
              ) : null}
            </View>
          </Pressable>

          {!isCompleted && onPostpone ? (
            <Pressable
              onPress={handlePostpone}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Posponer 30 minutos"
              style={styles.snoozeButton}
            >
              <Ionicons
                name="time-outline"
                size={18}
                color={theme.semantic.text.secondary}
              />
            </Pressable>
          ) : null}
        </View>
      </ObsidianGlassCard>
    </Animated.View>
  );

  // En móvil (iOS/Android) añade gestos nativos swipe-to-complete y swipe-to-snooze
  // manteniendo siempre los botones accesibles visibles.
  if (Platform.OS === 'web') {
    return cardBody;
  }

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      friction={2}
      overshootLeft={false}
      overshootRight={false}
      leftThreshold={60}
      rightThreshold={60}
      renderLeftActions={() => (
        <View style={styles.swipeCompleteAction}>
          <Ionicons
            name={isCompleted ? 'refresh-outline' : 'checkmark-done-outline'}
            size={20}
            color="#FFFFFF"
          />
          <Text style={styles.swipeActionText}>
            {isCompleted ? 'Reabrir' : 'Completar'}
          </Text>
        </View>
      )}
      renderRightActions={
        !isCompleted && onPostpone
          ? () => (
              <View style={styles.swipeSnoozeAction}>
                <Ionicons name="time-outline" size={20} color="#FFFFFF" />
                <Text style={styles.swipeActionText}>+30 min</Text>
              </View>
            )
          : undefined
      }
      onSwipeableOpen={(direction) => {
        swipeableRef.current?.close();
        // En ReanimatedSwipeable: deslizar hacia la derecha (toValue > 0) abre renderLeftActions (Completar)
        // y deslizar hacia la izquierda (toValue < 0) abre renderRightActions (+30 min).
        if (direction === 'right') {
          handleToggle();
        } else if (direction === 'left' && !isCompleted && onPostpone) {
          handlePostpone();
        }
      }}
    >
      {cardBody}
    </ReanimatedSwipeable>
  );
});

const styles = StyleSheet.create({
  cardSpacing: {
    marginBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  checkTouchArea: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    marginTop: -2,
  },
  burstRing: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.semantic.accent.highlight,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 16, 22, 0.65)',
  },
  checkCircleDone: {
    backgroundColor: theme.semantic.text.success,
    borderColor: theme.semantic.text.success,
  },
  content: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
    flex: 1,
  },
  titleCompleted: {
    textDecorationLine: 'line-through',
    color: theme.semantic.text.muted,
  },
  notionIcon: {
    marginTop: 3,
  },
  description: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 3,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
    marginTop: 9,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.primitive.radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  metaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  priorityDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  metaText: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.secondary,
  },
  reminderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.primitive.radius.pill,
    backgroundColor: 'rgba(139, 92, 246, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.34)',
  },
  reminderText: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.accent.highlight,
  },
  snoozeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  swipeCompleteAction: {
    marginBottom: 10,
    marginRight: 8,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: 'rgba(52, 211, 153, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  swipeSnoozeAction: {
    marginBottom: 10,
    marginLeft: 8,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: 'rgba(139, 92, 246, 0.34)',
    borderWidth: 1,
    borderColor: 'rgba(196, 167, 255, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  swipeActionText: {
    ...theme.semantic.typography.micro,
    color: '#FFFFFF',
  },
});

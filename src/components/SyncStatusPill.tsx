import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { GLOBAL_SYNC_STATUS_LABELS, GlobalSyncStatus } from '../models';
import { useMotionPreferences } from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

interface SyncStatusPillProps {
  status: GlobalSyncStatus;
  pendingCount: number;
  conflictCount: number;
  onPress?: () => void;
}

export function SyncStatusPill({
  status,
  pendingCount,
  conflictCount,
  onPress,
}: SyncStatusPillProps) {
  const animationIntensity = usePulsoStore((s) => s.settings.animationIntensity);
  const { isReduced } = useMotionPreferences(animationIntensity);
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (status === 'syncing' && !isReduced) {
      rotation.set(
        withRepeat(
          withTiming(360, { duration: 1100, easing: Easing.linear }),
          -1,
          false
        )
      );
    } else {
      rotation.set(0);
    }
  }, [isReduced, rotation, status]);

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.get()}deg` }],
  }));

  const color =
    conflictCount > 0
      ? theme.semantic.status.conflict
      : theme.semantic.status[status];

  const iconName: keyof typeof Ionicons.glyphMap =
    conflictCount > 0
      ? 'git-compare-outline'
      : status === 'synced'
        ? 'cloud-done-outline'
        : status === 'syncing'
          ? 'sync-outline'
          : status === 'pending'
            ? 'cloud-upload-outline'
            : status === 'offline'
              ? 'cloud-offline-outline'
              : 'alert-circle-outline';

  const text =
    conflictCount > 0
      ? `${conflictCount} ${conflictCount === 1 ? 'conflicto' : 'conflictos'}`
      : status === 'pending' && pendingCount > 0
        ? `Pendiente (${pendingCount})`
        : GLOBAL_SYNC_STATUS_LABELS[status];

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Estado de sincronización: ${text}`}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Animated.View style={spinStyle}>
        <Ionicons name={iconName} size={14} color={color} />
      </Animated.View>
      <Text style={[styles.label, { color }]} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    minHeight: 34,
    borderRadius: theme.primitive.radius.pill,
    backgroundColor: 'rgba(23, 21, 31, 0.86)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.97 }],
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    ...theme.semantic.typography.caption,
  },
});

import React, { useEffect, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MOTION_EASING, triggerHaptic, useMotionPreferences } from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface FluidSegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Selector segmentado estilo Liquid Glass con indicador deslizante animado
 * en UI thread (transform + width en cápsula absoluta sin hijos).
 */
export function FluidSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  compact = false,
  style,
}: FluidSegmentedControlProps<T>) {
  const settings = usePulsoStore((s) => s.settings);
  const { isReduced } = useMotionPreferences(settings.animationIntensity);
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});

  const x = useSharedValue(0);
  const w = useSharedValue(0);

  useEffect(() => {
    const active = layouts[value];
    if (!active) return;

    if (isReduced || w.get() === 0) {
      x.set(active.x);
      w.set(active.width);
      return;
    }

    x.set(withTiming(active.x, { duration: 220, easing: MOTION_EASING.easeInOut }));
    w.set(withTiming(active.width, { duration: 220, easing: MOTION_EASING.easeInOut }));
  }, [isReduced, layouts, value, w, x]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
    width: w.get(),
    opacity: w.get() > 0 ? 1 : 0,
  }));

  const onItemLayout = (optValue: T) => (e: LayoutChangeEvent) => {
    const { x: lx, width: lw } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const existing = prev[optValue];
      if (existing && Math.abs(existing.x - lx) < 0.5 && Math.abs(existing.width - lw) < 0.5) {
        return prev;
      }
      return { ...prev, [optValue]: { x: lx, width: lw } };
    });
  };

  return (
    <View style={[styles.shell, compact && styles.shellCompact, style]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.indicator,
          compact && styles.indicatorCompact,
          indicatorStyle,
        ]}
      >
        <LinearGradient
          colors={[
            'rgba(168, 85, 247, 0.42)',
            'rgba(139, 92, 246, 0.26)',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onLayout={onItemLayout(opt.value)}
            onPress={() => {
              void triggerHaptic('selection', settings.hapticsEnabled);
              onChange(opt.value);
            }}
            style={[compact ? styles.btnCompact : styles.btn]}
          >
            <Text
              style={[
                compact ? theme.semantic.typography.caption : theme.semantic.typography.callout,
                {
                  color: selected
                    ? theme.semantic.text.primary
                    : theme.semantic.text.secondary,
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    backgroundColor: 'rgba(23, 21, 31, 0.82)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
    position: 'relative',
  },
  shellCompact: {
    borderRadius: 999,
    padding: 3,
  },
  indicator: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(196, 167, 255, 0.45)',
  },
  indicatorCompact: {
    top: 3,
    bottom: 3,
    borderRadius: 999,
  },
  btn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCompact: {
    minWidth: 76,
    paddingVertical: 7,
    paddingHorizontal: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

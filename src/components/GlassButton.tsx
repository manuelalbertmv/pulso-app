import React from 'react';
import {
  ActivityIndicator,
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
import { Ionicons } from '@expo/vector-icons';
import { MOTION_EASING, triggerHaptic, useMotionPreferences } from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

export type GlassButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface GlassButtonProps {
  label: string;
  onPress: () => void;
  variant?: GlassButtonVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function GlassButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  compact = false,
  style,
  accessibilityLabel,
}: GlassButtonProps) {
  const settings = usePulsoStore((s) => s.settings);
  const { isReduced } = useMotionPreferences(settings.animationIntensity);
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = () => {
    if (disabled || loading) return;
    if (!isReduced) {
      scale.set(
        withTiming(0.97, {
          duration: theme.primitive.motion.durationPress,
          easing: MOTION_EASING.easeOut,
        })
      );
    }
  };

  const handlePressOut = () => {
    if (!isReduced) {
      scale.set(
        withTiming(1, {
          duration: theme.primitive.motion.durationPress,
          easing: MOTION_EASING.easeOut,
        })
      );
    }
  };

  const handlePress = () => {
    if (disabled || loading) return;
    void triggerHaptic(variant === 'danger' ? 'medium' : 'light', settings.hapticsEnabled);
    onPress();
  };

  const textColor =
    variant === 'danger'
      ? theme.semantic.text.danger
      : variant === 'ghost'
        ? theme.semantic.text.accent
        : theme.semantic.text.primary;

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled || loading}
        hitSlop={6}
        pressRetentionOffset={16}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: disabled || loading }}
        style={[
          styles.base,
          compact && styles.compact,
          variant === 'secondary' && styles.secondary,
          variant === 'ghost' && styles.ghost,
          variant === 'danger' && styles.danger,
          (disabled || loading) && styles.disabled,
        ]}
      >
        {variant === 'primary' ? (
          <>
            <LinearGradient
              colors={theme.semantic.gradients.primaryButton}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.primaryTopSheen} pointerEvents="none" />
          </>
        ) : null}

        {loading ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : (
          <View style={styles.row}>
            {icon ? (
              <Ionicons
                name={icon}
                size={compact ? 16 : 18}
                color={textColor}
                style={styles.icon}
              />
            ) : null}
            <Text
              style={[
                compact ? theme.semantic.typography.callout : theme.semantic.typography.headline,
                { color: textColor },
              ]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: theme.component.button.minHeight,
    paddingHorizontal: theme.component.button.paddingHorizontal,
    borderRadius: theme.component.button.radius,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(196, 167, 255, 0.34)',
  },
  compact: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: theme.primitive.radius.md,
  },
  secondary: {
    backgroundColor: 'rgba(32, 27, 43, 0.78)',
    borderColor: theme.semantic.border.luminous,
  },
  ghost: {
    backgroundColor: 'rgba(139, 92, 246, 0.08)',
    borderColor: 'rgba(139, 92, 246, 0.22)',
  },
  danger: {
    backgroundColor: theme.primitive.alpha.dangerBg,
    borderColor: theme.primitive.alpha.dangerBorder,
  },
  disabled: {
    opacity: 0.45,
  },
  primaryTopSheen: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    backgroundColor: 'rgba(245, 243, 250, 0.38)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    marginRight: 8,
  },
});

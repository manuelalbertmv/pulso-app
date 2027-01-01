import React, { useEffect } from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  MOTION_EASING,
  MOTION_SPRING,
  triggerHaptic,
  useMotionPreferences,
} from './motion';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

interface FluidEntranceProps {
  children: React.ReactNode;
  index?: number;
  delayMs?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Aparición progresiva de tarjetas y secciones (nunca desde scale(0); siempre 0.96 -> 1).
 * Respeta Reduce Motion y la preferencia de intensidad del usuario.
 */
export function FluidEntrance({
  children,
  index = 0,
  delayMs,
  distance = 14,
  style,
}: FluidEntranceProps) {
  const animationIntensity = usePulsoStore((s) => s.settings.animationIntensity);
  const { isReduced, durationScale } = useMotionPreferences(animationIntensity);

  const opacity = useSharedValue(isReduced ? 1 : 0);
  const translateY = useSharedValue(isReduced ? 0 : distance);
  const scale = useSharedValue(isReduced ? 1 : 0.965);

  useEffect(() => {
    if (isReduced) {
      opacity.set(1);
      translateY.set(0);
      scale.set(1);
      return;
    }

    const stagger = Math.min(index, 8) * 48;
    const totalDelay = delayMs ?? stagger;
    const duration = Math.round(320 * durationScale);

    opacity.set(
      withDelay(
        totalDelay,
        withTiming(1, { duration, easing: MOTION_EASING.easeOut })
      )
    );
    translateY.set(
      withDelay(
        totalDelay,
        withTiming(0, { duration: Math.round(360 * durationScale), easing: MOTION_EASING.easeOut })
      )
    );
    scale.set(
      withDelay(
        totalDelay,
        withTiming(1, { duration: Math.round(360 * durationScale), easing: MOTION_EASING.easeOut })
      )
    );
  }, [delayMs, distance, durationScale, index, isReduced, opacity, scale, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateY: translateY.get() },
      { scale: scale.get() },
    ],
  }));

  return <Animated.View style={[animatedStyle, style]}>{children}</Animated.View>;
}

interface FluidPressableProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  haptic?: 'none' | 'selection' | 'light' | 'medium';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab' | 'checkbox' | 'none';
}

/**
 * Elemento interactivo con efecto físico de profundidad al pulsar
 * (respuesta instantánea onPressIn + retorno con spring físico).
 */
export function FluidPressable({
  children,
  onPress,
  disabled = false,
  scaleTo = 0.972,
  haptic = 'light',
  style,
  accessibilityLabel,
  accessibilityRole = 'button',
}: FluidPressableProps) {
  const settings = usePulsoStore((s) => s.settings);
  const { isReduced } = useMotionPreferences(settings.animationIntensity);
  const scale = useSharedValue(1);
  const sheenOpacity = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const pressSheenStyle = useAnimatedStyle(() => ({
    opacity: sheenOpacity.get(),
  }));

  const handlePressIn = () => {
    if (disabled) return;
    if (!isReduced) {
      scale.set(
        withTiming(scaleTo, {
          duration: 110,
          easing: MOTION_EASING.easeOut,
        })
      );
      sheenOpacity.set(
        withTiming(1, {
          duration: 110,
          easing: MOTION_EASING.easeOut,
        })
      );
    }
  };

  const handlePressOut = () => {
    if (!isReduced) {
      scale.set(withSpring(1, MOTION_SPRING.momentum));
      sheenOpacity.set(
        withTiming(0, {
          duration: 220,
          easing: MOTION_EASING.easeOut,
        })
      );
    }
  };

  const handlePress = () => {
    if (disabled || !onPress) return;
    if (haptic !== 'none') {
      void triggerHaptic(haptic, settings.hapticsEnabled);
    }
    onPress();
  };

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        hitSlop={4}
        pressRetentionOffset={16}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole={accessibilityRole}
      >
        {children}
        <Animated.View
          pointerEvents="none"
          style={[styles.pressOverlay, pressSheenStyle]}
        />
      </Pressable>
    </Animated.View>
  );
}

interface LuminousBorderSweepProps {
  radius: number;
  active: boolean;
  speedMs?: number;
}

/**
 * Reflejo luminoso violeta que recorre lentamente el perímetro del borde cristalino.
 * Usa exclusivamente rotación GPU (`transform: [{ rotate }]`) en UI thread.
 */
export function LuminousBorderSweep({
  radius,
  active,
  speedMs = 6200,
}: LuminousBorderSweepProps) {
  const animationIntensity = usePulsoStore((s) => s.settings.animationIntensity);
  const { isAmbientEnabled, isSubtleOnly } = useMotionPreferences(animationIntensity);

  const angle = useSharedValue(0);

  useEffect(() => {
    if (!active || (!isAmbientEnabled && !isSubtleOnly)) {
      angle.set(0);
      return;
    }

    const cycle = isSubtleOnly ? speedMs * 1.45 : speedMs;
    angle.set(0);
    angle.set(
      withRepeat(
        withTiming(360, { duration: cycle, easing: Easing.linear }),
        -1,
        false
      )
    );
  }, [active, angle, isAmbientEnabled, isSubtleOnly, speedMs]);

  const sweepStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.get()}deg` }],
  }));

  if (!active) return null;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
    >
      <Animated.View style={[styles.sweepSpinner, sweepStyle]}>
        <LinearGradient
          colors={[
            'rgba(196, 167, 255, 0)',
            'rgba(196, 167, 255, 0.92)',
            'rgba(168, 85, 247, 0.78)',
            'rgba(139, 92, 246, 0)',
            'rgba(139, 92, 246, 0)',
            'rgba(196, 167, 255, 0.55)',
            'rgba(196, 167, 255, 0)',
          ]}
          locations={[0, 0.14, 0.24, 0.42, 0.65, 0.82, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  pressOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: theme.primitive.radius.xl,
    backgroundColor: 'rgba(196, 167, 255, 0.06)',
  },
  sweepSpinner: {
    position: 'absolute',
    width: '220%',
    height: '220%',
    top: '-60%',
    left: '-60%',
    ...(Platform.OS === 'web' ? { willChange: 'transform' } : {}),
  } as ViewStyle,
});

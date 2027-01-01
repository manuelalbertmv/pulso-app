import React, { useEffect } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  LuminousBorderSweep,
  MOTION_EASING,
  useMotionPreferences,
} from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

export type GlassCardVariant = 'default' | 'hero' | 'elevated' | 'subtle';

interface ObsidianGlassCardProps {
  children: React.ReactNode;
  variant?: GlassCardVariant;
  active?: boolean;
  pulseBorder?: boolean;
  padding?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Superficie Obsidian Glass + Liquid Glass:
 * - Haz de luz violeta recorriendo lentamente el borde en tarjetas hero/activas
 * - Pulso luminoso sutil sincronizado con UI thread
 * - BlurView estático + backdropFilter Web + reflejo especular cristalino superior
 */
export function ObsidianGlassCard({
  children,
  variant = 'default',
  active = false,
  pulseBorder = false,
  padding,
  style,
  contentStyle,
}: ObsidianGlassCardProps) {
  const settings = usePulsoStore((s) => s.settings);
  const { isAmbientEnabled, isSubtleOnly } = useMotionPreferences(
    settings.animationIntensity
  );

  const glowOpacity = useSharedValue(active || variant === 'hero' ? 0.78 : 0.42);
  const specularDrift = useSharedValue(0);

  const isLuminous = pulseBorder || variant === 'hero' || active;

  useEffect(() => {
    if (!isLuminous || (!isAmbientEnabled && !isSubtleOnly)) {
      glowOpacity.set(active ? 0.92 : variant === 'hero' ? 0.8 : 0.45);
      specularDrift.set(0);
      return;
    }

    glowOpacity.set(
      withRepeat(
        withSequence(
          withTiming(1, {
            duration: 2800,
            easing: MOTION_EASING.easeInOut,
          }),
          withTiming(0.52, {
            duration: 2800,
            easing: MOTION_EASING.easeInOut,
          })
        ),
        -1,
        true
      )
    );

    if (variant === 'hero' && isAmbientEnabled) {
      specularDrift.set(
        withRepeat(
          withSequence(
            withTiming(24, {
              duration: 5200,
              easing: MOTION_EASING.easeInOut,
            }),
            withTiming(-24, {
              duration: 5200,
              easing: MOTION_EASING.easeInOut,
            })
          ),
          -1,
          true
        )
      );
    }
  }, [
    active,
    glowOpacity,
    isAmbientEnabled,
    isLuminous,
    isSubtleOnly,
    specularDrift,
    variant,
  ]);

  const animatedGlowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.get(),
  }));

  const specularStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: specularDrift.get() }],
  }));

  const radius =
    variant === 'hero'
      ? theme.component.heroCard.radius
      : theme.component.card.radius;
  const borderThickness = variant === 'hero' ? 1.5 : active ? 1.25 : 1;
  const innerRadius = radius - borderThickness;
  const resolvedPadding =
    padding ??
    (variant === 'hero'
      ? theme.component.heroCard.padding
      : theme.component.card.padding);

  const blurIntensity =
    variant === 'hero'
      ? theme.primitive.blur.heavy
      : variant === 'subtle'
        ? theme.primitive.blur.subtle
        : theme.primitive.blur.standard;

  const surfaceColors =
    variant === 'hero'
      ? ([
          'rgba(139, 92, 246, 0.24)',
          'rgba(32, 27, 43, 0.72)',
          'rgba(14, 13, 21, 0.86)',
        ] as const)
      : variant === 'elevated'
        ? ([
            'rgba(196, 167, 255, 0.14)',
            'rgba(32, 27, 43, 0.74)',
            'rgba(20, 18, 29, 0.86)',
          ] as const)
        : variant === 'subtle'
          ? ([
              'rgba(196, 167, 255, 0.06)',
              'rgba(23, 21, 31, 0.56)',
              'rgba(16, 16, 22, 0.68)',
            ] as const)
          : ([
              'rgba(196, 167, 255, 0.10)',
              'rgba(23, 21, 31, 0.70)',
              'rgba(15, 14, 22, 0.82)',
            ] as const);

  const borderColors =
    active || variant === 'hero'
      ? theme.semantic.gradients.activeBorder
      : theme.semantic.gradients.luminousBorder;

  return (
    <View
      style={[
        styles.outerShadow,
        variant === 'hero' || active
          ? theme.semantic.shadow.violetGlow
          : theme.semantic.shadow.glassCard,
        { borderRadius: radius },
        style,
      ]}
    >
      {/* Capa base de borde luminoso con pulso */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: radius, overflow: 'hidden' },
          animatedGlowStyle,
        ]}
      >
        <LinearGradient
          colors={borderColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* Haz especular violeta que recorre lentamente el perímetro */}
      <LuminousBorderSweep
        radius={radius}
        active={isLuminous}
        speedMs={variant === 'hero' ? 5800 : 7200}
      />

      {/* Superficie interior de vidrio obsidiana */}
      <View
        style={[
          styles.innerClip,
          Platform.OS === 'web'
            ? ({
                backdropFilter: settings.glassBlurEnabled
                  ? `blur(${Math.round(blurIntensity * 0.72)}px) saturate(175%)`
                  : undefined,
                WebkitBackdropFilter: settings.glassBlurEnabled
                  ? `blur(${Math.round(blurIntensity * 0.72)}px) saturate(175%)`
                  : undefined,
                boxShadow:
                  variant === 'hero'
                    ? 'inset 0 1px 0 rgba(220, 200, 255, 0.32), inset 0 -18px 36px rgba(139, 92, 246, 0.12)'
                    : 'inset 0 1px 0 rgba(196, 167, 255, 0.22)',
              } as ViewStyle)
            : null,
          {
            borderRadius: innerRadius,
            margin: borderThickness,
          },
        ]}
      >
        {settings.glassBlurEnabled && Platform.OS !== 'web' ? (
          <BlurView
            intensity={blurIntensity}
            tint="dark"
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        <LinearGradient
          colors={surfaceColors}
          start={{ x: 0.12, y: 0 }}
          end={{ x: 0.88, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Reflejo cristalino líquido superior */}
        <Animated.View
          pointerEvents="none"
          style={[styles.specularWrap, specularStyle]}
        >
          <LinearGradient
            colors={[
              'rgba(245, 243, 250, 0.16)',
              'rgba(196, 167, 255, 0.06)',
              'rgba(245, 243, 250, 0)',
            ]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.specularOverlay}
          />
        </Animated.View>

        <View style={styles.topSpecularLine} pointerEvents="none" />

        <View style={[{ padding: resolvedPadding }, contentStyle]}>
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerShadow: {
    backgroundColor: 'rgba(139, 92, 246, 0.18)',
  },
  innerClip: {
    overflow: 'hidden',
    backgroundColor: 'rgba(14, 13, 21, 0.72)',
  },
  specularWrap: {
    position: 'absolute',
    top: 0,
    left: -28,
    right: -28,
    height: 84,
  },
  specularOverlay: {
    flex: 1,
  },
  topSpecularLine: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: 'rgba(220, 200, 255, 0.34)',
  },
});

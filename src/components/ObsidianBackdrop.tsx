import React, { useEffect } from 'react';
import { Platform, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { MOTION_EASING, useMotionPreferences } from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

interface ObsidianBackdropProps {
  children: React.ReactNode;
  showAmbientAura?: boolean;
}

function SoftRadialOrb({
  id,
  size,
  innerColor,
  midColor,
}: {
  id: string;
  size: number;
  innerColor: string;
  midColor: string;
}) {
  if (Platform.OS === 'web') {
    return (
      <View
        style={
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundImage: `radial-gradient(circle at center, ${innerColor} 0%, ${midColor} 42%, rgba(9,9,13,0) 74%)`,
          } as ViewStyle
        }
      />
    );
  }

  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0%" stopColor={innerColor} stopOpacity="1" />
          <Stop offset="45%" stopColor={midColor} stopOpacity="0.65" />
          <Stop offset="100%" stopColor="#09090D" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width={size} height={size} fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * Fondo Obsidian Glass con campo de luz ambiental violeta animado suavemente.
 * Las capas de vidrio refractan estos haces luminosos en movimiento sin bordes duros.
 */
export function ObsidianBackdrop({
  children,
  showAmbientAura = true,
}: ObsidianBackdropProps) {
  const animationIntensity = usePulsoStore((s) => s.settings.animationIntensity);
  const { isAmbientEnabled, isSubtleOnly } = useMotionPreferences(animationIntensity);

  const driftA = useSharedValue(0);
  const driftB = useSharedValue(0);
  const pulse = useSharedValue(0.82);

  useEffect(() => {
    if (!showAmbientAura || (!isAmbientEnabled && !isSubtleOnly)) {
      driftA.set(0);
      driftB.set(0);
      pulse.set(0.7);
      return;
    }

    const scale = isSubtleOnly ? 0.5 : 1;

    driftA.set(
      withRepeat(
        withSequence(
          withTiming(26 * scale, {
            duration: 5400,
            easing: MOTION_EASING.easeInOut,
          }),
          withTiming(-20 * scale, {
            duration: 5400,
            easing: MOTION_EASING.easeInOut,
          })
        ),
        -1,
        true
      )
    );

    driftB.set(
      withRepeat(
        withSequence(
          withTiming(-24 * scale, {
            duration: 6800,
            easing: MOTION_EASING.easeInOut,
          }),
          withTiming(22 * scale, {
            duration: 6800,
            easing: MOTION_EASING.easeInOut,
          })
        ),
        -1,
        true
      )
    );

    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1, {
            duration: 4200,
            easing: MOTION_EASING.easeInOut,
          }),
          withTiming(0.62, {
            duration: 4200,
            easing: MOTION_EASING.easeInOut,
          })
        ),
        -1,
        true
      )
    );
  }, [driftA, driftB, isAmbientEnabled, isSubtleOnly, pulse, showAmbientAura]);

  const orbTopStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
    transform: [
      { translateX: driftA.get() },
      { translateY: driftB.get() * 0.6 },
      { scale: 0.96 + pulse.get() * 0.08 },
    ],
  }));

  const orbMidStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + (1 - pulse.get()) * 0.45,
    transform: [
      { translateX: driftB.get() },
      { translateY: -driftA.get() * 0.7 },
    ],
  }));

  const orbBottomStyle = useAnimatedStyle(() => ({
    opacity: pulse.get() * 0.78,
    transform: [
      { translateX: -driftA.get() * 0.6 },
      { translateY: driftB.get() * 0.4 },
    ],
  }));

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={theme.semantic.gradients.obsidianCanvas}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {showAmbientAura ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Animated.View style={[styles.orbPrimary, orbTopStyle]}>
            <SoftRadialOrb
              id="pulsoOrbPrimary"
              size={420}
              innerColor="rgba(139, 92, 246, 0.42)"
              midColor="rgba(168, 85, 247, 0.16)"
            />
          </Animated.View>

          <Animated.View style={[styles.orbSecondary, orbMidStyle]}>
            <SoftRadialOrb
              id="pulsoOrbSecondary"
              size={360}
              innerColor="rgba(196, 167, 255, 0.24)"
              midColor="rgba(139, 92, 246, 0.12)"
            />
          </Animated.View>

          <Animated.View style={[styles.orbBottom, orbBottomStyle]}>
            <SoftRadialOrb
              id="pulsoOrbBottom"
              size={380}
              innerColor="rgba(168, 85, 247, 0.26)"
              midColor="rgba(91, 33, 182, 0.12)"
            />
          </Animated.View>
        </View>
      ) : null}

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.semantic.bg.canvas,
    overflow: 'hidden',
  },
  orbPrimary: {
    position: 'absolute',
    top: -135,
    left: -95,
  },
  orbSecondary: {
    position: 'absolute',
    top: 230,
    right: -130,
  },
  orbBottom: {
    position: 'absolute',
    bottom: -120,
    left: 20,
  },
});

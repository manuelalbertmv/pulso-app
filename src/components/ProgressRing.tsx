import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient as SvgGradient,
  Stop,
} from 'react-native-svg';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MOTION_EASING, useMotionPreferences } from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ProgressRingProps {
  progress: number; // 0..1
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function ProgressRing({
  progress,
  size = 82,
  strokeWidth = 7,
  label,
}: ProgressRingProps) {
  const animationIntensity = usePulsoStore((s) => s.settings.animationIntensity);
  const { isReduced } = useMotionPreferences(animationIntensity);

  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const percentText = `${Math.round(clamped * 100)}%`;

  const animatedProgress = useSharedValue(isReduced ? clamped : 0);

  useEffect(() => {
    if (isReduced) {
      animatedProgress.set(clamped);
      return;
    }
    animatedProgress.set(
      withTiming(clamped, {
        duration: 720,
        easing: MOTION_EASING.easeOut,
      })
    );
  }, [animatedProgress, clamped, isReduced]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animatedProgress.get()),
  }));

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Defs>
          <SvgGradient id="pulsoRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={theme.primitive.color.crystalLavender} />
            <Stop offset="50%" stopColor={theme.primitive.color.neonViolet} />
            <Stop offset="100%" stopColor={theme.primitive.color.electricPurple} />
          </SvgGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(196, 167, 255, 0.14)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="url(#pulsoRingGrad)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            animatedProps={animatedProps}
            strokeLinecap="round"
            fill="none"
          />
        </G>
      </Svg>
      <View style={styles.center}>
        <Text style={styles.percent}>{percentText}</Text>
        {label ? <Text style={styles.label}>{label}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  percent: {
    fontSize: 17,
    fontWeight: '700',
    color: theme.semantic.text.primary,
    fontVariant: ['tabular-nums'],
  },
  label: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.secondary,
    marginTop: 1,
  },
});

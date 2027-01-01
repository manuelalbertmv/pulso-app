import React, { useEffect, useState } from 'react';
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  LuminousBorderSweep,
  MOTION_EASING,
  MOTION_SPRING,
  triggerHaptic,
  useMotionPreferences,
} from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

const TAB_CONFIG: Record<
  string,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconActive: keyof typeof Ionicons.glyphMap;
  }
> = {
  index: {
    label: 'Inicio',
    icon: 'sparkles-outline',
    iconActive: 'sparkles',
  },
  activities: {
    label: 'Tareas',
    icon: 'checkmark-circle-outline',
    iconActive: 'checkmark-circle',
  },
  calendar: {
    label: 'Agenda',
    icon: 'calendar-outline',
    iconActive: 'calendar',
  },
  clients: {
    label: 'Clientes',
    icon: 'briefcase-outline',
    iconActive: 'briefcase',
  },
  settings: {
    label: 'Ajustes',
    icon: 'options-outline',
    iconActive: 'options',
  },
};

interface GlassTabRoute {
  key: string;
  name: string;
}

interface GlassTabBarProps {
  state: {
    index: number;
    routes: GlassTabRoute[];
  };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: {
      type: 'tabPress';
      target: string;
      canPreventDefault: true;
    }) => { defaultPrevented: boolean };
    navigate: (name: string) => void;
  };
}

interface TabItemLayout {
  x: number;
  width: number;
}

function TabIconAnimated({
  isFocused,
  icon,
  iconActive,
  reduced,
}: {
  isFocused: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
  reduced: boolean;
}) {
  const scale = useSharedValue(isFocused ? 1.08 : 1);

  useEffect(() => {
    if (reduced) {
      scale.set(1);
      return;
    }
    scale.set(withSpring(isFocused ? 1.1 : 1, MOTION_SPRING.momentum));
  }, [isFocused, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View style={animStyle}>
      <Ionicons
        name={isFocused ? iconActive : icon}
        size={21}
        color={
          isFocused
            ? theme.semantic.accent.highlight
            : theme.semantic.text.secondary
        }
      />
    </Animated.View>
  );
}

/**
 * Barra de pestañas flotante estilo Liquid Glass con indicador deslizante fluido
 * que viaja suavemente entre pestañas y destello especular en el borde.
 */
export function FloatingGlassTabBar({
  state,
  navigateToTab,
  navigation,
}: GlassTabBarProps) {
  const insets = useSafeAreaInsets();
  const hapticsEnabled = usePulsoStore((s) => s.settings.hapticsEnabled);
  const glassBlurEnabled = usePulsoStore((s) => s.settings.glassBlurEnabled);
  const animationIntensity = usePulsoStore((s) => s.settings.animationIntensity);
  const { isReduced } = useMotionPreferences(animationIntensity);

  const [layouts, setLayouts] = useState<Record<number, TabItemLayout>>({});
  const pillX = useSharedValue(6);
  const pillW = useSharedValue(0);

  useEffect(() => {
    const activeLayout = layouts[state.index];
    if (!activeLayout) return;

    if (isReduced || pillW.get() === 0) {
      pillX.set(activeLayout.x);
      pillW.set(activeLayout.width);
      return;
    }

    pillX.set(
      withTiming(activeLayout.x, {
        duration: 240,
        easing: MOTION_EASING.easeInOut,
      })
    );
    pillW.set(
      withTiming(activeLayout.width, {
        duration: 240,
        easing: MOTION_EASING.easeInOut,
      })
    );
  }, [isReduced, layouts, pillW, pillX, state.index]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.get() }],
    width: pillW.get(),
    opacity: pillW.get() > 0 ? 1 : 0,
  }));

  const handleItemLayout = (index: number) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const existing = prev[index];
      if (existing && Math.abs(existing.x - x) < 0.5 && Math.abs(existing.width - width) < 0.5) {
        return prev;
      }
      return { ...prev, [index]: { x, width } };
    });
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { paddingBottom: Math.max(insets.bottom, 12) },
      ]}
    >
      <View style={[styles.capsuleOuter, theme.semantic.shadow.floatingBar]}>
        <LinearGradient
          colors={theme.semantic.gradients.luminousBorder}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        <LuminousBorderSweep
          radius={theme.component.tabBar.radius}
          active
          speedMs={8500}
        />

        <View
          style={[
            styles.capsuleInner,
            Platform.OS === 'web'
              ? ({
                  backdropFilter: glassBlurEnabled
                    ? 'blur(28px) saturate(185%)'
                    : undefined,
                  WebkitBackdropFilter: glassBlurEnabled
                    ? 'blur(28px) saturate(185%)'
                    : undefined,
                  boxShadow:
                    'inset 0 1px 0 rgba(220, 200, 255, 0.28), 0 14px 36px rgba(4, 3, 10, 0.72)',
                } as ViewStyle)
              : null,
          ]}
        >
          {glassBlurEnabled && Platform.OS !== 'web' ? (
            <BlurView
              intensity={theme.component.tabBar.blurIntensity}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
          ) : null}

          <LinearGradient
            colors={[
              'rgba(32, 27, 43, 0.78)',
              'rgba(14, 13, 21, 0.88)',
            ]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.topSpecular} pointerEvents="none" />

          <View style={styles.row}>
            {/* Cápsula Liquid Glass deslizante */}
            <Animated.View
              pointerEvents="none"
              style={[styles.slidingPill, pillStyle]}
            >
              <LinearGradient
                colors={[
                  'rgba(168, 85, 247, 0.34)',
                  'rgba(139, 92, 246, 0.20)',
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.pillTopGlow} />
            </Animated.View>

            {state.routes.map((route, index) => {
              const isFocused = state.index === index;
              const meta = TAB_CONFIG[route.name] ?? {
                label: route.name,
                icon: 'ellipse-outline' as const,
                iconActive: 'ellipse' as const,
              };

              const onPress = () => {
                void triggerHaptic('selection', hapticsEnabled);
                if (isFocused) return;
                if (navigateToTab) {
                  navigateToTab(route.key);
                  return;
                }
                if (navigation) {
                  const event = navigation.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!event.defaultPrevented) {
                    navigation.navigate(route.name);
                  }
                }
              };

              return (
                <Pressable
                  key={route.key}
                  onLayout={handleItemLayout(index)}
                  onPress={onPress}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isFocused }}
                  accessibilityLabel={meta.label}
                  style={styles.tabButton}
                >
                  <TabIconAnimated
                    isFocused={isFocused}
                    icon={meta.icon}
                    iconActive={meta.iconActive}
                    reduced={isReduced}
                  />
                  <Text
                    style={[
                      styles.tabLabel,
                      {
                        color: isFocused
                          ? theme.semantic.text.primary
                          : theme.semantic.text.muted,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {meta.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: theme.component.tabBar.horizontalInset,
    paddingTop: 8,
  },
  capsuleOuter: {
    height: theme.component.tabBar.height,
    borderRadius: theme.component.tabBar.radius,
    overflow: 'hidden',
    padding: 1.2,
  },
  capsuleInner: {
    flex: 1,
    borderRadius: theme.component.tabBar.radius - 1.2,
    overflow: 'hidden',
    backgroundColor: 'rgba(14, 13, 21, 0.78)',
  },
  topSpecular: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: theme.semantic.border.specularTop,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
  },
  slidingPill: {
    position: 'absolute',
    top: 7,
    bottom: 7,
    left: 0,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(196, 167, 255, 0.42)',
  },
  pillTopGlow: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    backgroundColor: 'rgba(245, 243, 250, 0.48)',
  },
  tabButton: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    paddingVertical: 5,
  },
  tabLabel: {
    ...theme.semantic.typography.micro,
    marginTop: 2,
  },
});

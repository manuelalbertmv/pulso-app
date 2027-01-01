import { Easing, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { AnimationIntensity } from '../models';

/**
 * Curvas de movimiento inspiradas en Apple Fluid Interfaces y Emil Kowalski.
 * Nunca se usa `ease-in` en elementos de UI interactivos.
 */
export const MOTION_EASING = {
  easeOut: Easing.bezier(0.23, 1, 0.32, 1),
  easeInOut: Easing.bezier(0.77, 0, 0.175, 1),
  sheet: Easing.bezier(0.32, 0.72, 0, 1),
} as const;

export const MOTION_SPRING = {
  default: {
    duration: 360,
    dampingRatio: 1,
    reduceMotion: ReduceMotion.System,
  },
  momentum: {
    duration: 380,
    dampingRatio: 0.82,
    reduceMotion: ReduceMotion.System,
  },
  sheet: {
    duration: 300,
    dampingRatio: 0.85,
    reduceMotion: ReduceMotion.System,
  },
} as const;

export function useMotionPreferences(userIntensity: AnimationIntensity) {
  const systemReduced = useReducedMotion();
  const isReduced = systemReduced || userIntensity === 'reduced';
  const isAmbientEnabled = !isReduced && userIntensity === 'full';
  const isSubtleOnly = !isReduced && userIntensity === 'subtle';

  return {
    isReduced,
    isAmbientEnabled,
    isSubtleOnly,
    durationScale: isReduced ? 0 : isSubtleOnly ? 0.75 : 1,
  };
}

export async function triggerHaptic(
  kind: 'selection' | 'light' | 'medium' | 'success' | 'warning' | 'error',
  enabled: boolean
): Promise<void> {
  if (!enabled || Platform.OS === 'web') return;
  try {
    switch (kind) {
      case 'selection':
        await Haptics.selectionAsync();
        break;
      case 'light':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'success':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'warning':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
      case 'error':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        break;
    }
  } catch {
    // Dispositivo sin motor háptico o simulador
  }
}

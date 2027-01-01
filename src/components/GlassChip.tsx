import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { triggerHaptic } from '../animations';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

interface GlassChipProps {
  label: string;
  selected?: boolean;
  color?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  badgeCount?: number;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function GlassChip({
  label,
  selected = false,
  color,
  icon,
  badgeCount,
  onPress,
  style,
}: GlassChipProps) {
  const hapticsEnabled = usePulsoStore((s) => s.settings.hapticsEnabled);

  const handlePress = () => {
    void triggerHaptic('selection', hapticsEnabled);
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        selected && color ? { borderColor: color } : null,
        pressed && styles.pressed,
        style,
      ]}
    >
      {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      {icon ? (
        <Ionicons
          name={icon}
          size={15}
          color={selected ? theme.semantic.text.primary : theme.semantic.text.secondary}
          style={styles.icon}
        />
      ) : null}
      <Text
        style={[
          theme.semantic.typography.callout,
          {
            color: selected
              ? theme.semantic.text.primary
              : theme.semantic.text.secondary,
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {typeof badgeCount === 'number' && badgeCount > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badgeCount}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: theme.primitive.radius.pill,
    backgroundColor: 'rgba(23, 21, 31, 0.78)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  chipSelected: {
    backgroundColor: 'rgba(139, 92, 246, 0.24)',
    borderColor: theme.semantic.border.active,
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.97 }],
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 7,
  },
  icon: {
    marginRight: 6,
  },
  badge: {
    marginLeft: 7,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(196, 167, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.accent,
  },
});

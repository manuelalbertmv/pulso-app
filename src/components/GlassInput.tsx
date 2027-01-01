import React, { useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../theme';

interface GlassInputProps extends TextInputProps {
  label?: string;
  helperText?: string;
  errorText?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  containerStyle?: StyleProp<ViewStyle>;
}

export function GlassInput({
  label,
  helperText,
  errorText,
  leftIcon,
  containerStyle,
  style,
  multiline,
  onFocus,
  onBlur,
  ...rest
}: GlassInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={containerStyle}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.shell,
          multiline && styles.multilineShell,
          focused && styles.focused,
          Boolean(errorText) && styles.errorBorder,
        ]}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color={focused ? theme.semantic.accent.highlight : theme.semantic.text.secondary}
            style={styles.leftIcon}
          />
        ) : null}
        <TextInput
          placeholderTextColor={theme.semantic.text.muted}
          selectionColor={theme.semantic.accent.primary}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && styles.multilineInput, style]}
          {...rest}
        />
      </View>
      {errorText ? (
        <Text style={styles.errorText}>{errorText}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 6,
  },
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: theme.component.input.minHeight,
    paddingHorizontal: theme.component.input.paddingHorizontal,
    borderRadius: theme.component.input.radius,
    backgroundColor: 'rgba(16, 16, 22, 0.82)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  multilineShell: {
    alignItems: 'flex-start',
    paddingVertical: 10,
    minHeight: 92,
  },
  focused: {
    borderColor: theme.semantic.border.active,
    backgroundColor: 'rgba(23, 21, 31, 0.92)',
  },
  errorBorder: {
    borderColor: theme.semantic.text.danger,
  },
  leftIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    ...theme.semantic.typography.body,
    color: theme.semantic.text.primary,
    paddingVertical: 8,
  },
  multilineInput: {
    textAlignVertical: 'top',
    minHeight: 72,
  },
  helperText: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.muted,
    marginTop: 5,
  },
  errorText: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.danger,
    marginTop: 5,
  },
});

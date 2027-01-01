import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { MOTION_EASING } from '../animations';
import { useFeedbackStore } from '../state';
import { theme } from '../theme';
import { ObsidianGlassCard } from './ObsidianGlassCard';
import { GlassButton } from './GlassButton';

const TOAST_ENTER = FadeInDown.duration(260).easing(MOTION_EASING.easeOut);
const TOAST_EXIT = FadeOutDown.duration(200).easing(MOTION_EASING.easeOut);
const DIALOG_BG_ENTER = FadeIn.duration(180).easing(MOTION_EASING.easeOut);
const DIALOG_BG_EXIT = FadeOut.duration(150).easing(MOTION_EASING.easeOut);

/**
 * Capa global de notificaciones toast y diálogos de confirmación Obsidian Glass.
 * Funciona de manera idéntica en iOS, Android y vista previa Web (sin depender de Alert.alert).
 */
export function GlassFeedbackOverlay() {
  const insets = useSafeAreaInsets();
  const { toast, dialog, hideToast, closeDialog } = useFeedbackStore();
  const [confirming, setConfirming] = useState(false);

  const handleConfirm = async () => {
    if (!dialog || confirming) return;
    setConfirming(true);
    try {
      await dialog.onConfirm();
    } finally {
      setConfirming(false);
      closeDialog();
    }
  };

  const toastColor =
    toast?.variant === 'success'
      ? theme.semantic.text.success
      : toast?.variant === 'error'
        ? theme.semantic.text.danger
        : toast?.variant === 'warning'
          ? theme.semantic.text.warning
          : theme.semantic.accent.highlight;

  const toastIcon: keyof typeof Ionicons.glyphMap =
    toast?.variant === 'success'
      ? 'checkmark-circle-outline'
      : toast?.variant === 'error'
        ? 'alert-circle-outline'
        : toast?.variant === 'warning'
          ? 'warning-outline'
          : 'sparkles-outline';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Toast flotante por encima de la barra de pestañas */}
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={TOAST_ENTER}
          exiting={TOAST_EXIT}
          pointerEvents="box-none"
          style={[
            styles.toastWrap,
            { bottom: Math.max(insets.bottom, 12) + 84 },
          ]}
        >
          <Pressable onPress={hideToast}>
            <ObsidianGlassCard variant="elevated" active padding={12}>
              <View style={styles.toastRow}>
                <Ionicons name={toastIcon} size={18} color={toastColor} />
                <Text style={styles.toastText} numberOfLines={2}>
                  {toast.text}
                </Text>
              </View>
            </ObsidianGlassCard>
          </Pressable>
        </Animated.View>
      ) : null}

      {/* Diálogo modal Obsidian Glass para confirmaciones */}
      {dialog ? (
        <Animated.View
          entering={DIALOG_BG_ENTER}
          exiting={DIALOG_BG_EXIT}
          style={styles.scrim}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!confirming) closeDialog();
            }}
          />
          <View style={styles.dialogContainer}>
            <ObsidianGlassCard variant="hero" active padding={20}>
              <Text style={styles.dialogTitle}>{dialog.title}</Text>
              <Text style={styles.dialogMessage}>{dialog.message}</Text>
              <View style={styles.dialogActions}>
                <GlassButton
                  label={dialog.cancelLabel ?? 'Cancelar'}
                  variant="secondary"
                  compact
                  disabled={confirming}
                  onPress={closeDialog}
                  style={styles.dialogBtn}
                />
                <GlassButton
                  label={dialog.confirmLabel ?? 'Confirmar'}
                  variant={dialog.destructive ? 'danger' : 'primary'}
                  compact
                  loading={confirming}
                  onPress={() => {
                    void handleConfirm();
                  }}
                  style={styles.dialogBtn}
                />
              </View>
            </ObsidianGlassCard>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toastWrap: {
    position: 'absolute',
    left: 18,
    right: 18,
    zIndex: 90,
  },
  toastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toastText: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
    flex: 1,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(5, 5, 10, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    zIndex: 100,
  },
  dialogContainer: {
    width: '100%',
    maxWidth: 360,
  },
  dialogTitle: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.primary,
    marginBottom: 8,
  },
  dialogMessage: {
    ...theme.semantic.typography.body,
    color: theme.semantic.text.secondary,
    marginBottom: 18,
  },
  dialogActions: {
    flexDirection: 'row',
    gap: 10,
  },
  dialogBtn: {
    flex: 1,
  },
});

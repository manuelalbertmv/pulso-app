import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ACTIVITY_STATUS_LABELS } from '../models';
import {
  GlassButton,
  ObsidianBackdrop,
  ObsidianGlassCard,
} from '../components';
import { usePulsoStore } from '../state';
import { theme } from '../theme';

export function ConflictResolverScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { unresolvedConflicts, resolveConflict } = usePulsoStore();

  return (
    <ObsidianBackdrop>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 36,
          },
        ]}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.backBtn}
          >
            <Ionicons
              name="chevron-back"
              size={22}
              color={theme.semantic.text.primary}
            />
          </Pressable>
          <Text style={styles.title}>Resolver conflictos</Text>
          <View style={styles.spacer} />
        </View>

        {unresolvedConflicts.length === 0 ? (
          <ObsidianGlassCard variant="subtle" padding={22} style={styles.emptyCard}>
            <Ionicons
              name="checkmark-done-circle-outline"
              size={32}
              color={theme.semantic.text.success}
              style={{ marginBottom: 8 }}
            />
            <Text style={styles.emptyTitle}>Sin conflictos pendientes</Text>
            <Text style={styles.emptyDesc}>
              Todas tus actividades locales y bloques de Notion están consistentes.
            </Text>
          </ObsidianGlassCard>
        ) : (
          unresolvedConflicts.map((conflict) => (
            <ObsidianGlassCard
              key={conflict.id}
              variant="elevated"
              active
              style={styles.card}
            >
              <Text style={styles.cardHeader}>
                Cambio simultáneo detectado
              </Text>

              <View style={styles.compareBox}>
                <Text style={styles.versionTag}>Versión en PULSO (local)</Text>
                <Text style={styles.versionTitle}>
                  {conflict.localSnapshot.title}
                </Text>
                <Text style={styles.versionMeta}>
                  Estado: {ACTIVITY_STATUS_LABELS[conflict.localSnapshot.status]}
                </Text>
              </View>

              <View style={[styles.compareBox, styles.remoteBox]}>
                <Text style={styles.versionTag}>Versión en Notion (remota)</Text>
                <Text style={styles.versionTitle}>
                  {conflict.remoteSnapshot.title}
                </Text>
                <Text style={styles.versionMeta}>
                  Estado: {ACTIVITY_STATUS_LABELS[conflict.remoteSnapshot.status]}
                </Text>
              </View>

              <View style={styles.actions}>
                <GlassButton
                  label="Conservar PULSO"
                  compact
                  onPress={() =>
                    void resolveConflict(conflict.id, 'keep_local')
                  }
                />
                <GlassButton
                  label="Conservar Notion"
                  variant="secondary"
                  compact
                  onPress={() =>
                    void resolveConflict(conflict.id, 'keep_remote')
                  }
                />
              </View>
            </ObsidianGlassCard>
          ))
        )}
      </ScrollView>
    </ObsidianBackdrop>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(32, 27, 43, 0.85)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  title: {
    ...theme.semantic.typography.title2,
    color: theme.semantic.text.primary,
  },
  spacer: {
    width: 40,
  },
  emptyCard: {
    alignItems: 'center',
  },
  emptyTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
  },
  emptyDesc: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    textAlign: 'center',
    marginTop: 4,
  },
  card: {
    marginBottom: 14,
  },
  cardHeader: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.accent.highlight,
    marginBottom: 10,
  },
  compareBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(9, 9, 13, 0.5)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.35)',
    marginBottom: 8,
  },
  remoteBox: {
    borderColor: 'rgba(196, 167, 255, 0.22)',
  },
  versionTag: {
    ...theme.semantic.typography.micro,
    color: theme.semantic.text.accent,
    marginBottom: 4,
  },
  versionTitle: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
  },
  versionMeta: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 3,
  },
  actions: {
    gap: 8,
    marginTop: 8,
  },
});

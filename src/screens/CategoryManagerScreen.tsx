import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  GlassButton,
  GlassInput,
  ObsidianBackdrop,
  ObsidianGlassCard,
} from '../components';
import { useFeedbackStore, usePulsoStore } from '../state';
import { theme } from '../theme';

const COLOR_PALETTE = [
  '#8B5CF6',
  '#A855F7',
  '#C4A7FF',
  '#60A5FA',
  '#34D399',
  '#FBBF24',
  '#FB7185',
];

const ICON_OPTIONS: Array<keyof typeof Ionicons.glyphMap> = [
  'briefcase-outline',
  'people-outline',
  'school-outline',
  'home-outline',
  'rocket-outline',
  'terminal-outline',
  'layers-outline',
  'code-slash-outline',
  'book-outline',
  'fitness-outline',
];

export function CategoryManagerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    categories,
    createCategory,
    updateCategory,
    reorderCategories,
    deleteCategory,
  } = usePulsoStore();
  const { confirm, showToast } = useFeedbackStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(COLOR_PALETTE[0]);
  const [icon, setIcon] = useState<keyof typeof Ionicons.glyphMap>(ICON_OPTIONS[0]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setColor(COLOR_PALETTE[0]);
    setIcon(ICON_OPTIONS[0]);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      showToast('Escribe un nombre para la categoría.', 'warning');
      return;
    }
    if (editingId) {
      await updateCategory(editingId, { name, description, color, icon });
      resetForm();
      showToast('Categoría actualizada', 'success');
      return;
    }
    await createCategory({ name, description, color, icon });
    resetForm();
    showToast('Categoría creada', 'success');
  };

  const startEditing = (cat: (typeof categories)[number]) => {
    setEditingId(cat.id);
    setName(cat.name);
    setDescription(cat.description);
    setColor(cat.color);
    setIcon(
      (ICON_OPTIONS.includes(cat.icon as keyof typeof Ionicons.glyphMap)
        ? cat.icon
        : ICON_OPTIONS[0]) as keyof typeof Ionicons.glyphMap
    );
  };

  const moveCategory = (index: number, delta: -1 | 1) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= categories.length) return;
    const ids = categories.map((c) => c.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(nextIndex, 0, moved);
    void reorderCategories(ids);
  };

  const confirmDelete = (id: string, catName: string) => {
    if (id === 'cat-otros') {
      showToast('"Otros" es la categoría de respaldo del sistema.', 'warning');
      return;
    }
    confirm({
      title: 'Eliminar categoría',
      message: `¿Eliminar "${catName}"? Sus actividades se reasignarán automáticamente a "Otros".`,
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: async () => {
        await deleteCategory(id);
        showToast(`Categoría "${catName}" eliminada`, 'info');
      },
    });
  };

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
          <Text style={styles.title}>Categorías</Text>
          <View style={styles.spacer} />
        </View>

        <ObsidianGlassCard variant="elevated" active={Boolean(editingId)} style={styles.card}>
          <Text style={styles.sectionTitle}>
            {editingId ? 'Editar categoría' : 'Nueva categoría'}
          </Text>
          <GlassInput
            label="Nombre *"
            value={name}
            onChangeText={setName}
            placeholder="Ej. Finanzas o Investigación"
            containerStyle={styles.field}
          />
          <GlassInput
            label="Descripción"
            value={description}
            onChangeText={setDescription}
            placeholder="Propósito de esta categoría..."
            containerStyle={styles.field}
          />

          <Text style={styles.label}>Color</Text>
          <View style={styles.colorRow}>
            {COLOR_PALETTE.map((c) => (
              <Pressable
                key={c}
                onPress={() => setColor(c)}
                style={[
                  styles.colorDot,
                  { backgroundColor: c },
                  color === c && styles.colorDotActive,
                ]}
              />
            ))}
          </View>

          <Text style={styles.label}>Icono</Text>
          <View style={styles.iconRow}>
            {ICON_OPTIONS.map((ic) => (
              <Pressable
                key={ic}
                onPress={() => setIcon(ic)}
                style={[styles.iconBox, icon === ic && styles.iconBoxActive]}
              >
                <Ionicons
                  name={ic}
                  size={18}
                  color={icon === ic ? '#FFFFFF' : theme.semantic.text.secondary}
                />
              </Pressable>
            ))}
          </View>

          <View style={styles.formButtons}>
            <GlassButton
              label={editingId ? 'Guardar cambios' : 'Añadir categoría'}
              icon={editingId ? 'checkmark' : 'add'}
              compact
              onPress={() => void handleSave()}
              style={{ flex: 1 }}
            />
            {editingId ? (
              <GlassButton
                label="Cancelar"
                variant="secondary"
                compact
                onPress={resetForm}
              />
            ) : null}
          </View>
        </ObsidianGlassCard>

        {categories.map((cat, idx) => (
          <ObsidianGlassCard
            key={cat.id}
            variant="default"
            padding={12}
            style={styles.catCard}
          >
            <View style={styles.catRow}>
              <View
                style={[
                  styles.catIcon,
                  { backgroundColor: `${cat.color}24`, borderColor: `${cat.color}55` },
                ]}
              >
                <Ionicons
                  name={cat.icon as keyof typeof Ionicons.glyphMap}
                  size={18}
                  color={cat.color}
                />
              </View>
              <View style={styles.catCopy}>
                <Text style={styles.catName}>{cat.name}</Text>
                <Text style={styles.catStats}>
                  {cat.pendingCount} pend. · {cat.completedCount} hechas ·{' '}
                  {cat.overdueCount} atras.
                </Text>
              </View>
              <View style={styles.controls}>
                <Pressable
                  onPress={() => startEditing(cat)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar categoría ${cat.name}`}
                  style={styles.ctrlBtn}
                >
                  <Ionicons
                    name="pencil-outline"
                    size={15}
                    color={theme.semantic.accent.highlight}
                  />
                </Pressable>
                <Pressable
                  onPress={() => moveCategory(idx, -1)}
                  disabled={idx === 0}
                  hitSlop={6}
                  style={styles.ctrlBtn}
                >
                  <Ionicons
                    name="chevron-up"
                    size={16}
                    color={
                      idx === 0
                        ? theme.semantic.text.muted
                        : theme.semantic.text.primary
                    }
                  />
                </Pressable>
                <Pressable
                  onPress={() => moveCategory(idx, 1)}
                  disabled={idx === categories.length - 1}
                  hitSlop={6}
                  style={styles.ctrlBtn}
                >
                  <Ionicons
                    name="chevron-down"
                    size={16}
                    color={
                      idx === categories.length - 1
                        ? theme.semantic.text.muted
                        : theme.semantic.text.primary
                    }
                  />
                </Pressable>
                {cat.id !== 'cat-otros' ? (
                  <Pressable
                    onPress={() => confirmDelete(cat.id, cat.name)}
                    hitSlop={6}
                    style={styles.ctrlBtn}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={theme.semantic.text.danger}
                    />
                  </Pressable>
                ) : null}
              </View>
            </View>
          </ObsidianGlassCard>
        ))}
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
  card: {
    marginBottom: 16,
  },
  formButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  sectionTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
    marginBottom: 10,
  },
  field: {
    marginBottom: 10,
  },
  label: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 8,
  },
  colorRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  colorDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  colorDotActive: {
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  iconRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 16, 22, 0.72)',
    borderWidth: 1,
    borderColor: theme.semantic.border.subtle,
  },
  iconBoxActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.35)',
    borderColor: theme.semantic.border.active,
  },
  catCard: {
    marginBottom: 8,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  catIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catCopy: {
    flex: 1,
  },
  catName: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
  },
  catStats: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 2,
  },
  controls: {
    flexDirection: 'row',
    gap: 4,
  },
  ctrlBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
});

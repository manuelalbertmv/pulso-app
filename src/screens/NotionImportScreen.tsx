import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NotionImportPreviewItem } from '../models';
import { NotionPageSummary } from '../integrations/notion';
import { useAuthorizedNotionPages } from '../hooks';
import { getPulsoService } from '../services';
import {
  GlassButton,
  GlassChip,
  ObsidianBackdrop,
  ObsidianGlassCard,
} from '../components';
import { useFeedbackStore, usePulsoStore } from '../state';
import { theme } from '../theme';

export function NotionImportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { categories, settings, refreshAll } = usePulsoStore();
  const showToast = useFeedbackStore((s) => s.showToast);
  const pagesQuery = useAuthorizedNotionPages(settings.notionConnected);

  const [selectedPage, setSelectedPage] = useState<NotionPageSummary | null>(null);
  const [targetCategoryId, setTargetCategoryId] = useState<string>('cat-otros');
  const [previewItems, setPreviewItems] = useState<NotionImportPreviewItem[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleSelectPage = async (page: NotionPageSummary) => {
    setSelectedPage(page);
    setLoadingPreview(true);
    try {
      const service = await getPulsoService();
      const items = await service.previewNotionImport(page);
      setPreviewItems(items);
      if (items[0]?.suggestedCategoryId) {
        setTargetCategoryId(items[0].suggestedCategoryId);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudieron leer los bloques de Notion.',
        'error'
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const toggleItem = (blockId: string) => {
    setPreviewItems((prev) =>
      prev.map((item) =>
        item.notionBlockId === blockId
          ? { ...item, selected: !item.selected }
          : item
      )
    );
  };

  const handleCommitImport = async () => {
    if (!selectedPage) return;
    setImporting(true);
    try {
      const service = await getPulsoService();
      const res = await service.commitNotionImport(
        selectedPage,
        targetCategoryId,
        previewItems
      );
      await refreshAll();
      showToast(
        `Importadas ${res.importedCount} (${res.skippedDuplicates} omitidas)`,
        'success'
      );
      setSelectedPage(null);
      setPreviewItems([]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo completar la importación.',
        'error'
      );
    } finally {
      setImporting(false);
    }
  };

  const selectedCount = previewItems.filter((i) => i.selected).length;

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
          <Text style={styles.title}>Importar desde Notion</Text>
          <View style={styles.spacer} />
        </View>

        {!settings.notionConnected ? (
          <ObsidianGlassCard variant="default" style={styles.card}>
            <Text style={styles.sectionTitle}>Notion no conectado</Text>
            <Text style={styles.desc}>
              Autoriza tus páginas de Notion (Universidad, Hogar, Proyectos personales, Empresa, Comandos técnicos) desde Ajustes mediante OAuth seguro.
            </Text>
          </ObsidianGlassCard>
        ) : !selectedPage ? (
          <>
            <Text style={styles.helper}>
              Selecciona una página autorizada para detectar sus bloques (to-do, listas con viñetas, numeradas y texto) antes de importar.
            </Text>
            {pagesQuery.isLoading ? (
              <ActivityIndicator
                color={theme.semantic.accent.highlight}
                style={{ marginTop: 24 }}
              />
            ) : pagesQuery.isError ? (
              <ObsidianGlassCard variant="default" style={styles.card}>
                <Text style={styles.errorText}>
                  No se pudieron consultar las páginas de Notion. Verifica tu conexión.
                </Text>
                <GlassButton
                  label="Reintentar"
                  variant="secondary"
                  compact
                  onPress={() => void pagesQuery.refetch()}
                  style={{ marginTop: 10 }}
                />
              </ObsidianGlassCard>
            ) : (
              (pagesQuery.data ?? []).map((page) => (
                <Pressable
                  key={page.id}
                  onPress={() => void handleSelectPage(page)}
                >
                  <ObsidianGlassCard variant="default" padding={14} style={styles.pageCard}>
                    <View style={styles.pageRow}>
                      <Ionicons
                        name="document-text-outline"
                        size={20}
                        color={theme.semantic.accent.highlight}
                      />
                      <View style={styles.pageCopy}>
                        <Text style={styles.pageTitle}>{page.title}</Text>
                        <Text style={styles.pageMeta}>
                          Última edición: {page.lastEditedTime.slice(0, 10)}
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={theme.semantic.text.secondary}
                      />
                    </View>
                  </ObsidianGlassCard>
                </Pressable>
              ))
            )}
          </>
        ) : (
          <>
            <ObsidianGlassCard variant="elevated" active style={styles.card}>
              <View style={styles.previewHeader}>
                <Text style={styles.sectionTitle}>{selectedPage.title}</Text>
                <Pressable onPress={() => setSelectedPage(null)}>
                  <Text style={styles.changeLink}>Cambiar página</Text>
                </Pressable>
              </View>
              <Text style={styles.subLabel}>Asignar a categoría de PULSO:</Text>
              <View style={styles.wrapRow}>
                {categories.map((cat) => (
                  <GlassChip
                    key={cat.id}
                    label={cat.name}
                    color={cat.color}
                    selected={targetCategoryId === cat.id}
                    onPress={() => setTargetCategoryId(cat.id)}
                  />
                ))}
              </View>
            </ObsidianGlassCard>

            {loadingPreview ? (
              <ActivityIndicator
                color={theme.semantic.accent.highlight}
                style={{ marginTop: 24 }}
              />
            ) : (
              <>
                <Text style={styles.helper}>
                  Vista previa: {previewItems.length} bloques detectados ·{' '}
                  {selectedCount} seleccionados
                </Text>
                {previewItems.map((item) => (
                  <Pressable
                    key={item.notionBlockId}
                    onPress={() => toggleItem(item.notionBlockId)}
                  >
                    <ObsidianGlassCard
                      variant={item.selected ? 'elevated' : 'subtle'}
                      padding={12}
                      style={styles.pageCard}
                    >
                      <View style={styles.pageRow}>
                        <Ionicons
                          name={
                            item.selected
                              ? 'checkbox'
                              : 'square-outline'
                          }
                          size={20}
                          color={
                            item.selected
                              ? theme.semantic.accent.highlight
                              : theme.semantic.text.muted
                          }
                        />
                        <View style={styles.pageCopy}>
                          <Text style={styles.pageTitle}>{item.title}</Text>
                          <Text style={styles.pageMeta}>
                            Tipo: {item.blockType} · Estado:{' '}
                            {item.checked ? 'Completada' : 'Pendiente'}
                            {item.alreadyLinkedActivityId
                              ? ' · Ya importada'
                              : ''}
                          </Text>
                        </View>
                      </View>
                    </ObsidianGlassCard>
                  </Pressable>
                ))}

                <GlassButton
                  label={`Importar ${selectedCount} bloque(s) y vincular página`}
                  icon="download-outline"
                  disabled={selectedCount === 0}
                  loading={importing}
                  onPress={() => void handleCommitImport()}
                  style={{ marginTop: 12 }}
                />
              </>
            )}
          </>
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
  helper: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 12,
  },
  card: {
    marginBottom: 14,
  },
  sectionTitle: {
    ...theme.semantic.typography.headline,
    color: theme.semantic.text.primary,
    marginBottom: 6,
  },
  desc: {
    ...theme.semantic.typography.body,
    color: theme.semantic.text.secondary,
  },
  errorText: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.danger,
  },
  pageCard: {
    marginBottom: 10,
  },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pageCopy: {
    flex: 1,
  },
  pageTitle: {
    ...theme.semantic.typography.callout,
    color: theme.semantic.text.primary,
  },
  pageMeta: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginTop: 2,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  changeLink: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.accent,
  },
  subLabel: {
    ...theme.semantic.typography.caption,
    color: theme.semantic.text.secondary,
    marginBottom: 8,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
